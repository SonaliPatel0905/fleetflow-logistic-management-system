// FleetFlow — Analytics Routes
const express = require('express');
const analyticsService = require('../services/analytics.service');

const router = express.Router();

// GET /api/analytics/dashboard — Complete dashboard data
router.get('/dashboard', async (req, res, next) => {
    try {
        const data = await analyticsService.getDashboard();
        res.json({ success: true, data });
    } catch (error) { next(error); }
});

// GET /api/analytics/utilization
router.get('/utilization', async (req, res, next) => {
    try {
        const data = await analyticsService.getUtilization();
        res.json({ success: true, data });
    } catch (error) { next(error); }
});

// GET /api/analytics/cost-per-km
router.get('/cost-per-km', async (req, res, next) => {
    try {
        const data = await analyticsService.getCostPerKm();
        res.json({ success: true, data });
    } catch (error) { next(error); }
});

// GET /api/analytics/maintenance-freq
router.get('/maintenance-freq', async (req, res, next) => {
    try {
        const data = await analyticsService.getMaintenanceFrequency();
        res.json({ success: true, data });
    } catch (error) { next(error); }
});

// GET /api/analytics/roi
router.get('/roi', async (req, res, next) => {
    try {
        const data = await analyticsService.getAssetROI();
        res.json({ success: true, data });
    } catch (error) { next(error); }
});

module.exports = router;
