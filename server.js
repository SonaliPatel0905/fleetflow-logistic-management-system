// FleetFlow — Express Server Entry Point
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const logger = require('./src/utils/logger');
const { authenticate } = require('./src/middleware/auth');
const { errorHandler } = require('./src/middleware/errorHandler');
const { healthCheck } = require('./src/db/pool');
const { migrate } = require('./src/db/migrate');

const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Security Middleware ─────────────────────────────────────
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
            scriptSrcAttr: ["'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "blob:"],
            connectSrc: ["'self'"]
        }
    },
    crossOriginEmbedderPolicy: false
}));
app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true
}));

// ─── Rate Limiting ───────────────────────────────────────────
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,  // 15 minutes
    max: 10,                    // 10 attempts per window
    message: { success: false, error: { message: 'Too many login attempts. Try again in 15 minutes.' } },
    standardHeaders: true,
    legacyHeaders: false
});
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false
});
app.use('/api/auth', authLimiter);
app.use('/api/', apiLimiter);

// ─── Body Parsing ────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Request Logging ─────────────────────────────────────────
app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
        const start = Date.now();
        res.on('finish', () => {
            logger.info(`${req.method} ${req.path}`, {
                status: res.statusCode,
                duration: `${Date.now() - start}ms`,
                userId: req.user?.id
            });
        });
    }
    next();
});

// ─── Static Files (Thin Frontend) ───────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ─── Authentication Middleware ───────────────────────────────
app.use(authenticate);

// ─── UUID Param Validation ───────────────────────────────────
const { validateUUID } = require('./src/middleware/validateUUID');
app.param('id', (req, res, next, id) => {
    validateUUID(req, res, next);
});

// ─── Health Check ────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
    const dbHealth = await healthCheck();
    res.json({
        success: true,
        data: {
            status: 'running',
            service: 'FleetFlow',
            version: '1.0.0',
            uptime: process.uptime(),
            database: dbHealth,
            timestamp: new Date().toISOString()
        }
    });
});

// ─── API Routes ──────────────────────────────────────────────
app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/vehicles', require('./src/routes/vehicle.routes'));
app.use('/api/drivers', require('./src/routes/driver.routes'));
app.use('/api/trips', require('./src/routes/trip.routes'));
app.use('/api/maintenance', require('./src/routes/maintenance.routes'));
app.use('/api/expenses', require('./src/routes/expense.routes'));
app.use('/api/analytics', require('./src/routes/analytics.routes'));

// ─── SPA Fallback ────────────────────────────────────────────
app.get('*', (req, res) => {
    if (!req.path.startsWith('/api/')) {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    }
});

// ─── Error Handler ───────────────────────────────────────────
app.use(errorHandler);

// ─── Server Startup ──────────────────────────────────────────
async function start() {
    try {
        // Run migrations on startup
        await migrate();
        logger.info('Database migrations applied');

        app.listen(PORT, () => {
            logger.info(`FleetFlow server running on http://localhost:${PORT}`, {
                port: PORT,
                env: process.env.NODE_ENV || 'development'
            });
        });
    } catch (error) {
        logger.error('Failed to start server', { error: error.message });
        process.exit(1);
    }
}

start();

module.exports = app;
