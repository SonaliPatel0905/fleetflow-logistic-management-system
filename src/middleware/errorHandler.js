// FleetFlow — Centralized Error Handler
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

/**
 * Global error handling middleware.
 * Maps domain errors to HTTP responses.
 * Never leaks internal details in production.
 */
function errorHandler(err, req, res, next) {
    // Log the error
    const logMeta = {
        method: req.method,
        path: req.path,
        userId: req.user?.id,
        statusCode: err.statusCode || 500
    };

    if (err instanceof AppError) {
        logger.warn(`Operational error: ${err.message}`, logMeta);
    } else {
        logger.error(`Unexpected error: ${err.message}`, { ...logMeta, stack: err.stack });
    }

    // Determine response
    const statusCode = err.statusCode || 500;
    const response = {
        success: false,
        error: {
            code: err.code || 'INTERNAL_ERROR',
            message: err.isOperational ? err.message : 'An unexpected error occurred'
        }
    };

    // Include validation details if present
    if (err.details) {
        response.error.details = err.details;
    }

    // Include stack trace in development only
    if (process.env.NODE_ENV === 'development' && !err.isOperational) {
        response.error.stack = err.stack;
    }

    res.status(statusCode).json(response);
}

module.exports = { errorHandler };
