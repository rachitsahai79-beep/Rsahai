/**
 * Utility functions for Cash Flow Tracker frontend
 * - Date formatting (DD/MM/YYYY)
 * - Currency formatting (INR with lakh/crore)
 * - Status color mapping
 * - Validation helpers
 */

// ============================================================================
// Date Formatting
// ============================================================================

function formatDate(dateStr) {
    /**
     * Convert ISO date (YYYY-MM-DD) to DD/MM/YYYY format
     */
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
}

function parseDate(dateStr) {
    /**
     * Parse DD/MM/YYYY to YYYY-MM-DD for API
     */
    if (!dateStr) return '';
    const [day, month, year] = dateStr.split('/');
    return `${year}-${month}-${day}`;
}

function todayISO() {
    /**
     * Get today's date in ISO format (YYYY-MM-DD)
     */
    const today = new Date();
    return today.toISOString().split('T')[0];
}

function getWeekStart(dateStr, weekStartDay = 'Monday') {
    /**
     * Get the week start date for a given date
     * weekStartDay: 'Monday', 'Tuesday', etc.
     */
    const date = new Date(dateStr + 'T00:00:00');
    const dayMap = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 0 };
    const target = dayMap[weekStartDay] || 1;
    const current = date.getDay();
    const diff = (current - target + 7) % 7;
    const weekStart = new Date(date);
    weekStart.setDate(weekStart.getDate() - diff);
    return weekStart.toISOString().split('T')[0];
}

// ============================================================================
// Currency Formatting
// ============================================================================

function formatINR(paise) {
    /**
     * Format paise (₹1 = 100 paise) to INR display
     * Returns: "₹1.00 Lakh" or "₹50,000" format
     */
    if (paise === null || paise === undefined) return '₹0';

    const rupees = paise / 100;

    if (Math.abs(rupees) >= 1000000) {
        // Crores
        const crores = (rupees / 1000000).toFixed(2);
        return `₹${parseFloat(crores).toLocaleString('en-IN')} Cr`;
    } else if (Math.abs(rupees) >= 100000) {
        // Lakhs
        const lakhs = (rupees / 100000).toFixed(2);
        return `₹${parseFloat(lakhs).toLocaleString('en-IN')} L`;
    } else {
        // Rupees
        return `₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
    }
}

function parseINR(str) {
    /**
     * Parse INR display string back to paise for API
     * Handles formats: "₹50000", "₹1.5 L", "₹2 Cr"
     */
    if (!str) return 0;

    str = str.replace('₹', '').trim();
    let multiplier = 1;

    if (str.includes('Cr')) {
        multiplier = 10000000;
        str = str.replace('Cr', '').trim();
    } else if (str.includes('L')) {
        multiplier = 100000;
        str = str.replace('L', '').trim();
    }

    const value = parseFloat(str.replace(/,/g, '')) || 0;
    return Math.round(value * multiplier * 100); // Convert to paise
}

// ============================================================================
// Status Helpers
// ============================================================================

function getStatusColor(status) {
    /**
     * Map status to CSS class for styling
     */
    const colors = {
        'planned': 'status-planned',
        'paid': 'status-paid',
        'received': 'status-received',
        'missed': 'status-missed',
        'delayed': 'status-delayed'
    };
    return colors[status] || 'status-planned';
}

function getStatusLabel(status) {
    /**
     * Get human-readable status label
     */
    const labels = {
        'planned': 'Planned',
        'paid': 'Paid',
        'received': 'Received',
        'missed': 'Missed',
        'delayed': 'Delayed'
    };
    return labels[status] || status;
}

function getStatusBadgeHTML(status) {
    /**
     * Return HTML for status badge
     */
    const color = getStatusColor(status);
    const label = getStatusLabel(status);
    return `<span class="badge ${color}">${label}</span>`;
}

// ============================================================================
// Validation
// ============================================================================

function validateDate(dateStr) {
    /**
     * Validate ISO 8601 date format (YYYY-MM-DD)
     */
    if (!dateStr) return false;
    return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

function validateAmount(amount) {
    /**
     * Validate amount: must be positive integer
     */
    if (!amount) return false;
    const num = parseInt(amount, 10);
    return num > 0 && !isNaN(num);
}

function validateEmail(email) {
    /**
     * Basic email validation
     */
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ============================================================================
// DOM Helpers
// ============================================================================

function showToast(message, type = 'info', duration = 3000) {
    /**
     * Show a toast notification
     * type: 'success', 'error', 'warning', 'info'
     */
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast show ${type}`;

    setTimeout(() => {
        toast.classList.remove('show');
    }, duration);
}

function showModal(title, content, buttons = []) {
    /**
     * Show a modal dialog
     * buttons: array of {label, onClick, className}
     */
    const modal = document.getElementById('modal');
    const overlay = document.getElementById('modal-overlay');

    let html = `
        <div class="modal-header">
            <h2>${title}</h2>
            <button class="modal-close" onclick="closeModal()">&times;</button>
        </div>
        <div class="modal-content">${content}</div>
    `;

    if (buttons.length > 0) {
        html += '<div class="modal-footer">';
        for (const btn of buttons) {
            html += `<button class="btn ${btn.className || 'btn-primary'}">${btn.label}</button>`;
        }
        html += '</div>';
    }

    modal.innerHTML = html;
    modal.classList.add('open');
    overlay.classList.add('open');

    // Attach button handlers
    const footerButtons = modal.querySelectorAll('.modal-footer .btn');
    buttons.forEach((btn, idx) => {
        if (footerButtons[idx]) {
            footerButtons[idx].onclick = btn.onClick;
        }
    });
}

function closeModal(event) {
    /**
     * Close the modal
     */
    const modal = document.getElementById('modal');
    const overlay = document.getElementById('modal-overlay');

    // Only close if clicking overlay, not modal content
    if (event && event.target !== overlay) {
        return;
    }

    modal.classList.remove('open');
    overlay.classList.remove('open');
}

function openDrawer(title, content) {
    /**
     * Open a side drawer (for add/edit forms)
     */
    const drawer = document.getElementById('drawer');
    if (!drawer) {
        const newDrawer = document.createElement('div');
        newDrawer.id = 'drawer';
        newDrawer.className = 'drawer';
        document.body.appendChild(newDrawer);
    }

    const drawerOverlay = document.getElementById('drawer-overlay');
    if (!drawerOverlay) {
        const newOverlay = document.createElement('div');
        newOverlay.id = 'drawer-overlay';
        newOverlay.className = 'drawer-overlay';
        newOverlay.onclick = closeDrawer;
        document.body.appendChild(newOverlay);
    }

    const drawer2 = document.getElementById('drawer');
    drawer2.innerHTML = `
        <div class="drawer-header">
            <h2>${title}</h2>
            <button class="drawer-close" onclick="closeDrawer()">&times;</button>
        </div>
        <div class="drawer-content">${content}</div>
    `;

    drawer2.classList.add('open');
    drawerOverlay.classList.add('open');
}

function closeDrawer() {
    /**
     * Close the side drawer
     */
    const drawer = document.getElementById('drawer');
    const overlay = document.getElementById('drawer-overlay');

    if (drawer) drawer.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
}

// ============================================================================
// Table Rendering Helpers
// ============================================================================

function renderTableRow(entry, columns) {
    /**
     * Render a table row for an entry
     * columns: array of {key, label, render(value)}
     */
    let html = '<tr>';

    for (const col of columns) {
        const value = entry[col.key];
        const rendered = col.render ? col.render(value, entry) : value;
        html += `<td>${rendered}</td>`;
    }

    html += '</tr>';
    return html;
}

// ============================================================================
// Number Formatting
// ============================================================================

function formatNumber(num) {
    /**
     * Format number with thousands separator
     */
    if (!num) return '0';
    return num.toLocaleString('en-IN');
}

// ============================================================================
// Local Storage Helpers
// ============================================================================

function getLocalStorage(key, defaultValue = null) {
    /**
     * Get value from local storage
     */
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : defaultValue;
}

function setLocalStorage(key, value) {
    /**
     * Set value in local storage
     */
    localStorage.setItem(key, JSON.stringify(value));
}

function clearLocalStorage(key) {
    /**
     * Clear value from local storage
     */
    localStorage.removeItem(key);
}

// ============================================================================
// Export
// ============================================================================

window.CashFlowUtils = {
    formatDate, parseDate, todayISO, getWeekStart,
    formatINR, parseINR,
    getStatusColor, getStatusLabel, getStatusBadgeHTML,
    validateDate, validateAmount, validateEmail,
    showToast, showModal, closeModal, openDrawer, closeDrawer,
    renderTableRow, formatNumber,
    getLocalStorage, setLocalStorage, clearLocalStorage
};
