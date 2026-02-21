// FleetFlow — JWT Authentication Middleware
const jwt = require('jsonwebtoken');
const { UnauthorizedError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Middleware that verifies JWT tokens and attaches user to request.
 * Public routes (auth endpoints) bypass this middleware.
 */
function authenticate(req, res, next) {
    // Skip auth for public routes
    const publicPaths = ['/api/auth/login', '/api/auth/register', '/api/health'];
    if (publicPaths.some(p => req.path.startsWith(p))) {
        return next();
    }

    // Also skip auth for static files
    if (!req.path.startsWith('/api/')) {
        return next();
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = {
            id: decoded.id,
            email: decoded.email,
            role: decoded.role
        };
        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            throw new UnauthorizedError('Token has expired');
        }
        throw new UnauthorizedError('Invalid token');
    }
}

module.exports = { authenticate };
