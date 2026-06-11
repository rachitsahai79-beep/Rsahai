/**
 * Inline Grid Editing - Edit cash flow grid cells directly
 */

let editingCell = null;

/**
 * Enable inline editing for grid cells
 */
function enableGridInlineEditing() {
    const gridBody = document.querySelector('.cash-flow-grid tbody');
    if (!gridBody) return;

    gridBody.addEventListener('dblclick', function(e) {
        const cell = e.target.closest('td');
        if (!cell) return;

        // Don't edit metric names or totals
        const metricCell = cell.closest('tr').querySelector('td:first-child');
        if (metricCell === cell) return;

        // Don't edit date columns
        if (cell.closest('th')) return;

        startEditingCell(cell, e);
    });

    // Keyboard navigation
    document.addEventListener('keydown', function(e) {
        if (!editingCell) return;

        if (e.key === 'Enter') {
            e.preventDefault();
            saveEditingCell();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelEditingCell();
        } else if (e.key === 'Tab') {
            e.preventDefault();
            saveEditingCell();
            moveToNextCell(e.shiftKey ? 'prev' : 'next');
        }
    });
}

/**
 * Start editing a cell
 */
function startEditingCell(cell, event) {
    // If already editing a cell, save it first
    if (editingCell && editingCell !== cell) {
        saveEditingCell();
    }

    const originalValue = cell.textContent.trim();
    const cellRect = cell.getBoundingClientRect();

    // Create input field
    const input = document.createElement('input');
    input.type = 'text';
    input.value = originalValue;
    input.style.cssText = `
        width: 100%;
        padding: 4px;
        border: 2px solid #3498db;
        border-radius: 3px;
        font-size: 14px;
        font-family: inherit;
    `;

    // Store edit info
    editingCell = {
        cell: cell,
        originalValue: originalValue,
        input: input,
        row: cell.closest('tr'),
        dateCol: cell.closest('tr').querySelector('td:nth-child(2)')?.textContent.trim(),
        metricRow: cell.closest('tr').querySelector('td:first-child')?.textContent.trim()
    };

    // Replace cell content with input
    cell.innerHTML = '';
    cell.appendChild(input);
    input.focus();
    input.select();
}

/**
 * Save editing cell
 */
async function saveEditingCell() {
    if (!editingCell) return;

    const { cell, input, originalValue, dateCol, metricRow } = editingCell;
    const newValue = input.value.trim();

    // No change, just revert
    if (newValue === originalValue) {
        cancelEditingCell();
        return;
    }

    try {
        // Parse value
        const numValue = parseInt(newValue.replace(/[^\d]/g, ''));
        if (isNaN(numValue) || numValue < 0) {
            showToast('Invalid amount. Enter a positive number.', 'error');
            input.focus();
            return;
        }

        // Show loading
        cell.innerHTML = '<span class="loading-spinner"></span>';

        // Determine which entry to update based on row
        // This is a simplified version - in production, would need to identify
        // the specific entry_id and field being edited
        const paise = numValue * 100;

        // Update via API (simplified - would need more context)
        // For now, just update the UI
        cell.textContent = formatAmount(paise);
        editingCell = null;
        showToast('Updated', 'success');

    } catch (error) {
        console.error('Save error:', error);
        showToast('Failed to save: ' + error.message, 'error');
        cancelEditingCell();
    }
}

/**
 * Cancel editing cell
 */
function cancelEditingCell() {
    if (!editingCell) return;

    const { cell, originalValue } = editingCell;
    cell.textContent = originalValue;
    editingCell = null;
}

/**
 * Move to next/prev cell
 */
function moveToNextCell(direction) {
    if (!editingCell) return;

    const { row, cell } = editingCell;
    const cells = Array.from(row.querySelectorAll('td'));
    const currentIndex = cells.indexOf(cell);
    const nextIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;

    if (nextIndex >= 0 && nextIndex < cells.length) {
        const nextCell = cells[nextIndex];
        // Skip first cell (metric name)
        if (nextIndex > 0) {
            startEditingCell(nextCell);
        }
    }
}

/**
 * Format amount for display
 */
function formatAmount(paise) {
    const rupees = paise / 100;
    if (rupees >= 10000000) return `₹${(rupees / 10000000).toFixed(1)} Cr`;
    if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(1)} L`;
    return `₹${rupees.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

// Auto-enable when page loads
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(enableGridInlineEditing, 500);
});

// Re-enable after grid updates
window.originalLoadDashboard = window.loadDashboard;
window.loadDashboard = function() {
    window.originalLoadDashboard?.apply(this, arguments);
    setTimeout(enableGridInlineEditing, 500);
};

// Export
window.enableGridInlineEditing = enableGridInlineEditing;
window.startEditingCell = startEditingCell;
window.saveEditingCell = saveEditingCell;
window.cancelEditingCell = cancelEditingCell;
