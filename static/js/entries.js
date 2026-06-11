/**
 * Shared entry form logic for Expenses and Inflows
 * Handles add/edit drawer, form submission, validation
 */

// Use window.CashFlowUtils and window.CashFlowAPI directly to avoid duplicate declarations

let entryFormState = {
    isEditing: false,
    entryId: null,
    entryType: null // 'expense' or 'income'
};

// ============================================================================
// Open Entry Form (Add / Edit)
// ============================================================================

async function openEntryForm(entryType, entryId = null) {
    /**
     * Open add/edit entry form in drawer
     * entryType: 'expense' or 'income'
     * entryId: null for new, or ID for edit
     */
    entryFormState.isEditing = !!entryId;
    entryFormState.entryType = entryType;
    entryFormState.entryId = entryId;

    let title = entryType === 'expense' ? 'Add Expense' : 'Add Income';
    let formData = {
        type: entryType,
        date: window.CashFlowUtils.todayISO(),
        category: '',
        party: '',
        description: '',
        planned_amount: '',
        actual_amount: '',
        status: 'planned'
    };

    // If editing, fetch existing entry
    if (entryId) {
        try {
            const entry = await window.CashFlowAPI.getEntry(entryId);
            formData = {
                ...entry,
                date: entry.date // Already ISO format
            };
            title = entryType === 'expense' ? 'Edit Expense' : 'Edit Income';
        } catch (error) {
            showToast('Error loading entry: ' + error.message, 'error');
            return;
        }
    }

    // Fetch category tree for hierarchical display
    let categoryTree = [];
    try {
        categoryTree = await window.CashFlowAPI.getCategoryTree(entryType);
    } catch (error) {
        console.warn('Could not fetch category tree, using fallback:', error);
        // Fallback to old flat structure if API fails
        categoryTree = [];
    }

    const statuses = ['planned', 'paid', 'received', 'missed', 'delayed'];
    const statusLabels = {
        planned: 'Planned',
        paid: 'Paid',
        received: 'Received',
        missed: 'Missed',
        delayed: 'Delayed'
    };

    // Build category optgroup HTML from tree
    const buildCategoryOptions = (categories, selectedValue = '') => {
        let html = '<option value="">-- Select --</option>';

        for (const cat of categories) {
            // Parent category as optgroup
            if (cat.children && cat.children.length > 0) {
                html += `<optgroup label="${cat.label}">`;
                for (const child of cat.children) {
                    const isSelected = selectedValue === child.key || selectedValue === String(child.id) ? 'selected' : '';
                    html += `<option value="${child.key}" ${isSelected}>&nbsp;&nbsp;${child.label}</option>`;
                }
                html += '</optgroup>';
            } else {
                // Leaf category (no children) - show without optgroup
                const isSelected = selectedValue === cat.key || selectedValue === String(cat.id) ? 'selected' : '';
                html += `<option value="${cat.key}" ${isSelected}>${cat.label}</option>`;
            }
        }

        return html;
    };

    let formHTML = `
        <form id="entry-form" onsubmit="submitEntryForm(event)">
            <div class="form-group">
                <label>Date *</label>
                <input type="date" name="date" value="${formData.date}" required>
            </div>

            <div class="form-group">
                <label>Category *</label>
                <select name="category" required>
                    ${categoryTree.length > 0 ? buildCategoryOptions(categoryTree, formData.category) : '<option value="">Loading categories...</option>'}
                </select>
            </div>

            <div class="form-group">
                <label>${entryType === 'expense' ? 'Supplier / Vendor' : 'Customer / Client'} *</label>
                <input type="text" name="party" value="${formData.party}" maxlength="200" required placeholder="Name of party">
            </div>

            <div class="form-group">
                <label>Description</label>
                <textarea name="description" maxlength="1000" placeholder="e.g., Invoice details, payment method, etc.">${formData.description || ''}</textarea>
            </div>

            <div class="form-group">
                <label>Planned Amount (₹) *</label>
                <input type="text" name="planned_amount" value="${formData.planned_amount ? window.CashFlowUtils.formatINR(formData.planned_amount) : ''}" required placeholder="₹0">
            </div>

            <div class="form-group">
                <label>Actual Amount (₹)</label>
                <input type="text" name="actual_amount" value="${formData.actual_amount ? window.CashFlowUtils.formatINR(formData.actual_amount) : ''}" placeholder="₹0">
            </div>

            <div class="form-group">
                <label>Status *</label>
                <select name="status" required>
                    ${statuses.map(status => `<option value="${status}" ${formData.status === status ? 'selected' : ''}>${statusLabels[status]}</option>`).join('')}
                </select>
            </div>

            <div class="drawer-footer">
                <button type="button" class="btn btn-secondary" onclick="closeEntryDrawer()">Cancel</button>
                <button type="submit" class="btn btn-primary">${entryFormState.isEditing ? 'Update' : 'Save'}</button>
            </div>
        </form>
    `;

    window.CashFlowUtils && window.CashFlowUtils.openDrawer(title, formHTML);
}

function closeEntryDrawer() {
    /**
     * Close the entry form drawer
     */
    window.CashFlowUtils.closeDrawer();
    entryFormState = { isEditing: false, entryId: null, entryType: null };
}

async function submitEntryForm(event) {
    /**
     * Handle entry form submission
     */
    event.preventDefault();

    const form = event.target;
    const data = {
        type: entryFormState.entryType,
        date: form.date.value,
        category: form.category.value,
        party: form.party.value,
        description: form.description.value,
        planned_amount: window.CashFlowUtils.parseINR(form.planned_amount.value),
        actual_amount: form.actual_amount.value ? window.CashFlowUtils.parseINR(form.actual_amount.value) : null,
        status: form.status.value
    };

    // Validate
    if (!data.date || !data.category || !data.party || !data.planned_amount) {
        window.CashFlowUtils.showToast('Please fill all required fields', 'warning');
        return;
    }

    try {
        if (entryFormState.isEditing) {
            await window.CashFlowAPI.updateEntry(entryFormState.entryId, data);
            window.CashFlowUtils.showToast('Entry updated successfully', 'success');
        } else {
            await window.CashFlowAPI.createEntry(data);
            window.CashFlowUtils.showToast('Entry created successfully', 'success');
        }

        closeEntryDrawer();

        // Reload current page
        const page = window.currentPage || 'dashboard';
        if (page === 'expenses') await window.loadExpenses();
        else if (page === 'inflows') await window.loadInflows();
        else await window.loadDashboard();
    } catch (error) {
        window.CashFlowUtils.showToast('Error saving entry: ' + error.message, 'error');
        console.error('Form error:', error);
    }
}

// ============================================================================
// Entry Table Rendering
// ============================================================================

function renderEntryTable(entries, entryType) {
    /**
     * Render table of entries
     * entryType: 'expense' or 'income'
     */
    if (!entries || entries.length === 0) {
        return '<p class="text-center">No entries yet. <button class="btn btn-primary btn-sm" onclick="openEntryForm(\'' + entryType + '\')">Add one</button></p>';
    }

    let html = '<table class="entries-table"><thead><tr>';
    html += '<th>Date</th>';
    html += '<th>Category</th>';
    html += '<th>' + (entryType === 'expense' ? 'Supplier' : 'Customer') + '</th>';
    html += '<th>Description</th>';
    html += '<th>Planned</th>';
    html += '<th>Actual</th>';
    html += '<th>Status</th>';
    html += '<th>Actions</th>';
    html += '</tr></thead><tbody>';

    for (const entry of entries) {
        const isOverdue = entry.status === 'missed';
        const isDelayed = entry.status === 'delayed';
        const rowClass = isOverdue ? 'row-missed' : isDelayed ? 'row-delayed' : '';

        html += `<tr class="${rowClass}">`;
        html += `<td>${window.CashFlowUtils.formatDate(entry.date)}</td>`;

        // Display category: hierarchical path if category_id exists, fallback to legacy string
        let categoryDisplay = entry.category || 'Uncategorized';
        if (entry.category_id && window.CategoryCache) {
            const categoryPath = window.CategoryCache.getCategoryPath(entry.category_id, entryType);
            if (categoryPath) {
                categoryDisplay = categoryPath;
            }
        }
        html += `<td>${categoryDisplay}</td>`;

        html += `<td>${entry.party}</td>`;
        html += `<td title="${entry.description || ''}">${(entry.description || '').substring(0, 30)}${(entry.description || '').length > 30 ? '...' : ''}</td>`;
        html += `<td class="text-right">${window.CashFlowUtils.formatINR(entry.planned_amount)}</td>`;
        html += `<td class="text-right">${entry.actual_amount ? window.CashFlowUtils.formatINR(entry.actual_amount) : '-'}</td>`;
        html += `<td>${window.CashFlowUtils.getStatusBadgeHTML(entry.status)}</td>`;
        html += `<td>
            <button class="btn btn-sm btn-secondary" onclick="openEntryForm('${entryType}', ${entry.id})" title="Edit">✏️</button>
            <button class="btn btn-sm btn-danger" onclick="deleteEntryConfirm(${entry.id})" title="Delete">🗑️</button>
        </td>`;
        html += '</tr>';
    }

    html += '</tbody></table>';
    return html;
}

// ============================================================================
// Delete Entry
// ============================================================================

async function deleteEntryConfirm(entryId) {
    /**
     * Confirm and delete an entry
     */
    if (!confirm('Are you sure you want to delete this entry? It will be soft-deleted and appear in the audit log.')) {
        return;
    }

    try {
        await window.CashFlowAPI.deleteEntry(entryId);
        window.CashFlowUtils.showToast('Entry deleted', 'success');

        // Reload current page
        const page = window.currentPage || 'dashboard';
        if (page === 'expenses') await window.loadExpenses();
        else if (page === 'inflows') await window.loadInflows();
    } catch (error) {
        window.CashFlowUtils.showToast('Error deleting entry: ' + error.message, 'error');
    }
}

// ============================================================================
// Export
// ============================================================================

window.EntryForm = {
    openEntryForm,
    closeEntryDrawer,
    submitEntryForm,
    renderEntryTable,
    deleteEntryConfirm
};
