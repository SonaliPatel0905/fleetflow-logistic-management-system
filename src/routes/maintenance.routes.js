// FleetFlow — Maintenance Routes
const express = require('express');
const Joi = require('joi');
const maintenanceService = require('../services/maintenance.service');
const { validate } = require('../middleware/validate');
const { requireRole } = require('../middleware/rbac');

const router = express.Router();

const createSchema = Joi.object({
    vehicle_id: Joi.string().uuid().required(),
    type: Joi.string().valid('Preventive', 'Corrective', 'Inspection', 'Emergency', 'Repair').required(),
    description: Joi.string().min(1).required(),
    cost: Joi.number().min(0).default(0),
    performed_by: Joi.string().allow('', null),
    notes: Joi.string().allow('', null)
});

const completeSchema = Joi.object({
    cost: Joi.number().min(0).allow(null),
    notes: Joi.string().allow('', null)
});

// GET /api/maintenance
router.get('/', async (req, res, next) => {
    try {
        const records = await maintenanceService.getAll(req.query);
        res.json({ success: true, data: records, count: records.length });
    } catch (error) { next(error); }
});

// GET /api/maintenance/stats
router.get('/stats', async (req, res, next) => {
    try {
        const stats = await maintenanceService.getStats();
        res.json({ success: true, data: stats });
    } catch (error) { next(error); }
});

// GET /api/maintenance/:id
router.get('/:id', async (req, res, next) => {
    try {
        const record = await maintenanceService.getById(req.params.id);
        res.json({ success: true, data: record });
    } catch (error) { next(error); }
});

// POST /api/maintenance — Schedule maintenance
router.post('/', requireRole('fleet_manager', 'safety_officer'), validate(createSchema), async (req, res, next) => {
    try {
        const record = await maintenanceService.create(req.body, req.user.id);
        res.status(201).json({ success: true, data: record });
    } catch (error) { next(error); }
});

// POST /api/maintenance/:id/complete
router.post('/:id/complete', requireRole('fleet_manager', 'safety_officer'), validate(completeSchema), async (req, res, next) => {
    try {
        const record = await maintenanceService.complete(req.params.id, req.body, req.user.id);
        res.json({ success: true, data: record });
    } catch (error) { next(error); }
});

module.exports = router;
