// FleetFlow — Custom Error Classes
// Deterministic error hierarchy for fail-fast validation

class AppError extends Error {
    constructor(message, statusCode, code) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

class ValidationError extends AppError {
    constructor(message, details = null) {
        super(message, 400, 'VALIDATION_ERROR');
        this.details = details;
    }
}

class NotFoundError extends AppError {
    constructor(entity, id) {
        super(`${entity} with id '${id}' not found`, 404, 'NOT_FOUND');
        this.entity = entity;
        this.entityId = id;
    }
}

class ConflictError extends AppError {
    constructor(message) {
        super(message, 409, 'CONFLICT');
    }
}

class ForbiddenError extends AppError {
    constructor(message = 'Insufficient permissions') {
        super(message, 403, 'FORBIDDEN');
    }
}

class UnauthorizedError extends AppError {
    constructor(message = 'Authentication required') {
        super(message, 401, 'UNAUTHORIZED');
    }
}

class ConcurrencyError extends AppError {
    constructor(message = 'Resource was modified by another operation') {
        super(message, 409, 'CONCURRENCY_CONFLICT');
    }
}

module.exports = {
    AppError,
    ValidationError,
    NotFoundError,
    ConflictError,
    ForbiddenError,
    UnauthorizedError,
    ConcurrencyError
};
