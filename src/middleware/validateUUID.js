// FleetFlow — UUID Validation Middleware
const { ValidationError } = require('../utils/errors');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Middleware that validates :id route params are valid UUIDs.
 * Prevents malformed IDs from reaching the database layer.
 */
function validateUUID(req, res, next) {
    if (req.params.id && !UUID_REGEX.test(req.params.id)) {
        throw new ValidationError('Invalid ID format — expected UUID');
    }
    next();
}

module.exports = { validateUUID };
