// FleetFlow — Vehicles Page (with Maintenance Intelligence)
registerPage('vehicles', async function (container) {
  async function render() {
    try {
      const result = await api.get('/vehicles');
      const vehicles = result.data || [];

      container.innerHTML = `
        <div class="page-toolbar">
          <div class="toolbar-filters">
            <select id="vehicle-status-filter" onchange="window._filterVehicles()">
              <option value="">All Status</option>
              <option value="Available">Available</option>
              <option value="OnTrip">On Trip</option>
              <option value="InShop">In Shop</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
          <div class="btn-group">
            ${canPerformAction('vehicles', 'create') ? '<button class="btn btn-primary" onclick="window._addVehicle()">+ Add Vehicle</button>' : ''}
          </div>
        </div>
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>Plate Number</th><th>Vehicle</th><th>Year</th><th>Capacity</th>
                <th>Fuel</th><th>Odometer</th><th>Last Maint.</th><th>Maint. Status</th><th>Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody id="vehicles-tbody">
              ${vehicles.map(v => vehicleRow(v)).join('')}
            </tbody>
          </table>
        </div>
        ${vehicles.length === 0 ? '<div class="empty-state mt-2"><h4>No vehicles registered</h4><p>Add your first vehicle to get started.</p></div>' : ''}
      `;
    } catch (error) {
      container.innerHTML = `<div class="empty-state"><h4>Error</h4><p>${error.message}</p></div>`;
    }
  }

  function maintBadge(v) {
    const odo = parseFloat(v.odometer_km) || 0;
    const lastKm = parseFloat(v.last_maintenance_km) || 0;
    const interval = parseFloat(v.maintenance_interval_km) || 10000;
    const kmSinceMaint = odo - lastKm;
    const pct = (kmSinceMaint / interval) * 100;

    if (pct >= 100) {
      return `<span class="badge badge-noncompliant" style="cursor:pointer" onclick="window._quickSchedule('${v.id}')"><span class="badge-dot"></span>⚠ OVERDUE (${formatNumber(kmSinceMaint)} km)</span>`;
    } else if (pct >= 80) {
      return `<span class="badge badge-planned" style="cursor:pointer" onclick="window._quickSchedule('${v.id}')"><span class="badge-dot"></span>⏳ Due Soon (${formatNumber(kmSinceMaint)} km)</span>`;
    }
    return `<span class="badge badge-compliant"><span class="badge-dot"></span>OK (${formatNumber(kmSinceMaint)} km)</span>`;
  }

  function vehicleRow(v) {
    const canStatus = canPerformAction('vehicles', 'status');
    const canEditV = canPerformAction('vehicles', 'edit');
    const canDeleteV = canPerformAction('vehicles', 'delete');
    const canMaint = canPerformAction('maintenance', 'create');
    const hasActions = canStatus || canEditV || canDeleteV || canMaint;

    const lastMaintDate = v.last_maintenance_date ? formatDate(v.last_maintenance_date) : 'Never';

    const actions = hasActions ? `
      <div class="btn-group">
        ${canMaint && v.status === 'Available' ? `<button class="btn btn-sm btn-accent" onclick="window._quickSchedule('${v.id}')" title="Schedule Maintenance">🔧</button>` : ''}
        ${canMaint && v.status === 'Available' ? `<button class="btn btn-sm btn-warning" onclick="window._repairVehicle('${v.id}')" title="Repair Vehicle">🛠️</button>` : ''}
        ${canStatus && v.status === 'Available' ? `<button class="btn btn-sm btn-warning" onclick="window._vehicleAction('${v.id}','suspend')">Suspend</button>` : ''}
        ${canStatus && v.status === 'Suspended' ? `<button class="btn btn-sm btn-success" onclick="window._vehicleAction('${v.id}','reinstate')">Reinstate</button>` : ''}
        ${canEditV && v.status === 'Available' ? `<button class="btn btn-sm btn-secondary" onclick="window._editVehicle('${v.id}')">Edit</button>` : ''}
        ${canDeleteV && v.status === 'Available' ? `<button class="btn btn-sm btn-danger" onclick="window._deleteVehicle('${v.id}')">Delete</button>` : ''}
      </div>
    ` : '—';

    return `<tr>
      <td class="text-primary">${esc(v.plate_number)}</td>
      <td>${esc(v.make)} ${esc(v.model)}</td>
      <td>${v.year}</td>
      <td>${v.capacity} kg</td>
      <td>${esc(v.fuel_type)}</td>
      <td>${formatNumber(v.odometer_km)} km</td>
      <td>${lastMaintDate}</td>
      <td>${maintBadge(v)}</td>
      <td>${statusBadge(v.status)}</td>
      <td>${actions}</td>
    </tr>`;
  }

  window._filterVehicles = async function () {
    const status = document.getElementById('vehicle-status-filter').value;
    const result = await api.get(`/vehicles${status ? '?status=' + status : ''}`);
    document.getElementById('vehicles-tbody').innerHTML = (result.data || []).map(v => vehicleRow(v)).join('');
  };

  window._addVehicle = function () {
    openModal('Add Vehicle', `
      <div class="form-row">
        <div class="form-group"><label>Plate Number</label><input id="v-plate" required placeholder="MH-12-AB-1234"></div>
        <div class="form-group"><label>Make</label><input id="v-make" required placeholder="Tata"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Model</label><input id="v-model" required placeholder="Ace Gold"></div>
        <div class="form-group"><label>Year</label><input id="v-year" type="number" required placeholder="2024" min="1990" max="2030"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Capacity (kg)</label><input id="v-capacity" type="number" required placeholder="1500" min="1"></div>
        <div class="form-group"><label>Fuel Type</label>
          <select id="v-fuel"><option>Diesel</option><option>Petrol</option><option>Electric</option><option>Hybrid</option><option>CNG</option></select>
        </div>
      </div>
      <div class="form-group"><label>Odometer (km)</label><input id="v-odo" type="number" placeholder="0" min="0" value="0"></div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="window._saveVehicle()">Save Vehicle</button>
    `);
  };

  window._saveVehicle = async function () {
    try {
      await api.post('/vehicles', {
        plate_number: document.getElementById('v-plate').value,
        make: document.getElementById('v-make').value,
        model: document.getElementById('v-model').value,
        year: parseInt(document.getElementById('v-year').value),
        capacity: parseInt(document.getElementById('v-capacity').value),
        fuel_type: document.getElementById('v-fuel').value,
        odometer_km: parseFloat(document.getElementById('v-odo').value) || 0
      });
      closeModal();
      showToast('Vehicle added successfully', 'success');
      render();
    } catch (error) {
      showToast(error.message, 'error');
    }
  };

  window._editVehicle = async function (id) {
    try {
      const result = await api.get(`/vehicles/${id}`);
      const v = result.data;
      openModal('Edit Vehicle', `
        <div class="form-row">
          <div class="form-group"><label>Make</label><input id="ve-make" value="${v.make}"></div>
          <div class="form-group"><label>Model</label><input id="ve-model" value="${v.model}"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Year</label><input id="ve-year" type="number" value="${v.year}"></div>
          <div class="form-group"><label>Capacity (kg)</label><input id="ve-capacity" type="number" value="${v.capacity}"></div>
        </div>
        <div class="form-group"><label>Odometer (km)</label><input id="ve-odo" type="number" value="${v.odometer_km}"></div>
      `, `
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="window._updateVehicle('${id}')">Update</button>
      `);
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._updateVehicle = async function (id) {
    try {
      await api.put(`/vehicles/${id}`, {
        make: document.getElementById('ve-make').value,
        model: document.getElementById('ve-model').value,
        year: parseInt(document.getElementById('ve-year').value),
        capacity: parseInt(document.getElementById('ve-capacity').value),
        odometer_km: parseFloat(document.getElementById('ve-odo').value)
      });
      closeModal();
      showToast('Vehicle updated', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._vehicleAction = async function (id, action) {
    try {
      await api.patch(`/vehicles/${id}/status`, { action });
      showToast(`Vehicle ${action} successful`, 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._deleteVehicle = async function (id) {
    if (!confirm('Are you sure you want to delete this vehicle?')) return;
    try {
      await api.delete(`/vehicles/${id}`);
      showToast('Vehicle deleted', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  // ── Quick Schedule Maintenance from Vehicle Row ─────────
  window._quickSchedule = async function (vehicleId) {
    openModal('Schedule Preventive Maintenance', `
      <div class="form-group"><label>Type</label>
        <select id="qs-type"><option>Preventive</option><option>Corrective</option><option>Inspection</option></select>
      </div>
      <div class="form-group"><label>Description</label><textarea id="qs-desc" required placeholder="Describe the maintenance work..."></textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Estimated Cost (₹)</label><input id="qs-cost" type="number" min="0" value="0"></div>
        <div class="form-group"><label>Performed By</label><input id="qs-by" placeholder="Mechanic / Workshop"></div>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="window._saveQuickSchedule('${vehicleId}')">Schedule</button>
    `);
  };

  window._saveQuickSchedule = async function (vehicleId) {
    try {
      await api.post('/maintenance', {
        vehicle_id: vehicleId,
        type: document.getElementById('qs-type').value,
        description: document.getElementById('qs-desc').value,
        cost: parseFloat(document.getElementById('qs-cost').value) || 0,
        performed_by: document.getElementById('qs-by').value || null
      });
      closeModal();
      showToast('Maintenance scheduled — vehicle moved to InShop', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  // ── Repair Vehicle ──────────────────────────────────────
  window._repairVehicle = async function (vehicleId) {
    openModal('🛠️ Vehicle Repair', `
      <div class="form-group"><label>Repair Description</label><textarea id="rp-desc" required placeholder="Describe the repair needed (e.g., engine overhaul, brake replacement)..."></textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Estimated Cost (₹)</label><input id="rp-cost" type="number" min="0" value="0"></div>
        <div class="form-group"><label>Repair Shop / Mechanic</label><input id="rp-by" placeholder="Workshop name"></div>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-warning" onclick="window._saveRepair('${vehicleId}')">Start Repair</button>
    `);
  };

  window._saveRepair = async function (vehicleId) {
    try {
      await api.post('/maintenance', {
        vehicle_id: vehicleId,
        type: 'Repair',
        description: document.getElementById('rp-desc').value,
        cost: parseFloat(document.getElementById('rp-cost').value) || 0,
        performed_by: document.getElementById('rp-by').value || null
      });
      closeModal();
      showToast('Repair started — vehicle moved to InShop', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  render();
});
