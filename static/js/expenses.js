/**
 * Expenses page - list, add, edit, delete expenses
 */

// Use window.CashFlowAPI and window.EntryForm directly

async function loadExpenses() {
    /**
     * Load and render expenses page
     */
    const appContent = document.getElementById('app-content');

    try {
        // Initialize category cache (fetches category tree if not already loaded)
        await window.CategoryCache.initialize();

        // Fetch expenses
        const response = await window.CashFlowAPI.getEntries({
            type: 'expense',
            limit: 200
        });

        const entries = response.entries || [];

        // Render page
        let html = '<h2>Expenses</h2>';

        html += '<div class="list-controls">';
        html += '<button class="btn btn-primary" onclick="window.EntryForm.openEntryForm(\'expense\')">+ Add Expense</button>';
        html += '</div>';

        // Category filters - dynamic from hierarchy
        const rootCategories = window.CategoryCache.getRootCategories('expense');

        html += '<div class="filter-chips">';
        html += '<span class="chip active" onclick="filterExpensesByCategory(null)" data-category-id="">All</span>';
        for (const cat of rootCategories) {
            html += `<span class="chip" onclick="filterExpensesByCategory(${cat.id})" data-category-id="${cat.id}">${cat.label}</span>`;
        }
        html += '</div>';

        // Missed expenses warning
        const missedExpenses = entries.filter(e => e.status === 'missed');
        if (missedExpenses.length > 0) {
            html += `<div class="alert alert-warning" style="padding: var(--spacing-md); background-color: #fff3cd; border-left: 4px solid #f39c12; margin-bottom: var(--spacing-md);">
                ⚠️ <strong>${missedExpenses.length} missed payments</strong> - Review and follow up
            </div>`;
        }

        // Table
        html += '<div id="expenses-table">';
        html += window.EntryForm.renderEntryTable(entries, 'expense');
        html += '</div>';

        appContent.innerHTML = html;

        // Attach filter handlers
        window.currentExpenseData = entries;

        // Restore filter from localStorage
        const savedFilter = localStorage.getItem('cashflow_expense_filter');
        if (savedFilter) {
            const categoryId = savedFilter === 'null' ? null : parseInt(savedFilter);
            if (categoryId) {
                const chip = document.querySelector(`.filter-chips .chip[data-category-id="${categoryId}"]`);
                if (chip) {
                    filterExpensesByCategory(categoryId);
                }
            }
        }
    } catch (error) {
        console.error('Load expenses error:', error);
        appContent.innerHTML = `<p class="error">Error loading expenses: ${error.message}</p>`;
    }
}

function filterExpensesByCategory(categoryId) {
    /**
     * Filter expenses by parent category ID (null = show all)
     * Filters entries to show only those in the selected parent category and its children
     */
    const data = window.currentExpenseData || [];

    let filtered = data;
    if (categoryId !== null && categoryId !== undefined && categoryId !== '') {
        // Get all children of this parent category (including the parent itself)
        const categoryIds = window.CategoryCache.getCategoryAndChildren(categoryId, 'expense');
        // Filter entries that have category_id in the child list, or legacy category string match
        filtered = data.filter(e => {
            if (e.category_id && categoryIds.includes(e.category_id)) {
                return true;
            }
            // Fallback for legacy entries: check if category matches parent key
            return false;
        });
    }

    // Update chip selection
    document.querySelectorAll('.filter-chips .chip').forEach(chip => {
        chip.classList.remove('active');
    });
    if (event && event.target) {
        event.target.classList.add('active');
    }

    // Save filter selection to localStorage
    const selectedCategoryId = categoryId || null;
    localStorage.setItem('cashflow_expense_filter', selectedCategoryId);

    // Update table
    const tableDiv = document.getElementById('expenses-table');
    tableDiv.innerHTML = window.EntryForm.renderEntryTable(filtered, 'expense');
}

// Export
window.loadExpenses = loadExpenses;
window.filterExpensesByCategory = filterExpensesByCategory;
