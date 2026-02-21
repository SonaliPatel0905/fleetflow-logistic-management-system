// FleetFlow — Maintenance Service
// Scheduling, completion, availability restrictions, cost tracking
const { query, withTransaction } = require('../db/pool');
const { STATES } = require('../utils/stateMachine');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Get all maintenance records with optional filters.
 */
async function getAll(filters = {}) {
    let sql = `
    SELECT m.*, v.plate_number as vehicle_plate, v.make as vehicle_make, v.model as vehicle_model
    FROM maintenance_records m
    JOIN vehicles v ON m.vehicle_id = v.id
    WHERE 1=1
  `;
    const params = [];
    let idx = 1;

    if (filters.status) {
        sql += ` AND m.status = $${idx++}`;
        params.push(filters.status);
    }
    if (filters.vehicle_id) {
        sql += ` AND m.vehicle_id = $${idx++}`;
        params.push(filters.vehicle_id);
    }
    if (filters.type) {
        sql += ` AND m.type = $${idx++}`;
        params.push(filters.type);
    }

    sql += ' ORDER BY m.created_at DESC';
    const result = await query(sql, params);
    return result.rows;
}

/**
 * Get a single maintenance record by ID.
 */
async function getById(id) {
    const result = await query(`
    SELECT m.*, v.plate_number as vehicle_plate, v.make as vehicle_make, v.model as vehicle_model
    FROM maintenance_records m
    JOIN vehicles v ON m.vehicle_id = v.id
    WHERE m.id = $1
  `, [id]);

    if (result.rows.length === 0) {
        throw new NotFoundError('MaintenanceRecord', id);
    }
    return result.rows[0];
}

/**
 * Schedule maintenance — sets vehicle to InShop (only if Available).
 */
async function create(data, userId) {
    return withTransaction(async (client) => {
        // Lock and verify vehicle
        const vehicleResult = await client.query(
            'SELECT * FROM vehicles WHERE id = $1 FOR UPDATE',
            [data.vehicle_id]
        );

        if (vehicleResult.rows.length === 0) {
            throw new NotFoundError('Vehicle', data.vehicle_id);
        }

        const vehicle = vehicleResult.rows[0];

        // Business rule: vehicle must be Available to enter maintenance
        if (vehicle.status !== STATES.AVAILABLE) {
            throw new ConflictError(
                `Vehicle '${vehicle.plate_number}' is currently '${vehicle.status}'. ` +
                `Must be 'Available' to schedule maintenance.`
            );
        }

        // Transition vehicle to InShop
        await client.query(
            'UPDATE vehicles SET status = $1, updated_at = NOW() WHERE id = $2',
            [STATES.IN_SHOP, data.vehicle_id]
        );

        // Create maintenance record
        const result = await client.query(
            `INSERT INTO maintenance_records (vehicle_id, type, description, cost, performed_by, notes)
       VALUES ($1, $2, $3, $4, $5, $6 )
       RETURNING *`,
            [data.vehicle_id, data.type, data.description, data.cost || 0,
            data.performed_by || null, data.notes || null]
        );

        // Audit
        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, new_values)
       VALUES ($1, $2, $3, $4, $5)`,
            [userId, 'maintenance', result.rows[0].id, 'CREATE',
                JSON.stringify({ ...result.rows[0], vehicle_status_changed: STATES.IN_SHOP })]
        );

        logger.info('Maintenance scheduled', {
            maintenanceId: result.rows[0].id,
            vehicleId: data.vehicle_id,
            type: data.type
        });

        return result.rows[0];
    });
}

/**
 * Complete maintenance — restores vehicle to Available.
 */
async function complete(id, data, userId) {
    return withTransaction(async (client) => {
        const maintResult = await client.query(
            'SELECT * FROM maintenance_records WHERE id = $1 FOR UPDATE',
            [id]
        );

        if (maintResult.rows.length === 0) {
            throw new NotFoundError('MaintenanceRecord', id);
        }

        const record = maintResult.rows[0];

        if (record.status === 'Completed') {
            throw new ConflictError('Maintenance record is already completed.');
        }
        if (record.status === 'Cancelled') {
            throw new ConflictError('Maintenance record was cancelled.');
        }

        // Get the vehicle's current odometer for the maintenance record
        const vehicleResult = await client.query(
            'SELECT * FROM vehicles WHERE id = $1 FOR UPDATE',
            [record.vehicle_id]
        );
        const vehicle = vehicleResult.rows[0];

        // Restore vehicle to Available + update last maintenance info
        await client.query(
            `UPDATE vehicles SET status = $1, last_maintenance_date = CURRENT_DATE,
       last_maintenance_km = odometer_km, updated_at = NOW() WHERE id = $2`,
            [STATES.AVAILABLE, record.vehicle_id]
        );

        // Update maintenance record
        const finalCost = data.cost || record.cost || 0;
        const updatedRecord = await client.query(
            `UPDATE maintenance_records SET status = 'Completed', completed_at = NOW(),
       cost = COALESCE($1, cost), notes = COALESCE($2, notes), updated_at = NOW()
       WHERE id = $3 RETURNING *`,
            [data.cost || null, data.notes || null, id]
        );

        // ── Auto-create expense record for the maintenance cost ──
        if (finalCost > 0) {
            const expenseCategory = record.type === 'Repair' ? 'Repair' : 'Other';
            await client.query(
                `INSERT INTO expenses (vehicle_id, category, amount, description, expense_date)
         VALUES ($1, $2, $3, $4, CURRENT_DATE)`,
                [record.vehicle_id, expenseCategory, finalCost,
                `${record.type} maintenance: ${(record.description || '').substring(0, 100)}`]
            );
            logger.info('Auto-created expense from maintenance', {
                maintenanceId: id, vehicleId: record.vehicle_id, amount: finalCost
            });
        }

        // Audit
        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values)
       VALUES ($1, $2, $3, $4, $5, $6)`,
            [userId, 'maintenance', id, 'COMPLETE',
                JSON.stringify({ status: record.status }),
                JSON.stringify({ status: 'Completed', expense_created: finalCost > 0 })]
        );

        logger.info('Maintenance completed', { maintenanceId: id, vehicleId: record.vehicle_id });
        return updatedRecord.rows[0];
    });
}

/**
 * Get maintenance statistics.
 */
async function getStats() {
    const result = await query(`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'InProgress') as in_progress,
      COUNT(*) FILTER (WHERE status = 'Completed') as completed,
      COALESCE(SUM(cost), 0) as total_cost,
      COALESCE(AVG(cost) FILTER (WHERE status = 'Completed'), 0) as avg_cost
    FROM maintenance_records
  `);
    return result.rows[0];
}

module.exports = { getAll, getById, create, complete, getStats };
