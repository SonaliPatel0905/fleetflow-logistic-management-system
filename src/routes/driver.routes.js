// FleetFlow — Driver Routes
const express = require('express');
const Joi = require('joi');
const driverService = require('../services/driver.service');
const { validate } = require('../middleware/validate');
const { requireRole } = require('../middleware/rbac');

const router = express.Router();

// Validation schemas
const createSchema = Joi.object({
    first_name: Joi.string().min(1).max(100).required(),
    last_name: Joi.string().min(1).max(100).required(),
    license_number: Joi.string().min(3).max(50).required(),
    license_expiry: Joi.date().required(),
    phone: Joi.string().allow('', null),
    email: Joi.string().email().allow('', null),
    safety_score: Joi.number().integer().min(0).max(100).default(100),
    notes: Joi.string().allow('', null)
});

const updateSchema = Joi.object({
    first_name: Joi.string().min(1).max(100),
    last_name: Joi.string().min(1).max(100),
    license_number: Joi.string().min(3).max(50),
    license_expiry: Joi.date(),
    phone: Joi.string().allow('', null),
    email: Joi.string().email().allow('', null),
    safety_score: Joi.number().integer().min(0).max(100),
    notes: Joi.string().allow('', null)
});

const statusSchema = Joi.object({
    action: Joi.string().valid('dispatch', 'maintenance_start', 'suspend', 'trip_complete', 'breakdown', 'maintenance_complete', 'reinstate').required()
});

// GET /api/drivers
router.get('/', async (req, res, next) => {
    try {
        const drivers = await driverService.getAll(req.query);
        res.json({ success: true, data: drivers, count: drivers.length });
    } catch (error) { next(error); }
});

// GET /api/drivers/available
router.get('/available', async (req, res, next) => {
    try {
        const drivers = await driverService.getAvailable();
        res.json({ success: true, data: drivers, count: drivers.length });
    } catch (error) { next(error); }
});

// GET /api/drivers/stats
router.get('/stats', async (req, res, next) => {
    try {
        const stats = await driverService.getStats();
        res.json({ success: true, data: stats });
    } catch (error) { next(error); }
});

// GET /api/drivers/:id
router.get('/:id', async (req, res, next) => {
    try {
        const driver = await driverService.getById(req.params.id);
        res.json({ success: true, data: driver });
    } catch (error) { next(error); }
});

// POST /api/drivers
router.post('/', requireRole('fleet_manager'), validate(createSchema), async (req, res, next) => {
    try {
        const driver = await driverService.create(req.body, req.user.id);
        res.status(201).json({ success: true, data: driver });
    } catch (error) { next(error); }
});

// PUT /api/drivers/:id
router.put('/:id', requireRole('fleet_manager'), validate(updateSchema), async (req, res, next) => {
    try {
        const driver = await driverService.update(req.params.id, req.body, req.user.id);
        res.json({ success: true, data: driver });
    } catch (error) { next(error); }
});

// PATCH /api/drivers/:id/status
router.patch('/:id/status', requireRole('fleet_manager', 'dispatcher', 'safety_officer'), validate(statusSchema), async (req, res, next) => {
    try {
        const driver = await driverService.changeStatus(req.params.id, req.body.action, req.user.id);
        res.json({ success: true, data: driver });
    } catch (error) { next(error); }
});

// DELETE /api/drivers/:id
router.delete('/:id', requireRole('fleet_manager'), async (req, res, next) => {
    try {
        await driverService.remove(req.params.id, req.user.id);
        res.json({ success: true, message: 'Driver deleted' });
    } catch (error) { next(error); }
});

module.exports = router;
