// FleetFlow — Expense Routes
const express = require('express');
const Joi = require('joi');
const expenseService = require('../services/expense.service');
const { validate } = require('../middleware/validate');
const { requireRole } = require('../middleware/rbac');

const router = express.Router();

const createSchema = Joi.object({
    vehicle_id: Joi.string().uuid().required(),
    trip_id: Joi.string().uuid().allow(null),
    category: Joi.string().valid('Fuel', 'Toll', 'Repair', 'Insurance', 'Parking', 'Other').required(),
    amount: Joi.number().positive().required(),
    description: Joi.string().allow('', null),
    expense_date: Joi.date().default(() => new Date().toISOString().split('T')[0])
});

// GET /api/expenses
router.get('/', async (req, res, next) => {
    try {
        const expenses = await expenseService.getAll(req.query);
        res.json({ success: true, data: expenses, count: expenses.length });
    } catch (error) { next(error); }
});

// GET /api/expenses/summary
router.get('/summary', async (req, res, next) => {
    try {
        const summary = await expenseService.getSummary(req.query);
        res.json({ success: true, data: summary });
    } catch (error) { next(error); }
});

// GET /api/expenses/stats
router.get('/stats', async (req, res, next) => {
    try {
        const stats = await expenseService.getStats();
        res.json({ success: true, data: stats });
    } catch (error) { next(error); }
});

// GET /api/expenses/:id
router.get('/:id', async (req, res, next) => {
    try {
        const expense = await expenseService.getById(req.params.id);
        res.json({ success: true, data: expense });
    } catch (error) { next(error); }
});

// POST /api/expenses
router.post('/', requireRole('fleet_manager', 'dispatcher', 'financial_analyst'), validate(createSchema), async (req, res, next) => {
    try {
        const expense = await expenseService.create(req.body, req.user.id);
        res.status(201).json({ success: true, data: expense });
    } catch (error) { next(error); }
});

module.exports = router;
