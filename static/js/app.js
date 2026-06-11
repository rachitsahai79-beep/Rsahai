/**
 * Main application logic - SPA router and page management
 * Handles page navigation, nav bar updates, and page loading
 */

// Use window.CashFlowUtils and window.CashFlowAPI directly to avoid duplicate declarations

// Current page state
let currentPage = 'dashboard';

// Grid expansion state - tracks which rows are expanded
let gridExpandedRows = {};

// ============================================================================
// Page Navigation
// ============================================================================

async function navigateTo(page) {
    /**
     * Navigate to a page and render it
     */
    currentPage = page;
    window.currentPage = page;  // Also set on window object for access from other modules

    // Update nav highlight
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    const activeNav = document.getElementById(`nav-${page}`);
    if (activeNav) activeNav.classList.add('active');

    // Clear content
    const appContent = document.getElementById('app-content');
    appContent.innerHTML = '<div class="text-center"><p>Loading...</p></div>';

    // Load page
    try {
        switch (page) {
            case 'dashboard':
                await loadDashboard();
                break;
            case 'expenses':
                await loadExpenses();
                break;
            case 'inflows':
                await loadInflows();
                break;
            case 'import-entries':
                await loadImportEntries();
                break;
            case 'reconcile':
                await loadReconcile();
                break;
            case 'audit':
                await loadAudit();
                break;
            case 'forecast':
                await loadForecast();
                break;
            case 'charts':
                await loadCharts();
                break;
            case 'comparison':
                await loadComparison();
                break;
            case 'settings':
                await loadSettings();
                break;
            default:
                appContent.innerHTML = '<p>Page not found</p>';
        }
    } catch (error) {
        console.error('Navigation error:', error);
        showToast('Error loading page: ' + error.message, 'error');
        appContent.innerHTML = '<p>Error loading page. Check console.</p>';
    }
}

// ============================================================================
// Dashboard Page
// ============================================================================

function computeCategoryBreakdown(entries, entryType, amountType = 'planned') {
    /**
     * Compute sum of amounts by parent category
     * Returns array of {category: label, amount: formatted string}
     * amountType: 'planned' or 'actual'
     */
    if (!entries || entries.length === 0) return [];

    const cache = window.CategoryCache;
    const breakdown = {};

    for (const entry of entries) {
        if (entry.type !== entryType) continue;

        // Get parent category ID
        let parentId = null;
        if (entry.category_id && cache.findCategoryById) {
            const cat = cache.findCategoryById(entry.category_id, entryType);
            if (cat && cat.parent_id) {
                parentId = cat.parent_id;
            } else if (cat) {
                // If no parent, use the category itself (it's a parent)
                parentId = cat.id;
            }
        }

        if (!parentId) continue;

        // Get parent category label
        const parentCat = cache.findCategoryById(parentId, entryType);
        if (!parentCat) continue;

        const amount = amountType === 'actual' ? (entry.actual_amount || 0) : entry.planned_amount;
        breakdown[parentId] = (breakdown[parentId] || 0) + amount;
    }

    // Convert to array and format
    const result = [];
    for (const [parentId, amount] of Object.entries(breakdown)) {
        const parentCat = cache.findCategoryById(parseInt(parentId), entryType);
        if (parentCat) {
            result.push({
                category: parentCat.label,
                amount: window.CashFlowUtils.formatINR(amount)
            });
        }
    }

    // Sort by category name
    return result.sort((a, b) => a.category.localeCompare(b.category));
}

async function loadDashboard() {
    /**
     * Load and render dashboard with KPI strip and cash flow grid
     */
    const appContent = document.getElementById('app-content');

    try {
        // Initialize category cache and fetch entries for breakdown computation
        await window.CategoryCache.initialize();

        // Fetch KPIs and summary
        const utils = window.CashFlowUtils;
        const api = window.CashFlowAPI;
        window.todayDate = utils.todayISO();  // Store globally
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const dateStart = thirtyDaysAgo.toISOString().split('T')[0];

        const [kpis, summary, expenseEntries, incomeEntries] = await Promise.all([
            api.getKPIs(),
            api.getSummary('current_week'),  // Load this week's view by default
            api.getEntries({ type: 'expense', limit: 1000 }),
            api.getEntries({ type: 'income', limit: 1000 })
        ]);

        // Compute category breakdowns
        const expenseBreakdown = computeCategoryBreakdown(expenseEntries.entries || [], 'expense', 'planned');
        const actualExpenseBreakdown = computeCategoryBreakdown(expenseEntries.entries || [], 'expense', 'actual');
        const incomeBreakdown = computeCategoryBreakdown(incomeEntries.entries || [], 'income', 'planned');
        const actualIncomeBreakdown = computeCategoryBreakdown(incomeEntries.entries || [], 'income', 'actual');

        // Render KPI strip
        let kpiHTML = '<div class="kpi-strip">';

        kpiHTML += renderKPICard('Opening Balance', utils.formatINR(kpis.opening_balance), 'editable', 'primary');
        kpiHTML += renderKPICard('Planned Inflow', utils.formatINR(kpis.total_planned_inflow), '', 'primary', incomeBreakdown);
        kpiHTML += renderKPICard('Actual Inflow', utils.formatINR(kpis.total_actual_inflow), '', 'success', actualIncomeBreakdown);
        kpiHTML += renderKPICard('Planned Outflow', utils.formatINR(kpis.total_planned_outflow), '', 'danger', expenseBreakdown);
        kpiHTML += renderKPICard('Actual Outflow', utils.formatINR(kpis.total_actual_outflow), '', 'danger', actualExpenseBreakdown);
        kpiHTML += renderKPICard('Cash in Hand', utils.formatINR(kpis.cash_in_hand), '', kpis.cash_in_hand >= 0 ? 'success' : 'danger');

        if (kpis.total_alerts > 0) {
            kpiHTML += renderKPICard('⚠️ Alerts', kpis.total_alerts.toString(), 'alert', 'danger');
        }

        kpiHTML += '</div>';

        // Render grid controls with date range selector
        let gridHTML = '<div class="grid-controls">';
        gridHTML += '<h2>Cash Flow Grid</h2>';
        gridHTML += '<div class="grid-date-selector">';
        gridHTML += '<div class="date-input-group">';
        gridHTML += '<label>From:</label>';
        gridHTML += '<input type="date" id="date-start" value="' + dateStart + '" onchange="applyCustomDateRange()">';
        gridHTML += '</div>';
        gridHTML += '<div class="date-input-group">';
        gridHTML += '<label>To:</label>';
        gridHTML += '<input type="date" id="date-end" value="' + window.todayDate + '" onchange="applyCustomDateRange()">';
        gridHTML += '</div>';
        gridHTML += '<button class="btn btn-secondary" onclick="switchGridMode(\'today\')">Today</button>';
        gridHTML += '<button class="btn btn-primary active" onclick="switchGridMode(\'current_week\')">This Week</button>';
        gridHTML += '</div>';
        gridHTML += '</div>';

        // Store grid data globally for expansion toggle
        window.gridSummary = summary;
        window.gridAllEntries = [...(expenseEntries.entries || []), ...(incomeEntries.entries || [])];

        // Render grid table
        gridHTML += renderCashFlowGrid(summary, window.todayDate, window.gridAllEntries);

        appContent.innerHTML = kpiHTML + gridHTML;

        // Attach event listeners
        const openingBalanceElement = appContent.querySelector('.kpi-value.editable');
        if (openingBalanceElement) {
            openingBalanceElement.onclick = editOpeningBalance;
        }
    } catch (error) {
        console.error('Dashboard error:', error);
        appContent.innerHTML = `<p class="error">Error loading dashboard: ${error.message}</p>`;
    }
}

function renderKPICard(label, value, classes = '', color = 'primary', breakdown = null) {
    /**
     * Render a KPI card with optional category breakdown tooltip
     * breakdown: array of {category, amount} objects
     */
    const cssClasses = `kpi-card ${color} ${classes}`;
    let breakdownHTML = '';

    if (breakdown && breakdown.length > 0) {
        const breakdownStr = breakdown
            .map(item => `<div class="breakdown-item"><span class="cat-name">${item.category}:</span> <span class="cat-amount">${item.amount}</span></div>`)
            .join('');
        breakdownHTML = `<div class="breakdown-tooltip"><strong>Breakdown:</strong>${breakdownStr}</div>`;
    }

    return `
        <div class="${cssClasses}" ${breakdown ? 'data-has-breakdown="true"' : ''}>
            <div class="kpi-label">${label}</div>
            <div class="kpi-value ${classes}" ${classes === 'editable' ? 'onclick="editOpeningBalance()"' : ''}>${value}</div>
            ${breakdownHTML}
        </div>
    `;
}

function computeDailyBreakdown(entries, date, entryType, amountType = 'planned') {
    /**
     * Compute breakdown by category for a specific date
     * Returns: {parentId: amount, ...}
     */
    if (!entries) return {};

    const cache = window.CategoryCache;
    const breakdown = {};

    for (const entry of entries) {
        if (entry.type !== entryType || entry.date !== date) continue;

        // Get parent category
        let parentId = null;
        if (entry.category_id && cache.findCategoryById) {
            const cat = cache.findCategoryById(entry.category_id, entryType);
            if (cat && cat.parent_id) {
                parentId = cat.parent_id;
            } else if (cat) {
                parentId = cat.id;
            }
        }

        if (!parentId) continue;

        const amount = amountType === 'actual' ? (entry.actual_amount || 0) : entry.planned_amount;
        breakdown[parentId] = (breakdown[parentId] || 0) + amount;
    }

    return breakdown;
}

function toggleRowExpansion(rowKey) {
    /**
     * Toggle expansion of a grid row to show category breakdown
     * Uses global variables: window.gridSummary, window.gridAllEntries, window.todayDate
     */
    // Get globals
    const summary = window.gridSummary;
    const allEntries = window.gridAllEntries;
    const todayDate = window.todayDate;

    if (!summary || !allEntries) {
        console.error('Grid data not initialized');
        return;
    }

    const parentRow = document.querySelector(`tr[data-grid-row="${rowKey}"]`);

    if (!parentRow) {
        console.error('Parent row not found:', rowKey);
        return;
    }

    const isExpanded = gridExpandedRows[rowKey];

    if (isExpanded) {
        // Collapse: remove child rows
        gridExpandedRows[rowKey] = false;
        let nextRow = parentRow.nextElementSibling;
        while (nextRow && nextRow.hasAttribute('data-grid-child') && nextRow.dataset.gridParent === rowKey) {
            const toDelete = nextRow;
            nextRow = nextRow.nextElementSibling;
            toDelete.remove();
        }
        // Update chevron
        const chevron = parentRow.querySelector('.grid-chevron');
        if (chevron) chevron.classList.remove('expanded');
    } else {
        // Expand: create and insert child rows
        gridExpandedRows[rowKey] = true;
        const cache = window.CategoryCache;

        // Determine entry type based on row key
        const entryType = (rowKey.includes('inflow') || rowKey.includes('income')) ? 'income' : 'expense';
        const amountType = rowKey.includes('actual') ? 'actual' : 'planned';

        console.log(`Expanding ${rowKey}: entryType=${entryType}, amountType=${amountType}`);

        // Collect all unique categories and dates
        const categoryDateMap = {};  // categoryName -> {date -> amount}

        for (const entry of allEntries) {
            if (entry.type !== entryType) continue;

            console.log(`Processing entry:`, entry);

            // Get parent category
            let parentId = null;
            if (entry.category_id && cache.findCategoryById) {
                const cat = cache.findCategoryById(entry.category_id, entryType);
                console.log(`Found category for ID ${entry.category_id}:`, cat);
                if (cat && cat.parent_id) {
                    parentId = cat.parent_id;
                } else if (cat) {
                    parentId = cat.id;
                }
            } else {
                console.log(`Entry has no category_id:`, entry);
            }

            if (!parentId) continue;

            const parentCat = cache.findCategoryById(parentId, entryType);
            if (!parentCat) continue;

            const catName = parentCat.label;
            const amount = amountType === 'actual' ? (entry.actual_amount || 0) : entry.planned_amount;

            if (!categoryDateMap[catName]) {
                categoryDateMap[catName] = {};
            }
            categoryDateMap[catName][entry.date] = (categoryDateMap[catName][entry.date] || 0) + amount;
        }

        console.log(`Category map for ${rowKey}:`, categoryDateMap);

        // Create one row per category
        let insertAfter = parentRow;
        for (const [catName, dateMap] of Object.entries(categoryDateMap)) {
            const tr = document.createElement('tr');
            tr.className = 'grid-row-child';
            tr.setAttribute('data-grid-child', 'true');
            tr.setAttribute('data-grid-parent', rowKey);

            let html = `<td><span class="grid-row-label grid-child-label">${catName}</span></td>`;

            // Add cells for each day in the grid
            for (const week of summary.weeks) {
                for (const day of week.days) {
                    const catAmount = dateMap[day.date] || 0;
                    const dayDate = new Date(day.date);
                    const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;
                    const isToday = day.date === todayDate;

                    let cellClass = '';
                    if (isWeekend) cellClass += ' grid-weekend';
                    if (isToday) cellClass += ' grid-today';

                    html += `<td class="${cellClass}">${window.CashFlowUtils.formatINR(catAmount)}</td>`;
                }
                html += '<td></td>'; // Week total column (empty for children)
            }

            tr.innerHTML = html;
            insertAfter.after(tr);
            insertAfter = tr;
        }

        // Update chevron
        const chevron = parentRow.querySelector('.grid-chevron');
        if (chevron) chevron.classList.add('expanded');
    }
}

function renderCashFlowGrid(summary, todayDate = null, allEntries = null) {
    /**
     * Render the cash flow grid table with expandable rows
     */
    if (!summary || !summary.weeks || summary.weeks.length === 0) {
        return '<p>No data available</p>';
    }

    if (!todayDate) todayDate = window.todayDate || window.CashFlowUtils.todayISO();

    let html = '<div class="grid-container"><table class="grid-table"><thead><tr>';

    // Header: Row label column
    html += '<th>Metric</th>';

    // Header: Date columns
    const firstWeek = summary.weeks[0];
    let currentWeek = null;

    for (const week of summary.weeks) {
        const weekStart = new Date(week.week_start);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 6);

        for (const day of week.days) {
            const isToday = day.date === todayDate;
            const dayDate = new Date(day.date);
            const dayName = dayDate.toLocaleDateString('en-IN', { weekday: 'short' });
            const dayNum = dayDate.getDate();
            const monthName = dayDate.toLocaleDateString('en-IN', { month: 'short' });
            const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;  // 0=Sunday, 6=Saturday

            let classes = isWeekend ? 'grid-weekend' : '';
            if (isToday) classes += ' grid-today';

            html += `<th class="${classes}" title="${day.date}">${monthName}<br/>${dayNum} ${dayName}</th>`;
        }

        // Week total column
        html += '<th class="grid-week-header">Week Total</th>';
    }

    html += '</tr></thead><tbody>';

    // Rows: Opening Balance, Planned Inflow, Actual Inflow, etc.
    const rows = [
        { label: 'Opening Balance', key: 'opening_balance' },
        { label: 'Planned Inflow', key: 'planned_inflow' },
        { label: 'Actual Inflow', key: 'actual_inflow' },
        { label: 'Planned Outflow', key: 'planned_outflow' },
        { label: 'Actual Outflow', key: 'actual_outflow' },
        { label: 'Planned Closing', key: 'planned_closing' },
        { label: 'Actual Closing', key: 'actual_closing' }
    ];

    for (const row of rows) {
        // Check if this row should be expandable (has inflow/outflow data with categories)
        const isExpandable = ['planned_inflow', 'actual_inflow', 'planned_outflow', 'actual_outflow'].includes(row.key);
        const chevron = isExpandable ? `<span class="grid-chevron" style="margin-right: 8px; cursor: pointer; display: inline-block; user-select: none;" onclick="event.stopPropagation(); window.toggleRowExpansion('${row.key}'); return false;">▶</span>` : '';
        const rowLabelClass = isExpandable ? 'grid-row-parent' : '';
        const rowClickHandler = isExpandable ? `style="cursor: pointer;" onclick="window.toggleRowExpansion('${row.key}'); return false;"` : '';

        html += `<tr data-grid-row="${row.key}" ${rowClickHandler}><td><span class="grid-row-label ${rowLabelClass}">${chevron}${row.label}</span></td>`;

        for (const week of summary.weeks) {
            for (const day of week.days) {
                const value = day[row.key];
                const isToday = day.date === todayDate;
                const dayDate = new Date(day.date);
                const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;

                let classes = isWeekend ? 'grid-weekend' : '';
                if (isToday) classes += ' grid-today';

                html += `<td class="${classes}">${window.CashFlowUtils.formatINR(value)}</td>`;
            }

            // Week total
            if (week.week_total) {
                const value = week.week_total[row.key];
                html += `<td class="grid-week-header">${window.CashFlowUtils.formatINR(value)}</td>`;
            }
        }

        html += '</tr>';
    }

    html += '</tbody></table></div>';
    return html;
}

async function switchGridMode(mode) {
    /**
     * Switch between view modes: today, current_week, or custom date range
     */
    const buttons = document.querySelectorAll('.grid-date-selector .btn');
    if (buttons.length > 0) {
        buttons.forEach(b => b.classList.remove('active'));
        if (event && event.target) event.target.classList.add('active');
    }

    try {
        // Mode determines date range automatically via API
        const summary = await window.CashFlowAPI.getSummary(mode);
        const gridHTML = renderCashFlowGrid(summary, window.todayDate);
        const tableMatch = gridHTML.match(/<table[^>]*>[\s\S]*<\/table>/);
        if (tableMatch) {
            const gridContainer = document.querySelector('.grid-container');
            gridContainer.innerHTML = tableMatch[0];
        }
    } catch (error) {
        window.CashFlowUtils.showToast('Error loading grid: ' + error.message, 'error');
    }
}

async function applyCustomDateRange() {
    /**
     * Apply custom date range from date inputs
     */
    const dateStart = document.getElementById('date-start')?.value;
    const dateEnd = document.getElementById('date-end')?.value;

    if (!dateStart || !dateEnd) {
        window.CashFlowUtils.showToast('Please select both start and end dates', 'warning');
        return;
    }

    // Validate date range
    const startDate = new Date(dateStart);
    const endDate = new Date(dateEnd);
    if (startDate > endDate) {
        window.CashFlowUtils.showToast('Start date must be before end date', 'warning');
        return;
    }

    try {
        const api = window.CashFlowAPI;
        // Default to week view for custom ranges
        const summary = await api.getSummary('week', dateStart, dateEnd);
        const gridHTML = renderCashFlowGrid(summary, window.todayDate);
        const tableMatch = gridHTML.match(/<table[^>]*>[\s\S]*<\/table>/);
        if (tableMatch) {
            const gridContainer = document.querySelector('.grid-container');
            gridContainer.innerHTML = tableMatch[0];
        }
    } catch (error) {
        window.CashFlowUtils.showToast('Error loading custom range: ' + error.message, 'error');
    }
}

async function editOpeningBalance() {
    /**
     * Edit opening balance inline
     */
    const element = event.currentTarget;
    const currentValue = element.textContent;
    const numericValue = parseInt(currentValue.replace(/[^0-9]/g, '')) || 0;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'kpi-input';
    input.value = window.CashFlowUtils.formatINR(numericValue);

    input.onblur = async () => {
        const newValue = window.CashFlowUtils.parseINR(input.value);
        if (newValue && newValue !== numericValue) {
            try {
                await window.CashFlowAPI.updateSettings({ opening_balance: newValue });
                window.CashFlowUtils.showToast('Opening balance updated', 'success');
                await loadDashboard();
            } catch (error) {
                window.CashFlowUtils.showToast('Error updating balance: ' + error.message, 'error');
            }
        } else {
            await loadDashboard();
        }
    };

    element.replaceWith(input);
    input.focus();
    input.select();
}

// ============================================================================
// Reconciliation Page (Phase 2)
// ============================================================================

async function loadReconcile() {
    // Delegate to the reconciliation module
    return await window.loadReconciliation();
}

// Note: loadExpenses, loadInflows, loadSettings, loadAudit are defined in their respective files
// (expenses.js, inflows.js, settings.js, audit.js)

// ============================================================================
// Initialization
// ============================================================================

async function initApp() {
    /**
     * Initialize the app on page load
     */
    try {
        // Check if API is running
        await window.CashFlowAPI.checkHealth();
        console.log('API health check passed');

        // Default to dashboard
        await navigateTo('dashboard');
    } catch (error) {
        console.error('Init error:', error);
        document.getElementById('app-content').innerHTML = '<p>Failed to connect to API. Is the server running?</p>';
    }
}

// Export functions and state globally so HTML onclick handlers can access them
window.navigateTo = navigateTo;
window.toggleRowExpansion = toggleRowExpansion;
window.switchGridMode = switchGridMode;
window.applyCustomDateRange = applyCustomDateRange;

// Export currentPage as getter/setter so it stays in sync
Object.defineProperty(window, 'currentPage', {
    get: function() { return currentPage; },
    set: function(value) { currentPage = value; }
});

// Start the app when DOM is ready
document.addEventListener('DOMContentLoaded', initApp);
