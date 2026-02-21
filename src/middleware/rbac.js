// FleetFlow — Role-Based Access Control Middleware
// Aligned with PRD Target Users:
//   fleet_manager    — Oversee vehicle health, asset lifecycle, scheduling, full CRUD
//   dispatcher       — Create trips, assign drivers, validate cargo loads
//   safety_officer   — Monitor driver compliance, license expirations, safety scores
//   financial_analyst — Audit fuel spend, maintenance ROI, operational costs (read-only + expenses)
const { ForbiddenError } = require('../utils/errors');

const ROLE_HIERARCHY = {
    fleet_manager: 4,
    dispatcher: 3,
    safety_officer: 2,
    financial_analyst: 1
};

const ROLE_LABELS = {
    fleet_manager: 'Fleet Manager',
    dispatcher: 'Dispatcher',
    safety_officer: 'Safety Officer',
    financial_analyst: 'Financial Analyst'
};

/**
 * Creates middleware that requires user to have one of the specified roles.
 */
function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            throw new ForbiddenError('Authentication required');
        }

        if (!allowedRoles.includes(req.user.role)) {
            throw new ForbiddenError(
                `Role '${ROLE_LABELS[req.user.role] || req.user.role}' is not authorized for this action. ` +
                `Required: [${allowedRoles.map(r => ROLE_LABELS[r] || r).join(', ')}]`
            );
        }

        next();
    };
}

/**
 * Minimum role level check.
 */
function requireMinRole(minRole) {
    return (req, res, next) => {
        if (!req.user) {
            throw new ForbiddenError('Authentication required');
        }

        const userLevel = ROLE_HIERARCHY[req.user.role] || 0;
        const requiredLevel = ROLE_HIERARCHY[minRole] || 0;

        if (userLevel < requiredLevel) {
            throw new ForbiddenError(
                `Insufficient role level. Required: ${ROLE_LABELS[minRole]}, Current: ${ROLE_LABELS[req.user.role]}`
            );
        }

        next();
    };
}

module.exports = { requireRole, requireMinRole, ROLE_HIERARCHY, ROLE_LABELS };
