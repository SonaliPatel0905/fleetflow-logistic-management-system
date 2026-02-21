// FleetFlow — Trip Routes
const express = require('express');
const Joi = require('joi');
const tripService = require('../services/trip.service');
const { validate } = require('../middleware/validate');
const { requireRole } = require('../middleware/rbac');

const router = express.Router();

// Validation schemas
const createSchema = Joi.object({
    vehicle_id: Joi.string().uuid().required(),
    driver_id: Joi.string().uuid().required(),
    origin: Joi.string().min(1).max(255).required(),
    destination: Joi.string().min(1).max(255).required(),
    distance_km: Joi.number().min(0).allow(null),
    scheduled_start: Joi.date().allow(null),
    notes: Joi.string().allow('', null)
});

const completeSchema = Joi.object({
    distance_km: Joi.number().min(0).allow(null),
    notes: Joi.string().allow('', null)
});

// GET /api/trips
router.get('/', async (req, res, next) => {
    try {
        const trips = await tripService.getAll(req.query);
        res.json({ success: true, data: trips, count: trips.length });
    } catch (error) { next(error); }
});

// GET /api/trips/stats
router.get('/stats', async (req, res, next) => {
    try {
        const stats = await tripService.getStats();
        res.json({ success: true, data: stats });
    } catch (error) { next(error); }
});

// GET /api/trips/:id
router.get('/:id', async (req, res, next) => {
    try {
        const trip = await tripService.getById(req.params.id);
        res.json({ success: true, data: trip });
    } catch (error) { next(error); }
});

// POST /api/trips — Create (Plan) a trip
router.post('/', requireRole('fleet_manager', 'dispatcher'), validate(createSchema), async (req, res, next) => {
    try {
        const trip = await tripService.create(req.body, req.user.id);
        res.status(201).json({ success: true, data: trip });
    } catch (error) { next(error); }
});

// POST /api/trips/:id/start — Atomic dispatch
router.post('/:id/start', requireRole('fleet_manager', 'dispatcher'), async (req, res, next) => {
    try {
        const trip = await tripService.start(req.params.id, req.user.id);
        res.json({ success: true, data: trip });
    } catch (error) { next(error); }
});

// POST /api/trips/:id/complete
router.post('/:id/complete', requireRole('fleet_manager', 'dispatcher'), validate(completeSchema), async (req, res, next) => {
    try {
        const trip = await tripService.complete(req.params.id, req.body, req.user.id);
        res.json({ success: true, data: trip });
    } catch (error) { next(error); }
});

// POST /api/trips/:id/cancel
router.post('/:id/cancel', requireRole('fleet_manager', 'dispatcher'), async (req, res, next) => {
    try {
        const trip = await tripService.cancel(req.params.id, req.user.id);
        res.json({ success: true, data: trip });
    } catch (error) { next(error); }
});

module.exports = router;
