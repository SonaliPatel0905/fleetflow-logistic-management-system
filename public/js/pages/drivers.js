// FleetFlow — Drivers Page (with Safety Scores)
registerPage('drivers', async function (container) {
  async function render() {
    try {
      const result = await api.get('/drivers');
      const drivers = result.data || [];

      container.innerHTML = `
        <div class="page-toolbar">
          <div class="toolbar-filters">
            <select id="driver-status-filter" onchange="window._filterDrivers()">
              <option value="">All Status</option>
              <option value="Available">Available</option>
              <option value="OnTrip">On Trip</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
          ${canPerformAction('drivers', 'create') ? '<button class="btn btn-primary" onclick="window._addDriver()">+ Add Driver</button>' : ''}
        </div>
        <div class="table-container">
          <table>
            <thead>
              <tr><th>Name</th><th>License #</th><th>License Expiry</th><th>Phone</th><th>Safety Score</th><th>Compliance</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody id="drivers-tbody">
              ${drivers.map(d => driverRow(d)).join('')}
            </tbody>
          </table>
        </div>
        ${drivers.length === 0 ? '<div class="empty-state mt-2"><h4>No drivers registered</h4></div>' : ''}
      `;
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><h4>Error</h4><p>${err.message}</p></div>`;
    }
  }

  function safetyScoreBadge(score) {
    const s = parseInt(score) || 0;
    let color, label, barColor;
    if (s >= 90) { color = '#22c55e'; label = 'Excellent'; barColor = '#22c55e'; }
    else if (s >= 75) { color = '#84cc16'; label = 'Good'; barColor = '#84cc16'; }
    else if (s >= 60) { color = '#f59e0b'; label = 'Fair'; barColor = '#f59e0b'; }
    else if (s >= 40) { color = '#f97316'; label = 'Poor'; barColor = '#f97316'; }
    else { color = '#ef4444'; label = 'Critical'; barColor = '#ef4444'; }

    return `<div style="display:flex;align-items:center;gap:0.5rem">
            <div style="width:60px;height:8px;background:rgba(255,255,255,0.1);border-radius:4px;overflow:hidden">
                <div style="width:${s}%;height:100%;background:${barColor};border-radius:4px;transition:width 0.5s"></div>
            </div>
            <span style="color:${color};font-weight:600;font-size:0.85rem">${s}</span>
            <span style="color:var(--text-muted);font-size:0.7rem">${label}</span>
        </div>`;
  }

  function driverRow(d) {
    const isExpired = new Date(d.license_expiry) <= new Date();
    const compBadge = d.compliance_status === 'Compliant' && !isExpired
      ? '<span class="badge badge-compliant"><span class="badge-dot"></span>Compliant</span>'
      : '<span class="badge badge-noncompliant"><span class="badge-dot"></span>Non-Compliant</span>';

    const canStatusD = canPerformAction('drivers', 'status');
    const canEditD = canPerformAction('drivers', 'edit');
    const canDeleteD = canPerformAction('drivers', 'delete');
    const hasActs = canStatusD || canEditD || canDeleteD;

    const actions = hasActs ? `
      <div class="btn-group">
        ${canStatusD && d.status === 'Available' ? `<button class="btn btn-sm btn-warning" onclick="window._driverAction('${d.id}','suspend')">Suspend</button>` : ''}
        ${canStatusD && d.status === 'Suspended' ? `<button class="btn btn-sm btn-success" onclick="window._driverAction('${d.id}','reinstate')">Reinstate</button>` : ''}
        ${canEditD && d.status === 'Available' ? `<button class="btn btn-sm btn-secondary" onclick="window._editDriver('${d.id}')">Edit</button>` : ''}
        ${canDeleteD && d.status === 'Available' ? `<button class="btn btn-sm btn-danger" onclick="window._deleteDriver('${d.id}')">Delete</button>` : ''}
      </div>
    ` : '—';

    return `<tr>
      <td class="text-primary">${esc(d.first_name)} ${esc(d.last_name)}</td>
      <td>${esc(d.license_number)}</td>
      <td>${formatDate(d.license_expiry)} ${isExpired ? '<span style="color:#f87171;font-size:0.75rem"> ⚠ EXPIRED</span>' : ''}</td>
      <td>${esc(d.phone) || '—'}</td>
      <td>${safetyScoreBadge(d.safety_score)}</td>
      <td>${compBadge}</td>
      <td>${statusBadge(d.status)}</td>
      <td>${actions}</td>
    </tr>`;
  }

  window._filterDrivers = async function () {
    const status = document.getElementById('driver-status-filter').value;
    const result = await api.get(`/drivers${status ? '?status=' + status : ''}`);
    document.getElementById('drivers-tbody').innerHTML = (result.data || []).map(d => driverRow(d)).join('');
  };

  window._addDriver = function () {
    openModal('Add Driver', `
      <div class="form-row">
        <div class="form-group"><label>First Name</label><input id="d-fname" required></div>
        <div class="form-group"><label>Last Name</label><input id="d-lname" required></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>License Number</label><input id="d-license" required></div>
        <div class="form-group"><label>License Expiry</label><input id="d-expiry" type="date" required></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Phone</label><input id="d-phone" placeholder="+91-9876543210"></div>
        <div class="form-group"><label>Email</label><input id="d-email" type="email"></div>
      </div>
      <div class="form-group"><label>Initial Safety Score (0-100)</label><input id="d-score" type="number" min="0" max="100" value="100"></div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="window._saveDriver()">Save Driver</button>
    `);
  };

  window._saveDriver = async function () {
    try {
      await api.post('/drivers', {
        first_name: document.getElementById('d-fname').value,
        last_name: document.getElementById('d-lname').value,
        license_number: document.getElementById('d-license').value,
        license_expiry: document.getElementById('d-expiry').value,
        phone: document.getElementById('d-phone').value || null,
        email: document.getElementById('d-email').value || null,
        safety_score: parseInt(document.getElementById('d-score').value) || 100
      });
      closeModal();
      showToast('Driver added successfully', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._editDriver = async function (id) {
    try {
      const r = await api.get(`/drivers/${id}`);
      const d = r.data;
      openModal('Edit Driver', `
        <div class="form-row">
          <div class="form-group"><label>First Name</label><input id="de-fname" value="${d.first_name}"></div>
          <div class="form-group"><label>Last Name</label><input id="de-lname" value="${d.last_name}"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>License Expiry</label><input id="de-expiry" type="date" value="${d.license_expiry ? d.license_expiry.split('T')[0] : ''}"></div>
          <div class="form-group"><label>Phone</label><input id="de-phone" value="${d.phone || ''}"></div>
        </div>
        <div class="form-group"><label>Safety Score (0-100)</label><input id="de-score" type="number" min="0" max="100" value="${d.safety_score || 100}"></div>
      `, `
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="window._updateDriver('${id}')">Update</button>
      `);
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._updateDriver = async function (id) {
    try {
      await api.put(`/drivers/${id}`, {
        first_name: document.getElementById('de-fname').value,
        last_name: document.getElementById('de-lname').value,
        license_expiry: document.getElementById('de-expiry').value,
        phone: document.getElementById('de-phone').value,
        safety_score: parseInt(document.getElementById('de-score').value) || 100
      });
      closeModal();
      showToast('Driver updated', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._driverAction = async function (id, action) {
    try {
      await api.patch(`/drivers/${id}/status`, { action });
      showToast(`Driver ${action} successful`, 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._deleteDriver = async function (id) {
    if (!confirm('Delete this driver?')) return;
    try {
      await api.delete(`/drivers/${id}`);
      showToast('Driver deleted', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  render();
});
