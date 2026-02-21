// FleetFlow — Maintenance Page
registerPage('maintenance', async function (container) {
  async function render() {
    try {
      const result = await api.get('/maintenance');
      const records = result.data || [];

      container.innerHTML = `
        <div class="page-toolbar">
          <div class="toolbar-filters">
            <select id="maint-filter" onchange="window._filterMaint()">
              <option value="">All Status</option>
              <option value="InProgress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
          ${canPerformAction('maintenance', 'create') ? '<button class="btn btn-primary" onclick="window._scheduleMaint()">+ Schedule Maintenance</button>' : ''}
        </div>
        <div class="table-container">
          <table>
            <thead>
              <tr><th>Vehicle</th><th>Type</th><th>Description</th><th>Cost</th><th>Status</th><th>Started</th><th>Actions</th></tr>
            </thead>
            <tbody id="maint-tbody">
              ${records.map(r => maintRow(r)).join('')}
            </tbody>
          </table>
        </div>
        ${records.length === 0 ? '<div class="empty-state mt-2"><h4>No maintenance records</h4></div>' : ''}
      `;
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><h4>Error</h4><p>${err.message}</p></div>`;
    }
  }

  function maintRow(r) {
    const actions = canPerformAction('maintenance', 'complete') && (r.status === 'InProgress' || r.status === 'Scheduled')
      ? `<button class="btn btn-sm btn-success" onclick="window._completeMaint('${r.id}')">Complete</button>`
      : '';

    return `<tr>
      <td class="text-primary">${esc(r.vehicle_make)} ${esc(r.vehicle_model)} (${esc(r.vehicle_plate)})</td>
      <td>${esc(r.type)}</td>
      <td>${esc((r.description || '').substring(0, 50))}${(r.description || '').length > 50 ? '...' : ''}</td>
      <td>${formatCurrency(r.cost)}</td>
      <td>${statusBadge(r.status)}</td>
      <td>${formatDate(r.started_at)}</td>
      <td>${actions}</td>
    </tr>`;
  }

  window._filterMaint = async function () {
    const status = document.getElementById('maint-filter').value;
    const result = await api.get(`/maintenance${status ? '?status=' + status : ''}`);
    document.getElementById('maint-tbody').innerHTML = (result.data || []).map(r => maintRow(r)).join('');
  };

  window._scheduleMaint = async function () {
    try {
      const vehicles = await api.get('/vehicles/available');
      const opts = (vehicles.data || []).map(v => `<option value="${v.id}">${v.make} ${v.model} (${v.plate_number})</option>`).join('');

      openModal('Schedule Maintenance', `
        <div class="form-group"><label>Vehicle</label><select id="m-vehicle">${opts || '<option>No available vehicles</option>'}</select></div>
        <div class="form-group"><label>Type</label>
          <select id="m-type"><option>Preventive</option><option>Corrective</option><option>Inspection</option><option>Emergency</option><option>Repair</option></select>
        </div>
        <div class="form-group"><label>Description</label><textarea id="m-desc" required placeholder="Describe the maintenance work..."></textarea></div>
        <div class="form-row">
          <div class="form-group"><label>Estimated Cost (₹)</label><input id="m-cost" type="number" min="0" value="0"></div>
          <div class="form-group"><label>Performed By</label><input id="m-by" placeholder="Mechanic / Workshop"></div>
        </div>
      `, `
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="window._saveMaint()">Schedule</button>
      `);
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._saveMaint = async function () {
    try {
      await api.post('/maintenance', {
        vehicle_id: document.getElementById('m-vehicle').value,
        type: document.getElementById('m-type').value,
        description: document.getElementById('m-desc').value,
        cost: parseFloat(document.getElementById('m-cost').value) || 0,
        performed_by: document.getElementById('m-by').value || null
      });
      closeModal();
      showToast('Maintenance scheduled — vehicle moved to InShop', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._completeMaint = async function (id) {
    openModal('Complete Maintenance', `
      <div class="form-group"><label>Final Cost (₹)</label><input id="mc-cost" type="number" min="0"></div>
      <div class="form-group"><label>Notes</label><textarea id="mc-notes" placeholder="Completion notes..."></textarea></div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-success" onclick="window._saveCompleteMaint('${id}')">Mark Complete</button>
    `);
  };

  window._saveCompleteMaint = async function (id) {
    try {
      await api.post(`/maintenance/${id}/complete`, {
        cost: parseFloat(document.getElementById('mc-cost').value) || null,
        notes: document.getElementById('mc-notes').value || null
      });
      closeModal();
      showToast('Maintenance completed — vehicle restored to Available', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  render();
});
