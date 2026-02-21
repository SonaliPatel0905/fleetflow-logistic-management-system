// FleetFlow — Analytics Page (Chart.js Visualizations)
registerPage('analytics', async function (container) {
    try {
        const dashboard = await api.get('/analytics/dashboard');
        const data = dashboard.data || {};
        const util = data.utilization || {};
        const cpk = data.costPerKm || {};
        const mf = data.maintenanceFreq || {};
        const roi = data.roi || [];

        container.innerHTML = `
      <!-- Utilization KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-icon indigo"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg></div>
          <div class="kpi-content"><div class="kpi-value">${util.utilization_pct || 0}%</div><div class="kpi-label">Fleet Utilization</div></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon green"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg></div>
          <div class="kpi-content"><div class="kpi-value">${formatCurrency(cpk.cost_per_km || 0)}</div><div class="kpi-label">Cost per KM</div></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon amber"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg></div>
          <div class="kpi-content"><div class="kpi-value">${mf.overall?.total_records || 0}</div><div class="kpi-label">Total Maintenance Jobs</div></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon purple"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg></div>
          <div class="kpi-content"><div class="kpi-value">${formatNumber(cpk.total_distance_km || 0)} km</div><div class="kpi-label">Total Fleet Distance</div></div>
        </div>
      </div>

      <!-- Charts -->
      <div class="chart-grid">
        <div class="chart-card">
          <h4>Expense Breakdown by Category</h4>
          <div class="chart-wrapper"><canvas id="chart-expense-cat"></canvas></div>
        </div>
        <div class="chart-card">
          <h4>Maintenance Frequency by Vehicle</h4>
          <div class="chart-wrapper"><canvas id="chart-maint-freq"></canvas></div>
        </div>
        <div class="chart-card">
          <h4>Vehicle Efficiency Score (km / ₹ cost)</h4>
          <div class="chart-wrapper"><canvas id="chart-roi"></canvas></div>
        </div>
        <div class="chart-card">
          <h4>Fleet Status Overview</h4>
          <div class="chart-wrapper"><canvas id="chart-fleet-overview"></canvas></div>
        </div>
      </div>
    `;

        // Chart 1: Expense by Category (Doughnut)
        const categories = cpk.by_category || [];
        if (categories.length > 0) {
            new Chart(document.getElementById('chart-expense-cat'), {
                type: 'doughnut',
                data: {
                    labels: categories.map(c => c.category),
                    datasets: [{
                        data: categories.map(c => parseFloat(c.total)),
                        backgroundColor: ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#22c55e', '#3b82f6'],
                        borderColor: 'transparent', hoverOffset: 8
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false, cutout: '60%',
                    plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', font: { family: 'Inter', size: 11 } } } }
                }
            });
        }

        // Chart 2: Maintenance Frequency (Bar)
        const maintVehicles = (mf.by_vehicle || []).filter(v => v.maintenance_count > 0).slice(0, 8);
        if (maintVehicles.length > 0) {
            new Chart(document.getElementById('chart-maint-freq'), {
                type: 'bar',
                data: {
                    labels: maintVehicles.map(v => v.plate_number),
                    datasets: [{
                        label: 'Maintenance Count',
                        data: maintVehicles.map(v => parseInt(v.maintenance_count)),
                        backgroundColor: 'rgba(245, 158, 11, 0.6)',
                        borderColor: '#f59e0b', borderWidth: 1, borderRadius: 6
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { ticks: { color: '#94a3b8', font: { family: 'Inter', size: 10 } }, grid: { display: false } },
                        y: { ticks: { color: '#94a3b8', stepSize: 1 }, grid: { color: 'rgba(148,163,184,0.1)' }, beginAtZero: true }
                    }
                }
            });
        }

        // Chart 3: ROI / Efficiency (Horizontal Bar)
        const roiData = roi.filter(r => r.efficiency_score > 0).slice(0, 8);
        if (roiData.length > 0) {
            new Chart(document.getElementById('chart-roi'), {
                type: 'bar',
                data: {
                    labels: roiData.map(r => r.plate_number),
                    datasets: [{
                        label: 'Efficiency Score',
                        data: roiData.map(r => r.efficiency_score),
                        backgroundColor: 'rgba(99, 102, 241, 0.6)',
                        borderColor: '#6366f1', borderWidth: 1, borderRadius: 6
                    }]
                },
                options: {
                    indexAxis: 'y', responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' }, beginAtZero: true },
                        y: { ticks: { color: '#94a3b8', font: { family: 'Inter', size: 10 } }, grid: { display: false } }
                    }
                }
            });
        }

        // Chart 4: Fleet Overview (Pie)
        new Chart(document.getElementById('chart-fleet-overview'), {
            type: 'pie',
            data: {
                labels: ['Available', 'On Trip', 'In Maintenance', 'Suspended'],
                datasets: [{
                    data: [
                        parseInt(util.available || 0), parseInt(util.on_trip || 0),
                        parseInt(util.in_maintenance || 0), parseInt(util.suspended || 0)
                    ],
                    backgroundColor: ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444'],
                    borderColor: 'transparent', hoverOffset: 8
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', padding: 12, font: { family: 'Inter', size: 11 } } } }
            }
        });

    } catch (error) {
        container.innerHTML = `<div class="empty-state"><h4>Analytics Error</h4><p>${error.message}</p></div>`;
    }
});
