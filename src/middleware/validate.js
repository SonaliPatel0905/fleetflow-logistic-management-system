// FleetFlow — Joi Schema Validation Middleware
const { ValidationError } = require('../utils/errors');

/**
 * Creates middleware that validates request body against a Joi schema.
 * Fails fast with structured error details.
 */
function validate(schema, property = 'body') {
    return (req, res, next) => {
        const data = req[property];
        const { error, value } = schema.validate(data, {
            abortEarly: false,
            stripUnknown: true,
            convert: true
        });

        if (error) {
            const details = error.details.map(d => ({
                field: d.path.join('.'),
                message: d.message,
                type: d.type
            }));
            throw new ValidationError('Request validation failed', details);
        }

        // Replace request data with validated/sanitized values
        req[property] = value;
        next();
    };
}

module.exports = { validate };
