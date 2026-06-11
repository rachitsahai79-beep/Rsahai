/**
 * Settings page - app configuration
 */

// Use window.CashFlowAPI and window.CashFlowUtils directly

async function loadSettings() {
    /**
     * Load and render settings page
     */
    const appContent = document.getElementById('app-content');

    try {
        const settings = await window.CashFlowAPI.getSettings();

        let html = '<h2>Settings</h2>';

        html += `
            <form id="settings-form" onsubmit="submitSettingsForm(event)" class="settings-form">
                <div class="form-group">
                    <label>Opening Balance (₹)</label>
                    <input type="text" name="opening_balance" value="${window.CashFlowUtils.formatINR(settings.opening_balance || 0)}" placeholder="₹0">
                    <small>Initial cash position for cash flow calculations</small>
                </div>

                <div class="form-group">
                    <label>Company Name</label>
                    <input type="text" name="company_name" value="${settings.company_name || ''}" placeholder="e.g., Quench Chargers">
                    <small>Used in reports and exports</small>
                </div>

                <div class="form-group">
                    <label>Currency Symbol</label>
                    <input type="text" name="currency_symbol" value="${settings.currency_symbol || '₹'}" placeholder="₹" maxlength="5">
                    <small>Display currency in grid and reports</small>
                </div>

                <div class="form-group">
                    <label>Fiscal Week Start</label>
                    <select name="fiscal_week_start">
                        <option value="Monday" ${settings.fiscal_week_start === 'Monday' ? 'selected' : ''}>Monday</option>
                        <option value="Tuesday" ${settings.fiscal_week_start === 'Tuesday' ? 'selected' : ''}>Tuesday</option>
                        <option value="Wednesday" ${settings.fiscal_week_start === 'Wednesday' ? 'selected' : ''}>Wednesday</option>
                        <option value="Thursday" ${settings.fiscal_week_start === 'Thursday' ? 'selected' : ''}>Thursday</option>
                        <option value="Friday" ${settings.fiscal_week_start === 'Friday' ? 'selected' : ''}>Friday</option>
                        <option value="Saturday" ${settings.fiscal_week_start === 'Saturday' ? 'selected' : ''}>Saturday</option>
                        <option value="Sunday" ${settings.fiscal_week_start === 'Sunday' ? 'selected' : ''}>Sunday</option>
                    </select>
                    <small>Week grouping in cash flow grid</small>
                </div>

                <button type="submit" class="btn btn-primary">Save Settings</button>
            </form>

            <hr style="margin: var(--spacing-lg) 0; border: none; border-top: 1px solid var(--color-border);">

            <h3>Diagnostics</h3>
            <div class="diagnostics">
                <p><strong>API Status:</strong> <span id="api-status">Checking...</span></p>
                <p><strong>Database:</strong> SQLite (cashflow.db)</p>
                <p><strong>Frontend:</strong> Vanilla HTML/CSS/JS (no build tools)</p>
            </div>
        `;

        appContent.innerHTML = html;

        // Check API status
        try {
            await window.CashFlowAPI.checkHealth();
            document.getElementById('api-status').textContent = '✅ Connected';
        } catch {
            document.getElementById('api-status').textContent = '❌ Error';
        }
    } catch (error) {
        console.error('Load settings error:', error);
        appContent.innerHTML = `<p class="error">Error loading settings: ${error.message}</p>`;
    }
}

async function submitSettingsForm(event) {
    /**
     * Save settings form
     */
    event.preventDefault();

    const form = event.target;
    const data = {
        opening_balance: window.CashFlowUtils.parseINR(form.opening_balance.value),
        company_name: form.company_name.value,
        currency_symbol: form.currency_symbol.value,
        fiscal_week_start: form.fiscal_week_start.value
    };

    try {
        await window.CashFlowAPI.updateSettings(data);
        window.CashFlowUtils.showToast('Settings saved successfully', 'success');
        await loadSettings();
    } catch (error) {
        window.CashFlowUtils.showToast('Error saving settings: ' + error.message, 'error');
    }
}

// Export
window.loadSettings = loadSettings;
window.submitSettingsForm = submitSettingsForm;


// Category Management in Settings
async function loadCategoryManager() {
    try {
        const response = await fetch('/api/categories');
        if (!response.ok) throw new Error('Failed to load categories');
        
        const data = await response.json();
        const categories = data.categories || [];
        
        // Group by type
        const expenses = categories.filter(c => c.type === 'expense' && !c.is_system);
        const incomes = categories.filter(c => c.type === 'income' && !c.is_system);
        
        let html = '<h3>Custom Categories</h3>';
        
        // Expense categories
        html += `
            <div class="category-section">
                <h4>📉 Expense Categories (${expenses.length})</h4>
                <div class="category-list">
        `;
        expenses.forEach(cat => {
            html += `
                <div class="category-item">
                    <span>${cat.label}</span>
                    <button class="btn-delete" onclick="deleteCategory(${cat.id})">✕</button>
                </div>
            `;
        });
        html += `
                </div>
                <button class="btn btn-primary" onclick="showAddCategoryForm('expense')">+ Add Expense Category</button>
            </div>
        `;
        
        // Income categories
        html += `
            <div class="category-section">
                <h4>📈 Income Categories (${incomes.length})</h4>
                <div class="category-list">
        `;
        incomes.forEach(cat => {
            html += `
                <div class="category-item">
                    <span>${cat.label}</span>
                    <button class="btn-delete" onclick="deleteCategory(${cat.id})">✕</button>
                </div>
            `;
        });
        html += `
                </div>
                <button class="btn btn-primary" onclick="showAddCategoryForm('income')">+ Add Income Category</button>
            </div>
        `;
        
        const container = document.getElementById('category-manager');
        if (container) {
            container.innerHTML = html;
        }
    } catch (error) {
        console.error('Category manager error:', error);
    }
}

async function deleteCategory(categoryId) {
    if (!confirm('Delete this category?')) return;
    
    try {
        const response = await fetch(`/api/categories/${categoryId}`, {
            method: 'DELETE'
        });
        
        if (!response.ok) throw new Error('Failed to delete');
        showToast('Category deleted', 'success');
        loadCategoryManager();
    } catch (error) {
        showToast('Error: ' + error.message, 'error');
    }
}

function showAddCategoryForm(type) {
    const label = prompt(`Enter name for new ${type} category:`);
    if (!label) return;
    
    addCategory(type, label);
}

async function addCategory(type, label) {
    try {
        const response = await fetch(`/api/categories?type=${type}&label=${encodeURIComponent(label)}`, {
            method: 'POST'
        });
        
        if (!response.ok) throw new Error('Failed to create');
        showToast('Category created', 'success');
        loadCategoryManager();
    } catch (error) {
        showToast('Error: ' + error.message, 'error');
    }
}

// Load categories when settings open
const originalLoadSettings = window.loadSettings;
window.loadSettings = function() {
    originalLoadSettings?.apply(this, arguments);
    setTimeout(loadCategoryManager, 500);
};
