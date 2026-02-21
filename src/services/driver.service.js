// FleetFlow — Driver Service
// CRUD + state machine + license compliance + audit logging
const { query, withTransaction } = require('../db/pool');
const { transition, STATES } = require('../utils/stateMachine');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Get all drivers with optional filters.
 */
async function getAll(filters = {}) {
    let sql = 'SELECT * FROM drivers WHERE 1=1';
    const params = [];
    let idx = 1;

    if (filters.status) {
        sql += ` AND status = $${idx++}`;
        params.push(filters.status);
    }
    if (filters.compliance_status) {
        sql += ` AND compliance_status = $${idx++}`;
        params.push(filters.compliance_status);
    }

    sql += ' ORDER BY created_at DESC';
    const result = await query(sql, params);
    return result.rows;
}

/**
 * Get a single driver by ID.
 */
async function getById(id) {
    const result = await query('SELECT * FROM drivers WHERE id = $1', [id]);
    if (result.rows.length === 0) {
        throw new NotFoundError('Driver', id);
    }
    return result.rows[0];
}

/**
 * Get all available, compliant drivers (for dispatch selection).
 */
async function getAvailable() {
    const result = await query(
        `SELECT * FROM drivers
     WHERE status = $1 AND compliance_status = 'Compliant' AND license_expiry > CURRENT_DATE
     ORDER BY first_name, last_name`,
        [STATES.AVAILABLE]
    );
    return result.rows;
}

/**
 * Create a new driver with license verification.
 */
async function create(data, userId) {
    // Business rule: license must not be expired
    const licenseExpiry = new Date(data.license_expiry);
    if (licenseExpiry <= new Date()) {
        throw new ValidationError('Driver license has expired. Cannot register with an expired license.');
    }

    const result = await query(
        `INSERT INTO drivers (first_name, last_name, license_number, license_expiry, phone, email, safety_score, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
        [data.first_name, data.last_name, data.license_number, data.license_expiry,
        data.phone || null, data.email || null, data.safety_score ?? 100, data.notes || null]
    );

    await logAudit(userId, 'driver', result.rows[0].id, 'CREATE', null, result.rows[0]);
    logger.info('Driver created', { driverId: result.rows[0].id, license: data.license_number });

    return result.rows[0];
}

/**
 * Update driver details.
 */
async function update(id, data, userId) {
    const existing = await getById(id);

    // Recalculate compliance if license expiry changed
    let complianceStatus = existing.compliance_status;
    if (data.license_expiry) {
        const expiry = new Date(data.license_expiry);
        complianceStatus = expiry > new Date() ? 'Compliant' : 'NonCompliant';
    }

    const result = await query(
        `UPDATE drivers SET first_name = $1, last_name = $2, license_number = $3, license_expiry = $4,
     phone = $5, email = $6, compliance_status = $7, safety_score = $8, notes = $9, updated_at = NOW()
     WHERE id = $10 RETURNING *`,
        [data.first_name || existing.first_name, data.last_name || existing.last_name,
        data.license_number || existing.license_number, data.license_expiry || existing.license_expiry,
        data.phone ?? existing.phone, data.email ?? existing.email,
            complianceStatus, data.safety_score ?? existing.safety_score, data.notes ?? existing.notes, id]
    );

    await logAudit(userId, 'driver', id, 'UPDATE', existing, result.rows[0]);
    return result.rows[0];
}

/**
 * Change driver status using the state machine.
 */
async function changeStatus(id, action, userId) {
    return withTransaction(async (client) => {
        // Row-level lock
        const lockResult = await client.query(
            'SELECT * FROM drivers WHERE id = $1 FOR UPDATE',
            [id]
        );

        if (lockResult.rows.length === 0) {
            throw new NotFoundError('Driver', id);
        }

        const driver = lockResult.rows[0];

        // Business rule: cannot dispatch non-compliant or expired-license drivers
        if (action === 'dispatch') {
            if (driver.compliance_status !== 'Compliant') {
                throw new ConflictError(`Driver is non-compliant. Current status: ${driver.compliance_status}`);
            }
            if (new Date(driver.license_expiry) <= new Date()) {
                throw new ConflictError('Driver license has expired. Cannot dispatch.');
            }
        }

        const newStatus = transition(driver.status, action, 'Driver');

        const result = await client.query(
            'UPDATE drivers SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
            [newStatus, id]
        );

        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values)
       VALUES ($1, $2, $3, $4, $5, $6)`,
            [userId, 'driver', id, `STATUS_${action.toUpperCase()}`,
                JSON.stringify({ status: driver.status }), JSON.stringify({ status: newStatus })]
        );

        logger.info('Driver status changed', { driverId: id, from: driver.status, to: newStatus, action });
        return result.rows[0];
    });
}

/**
 * Delete a driver (only if Available).
 */
async function remove(id, userId) {
    const driver = await getById(id);

    if (driver.status !== STATES.AVAILABLE) {
        throw new ValidationError(`Cannot delete driver in '${driver.status}' state. Must be Available.`);
    }

    await query('DELETE FROM drivers WHERE id = $1', [id]);
    await logAudit(userId, 'driver', id, 'DELETE', driver, null);

    logger.info('Driver deleted', { driverId: id, license: driver.license_number });
}

/**
 * Get driver statistics.
 */
async function getStats() {
    const result = await query(`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'Available') as available,
      COUNT(*) FILTER (WHERE status = 'OnTrip') as on_trip,
      COUNT(*) FILTER (WHERE status = 'InShop') as in_shop,
      COUNT(*) FILTER (WHERE status = 'Suspended') as suspended,
      COUNT(*) FILTER (WHERE compliance_status = 'NonCompliant') as non_compliant,
      COUNT(*) FILTER (WHERE license_expiry <= CURRENT_DATE) as expired_license
    FROM drivers
  `);
    return result.rows[0];
}

// Helper: audit logging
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
