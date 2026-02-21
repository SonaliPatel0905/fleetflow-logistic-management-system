// FleetFlow — Database Seed (PRD-aligned Target Users)
const bcrypt = require('bcryptjs');
const { pool, query } = require('./pool');
const { migrate } = require('./migrate');
const logger = require('../utils/logger');

async function seed() {
    logger.info('Seeding database...');

    // Run migrations first
    await migrate();

    // ─── Users (4 PRD Target Roles) ──────────────────────────
    const password = await bcrypt.hash('fleet123', 10);

    const users = [
        { email: 'manager@fleetflow.io', name: 'Rajesh Kumar', role: 'fleet_manager' },
        { email: 'dispatcher@fleetflow.io', name: 'Priya Sharma', role: 'dispatcher' },
        { email: 'safety@fleetflow.io', name: 'Anil Verma', role: 'safety_officer' },
        { email: 'finance@fleetflow.io', name: 'Meena Patel', role: 'financial_analyst' }
    ];

    for (const u of users) {
        await query(
            `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET role = $4, full_name = $3`,
            [u.email, password, u.name, u.role]
        );
    }

    // ─── Sample Vehicles (with maintenance history) ──────────
    const vehicles = [
        { plate: 'MH-12-AB-1234', make: 'Tata', model: 'Ace Gold', year: 2023, capacity: 750, fuel: 'Diesel', odo: 4500, lastMaintDate: '2025-12-01', lastMaintKm: 0, interval: 10000 },
        { plate: 'MH-12-CD-5678', make: 'Mahindra', model: 'Bolero Pickup', year: 2022, capacity: 1500, fuel: 'Diesel', odo: 12500, lastMaintDate: '2025-08-15', lastMaintKm: 10000, interval: 10000 },
        { plate: 'MH-14-EF-9012', make: 'Ashok Leyland', model: 'Dost+', year: 2024, capacity: 2500, fuel: 'Diesel', odo: 3200, lastMaintDate: '2025-11-20', lastMaintKm: 0, interval: 10000 },
        { plate: 'MH-04-GH-3456', make: 'Tata', model: 'Intra V30', year: 2023, capacity: 1200, fuel: 'Diesel', odo: 18900, lastMaintDate: '2025-06-10', lastMaintKm: 8000, interval: 10000 },
        { plate: 'MH-12-IJ-7890', make: 'Eicher', model: 'Pro 2049', year: 2021, capacity: 5000, fuel: 'Diesel', odo: 45000, lastMaintDate: '2025-10-05', lastMaintKm: 40000, interval: 10000 },
        { plate: 'KA-01-KL-2345', make: 'BYD', model: 'eT5', year: 2024, capacity: 3000, fuel: 'Electric', odo: 1200, lastMaintDate: null, lastMaintKm: 0, interval: 15000 }
    ];

    for (const v of vehicles) {
        await query(
            `INSERT INTO vehicles (plate_number, make, model, year, capacity, fuel_type, odometer_km, last_maintenance_date, last_maintenance_km, maintenance_interval_km)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (plate_number) DO UPDATE SET
       odometer_km = $7, last_maintenance_date = $8, last_maintenance_km = $9, maintenance_interval_km = $10`,
            [v.plate, v.make, v.model, v.year, v.capacity, v.fuel, v.odo, v.lastMaintDate, v.lastMaintKm, v.interval]
        );
    }

    // ─── Sample Drivers (with safety scores) ─────────────────
    const drivers = [
        { first: 'Suresh', last: 'Patil', license: 'MH-1220230045678', expiry: '2026-08-15', phone: '+91-9876543210', score: 95 },
        { first: 'Ramesh', last: 'Deshmukh', license: 'MH-1420220078901', expiry: '2025-12-01', phone: '+91-9876543211', score: 72 },
        { first: 'Kiran', last: 'Jadhav', license: 'MH-0420230056789', expiry: '2027-03-20', phone: '+91-9876543212', score: 88 },
        { first: 'Vijay', last: 'More', license: 'MH-1220210034567', expiry: '2025-06-30', phone: '+91-9876543213', score: 45 },
        { first: 'Amol', last: 'Shinde', license: 'KA-0120240089012', expiry: '2028-01-10', phone: '+91-9876543214', score: 100 }
    ];

    for (const d of drivers) {
        await query(
            `INSERT INTO drivers (first_name, last_name, license_number, license_expiry, phone, safety_score)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (license_number) DO UPDATE SET safety_score = $6`,
            [d.first, d.last, d.license, d.expiry, d.phone, d.score]
        );
    }

    logger.info('Database seeded successfully');
    await pool.end();
}

seed().catch(err => {
    logger.error('Seed failed', { error: err.message });
    process.exit(1);
});
