// FleetFlow — Analytics Service
// Fleet utilization, cost-per-km, maintenance frequency, asset ROI
const { query } = require('../db/pool');
const logger = require('../utils/logger');

/**
 * Get complete dashboard analytics.
 */
async function getDashboard() {
    const [utilization, costPerKm, maintenanceFreq, roi, overview] = await Promise.all([
        getUtilization(),
        getCostPerKm(),
        getMaintenanceFrequency(),
        getAssetROI(),
        getFleetOverview()
    ]);

    return { utilization, costPerKm, maintenanceFreq, roi, overview };
}

/**
 * Fleet utilization = OnTrip vehicles / total active vehicles.
 */
async function getUtilization() {
    const result = await query(`
    SELECT
      COUNT(*) as total_vehicles,
      COUNT(*) FILTER (WHERE status = 'OnTrip') as on_trip,
      COUNT(*) FILTER (WHERE status = 'Available') as available,
      COUNT(*) FILTER (WHERE status = 'InShop') as in_maintenance,
      COUNT(*) FILTER (WHERE status = 'Suspended') as suspended,
      CASE
        WHEN COUNT(*) > 0
        THEN ROUND(COUNT(*) FILTER (WHERE status = 'OnTrip')::numeric / COUNT(*)::numeric * 100, 2)
        ELSE 0
      END as utilization_pct
    FROM vehicles
  `);
    return result.rows[0];
}

/**
 * Cost per kilometer = total expenses / total distance completed.
 */
async function getCostPerKm() {
    const result = await query(`
    SELECT
      COALESCE(SUM(e.amount), 0) as total_expenses,
      COALESCE(SUM(t.distance_km) FILTER (WHERE t.status = 'Completed'), 0) as total_distance_km,
      CASE
        WHEN COALESCE(SUM(t.distance_km) FILTER (WHERE t.status = 'Completed'), 0) > 0
        THEN ROUND(COALESCE(SUM(e.amount), 0) / SUM(t.distance_km) FILTER (WHERE t.status = 'Completed'), 2)
        ELSE 0
      END as cost_per_km
    FROM expenses e
    FULL OUTER JOIN trips t ON true
  `);

    // Also get by category
    const byCategory = await query(`
    SELECT
      category,
      SUM(amount) as total,
      COUNT(*) as count
    FROM expenses
    GROUP BY category
    ORDER BY total DESC
  `);

    return {
        ...result.rows[0],
        by_category: byCategory.rows
    };
}

/**
 * Maintenance frequency per vehicle.
 */
async function getMaintenanceFrequency() {
    const result = await query(`
    SELECT
      v.id as vehicle_id,
      v.plate_number,
      v.make || ' ' || v.model as vehicle_name,
      COUNT(m.id) as maintenance_count,
      COALESCE(SUM(m.cost), 0) as total_maintenance_cost,
      MAX(m.completed_at) as last_maintenance
    FROM vehicles v
    LEFT JOIN maintenance_records m ON v.id = m.vehicle_id
    GROUP BY v.id, v.plate_number, v.make, v.model
    ORDER BY maintenance_count DESC
    LIMIT 20
  `);

    // Overall stats
    const overall = await query(`
    SELECT
      COUNT(*) as total_records,
      COUNT(*) FILTER (WHERE status = 'Completed') as completed,
      AVG(cost) FILTER (WHERE status = 'Completed') as avg_cost,
      COUNT(DISTINCT vehicle_id) as vehicles_serviced
    FROM maintenance_records
  `);

    return {
        by_vehicle: result.rows,
        overall: overall.rows[0]
    };
}

/**
 * Asset ROI = (revenue equivalent from completed trips) / (total vehicle costs).
 * Approximated using distance * avg rate vs. expenses + maintenance.
 */
async function getAssetROI() {
    const result = await query(`
    SELECT
      v.id as vehicle_id,
      v.plate_number,
      v.make || ' ' || v.model as vehicle_name,
      COALESCE(SUM(t.distance_km) FILTER (WHERE t.status = 'Completed'), 0) as total_km,
      COUNT(t.id) FILTER (WHERE t.status = 'Completed') as completed_trips,
      COALESCE((SELECT SUM(amount) FROM expenses WHERE vehicle_id = v.id), 0) as total_expenses,
      COALESCE((SELECT SUM(cost) FROM maintenance_records WHERE vehicle_id = v.id), 0) as total_maintenance
    FROM vehicles v
    LEFT JOIN trips t ON v.id = t.vehicle_id
    GROUP BY v.id, v.plate_number, v.make, v.model
    ORDER BY total_km DESC
  `);

    return result.rows.map(row => ({
        ...row,
        total_cost: parseFloat(row.total_expenses) + parseFloat(row.total_maintenance),
        efficiency_score: row.total_km > 0
            ? Math.round((parseFloat(row.total_km) / (parseFloat(row.total_expenses) + parseFloat(row.total_maintenance) + 1)) * 100) / 100
            : 0
    }));
}

/**
 * Fleet overview stats.
 */
async function getFleetOverview() {
    const [vehicles, drivers, trips, expenses] = await Promise.all([
        query(`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status = 'Available') as available FROM vehicles`),
        query(`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status = 'Available') as available FROM drivers`),
        query(`
      SELECT COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'InProgress') as active,
        COUNT(*) FILTER (WHERE status = 'Completed') as completed
      FROM trips
    `),
        query(`SELECT COALESCE(SUM(amount), 0) as total FROM expenses`)
    ]);

    return {
        vehicles: vehicles.rows[0],
        drivers: drivers.rows[0],
        trips: trips.rows[0],
        expenses: expenses.rows[0]
    };
}

module.exports = { getDashboard, getUtilization, getCostPerKm, getMaintenanceFrequency, getAssetROI, getFleetOverview };
