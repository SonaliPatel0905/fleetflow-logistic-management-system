// FleetFlow — Dashboard (Role-Aware)
registerPage('dashboard', async function (container) {
  const focus = getRoleFocus();
  const user = getCurrentUser();
  const roleLabel = getRoleLabel();

  // Fetch base data
  let vehicleStats = { total: 0, available: 0, onTrip: 0, inShop: 0, suspended: 0 };
  let driverStats = { total: 0, available: 0, onTrip: 0, inShop: 0, suspended: 0 };
  let trips = [];

  try {
    if (canPerformAction('vehicles', 'view') || hasPageAccess('vehicles')) {
      const vRes = await api.get('/vehicles/stats');
      vehicleStats = vRes.data;
    }
  } catch (e) { console.warn('Vehicle stats:', e.message); }

  try {
    if (hasPageAccess('drivers')) {
      const dRes = await api.get('/drivers/stats');
      driverStats = dRes.data;
    }
  } catch (e) { console.warn('Driver stats:', e.message); }

  try {
    if (hasPageAccess('trips')) {
      const tRes = await api.get('/trips?limit=5');
      trips = tRes.data || [];
    }
  } catch (e) { console.warn('Trips:', e.message); }

  // ── Role-specific welcome banner ──────────────────────────
  let welcomeHtml = `
        <div class="welcome-banner" style="background:var(--accent-gradient);border-radius:var(--radius-md);padding:1.25rem 1.5rem;margin-bottom:1.5rem;display:flex;justify-content:space-between;align-items:center">
            <div>
                <h3 style="color:white;margin:0 0 0.25rem 0;font-size:1.1rem">Welcome back, ${user.full_name}</h3>
                <p style="color:rgba(255,255,255,0.8);margin:0;font-size:0.85rem">${roleLabel} • ${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>
            <div style="background:rgba(255,255,255,0.2);border-radius:var(--radius-sm);padding:0.5rem 1rem">
                <span style="color:white;font-size:0.8rem;font-weight:600">${focus.replace(/_/g, ' ').toUpperCase()}</span>
            </div>
        </div>`;

  // ── Build KPI cards based on role focus ───────────────────
  let kpiHtml = '<div class="kpi-grid">';

  if (focus === 'fleet_overview') {
    // Fleet Manager: full fleet overview
    kpiHtml += kpi('🚛', vehicleStats.total || 0, 'Total Vehicles', 'accent');
    kpiHtml += kpi('👤', driverStats.total || 0, 'Total Drivers', 'success');
    kpiHtml += kpi('📍', trips.filter(t => t.status === 'InProgress').length, 'Active Trips', 'warning');
    kpiHtml += kpi('🔧', vehicleStats.inShop || 0, 'In Maintenance', 'danger');
    kpiHtml += kpi('✅', vehicleStats.available || 0, 'Available Vehicles', 'success');
    kpiHtml += kpi('🚗', vehicleStats.onTrip || 0, 'On Trip', 'accent');
  } else if (focus === 'trip_operations') {
    // Dispatcher: trip focus
    kpiHtml += kpi('📍', trips.filter(t => t.status === 'InProgress').length, 'Active Trips', 'warning');
    kpiHtml += kpi('📋', trips.filter(t => t.status === 'Planned').length, 'Planned Trips', 'accent');
    kpiHtml += kpi('✅', trips.filter(t => t.status === 'Completed').length, 'Completed Today', 'success');
    kpiHtml += kpi('🚛', vehicleStats.available || 0, 'Available Vehicles', 'success');
    kpiHtml += kpi('👤', driverStats.available || 0, 'Available Drivers', 'accent');
    kpiHtml += kpi('❌', trips.filter(t => t.status === 'Cancelled').length, 'Cancelled', 'danger');
  } else if (focus === 'driver_safety') {
    // Safety Officer: driver compliance focus
    kpiHtml += kpi('👤', driverStats.total || 0, 'Total Drivers', 'accent');
    kpiHtml += kpi('✅', driverStats.available || 0, 'Available', 'success');
    kpiHtml += kpi('🚗', driverStats.onTrip || 0, 'On Trip', 'warning');
    kpiHtml += kpi('⚠️', driverStats.suspended || 0, 'Suspended', 'danger');
    kpiHtml += kpi('🚛', vehicleStats.total || 0, 'Fleet Size', 'accent');
    kpiHtml += kpi('📍', trips.filter(t => t.status === 'InProgress').length, 'Active Trips', 'warning');
  } else if (focus === 'financial_overview') {
    // Financial Analyst: cost focus
    kpiHtml += kpi('🚛', vehicleStats.total || 0, 'Total Assets', 'accent');
    kpiHtml += kpi('🔧', vehicleStats.inShop || 0, 'In Maintenance', 'warning');
    kpiHtml += kpi('✅', vehicleStats.available || 0, 'Operational', 'success');
    kpiHtml += kpi('⛽', '—', 'Fuel Spend', 'accent');
    kpiHtml += kpi('📊', '—', 'Maint. ROI', 'success');
    kpiHtml += kpi('💰', '—', 'Opex Total', 'warning');
  }

  kpiHtml += '</div>';

  // ── Charts section ───────────────────────────────────────
  let chartsHtml = '<div class="chart-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(400px,1fr));gap:1.5rem;margin-top:1.5rem">';

  if (focus === 'fleet_overview' || focus === 'trip_operations' || focus === 'driver_safety') {
    chartsHtml += `
            <div class="card"><div class="card-header"><h4>Fleet Status Distribution</h4></div><div class="card-body" style="height:280px"><canvas id="fleet-chart"></canvas></div></div>
            <div class="card"><div class="card-header"><h4>Driver Availability</h4></div><div class="card-body" style="height:280px"><canvas id="driver-chart"></canvas></div></div>`;
  }

  if (focus === 'financial_overview') {
    chartsHtml += `
            <div class="card"><div class="card-header"><h4>Fleet Asset Status</h4></div><div class="card-body" style="height:280px"><canvas id="fleet-chart"></canvas></div></div>
            <div class="card"><div class="card-header"><h4>Maintenance Cost Distribution</h4></div><div class="card-body" style="height:280px;display:flex;align-items:center;justify-content:center"><p style="color:var(--text-muted)">Record expenses to see cost breakdown</p></div></div>`;
  }

  chartsHtml += '</div>';

  // ── Recent trips table (for Fleet Managers and Dispatchers) ─
  let tripsHtml = '';
  if ((focus === 'fleet_overview' || focus === 'trip_operations') && trips.length > 0) {
    tripsHtml = `
            <div class="card" style="margin-top:1.5rem">
                <div class="card-header"><h4>Recent Trips</h4></div>
                <div class="card-body">
                    <table><thead><tr><th>Route</th><th>Vehicle</th><th>Driver</th><th>Status</th><th>Date</th></tr></thead><tbody>
                    ${trips.map(t => `<tr>
                        <td>${t.origin} → ${t.destination}</td>
                        <td>${t.plate_number || '—'}</td>
                        <td>${t.driver_name || '—'}</td>
                        <td>${statusBadge(t.status)}</td>
                        <td>${formatDate(t.created_at)}</td>
                    </tr>`).join('')}
                    </tbody></table>
                </div>
            </div>`;
  }

  // ── Driver compliance table (for Safety Officers) ────────
  let complianceHtml = '';
  if (focus === 'driver_safety') {
    try {
      const drvRes = await api.get('/drivers');
      const drivers = drvRes.data || [];
      const now = new Date();

      function scoreBar(score) {
        const s = parseInt(score) || 0;
        let barColor;
        if (s >= 90) barColor = '#22c55e';
        else if (s >= 75) barColor = '#84cc16';
        else if (s >= 60) barColor = '#f59e0b';
        else if (s >= 40) barColor = '#f97316';
        else barColor = '#ef4444';
        return `<div style="display:flex;align-items:center;gap:0.4rem">
                    <div style="width:50px;height:7px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden">
                        <div style="width:${s}%;height:100%;background:${barColor};border-radius:3px"></div>
                    </div>
                    <span style="color:${barColor};font-weight:700;font-size:0.8rem">${s}</span>
                </div>`;
      }

      complianceHtml = `
                <div class="card" style="margin-top:1.5rem">
                    <div class="card-header"><h4>🛡️ Driver Compliance & Safety Monitor</h4></div>
                    <div class="card-body">
                        <table><thead><tr><th>Driver</th><th>License #</th><th>License Expiry</th><th>Safety Score</th><th>Status</th><th>Compliance</th></tr></thead><tbody>
                        ${drivers.map(d => {
        const expiry = new Date(d.license_expiry);
        const daysLeft = Math.floor((expiry - now) / (1000 * 60 * 60 * 24));
        const expiryClass = daysLeft < 30 ? 'color:var(--status-danger);font-weight:600' : daysLeft < 90 ? 'color:var(--status-warning);font-weight:600' : '';
        return `<tr>
                                <td><strong>${d.first_name} ${d.last_name}</strong></td>
                                <td style="font-family:monospace;font-size:0.8rem">${d.license_number}</td>
                                <td style="${expiryClass}">${formatDate(d.license_expiry)} ${daysLeft < 30 ? '⚠️' : daysLeft < 90 ? '⏳' : '✅'}</td>
                                <td>${scoreBar(d.safety_score)}</td>
                                <td>${statusBadge(d.status)}</td>
                                <td>${statusBadge(d.compliance_status || 'Compliant')}</td>
                            </tr>`;
      }).join('')}
                        </tbody></table>
                    </div>
                </div>`;
    } catch (e) { console.warn('Compliance:', e.message); }
  }

  // ── Assemble the dashboard ────────────────────────────────
  container.innerHTML = welcomeHtml + kpiHtml + chartsHtml + tripsHtml + complianceHtml;

  // ── Render charts ────────────────────────────────────────
  const fleetCanvas = document.getElementById('fleet-chart');
  if (fleetCanvas) {
    new Chart(fleetCanvas, {
      type: 'doughnut',
      data: {
        labels: ['Available', 'On Trip', 'In Shop', 'Suspended'],
        datasets: [{
          data: [vehicleStats.available || 0, vehicleStats.onTrip || 0, vehicleStats.inShop || 0, vehicleStats.suspended || 0],
          backgroundColor: ['#22c55e', '#6366f1', '#f59e0b', '#ef4444'],
          borderWidth: 0
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#9ca3af', font: { size: 12 } } } } }
    });
  }

  const driverCanvas = document.getElementById('driver-chart');
  if (driverCanvas) {
    new Chart(driverCanvas, {
      type: 'doughnut',
      data: {
        labels: ['Available', 'On Trip', 'In Shop', 'Suspended'],
        datasets: [{
          data: [driverStats.available || 0, driverStats.onTrip || 0, driverStats.inShop || 0, driverStats.suspended || 0],
          backgroundColor: ['#22c55e', '#6366f1', '#f59e0b', '#ef4444'],
          borderWidth: 0
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#9ca3af', font: { size: 12 } } } } }
    });
  }

  function kpi(icon, value, label, color) {
    return `<div class="kpi-card"><div class="kpi-icon" style="font-size:1.5rem">${icon}</div><div class="kpi-data"><div class="kpi-value">${value}</div><div class="kpi-label">${label}</div></div></div>`;
  }
});
