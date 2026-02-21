// FleetFlow — Core Application (SPA Router, API Client, Auth, Modal, Toast)
(function () {
    'use strict';

    // ─── State ────────────────────────────────────────────────
    const state = {
        token: localStorage.getItem('ff_token'),
        user: JSON.parse(localStorage.getItem('ff_user') || 'null'),
        currentPage: 'dashboard'
    };

    // ─── API Client ───────────────────────────────────────────
    window.api = {
        async request(method, path, body = null) {
            const headers = { 'Content-Type': 'application/json' };
            if (state.token) headers['Authorization'] = `Bearer ${state.token}`;

            const opts = { method, headers };
            if (body) opts.body = JSON.stringify(body);

            const res = await fetch(`/api${path}`, opts);
            const data = await res.json();

            if (!res.ok) {
                if (res.status === 401) {
                    logout();
                    throw new Error('Session expired. Please login again.');
                }
                const details = data.error?.details;
                const detailMsg = details ? details.map(d => d.message).join(', ') : '';
                throw new Error(detailMsg || data.error?.message || `Request failed (${res.status})`);
            }
            return data;
        },
        get: (path) => window.api.request('GET', path),
        post: (path, body) => window.api.request('POST', path, body),
        put: (path, body) => window.api.request('PUT', path, body),
        patch: (path, body) => window.api.request('PATCH', path, body),
        delete: (path) => window.api.request('DELETE', path)
    };

    // ─── XSS Protection — HTML Escape ─────────────────────────
    window.esc = function (str) {
        if (str == null) return '';
        const div = document.createElement('div');
        div.textContent = String(str);
        return div.innerHTML;
    };

    // ─── Auth ─────────────────────────────────────────────────
    const ROLE_LABELS = {
        fleet_manager: 'Fleet Manager',
        dispatcher: 'Dispatcher',
        safety_officer: 'Safety Officer',
        financial_analyst: 'Financial Analyst'
    };

    // ─── Role Permissions Matrix ──────────────────────────────
    // Pages each role can access and what actions they can perform
    const ROLE_PERMISSIONS = {
        fleet_manager: {
            pages: ['dashboard', 'vehicles', 'drivers', 'trips', 'maintenance', 'expenses', 'analytics'],
            actions: {
                vehicles: ['view', 'create', 'edit', 'delete', 'status'],
                drivers: ['view', 'create', 'edit', 'delete', 'status'],
                trips: ['view', 'create', 'start', 'complete', 'cancel'],
                maintenance: ['view', 'create', 'complete'],
                expenses: ['view', 'create'],
                analytics: ['view']
            },
            dashboardFocus: 'fleet_overview'
        },
        dispatcher: {
            pages: ['dashboard', 'vehicles', 'drivers', 'trips'],
            actions: {
                vehicles: ['view'],
                drivers: ['view'],
                trips: ['view', 'create', 'start', 'complete', 'cancel'],
                maintenance: [],
                expenses: [],
                analytics: []
            },
            dashboardFocus: 'trip_operations'
        },
        safety_officer: {
            pages: ['dashboard', 'drivers', 'vehicles', 'trips', 'maintenance'],
            actions: {
                vehicles: ['view'],
                drivers: ['view', 'status'],
                trips: ['view'],
                maintenance: ['view', 'create', 'complete'],
                expenses: [],
                analytics: []
            },
            dashboardFocus: 'driver_safety'
        },
        financial_analyst: {
            pages: ['dashboard', 'expenses', 'analytics', 'maintenance', 'vehicles'],
            actions: {
                vehicles: ['view'],
                drivers: [],
                trips: [],
                maintenance: ['view'],
                expenses: ['view', 'create'],
                analytics: ['view']
            },
            dashboardFocus: 'financial_overview'
        }
    };

    function setAuth(token, user) {
        state.token = token;
        state.user = user;
        localStorage.setItem('ff_token', token);
        localStorage.setItem('ff_user', JSON.stringify(user));
    }

    function logout() {
        state.token = null;
        state.user = null;
        localStorage.removeItem('ff_token');
        localStorage.removeItem('ff_user');
        document.getElementById('app').classList.add('hidden');
        document.getElementById('auth-screen').classList.remove('hidden');
        document.getElementById('login-form').classList.remove('hidden');
        document.getElementById('register-form').classList.add('hidden');
        document.getElementById('forgot-form').classList.add('hidden');
    }

    function showApp() {
        document.getElementById('auth-screen').classList.add('hidden');
        document.getElementById('app').classList.remove('hidden');
        document.getElementById('user-name').textContent = state.user.full_name || state.user.email;
        document.getElementById('user-role').textContent = ROLE_LABELS[state.user.role] || state.user.role;
        document.getElementById('user-avatar').textContent = (state.user.full_name || state.user.email)[0].toUpperCase();

        // Apply role-based sidebar visibility
        const perms = ROLE_PERMISSIONS[state.user.role];
        if (perms) {
            document.querySelectorAll('.nav-item').forEach(item => {
                const page = item.dataset.page;
                if (perms.pages.includes(page)) {
                    item.style.display = '';
                } else {
                    item.style.display = 'none';
                }
            });
        }

        // Navigate to first allowed page (dashboard if allowed, else first in list)
        const firstPage = perms && perms.pages.includes('dashboard') ? 'dashboard' : (perms ? perms.pages[0] : 'dashboard');
        navigateTo(firstPage);
    }

    // ─── Auth Event Handlers ──────────────────────────────────
    document.getElementById('login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = document.getElementById('auth-error');
        errEl.classList.add('hidden');
        const btn = document.getElementById('login-btn');
        btn.disabled = true;
        btn.textContent = 'Signing in...';

        try {
            const data = await api.post('/auth/login', {
                email: document.getElementById('login-email').value,
                password: document.getElementById('login-password').value
            });
            setAuth(data.data.token, data.data.user);
            showApp();
        } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Sign In';
        }
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = document.getElementById('reg-error');
        errEl.classList.add('hidden');
        const btn = document.getElementById('reg-btn');
        btn.disabled = true;
        btn.textContent = 'Creating...';

        try {
            const data = await api.post('/auth/register', {
                full_name: document.getElementById('reg-name').value,
                email: document.getElementById('reg-email').value,
                password: document.getElementById('reg-password').value,
                role: document.getElementById('reg-role').value
            });
            setAuth(data.data.token, data.data.user);
            showApp();
        } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Create Account';
        }
    });

    document.getElementById('show-register').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('login-form').classList.add('hidden');
        document.getElementById('forgot-form').classList.add('hidden');
        document.getElementById('register-form').classList.remove('hidden');
    });

    document.getElementById('show-login').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('register-form').classList.add('hidden');
        document.getElementById('forgot-form').classList.add('hidden');
        document.getElementById('login-form').classList.remove('hidden');
    });

    // Forgot Password
    document.getElementById('forgot-password').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('login-form').classList.add('hidden');
        document.getElementById('register-form').classList.add('hidden');
        document.getElementById('forgot-form').classList.remove('hidden');
    });

    document.getElementById('back-to-login').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('forgot-form').classList.add('hidden');
        document.getElementById('login-form').classList.remove('hidden');
    });

    document.getElementById('forgot-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const msgEl = document.getElementById('forgot-msg');
        msgEl.textContent = 'If this email is registered, a password reset link has been sent.';
        msgEl.style.color = '#22c55e';
        msgEl.classList.remove('hidden');
    });

    document.getElementById('logout-btn').addEventListener('click', logout);

    // ─── Mobile Menu ──────────────────────────────────────────
    document.getElementById('mobile-menu-btn').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });

    // ─── Router ───────────────────────────────────────────────
    const pages = {};

    window.registerPage = function (name, renderFn) {
        pages[name] = renderFn;
    };

    window.navigateTo = function (page) {
        state.currentPage = page;

        // Update nav
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.page === page);
        });

        // Update title
        const titles = {
            dashboard: 'Dashboard',
            vehicles: 'Vehicles',
            drivers: 'Drivers',
            trips: 'Trips',
            maintenance: 'Maintenance',
            expenses: 'Expenses',
            analytics: 'Analytics'
        };
        document.getElementById('page-title').textContent = titles[page] || page;

        // Render page immediately — no artificial delay
        const content = document.getElementById('page-content');

        // Close mobile sidebar
        document.getElementById('sidebar').classList.remove('open');

        if (pages[page]) {
            pages[page](content);
        } else {
            content.innerHTML = `<div class="empty-state"><h4>Page not found</h4><p>The page "${page}" is not available.</p></div>`;
        }
    };

    // Nav click handlers
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo(item.dataset.page);
        });
    });

    // ─── Modal System ─────────────────────────────────────────
    window.openModal = function (title, bodyHTML, footerHTML) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-body').innerHTML = bodyHTML;
        document.getElementById('modal-footer').innerHTML = footerHTML || '';
        document.getElementById('modal-overlay').classList.remove('hidden');
    };

    window.closeModal = function () {
        document.getElementById('modal-overlay').classList.add('hidden');
    };

    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
        if (e.target === e.currentTarget) closeModal();
    });

    // ─── Toast System ─────────────────────────────────────────
    window.showToast = function (message, type = 'info') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `<span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('toast-exit');
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    };

    // ─── Helpers ──────────────────────────────────────────────
    window.statusBadge = function (status) {
        const cls = status.toLowerCase().replace(/\s/g, '');
        return `<span class="badge badge-${cls}"><span class="badge-dot"></span>${status}</span>`;
    };

    window.formatDate = function (dateStr) {
        if (!dateStr) return '—';
        return new Date(dateStr).toLocaleDateString('en-IN', {
            year: 'numeric', month: 'short', day: 'numeric'
        });
    };

    window.formatDateTime = function (dateStr) {
        if (!dateStr) return '—';
        return new Date(dateStr).toLocaleString('en-IN', {
            year: 'numeric', month: 'short', day: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    };

    window.formatCurrency = function (amount) {
        return '₹' + parseFloat(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    };

    window.formatNumber = function (num) {
        return parseFloat(num || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
    };

    window.getCurrentUser = function () {
        return state.user;
    };

    window.canEdit = function () {
        return state.user && ['fleet_manager', 'dispatcher'].includes(state.user.role);
    };

    window.isAdmin = function () {
        return state.user && state.user.role === 'fleet_manager';
    };

    // Role-based helpers for page modules
    window.hasPageAccess = function (pageName) {
        if (!state.user) return false;
        const perms = ROLE_PERMISSIONS[state.user.role];
        return perms ? perms.pages.includes(pageName) : false;
    };

    window.canPerformAction = function (module, action) {
        if (!state.user) return false;
        const perms = ROLE_PERMISSIONS[state.user.role];
        if (!perms || !perms.actions[module]) return false;
        return perms.actions[module].includes(action);
    };

    window.getRoleFocus = function () {
        if (!state.user) return 'fleet_overview';
        const perms = ROLE_PERMISSIONS[state.user.role];
        return perms ? perms.dashboardFocus : 'fleet_overview';
    };

    window.getRoleLabel = function () {
        if (!state.user) return '';
        return ROLE_LABELS[state.user.role] || state.user.role;
    };

    // ─── Init ─────────────────────────────────────────────────
    // Defer initial navigation to ensure all page module scripts
    // (dashboard.js, vehicles.js, etc.) have loaded and called registerPage()
    // before we try to navigate. Scripts are loaded synchronously in order,
    // but the IIFE in app.js runs before the subsequent script tags execute.
    window.addEventListener('DOMContentLoaded', () => {
        if (state.token && state.user) {
            showApp();
        }
    });

    // If DOMContentLoaded already fired (scripts loaded after DOM ready),
    // fall back to immediate check
    if (document.readyState !== 'loading') {
        if (state.token && state.user && !document.getElementById('auth-screen').classList.contains('hidden') === false) {
            // Already handled by DOMContentLoaded
        } else if (state.token && state.user) {
            // DOMContentLoaded already fired, defer to next microtask
            // so page scripts below us in the HTML can execute first
            setTimeout(() => {
                if (Object.keys(pages).length > 0 && document.getElementById('app').classList.contains('hidden')) {
                    showApp();
                }
            }, 0);
        }
    }
})();
