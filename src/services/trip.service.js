// FleetFlow — Trip Service
// Lifecycle management with row-level locking, atomic dispatch, double-assignment prevention
const { query, withTransaction } = require('../db/pool');
const { STATES } = require('../utils/stateMachine');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Get all trips with optional filters.
 */
async function getAll(filters = {}) {
    let sql = `
    SELECT t.*,
      v.plate_number as vehicle_plate, v.make as vehicle_make, v.model as vehicle_model,
      d.first_name as driver_first_name, d.last_name as driver_last_name
    FROM trips t
    JOIN vehicles v ON t.vehicle_id = v.id
    JOIN drivers d ON t.driver_id = d.id
    WHERE 1=1
  `;
    const params = [];
    let idx = 1;

    if (filters.status) {
        sql += ` AND t.status = $${idx++}`;
        params.push(filters.status);
    }
    if (filters.vehicle_id) {
        sql += ` AND t.vehicle_id = $${idx++}`;
        params.push(filters.vehicle_id);
    }
    if (filters.driver_id) {
        sql += ` AND t.driver_id = $${idx++}`;
        params.push(filters.driver_id);
    }

    sql += ' ORDER BY t.created_at DESC';
    const result = await query(sql, params);
    return result.rows;
}

/**
 * Get a single trip by ID with vehicle and driver details.
 */
async function getById(id) {
    const result = await query(`
    SELECT t.*,
      v.plate_number as vehicle_plate, v.make as vehicle_make, v.model as vehicle_model,
      d.first_name as driver_first_name, d.last_name as driver_last_name
    FROM trips t
    JOIN vehicles v ON t.vehicle_id = v.id
    JOIN drivers d ON t.driver_id = d.id
    WHERE t.id = $1
  `, [id]);

    if (result.rows.length === 0) {
        throw new NotFoundError('Trip', id);
    }
    return result.rows[0];
}

/**
 * Create a new trip (Plan phase).
 * Validates vehicle and driver exist but does NOT lock them yet.
 */
async function create(data, userId) {
    return withTransaction(async (client) => {
        // Verify vehicle exists
        const vehicleResult = await client.query('SELECT id, status, capacity FROM vehicles WHERE id = $1', [data.vehicle_id]);
        if (vehicleResult.rows.length === 0) {
            throw new NotFoundError('Vehicle', data.vehicle_id);
        }

        // Verify driver exists and is compliant
        const driverResult = await client.query(
            'SELECT id, status, compliance_status, license_expiry FROM drivers WHERE id = $1',
            [data.driver_id]
        );
        if (driverResult.rows.length === 0) {
            throw new NotFoundError('Driver', data.driver_id);
        }

        const driver = driverResult.rows[0];
        if (driver.compliance_status !== 'Compliant') {
            throw new ValidationError('Driver is not compliant. Cannot assign to trip.');
        }
        if (new Date(driver.license_expiry) <= new Date()) {
            throw new ValidationError('Driver license has expired. Cannot assign to trip.');
        }

        const result = await client.query(
            `INSERT INTO trips (vehicle_id, driver_id, origin, destination, distance_km, scheduled_start, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
            [data.vehicle_id, data.driver_id, data.origin, data.destination,
            data.distance_km || null, data.scheduled_start || null, data.notes || null]
        );

        // Audit
        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, new_values)
       VALUES ($1, $2, $3, $4, $5)`,
            [userId, 'trip', result.rows[0].id, 'CREATE', JSON.stringify(result.rows[0])]
        );

        logger.info('Trip created', { tripId: result.rows[0].id });
        return result.rows[0];
    });
}

/**
 * Start a trip — ATOMIC DISPATCH with row-level locking.
 * 1. Lock vehicle and driver rows with SELECT ... FOR UPDATE
 * 2. Verify both are Available (double-assignment prevention)
 * 3. Atomically transition vehicle → OnTrip, driver → OnTrip, trip → InProgress
 */
async function start(tripId, userId) {
    return withTransaction(async (client) => {
        // Lock the trip
        const tripResult = await client.query(
            'SELECT * FROM trips WHERE id = $1 FOR UPDATE',
            [tripId]
        );
        if (tripResult.rows.length === 0) {
            throw new NotFoundError('Trip', tripId);
        }
        const trip = tripResult.rows[0];

        if (trip.status !== 'Planned') {
            throw new ConflictError(`Trip is in '${trip.status}' state. Can only start 'Planned' trips.`);
        }

        // Lock vehicle — prevents concurrent dispatch
        const vehicleResult = await client.query(
            'SELECT * FROM vehicles WHERE id = $1 FOR UPDATE',
            [trip.vehicle_id]
        );
        const vehicle = vehicleResult.rows[0];

        if (vehicle.status !== STATES.AVAILABLE) {
            throw new ConflictError(
                `Vehicle '${vehicle.plate_number}' is currently '${vehicle.status}'. Cannot dispatch.`
            );
        }

        // Lock driver — prevents concurrent assignment
        const driverResult = await client.query(
            'SELECT * FROM drivers WHERE id = $1 FOR UPDATE',
            [trip.driver_id]
        );
        const driver = driverResult.rows[0];

        if (driver.status !== STATES.AVAILABLE) {
            throw new ConflictError(
                `Driver '${driver.first_name} ${driver.last_name}' is currently '${driver.status}'. Cannot dispatch.`
            );
        }

        // Final compliance check
        if (driver.compliance_status !== 'Compliant' || new Date(driver.license_expiry) <= new Date()) {
            throw new ConflictError('Driver compliance check failed at dispatch time.');
        }

        // ATOMIC STATE TRANSITIONS
        // 1. Vehicle → OnTrip
        await client.query(
            'UPDATE vehicles SET status = $1, updated_at = NOW() WHERE id = $2',
            [STATES.ON_TRIP, trip.vehicle_id]
        );

        // 2. Driver → OnTrip
        await client.query(
            'UPDATE drivers SET status = $1, updated_at = NOW() WHERE id = $2',
            [STATES.ON_TRIP, trip.driver_id]
        );

        // 3. Trip → InProgress
        const updatedTrip = await client.query(
            `UPDATE trips SET status = 'InProgress', started_at = NOW(), updated_at = NOW()
       WHERE id = $1 RETURNING *`,
            [tripId]
        );

        // Audit logs
        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values)
       VALUES ($1, 'trip', $2, 'START', $3, $4)`,
            [userId, tripId,
                JSON.stringify({ status: 'Planned' }),
                JSON.stringify({ status: 'InProgress', vehicle_status: STATES.ON_TRIP, driver_status: STATES.ON_TRIP })]
        );

        logger.info('Trip started (atomic dispatch)', {
            tripId, vehicleId: trip.vehicle_id, driverId: trip.driver_id
        });

        return updatedTrip.rows[0];
    });
}

/**
 * Complete a trip — restore vehicle and driver to Available.
 */
async function complete(tripId, data, userId) {
    return withTransaction(async (client) => {
        const tripResult = await client.query(
            'SELECT * FROM trips WHERE id = $1 FOR UPDATE',
            [tripId]
        );
        if (tripResult.rows.length === 0) {
            throw new NotFoundError('Trip', tripId);
        }
        const trip = tripResult.rows[0];

        if (trip.status !== 'InProgress') {
            throw new ConflictError(`Trip is in '${trip.status}' state. Can only complete 'InProgress' trips.`);
        }

        // Restore vehicle to Available
        await client.query(
            'UPDATE vehicles SET status = $1, odometer_km = odometer_km + COALESCE($2, 0), updated_at = NOW() WHERE id = $3',
            [STATES.AVAILABLE, data.distance_km || trip.distance_km, trip.vehicle_id]
        );

        // Restore driver to Available
        await client.query(
            'UPDATE drivers SET status = $1, updated_at = NOW() WHERE id = $2',
            [STATES.AVAILABLE, trip.driver_id]
        );

        // Update trip
        const updatedTrip = await client.query(
            `UPDATE trips SET status = 'Completed', completed_at = NOW(),
       distance_km = COALESCE($1, distance_km), notes = COALESCE($2, notes), updated_at = NOW()
       WHERE id = $3 RETURNING *`,
            [data.distance_km || null, data.notes || null, tripId]
        );

        // Audit
        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values)
       VALUES ($1, 'trip', $2, 'COMPLETE', $3, $4)`,
            [userId, tripId,
                JSON.stringify({ status: 'InProgress' }),
                JSON.stringify({ status: 'Completed' })]
        );

        logger.info('Trip completed', { tripId, vehicleId: trip.vehicle_id, driverId: trip.driver_id });
        return updatedTrip.rows[0];
    });
}

/**
 * Cancel a trip — only Planned trips can be cancelled.
 */
async function cancel(tripId, userId) {
    return withTransaction(async (client) => {
        const tripResult = await client.query(
            'SELECT * FROM trips WHERE id = $1 FOR UPDATE',
            [tripId]
        );
        if (tripResult.rows.length === 0) {
            throw new NotFoundError('Trip', tripId);
        }
        const trip = tripResult.rows[0];

        if (trip.status === 'Completed' || trip.status === 'Cancelled') {
            throw new ConflictError(`Trip is already '${trip.status}'. Cannot cancel.`);
        }

        // If trip was InProgress, restore vehicle and driver
        if (trip.status === 'InProgress') {
            await client.query(
                'UPDATE vehicles SET status = $1, updated_at = NOW() WHERE id = $2',
                [STATES.AVAILABLE, trip.vehicle_id]
            );
            await client.query(
                'UPDATE drivers SET status = $1, updated_at = NOW() WHERE id = $2',
                [STATES.AVAILABLE, trip.driver_id]
            );
        }

        const updatedTrip = await client.query(
            `UPDATE trips SET status = 'Cancelled', updated_at = NOW() WHERE id = $1 RETURNING *`,
            [tripId]
        );

        await client.query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values)
       VALUES ($1, 'trip', $2, 'CANCEL', $3, $4)`,
            [userId, tripId,
                JSON.stringify({ status: trip.status }),
                JSON.stringify({ status: 'Cancelled' })]
        );

        logger.info('Trip cancelled', { tripId, previousStatus: trip.status });
        return updatedTrip.rows[0];
    });
}

/**
 * Get trip statistics.
 */
async function getStats() {
    const result = await query(`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'Planned') as planned,
      COUNT(*) FILTER (WHERE status = 'InProgress') as in_progress,
      COUNT(*) FILTER (WHERE status = 'Completed') as completed,
      COUNT(*) FILTER (WHERE status = 'Cancelled') as cancelled,
      COALESCE(SUM(distance_km) FILTER (WHERE status = 'Completed'), 0) as total_distance_km
    FROM trips
  `);
    return result.rows[0];
}

module.exports = { getAll, getById, create, start, complete, cancel, getStats };
