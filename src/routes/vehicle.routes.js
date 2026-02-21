// FleetFlow — Vehicle Routes
const express = require('express');
const Joi = require('joi');
const vehicleService = require('../services/vehicle.service');
const { validate } = require('../middleware/validate');
const { requireRole } = require('../middleware/rbac');

const router = express.Router();

// Validation schemas
const createSchema = Joi.object({
    plate_number: Joi.string().min(3).max(20).required(),
    make: Joi.string().min(1).max(100).required(),
    model: Joi.string().min(1).max(100).required(),
    year: Joi.number().integer().min(1990).max(2030).required(),
    capacity: Joi.number().integer().min(1).required(),
    fuel_type: Joi.string().valid('Petrol', 'Diesel', 'Electric', 'Hybrid', 'CNG').required(),
    odometer_km: Joi.number().min(0).default(0),
    insurance_expiry: Joi.date().allow(null),
    notes: Joi.string().allow('', null)
});

const updateSchema = Joi.object({
    make: Joi.string().min(1).max(100),
    model: Joi.string().min(1).max(100),
    year: Joi.number().integer().min(1990).max(2030),
    capacity: Joi.number().integer().min(1),
    fuel_type: Joi.string().valid('Petrol', 'Diesel', 'Electric', 'Hybrid', 'CNG'),
    odometer_km: Joi.number().min(0),
    insurance_expiry: Joi.date().allow(null),
    notes: Joi.string().allow('', null)
});

const statusSchema = Joi.object({
    action: Joi.string().valid('dispatch', 'maintenance_start', 'suspend', 'trip_complete', 'breakdown', 'maintenance_complete', 'reinstate').required()
});

// GET /api/vehicles
router.get('/', async (req, res, next) => {
    try {
        const vehicles = await vehicleService.getAll(req.query);
        res.json({ success: true, data: vehicles, count: vehicles.length });
    } catch (error) { next(error); }
});

// GET /api/vehicles/available
router.get('/available', async (req, res, next) => {
    try {
        const vehicles = await vehicleService.getAvailable();
        res.json({ success: true, data: vehicles, count: vehicles.length });
    } catch (error) { next(error); }
});

// GET /api/vehicles/stats
router.get('/stats', async (req, res, next) => {
    try {
        const stats = await vehicleService.getStats();
        res.json({ success: true, data: stats });
    } catch (error) { next(error); }
});

// GET /api/vehicles/:id
router.get('/:id', async (req, res, next) => {
    try {
        const vehicle = await vehicleService.getById(req.params.id);
        res.json({ success: true, data: vehicle });
    } catch (error) { next(error); }
});

// POST /api/vehicles
router.post('/', requireRole('fleet_manager'), validate(createSchema), async (req, res, next) => {
    try {
        const vehicle = await vehicleService.create(req.body, req.user.id);
        res.status(201).json({ success: true, data: vehicle });
    } catch (error) { next(error); }
});

// PUT /api/vehicles/:id
router.put('/:id', requireRole('fleet_manager'), validate(updateSchema), async (req, res, next) => {
    try {
        const vehicle = await vehicleService.update(req.params.id, req.body, req.user.id);
        res.json({ success: true, data: vehicle });
    } catch (error) { next(error); }
});

// PATCH /api/vehicles/:id/status
router.patch('/:id/status', requireRole('fleet_manager', 'dispatcher'), validate(statusSchema), async (req, res, next) => {
    try {
        const vehicle = await vehicleService.changeStatus(req.params.id, req.body.action, req.user.id);
        res.json({ success: true, data: vehicle });
    } catch (error) { next(error); }
});

// DELETE /api/vehicles/:id
router.delete('/:id', requireRole('fleet_manager'), async (req, res, next) => {
    try {
        await vehicleService.remove(req.params.id, req.user.id);
        res.json({ success: true, message: 'Vehicle deleted' });
    } catch (error) { next(error); }
});

module.exports = router;
