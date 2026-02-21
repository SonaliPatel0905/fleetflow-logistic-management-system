// FleetFlow — Auth Routes
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const { query } = require('../db/pool');
const { validate } = require('../middleware/validate');
const { ValidationError, UnauthorizedError } = require('../utils/errors');
const logger = require('../utils/logger');

const { requireRole } = require('../middleware/rbac');

const router = express.Router();

// Validation schemas
const registerSchema = Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().min(6).max(128).required(),
    full_name: Joi.string().min(2).max(255).required(),
    role: Joi.string().valid('fleet_manager', 'dispatcher', 'safety_officer', 'financial_analyst').default('dispatcher')
});

const loginSchema = Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
});

/**
 * POST /api/auth/register
 * 🔒 SECURITY: Only fleet_managers can create new users.
 * The authenticate middleware runs globally, but auth routes bypass it.
 * So we manually verify the JWT here for this specific route.
 */
router.post('/register', async (req, res, next) => {
    // Manual auth check since global auth skips /api/auth/* paths
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ success: false, error: { message: 'Authentication required to register users' } });
    }
    try {
        const jwt2 = require('jsonwebtoken');
        const decoded = jwt2.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
        if (decoded.role !== 'fleet_manager') {
            return res.status(403).json({ success: false, error: { message: 'Only Fleet Managers can register new users' } });
        }
        req.user = decoded;
        next();
    } catch (e) {
        return res.status(401).json({ success: false, error: { message: 'Invalid or expired token' } });
    }
}, validate(registerSchema), async (req, res, next) => {
    try {
        const { email, password, full_name, role } = req.body;

        // Check for existing user
        const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
        if (existing.rows.length > 0) {
            throw new ValidationError('Email is already registered');
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS || '12'));

        const result = await query(
            'INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id, email, full_name, role, created_at',
            [email, passwordHash, full_name, role]
        );

        const user = result.rows[0];

        // Generate JWT
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
        );

        logger.info('User registered', { userId: user.id, email: user.email, role: user.role });

        res.status(201).json({
            success: true,
            data: { user, token }
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/auth/login
 */
router.post('/login', validate(loginSchema), async (req, res, next) => {
    try {
        const { email, password } = req.body;

        const result = await query(
            'SELECT id, email, password_hash, full_name, role, is_active FROM users WHERE email = $1',
            [email]
        );

        if (result.rows.length === 0) {
            throw new UnauthorizedError('Invalid email or password');
        }

        const user = result.rows[0];

        if (!user.is_active) {
            throw new UnauthorizedError('Account is deactivated');
        }

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            throw new UnauthorizedError('Invalid email or password');
        }

        // Generate JWT
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
        );

        logger.info('User logged in', { userId: user.id, email: user.email });

        res.json({
            success: true,
            data: {
                user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role },
                token
            }
        });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/auth/me — get current user profile
 */
router.get('/me', async (req, res, next) => {
    try {
        const result = await query(
            'SELECT id, email, full_name, role, created_at FROM users WHERE id = $1',
            [req.user.id]
        );
        res.json({ success: true, data: result.rows[0] });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
