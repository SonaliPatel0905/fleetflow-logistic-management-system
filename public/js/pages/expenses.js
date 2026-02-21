// FleetFlow — Expenses Page
registerPage('expenses', async function (container) {
  async function render() {
    try {
      const [expensesRes, summaryRes] = await Promise.all([
        api.get('/expenses'),
        api.get('/expenses/summary')
      ]);
      const expenses = expensesRes.data || [];
      const summary = summaryRes.data || [];

      const totalAmt = summary.reduce((sum, s) => sum + parseFloat(s.total_amount || 0), 0);

      container.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-icon red"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg></div>
            <div class="kpi-content"><div class="kpi-value">${formatCurrency(totalAmt)}</div><div class="kpi-label">Total Expenses</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon blue"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg></div>
            <div class="kpi-content"><div class="kpi-value">${expenses.length}</div><div class="kpi-label">Total Records</div></div>
          </div>
          ${summary.slice(0, 2).map((s, i) => `
            <div class="kpi-card">
              <div class="kpi-icon ${i === 0 ? 'amber' : 'green'}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg></div>
              <div class="kpi-content"><div class="kpi-value">${formatCurrency(s.total_amount)}</div><div class="kpi-label">${s.category}</div></div>
            </div>
          `).join('')}
        </div>

        <div class="page-toolbar">
          <div class="toolbar-filters">
            <select id="exp-cat-filter" onchange="window._filterExpenses()">
              <option value="">All Categories</option>
              <option value="Fuel">Fuel</option><option value="Toll">Toll</option>
              <option value="Repair">Repair</option><option value="Insurance">Insurance</option>
              <option value="Parking">Parking</option><option value="Other">Other</option>
            </select>
          </div>
          ${canPerformAction('expenses', 'create') ? '<button class="btn btn-primary" onclick="window._addExpense()">+ Add Expense</button>' : ''}
        </div>
        <div class="table-container">
          <table>
            <thead><tr><th>Date</th><th>Vehicle</th><th>Category</th><th>Amount</th><th>Description</th></tr></thead>
            <tbody id="expenses-tbody">
              ${expenses.map(e => expenseRow(e)).join('')}
            </tbody>
          </table>
        </div>
        ${expenses.length === 0 ? '<div class="empty-state mt-2"><h4>No expenses recorded</h4></div>' : ''}
      `;
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><h4>Error</h4><p>${err.message}</p></div>`;
    }
  }

  function expenseRow(e) {
    return `<tr>
      <td>${formatDate(e.expense_date)}</td>
      <td class="text-primary">${esc(e.vehicle_make)} ${esc(e.vehicle_model)} (${esc(e.vehicle_plate)})</td>
      <td><span class="badge badge-planned">${esc(e.category)}</span></td>
      <td class="text-primary">${formatCurrency(e.amount)}</td>
      <td>${esc((e.description || '—').substring(0, 60))}</td>
    </tr>`;
  }

  window._filterExpenses = async function () {
    const cat = document.getElementById('exp-cat-filter').value;
    const result = await api.get(`/expenses${cat ? '?category=' + cat : ''}`);
    document.getElementById('expenses-tbody').innerHTML = (result.data || []).map(e => expenseRow(e)).join('');
  };

  window._addExpense = async function () {
    try {
      const vehicles = await api.get('/vehicles');
      const opts = (vehicles.data || []).map(v => `<option value="${v.id}">${v.make} ${v.model} (${v.plate_number})</option>`).join('');

      openModal('Add Expense', `
        <div class="form-group"><label>Vehicle</label><select id="e-vehicle">${opts}</select></div>
        <div class="form-row">
          <div class="form-group"><label>Category</label>
            <select id="e-category"><option>Fuel</option><option>Toll</option><option>Repair</option><option>Insurance</option><option>Parking</option><option>Other</option></select>
          </div>
          <div class="form-group"><label>Amount (₹)</label><input id="e-amount" type="number" min="0.01" step="0.01" required></div>
        </div>
        <div class="form-group"><label>Date</label><input id="e-date" type="date" value="${new Date().toISOString().split('T')[0]}"></div>
        <div class="form-group"><label>Description</label><textarea id="e-desc" placeholder="Optional description..."></textarea></div>
      `, `
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="window._saveExpense()">Save Expense</button>
      `);
    } catch (err) { showToast(err.message, 'error'); }
  };

  window._saveExpense = async function () {
    try {
      await api.post('/expenses', {
        vehicle_id: document.getElementById('e-vehicle').value,
        category: document.getElementById('e-category').value,
        amount: parseFloat(document.getElementById('e-amount').value),
        expense_date: document.getElementById('e-date').value,
        description: document.getElementById('e-desc').value || null
      });
      closeModal();
      showToast('Expense recorded', 'success');
      render();
    } catch (err) { showToast(err.message, 'error'); }
  };

  render();
});
