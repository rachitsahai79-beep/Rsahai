/**
 * API wrapper for Cash Flow Tracker backend
 * Handles all HTTP requests with error handling and auth
 */

const API_BASE = '/api';

// ============================================================================
// HTTP Helper
// ============================================================================

async function apiCall(method, endpoint, body = null, options = {}) {
    /**
     * Make an API call with proper error handling
     * method: 'GET', 'POST', 'PUT', 'DELETE'
     * endpoint: '/entries', '/summary', etc.
     * body: request payload (auto-JSON stringified)
     * returns: parsed response or throws error
     */
    try {
        const url = `${API_BASE}${endpoint}`;
        const config = {
            method,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        };

        if (body && (method === 'POST' || method === 'PUT')) {
            config.body = JSON.stringify(body);
        }

        const response = await fetch(url, config);

        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: response.statusText }));
            throw {
                status: response.status,
                message: error.detail || error.message || 'API Error',
                data: error
            };
        }

        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

// ============================================================================
// Health
// ============================================================================

async function checkHealth() {
    /**
     * Check if API is running
     */
    return await apiCall('GET', '/health');
}

// ============================================================================
// Entries CRUD
// ============================================================================

async function getEntries(filters = {}) {
    /**
     * Get list of entries with optional filters
     * filters: {type, status, date_start, date_end, limit, offset}
     */
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
        if (value) params.append(key, value);
    }

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return await apiCall('GET', `/entries${queryStr}`);
}

async function getEntry(id) {
    /**
     * Get a single entry by ID
     */
    return await apiCall('GET', `/entries/${id}`);
}

async function createEntry(data) {
    /**
     * Create a new entry
     * data: {type, date, category, party, description, planned_amount, actual_amount, status}
     */
    return await apiCall('POST', '/entries', data);
}

async function updateEntry(id, data) {
    /**
     * Update an entry
     * Only provided fields are updated (partial updates)
     */
    return await apiCall('PUT', `/entries/${id}`, data);
}

async function deleteEntry(id) {
    /**
     * Soft-delete an entry
     */
    return await apiCall('DELETE', `/entries/${id}`);
}

async function bulkImportEntries(entries) {
    /**
     * Bulk import multiple entries from CSV
     * entries: array of entry objects
     * returns: {summary: {total_rows, created, failed}, errors: [...]}
     */
    return await apiCall('POST', '/entries/import', { entries });
}

// ============================================================================
// Settings
// ============================================================================

async function getSettings() {
    /**
     * Get app settings
     */
    return await apiCall('GET', '/settings');
}

async function updateSettings(data) {
    /**
     * Update settings
     * data: {opening_balance, company_name, currency_symbol, fiscal_week_start}
     */
    return await apiCall('PUT', '/settings', data);
}

// ============================================================================
// Summary & KPIs
// ============================================================================

async function getSummary(mode = 'day', dateStart = null, dateEnd = null) {
    /**
     * Get cash flow summary (grid data)
     * mode: 'day' or 'week'
     * returns: {mode, date_start, date_end, weeks: [{week_start, days: [...], week_total}]}
     */
    const params = new URLSearchParams();
    params.append('mode', mode);
    if (dateStart) params.append('date_start', dateStart);
    if (dateEnd) params.append('date_end', dateEnd);

    return await apiCall('GET', `/summary?${params.toString()}`);
}

async function getKPIs(dateStart = null, dateEnd = null) {
    /**
     * Get key performance indicators
     * returns: {opening_balance, total_planned_inflow, total_actual_inflow, ...}
     */
    const params = new URLSearchParams();
    if (dateStart) params.append('date_start', dateStart);
    if (dateEnd) params.append('date_end', dateEnd);

    return await apiCall('GET', `/kpi?${params.toString()}`);
}

// ============================================================================
// Categories
// ============================================================================

async function getCategoryTree(type = 'expense') {
    /**
     * Get hierarchical category tree for a given type
     * type: 'expense' or 'income'
     * returns: [{id, key, label, type, parent_id, children: [...]}]
     */
    return await apiCall('GET', `/categories/tree?type=${type}`);
}

async function getCategories(type = null, parentId = null) {
    /**
     * Get flat list of categories with optional filtering
     * returns: [{id, key, label, type, parent_id, is_system}]
     */
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    if (parentId !== null) params.append('parent_id', parentId);

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return await apiCall('GET', `/categories${queryStr}`);
}

// ============================================================================
// Export
// ============================================================================

window.CashFlowAPI = {
    checkHealth,
    getEntries, getEntry, createEntry, updateEntry, deleteEntry, bulkImportEntries,
    getSettings, updateSettings,
    getSummary, getKPIs,
    getCategoryTree, getCategories
};
