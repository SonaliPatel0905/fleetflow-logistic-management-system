// FleetFlow — PostgreSQL Connection Pool
const { Pool } = require('pg');
const logger = require('../utils/logger');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'fleetflow',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
    logger.error('Unexpected pool error', { error: err.message });
});

pool.on('connect', () => {
    logger.debug('New database connection established');
});

/**
 * Execute a query with parameterized values.
 */
async function query(text, params) {
    const start = Date.now();
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    logger.debug('Query executed', { text: text.substring(0, 80), duration, rows: result.rowCount });
    return result;
}

/**
 * Get a client from the pool for transactional operations.
 */
async function getClient() {
    const client = await pool.connect();
    return client;
}

/**
 * Execute a function within a database transaction.
 * Automatically commits on success, rolls back on failure.
 */
async function withTransaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Health check — verify database connectivity.
 */
async function healthCheck() {
    try {
        const result = await pool.query('SELECT NOW()');
        return { status: 'healthy', timestamp: result.rows[0].now };
    } catch (error) {
        return { status: 'unhealthy', error: error.message };
    }
}

module.exports = { pool, query, getClient, withTransaction, healthCheck };
