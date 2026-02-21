// FleetFlow — Audit Service
// Structured audit trail for all entity mutations
const { query } = require('../db/pool');
const logger = require('../utils/logger');

/**
 * Get audit logs with filters.
 */
async function getLogs(filters = {}) {
    let sql = `
    SELECT al.*, u.email as user_email, u.full_name as user_name
    FROM audit_logs al
    LEFT JOIN users u ON al.user_id = u.id
    WHERE 1=1
  `;
    const params = [];
    let idx = 1;

    if (filters.entity_type) {
        sql += ` AND al.entity_type = $${idx++}`;
        params.push(filters.entity_type);
    }
    if (filters.entity_id) {
        sql += ` AND al.entity_id = $${idx++}`;
        params.push(filters.entity_id);
    }
    if (filters.user_id) {
        sql += ` AND al.user_id = $${idx++}`;
        params.push(filters.user_id);
    }
    if (filters.action) {
        sql += ` AND al.action = $${idx++}`;
        params.push(filters.action);
    }

    sql += ' ORDER BY al.created_at DESC LIMIT 100';
    const result = await query(sql, params);
    return result.rows;
}

/**
 * Create an audit entry.
 */
async function log(userId, entityType, entityId, action, oldValues, newValues, ipAddress) {
    try {
        await query(
            `INSERT INTO audit_logs (user_id, entity_type, entity_id, action, old_values, new_values, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [userId, entityType, entityId, action,
                oldValues ? JSON.stringify(oldValues) : null,
                newValues ? JSON.stringify(newValues) : null,
                ipAddress || null]
        );
    } catch (err) {
        logger.error('Audit log write failed', { error: err.message, entityType, entityId, action });
    }
}

module.exports = { getLogs, log };
