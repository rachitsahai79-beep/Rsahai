/**
 * Inflows page - list, add, edit, delete income entries
 */

// Use window.CashFlowAPI and window.EntryForm directly

async function loadInflows() {
    /**
     * Load and render inflows page
     */
    const appContent = document.getElementById('app-content');

    try {
        // Initialize category cache (fetches category tree if not already loaded)
        await window.CategoryCache.initialize();

        // Fetch inflows
        const response = await window.CashFlowAPI.getEntries({
            type: 'income',
            limit: 200
        });

        const entries = response.entries || [];

        // Render page
        let html = '<h2>Inflows (Income)</h2>';

        html += '<div class="list-controls">';
        html += '<button class="btn btn-primary" onclick="window.EntryForm.openEntryForm(\'income\')">+ Add Inflow</button>';
        html += '</div>';

        // Category filters - dynamic from hierarchy
        const rootCategories = window.CategoryCache.getRootCategories('income');

        html += '<div class="filter-chips">';
        html += '<span class="chip active" onclick="filterInflowsByCategory(null)" data-category-id="">All</span>';
        for (const cat of rootCategories) {
            html += `<span class="chip" onclick="filterInflowsByCategory(${cat.id})" data-category-id="${cat.id}">${cat.label}</span>`;
        }
        html += '</div>';

        // Missed inflows warning
        const missedInflows = entries.filter(e => e.status === 'missed');
        if (missedInflows.length > 0) {
            html += `<div class="alert alert-warning" style="padding: var(--spacing-md); background-color: #fff3cd; border-left: 4px solid #f39c12; margin-bottom: var(--spacing-md);">
                ⚠️ <strong>${missedInflows.length} missed receipts</strong> - Follow up with customers
            </div>`;
        }

        // Table
        html += '<div id="inflows-table">';
        html += window.EntryForm.renderEntryTable(entries, 'income');
        html += '</div>';

        appContent.innerHTML = html;

        // Attach filter handlers
        window.currentInflowData = entries;

        // Restore filter from localStorage
        const savedFilter = localStorage.getItem('cashflow_income_filter');
        if (savedFilter) {
            const categoryId = savedFilter === 'null' ? null : parseInt(savedFilter);
            if (categoryId) {
                const chip = document.querySelector(`.filter-chips .chip[data-category-id="${categoryId}"]`);
                if (chip) {
                    filterInflowsByCategory(categoryId);
                }
            }
        }
    } catch (error) {
        console.error('Load inflows error:', error);
        appContent.innerHTML = `<p class="error">Error loading inflows: ${error.message}</p>`;
    }
}

function filterInflowsByCategory(categoryId) {
    /**
     * Filter inflows by parent category ID (null = show all)
     * Filters entries to show only those in the selected parent category and its children
     */
    const data = window.currentInflowData || [];

    let filtered = data;
    if (categoryId !== null && categoryId !== undefined && categoryId !== '') {
        // Get all children of this parent category (including the parent itself)
        const categoryIds = window.CategoryCache.getCategoryAndChildren(categoryId, 'income');
        // Filter entries that have category_id in the child list
        filtered = data.filter(e => {
            if (e.category_id && categoryIds.includes(e.category_id)) {
                return true;
            }
            // Fallback for legacy entries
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
    localStorage.setItem('cashflow_income_filter', selectedCategoryId);

    // Update table
    const tableDiv = document.getElementById('inflows-table');
    tableDiv.innerHTML = window.EntryForm.renderEntryTable(filtered, 'income');
}

// Export
window.loadInflows = loadInflows;
window.filterInflowsByCategory = filterInflowsByCategory;
