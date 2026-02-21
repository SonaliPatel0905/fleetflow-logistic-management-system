// FleetFlow — Vehicle Service
// CRUD + state machine + capacity validation + audit logging
const { query, withTransaction } = require('../db/pool');
const { transition, STATES } = require('../utils/stateMachine');
const { ValidationError, NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Get all vehicles with optional status filter.
 */
async function getAll(filters = {}) {
    let sql = 'SELECT * FROM vehicles WHERE 1=1';
    const params = [];
    let idx = 1;

    if (filters.status) {
        sql += ` AND status = $${idx++}`;
        params.push(filters.status);
    }
    if (filters.fuel_type) {
        sql += ` AND fuel_type = $${idx++}`;
        params.push(filters.fuel_type);
    }

    sql += ' ORDER BY created_at DESC';
    const result = await query(sql, params);
    return result.rows;
}

/**
 * Get a single vehicle by ID.
 */
async function getById(id) {
    const result = await query('SELECT * FROM vehicles WHERE id = $1', [id]);
    if (result.rows.length === 0) {
        throw new NotFoundError('Vehicle', id);
    }
    return result.rows[0];
}

/**
 * Get all available vehicles (for dispatch selection).
 */
async function getAvailable() {
    const result = await query(
        'SELECT * FROM vehicles WHERE status = $1 ORDER BY make, model',
        [STATES.AVAILABLE]
    );
    return result.rows;
}

/**
 * Create a new vehicle with capacity validation.
 */
async function create(data, userId) {
    // Business rule: capacity must be positive
    if (data.capacity <= 0) {
        throw new ValidationError('Vehicle capacity must be greater than zero');
    }

    // Business rule: year must be reasonable
    const currentYear = new Date().getFullYear();
    if (data.year < 1990 || data.year > currentYear + 1) {
        throw new ValidationError(`Vehicle year must be between 1990 and ${currentYear + 1}`);
    }

    const result = await query(
        `INSERT INTO vehicles (plate_number, make, model, year, capacity, fuel_type, odometer_km, insurance_expiry, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
        [data.plate_number, data.make, data.model, data.year, data.capacity, data.fuel_type,
        data.odometer_km || 0, data.insurance_expiry || null, data.notes || null]
    );

    // Audit log
    await logAudit(userId, 'vehicle', result.rows[0].id, 'CREATE', null, result.rows[0]);
    logger.info('Vehicle created', { vehicleId: result.rows[0].id, plate: data.plate_number });

    return result.rows[0];
}

/**
 * Update vehicle details (non-status fields).
 */
async function update(id, data, userId) {
    const existing = await getById(id);

    const result = await query(
        `UPDATE vehicles SET make = $1, model = $2, year = $3, capacity = $4, fuel_type = $5,
     odometer_km = $6, insurance_expiry = $7, notes = $8, updated_at = NOW()
     WHERE id = $9 RETURNING *`,
        [data.make || existing.make, data.model || existing.model, data.year || existing.year,
        data.capacity || existing.capacity, data.fuel_type || existing.fuel_type,
        data.odometer_km ?? existing.odometer_km, data.insurance_expiry || existing.insurance_expiry,
        data.notes ?? existing.notes, id]
    );

    await logAudit(userId, 'vehicle', id, 'UPDATE', existing, result.rows[0]);
    return result.rows[0];
}

/**
 * Change vehicle status using the state machine.
 */
async function changeStatus(id, action, userId) {
    return withTransaction(async (client) => {
        // Lock the row to prevent concurrent modifications
        const lockResult = await client.query(
            'SELECT * FROM vehicles WHERE id = $1 FOR UPDATE',
            [id]
        );

        if (lockResult.rows.length === 0) {
            throw new NotFoundError('Vehicle', id);
        }

        const vehicle = lockResult.rows[0];
        const newStatus = transition(vehicle.status, action, 'Vehicle');

        const result = await client.query(
            'UPDATE vehicles SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
            [newStatus, id]
        );

        // Audit
        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values)
       VALUES ($1, $2, $3, $4, $5, $6)`,
            [userId, 'vehicle', id, `STATUS_${action.toUpperCase()}`,
                JSON.stringify({ status: vehicle.status }), JSON.stringify({ status: newStatus })]
        );

        logger.info('Vehicle status changed', { vehicleId: id, from: vehicle.status, to: newStatus, action });
        return result.rows[0];
    });
}

/**
 * Delete a vehicle (only if Available).
 */
async function remove(id, userId) {
    const vehicle = await getById(id);

    if (vehicle.status !== STATES.AVAILABLE) {
        throw new ValidationError(`Cannot delete vehicle in '${vehicle.status}' state. Must be Available.`);
    }

    await query('DELETE FROM vehicles WHERE id = $1', [id]);
    await logAudit(userId, 'vehicle', id, 'DELETE', vehicle, null);

    logger.info('Vehicle deleted', { vehicleId: id, plate: vehicle.plate_number });
}

/**
 * Get vehicle statistics.
 */
async function getStats() {
    const result = await query(`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'Available') as available,
      COUNT(*) FILTER (WHERE status = 'OnTrip') as on_trip,
      COUNT(*) FILTER (WHERE status = 'InShop') as in_shop,
      COUNT(*) FILTER (WHERE status = 'Suspended') as suspended
    FROM vehicles
  `);
    return result.rows[0];
}

// Helper: log audit trail
async function logAudit(userId, entityType, entityId, action, oldVals, newVals) {
    try {
        await query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values)
       VALUES ($1, $2, $3, $4, $5, $6)`,
            [userId, entityType, entityId, action,
                oldVals ? JSON.stringify(oldVals) : null,
                newVals ? JSON.stringify(newVals) : null]
        );
    } catch (err) {
        logger.error('Failed to write audit log', { error: err.message });
    }
}

module.exports = { getAll, getById, getAvailable, create, update, changeStatus, remove, getStats };
