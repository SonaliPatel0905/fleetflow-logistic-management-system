// FleetFlow — Trips Page (Lifecycle UI)
registerPage('trips', async function (container) {
  async function render() {
    try {
      const result = await api.get('/trips');
      const trips = result.data || [];

      container.innerHTML = `
        <div class="page-toolbar">
          <div class="toolbar-filters">
            <select id="trip-status-filter" onchange="window._filterTrips()">
              <option value="">All Status</option>
              <option value="Planned">Planned</option>
              <option value="InProgress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          ${canPerformAction('trips', 'create') ? '<button class="btn btn-primary" onclick="window._createTrip()">+ New Trip</button>' : ''}
        </div>
        <div class="table-container">
          <table>
            <thead>
              <tr><th>Route</th><th>Vehicle</th><th>Driver</th><th>Distance</th><th>Status</th><th>Created</th><th>Actions</th></tr>
            </thead>
            <tbody id="trips-tbody">
              ${trips.map(t => tripRow(t)).join('')}
            </tbody>
          </table>
        </div>
        ${trips.length === 0 ? '<div class="empty-state mt-2"><h4>No trips found</h4></div>' : ''}
      `;
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><h4>Error</h4><p>${err.message}</p></div>`;
    }
  }

  function tripRow(t) {
    let actions = '';
    const canStart = canPerformAction('trips', 'start');
    const canComplete = canPerformAction('trips', 'complete');
    const canCancel = canPerformAction('trips', 'cancel');

    if (canStart || canComplete || canCancel) {
      if (t.status === 'Planned') {
        actions = `
          ${canStart ? `<button class="btn btn-sm btn-success" onclick="window._startTrip('${t.id}')">Start</button>` : ''}
          ${canCancel ? `<button class="btn btn-sm btn-danger" onclick="window._cancelTrip('${t.id}')">Cancel</button>` : ''}
        `;
      } else if (t.status === 'InProgress') {
        actions = `
          ${canComplete ? `<button class="btn btn-sm btn-success" onclick="window._completeTrip('${t.id}')">Complete</button>` : ''}
          ${canCancel ? `<button class="btn btn-sm btn-danger" onclick="window._cancelTrip('${t.id}')">Cancel</button>` : ''}
        `;
      }
    }

    return `<tr>
      <td class="text-primary">${t.origin} → ${t.destination}</td>
      <td>${t.vehicle_plate ? `${t.vehicle_make} ${t.vehicle_model} (${t.vehicle_plate})` : '—'}</td>
      <td>${t.driver_first_name || ''} ${t.driver_last_name || ''}</td>
      <td>${t.distance_km ? formatNumber(t.distance_km) + ' km' : '—'}</td>
      <td>${statusBadge(t.status)}</td>
      <td>${formatDate(t.created_at)}</td>
      <td><div class="btn-group">${actions}</div></td>
    </tr>`;
  }

  window._filterTrips = async function () {
    const status = document.getElementById('trip-status-filter').value;
    const result = await api.get(`/trips${status ? '?status=' + status : ''}`);
    document.getElementById('trips-tbody').innerHTML = (result.data || []).map(t => tripRow(t)).join('');
  };

  window._createTrip = async function () {
    try {
      const [vehiclesRes, driversRes] = await Promise.all([
        api.get('/vehicles/available'),
        api.get('/drivers/available')
      ]);
      const vehicles = vehiclesRes.data || [];
      const drivers = driversRes.data || [];

      const vehicleOpts = vehicles.map(v => `<option value="${v.id}">${v.make} ${v.model} (${v.plate_number})</option>`).join('');
      const driverOpts = drivers.map(d => `<option value="${d.id}">${d.first_name} ${d.last_name} (${d.license_number})</option>`).join('');

      openModal('Create New Trip', `
        <div class="form-group">
          <label>Vehicle</label>
          <select id="t-vehicle">${vehicleOpts || '<option value="">No available vehicles</option>'}</select>
        </div>
        <div class="form-group">
          <label>Driver</label>
          <select id="t-driver">${driverOpts || '<option value="">No available drivers</option>'}</select>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Origin</label><input id="t-origin" required placeholder="Mumbai"></div>
          <div class="form-group"><label>Destination</label><input id="t-destination" required placeholder="Pune"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Distance (km)</label><input id="t-distance" type="number" placeholder="150" min="0"></div>
          <div class="form-group"><label>Scheduled Start</label><input id="t-scheduled" type="datetime-local"></div>
        </div>
        <div class="form-group"><label>Notes</label><textarea id="t-notes" placeholder="Optional notes..."></textarea></div>
      `, `
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="window._saveTrip()">Create Trip</button>
      `);
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._saveTrip = async function () {
    try {
      await api.post('/trips', {
        vehicle_id: document.getElementById('t-vehicle').value,
        driver_id: document.getElementById('t-driver').value,
        origin: document.getElementById('t-origin').value,
        destination: document.getElementById('t-destination').value,
        distance_km: parseFloat(document.getElementById('t-distance').value) || null,
        scheduled_start: document.getElementById('t-scheduled').value || null,
        notes: document.getElementById('t-notes').value || null
      });
      closeModal();
      showToast('Trip created successfully', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._startTrip = async function (id) {
    try {
      await api.post(`/trips/${id}/start`);
      showToast('Trip started — vehicle and driver dispatched', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._completeTrip = async function (id) {
    openModal('Complete Trip', `
      <div class="form-group"><label>Final Distance (km)</label><input id="tc-distance" type="number" min="0" placeholder="Actual distance"></div>
      <div class="form-group"><label>Notes</label><textarea id="tc-notes" placeholder="Completion notes..."></textarea></div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-success" onclick="window._saveComplete('${id}')">Mark Complete</button>
    `);
  };

  window._saveComplete = async function (id) {
    try {
      await api.post(`/trips/${id}/complete`, {
        distance_km: parseFloat(document.getElementById('tc-distance').value) || null,
        notes: document.getElementById('tc-notes').value || null
      });
      closeModal();
      showToast('Trip completed — vehicle and driver restored', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._cancelTrip = async function (id) {
    if (!confirm('Cancel this trip?')) return;
    try {
      await api.post(`/trips/${id}/cancel`);
      showToast('Trip cancelled', 'warning');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  render();
});
