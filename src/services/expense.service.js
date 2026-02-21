// FleetFlow — Expense Service
// Cost tracking with category management and vehicle linkage
const { query } = require('../db/pool');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Get all expenses with optional filters.
 */
async function getAll(filters = {}) {
    let sql = `
    SELECT e.*, v.plate_number as vehicle_plate, v.make as vehicle_make, v.model as vehicle_model
    FROM expenses e
    JOIN vehicles v ON e.vehicle_id = v.id
    WHERE 1=1
  `;
    const params = [];
    let idx = 1;

    if (filters.vehicle_id) {
        sql += ` AND e.vehicle_id = $${idx++}`;
        params.push(filters.vehicle_id);
    }
    if (filters.category) {
        sql += ` AND e.category = $${idx++}`;
        params.push(filters.category);
    }
    if (filters.from_date) {
        sql += ` AND e.expense_date >= $${idx++}`;
        params.push(filters.from_date);
    }
    if (filters.to_date) {
        sql += ` AND e.expense_date <= $${idx++}`;
        params.push(filters.to_date);
    }

    sql += ' ORDER BY e.expense_date DESC, e.created_at DESC';
    const result = await query(sql, params);
    return result.rows;
}

/**
 * Get a single expense by ID.
 */
async function getById(id) {
    const result = await query(`
    SELECT e.*, v.plate_number as vehicle_plate
    FROM expenses e
    JOIN vehicles v ON e.vehicle_id = v.id
    WHERE e.id = $1
  `, [id]);

    if (result.rows.length === 0) {
        throw new NotFoundError('Expense', id);
    }
    return result.rows[0];
}

/**
 * Create a new expense.
 */
async function create(data, userId) {
    // Verify vehicle exists
    const vehicleCheck = await query('SELECT id FROM vehicles WHERE id = $1', [data.vehicle_id]);
    if (vehicleCheck.rows.length === 0) {
        throw new NotFoundError('Vehicle', data.vehicle_id);
    }

    // Verify trip exists if provided
    if (data.trip_id) {
        const tripCheck = await query('SELECT id FROM trips WHERE id = $1', [data.trip_id]);
        if (tripCheck.rows.length === 0) {
            throw new NotFoundError('Trip', data.trip_id);
        }
    }

    const result = await query(
        `INSERT INTO expenses (vehicle_id, trip_id, category, amount, description, expense_date)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
        [data.vehicle_id, data.trip_id || null, data.category, data.amount,
        data.description || null, data.expense_date || new Date().toISOString().split('T')[0]]
    );

    // Audit
    await query(
        `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, new_values)
     VALUES ($1, $2, $3, $4, $5)`,
        [userId, 'expense', result.rows[0].id, 'CREATE', JSON.stringify(result.rows[0])]
    );

    logger.info('Expense created', { expenseId: result.rows[0].id, category: data.category, amount: data.amount });
    return result.rows[0];
}

/**
 * Get expense summary by category.
 */
async function getSummary(filters = {}) {
    let sql = `
    SELECT
      category,
      COUNT(*) as count,
      SUM(amount) as total_amount,
      AVG(amount) as avg_amount
    FROM expenses
    WHERE 1=1
  `;
    const params = [];
    let idx = 1;

    if (filters.vehicle_id) {
        sql += ` AND vehicle_id = $${idx++}`;
        params.push(filters.vehicle_id);
    }

    sql += ' GROUP BY category ORDER BY total_amount DESC';
    const result = await query(sql, params);
    return result.rows;
}

/**
 * Get total expenses.
 */
async function getStats() {
    const result = await query(`
    SELECT
      COUNT(*) as total_records,
      COALESCE(SUM(amount), 0) as total_amount,
      COALESCE(AVG(amount), 0) as avg_amount,
      COUNT(DISTINCT vehicle_id) as vehicles_with_expenses
    FROM expenses
  `);
    return result.rows[0];
}

module.exports = { getAll, getById, create, getSummary, getStats };
