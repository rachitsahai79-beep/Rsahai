/**
 * Alerts Widget - Display upcoming payments, missed items, and warnings
 */

async function loadAlertsWidget() {
    /**
     * Load and display alerts
     */
    try {
        const response = await fetch('/api/summary/alerts?days_ahead=7');
        if (!response.ok) throw new Error('Failed to load alerts');

        const alerts = await response.json();

        // Find or create alerts container
        let container = document.getElementById('alerts-widget');
        if (!container) {
            container = document.createElement('div');
            container.id = 'alerts-widget';
            container.className = 'alerts-widget-container';
            document.body.insertBefore(container, document.querySelector('main'));
        }

        renderAlertsWidget(alerts, container);

    } catch (error) {
        console.error('Alerts load error:', error);
    }
}

function renderAlertsWidget(alertsData, container) {
    /**
     * Render alerts widget
     */
    const { urgent, upcoming, warnings, summary } = alertsData;
    const totalAlerts = summary.total_alerts;

    let html = `
        <div class="alerts-widget">
            <div class="alerts-header">
                <h3>⚠️ Alerts <span class="alert-badge">${totalAlerts}</span></h3>
                <button class="btn-close" onclick="toggleAlertsPanel()">✕</button>
            </div>

            <div class="alerts-content">
    `;

    // Urgent section
    if (urgent.length > 0) {
        html += `
            <div class="alert-section urgent">
                <h4>🔴 URGENT (${urgent.length})</h4>
                <div class="alert-items">
        `;
        urgent.forEach(alert => {
            html += renderAlertItem(alert);
        });
        html += `
                </div>
            </div>
        `;
    }

    // Upcoming section
    if (upcoming.length > 0) {
        html += `
            <div class="alert-section upcoming">
                <h4>🟡 UPCOMING (${upcoming.length})</h4>
                <div class="alert-items">
        `;
        upcoming.forEach(alert => {
            html += renderAlertItem(alert);
        });
        html += `
                </div>
            </div>
        `;
    }

    // Warnings section
    if (warnings.length > 0) {
        html += `
            <div class="alert-section warning">
                <h4>⚡ COST WARNINGS (${warnings.length})</h4>
                <div class="alert-items">
        `;
        warnings.forEach(alert => {
            html += `
                <div class="alert-item warning-item">
                    <div class="alert-text">
                        <strong>${alert.party}</strong><br>
                        <small>${alert.message}</small>
                    </div>
                    <div class="alert-amount">${alert.variance_pct > 0 ? '+' : ''}${alert.variance_pct}%</div>
                </div>
            `;
        });
        html += `
                </div>
            </div>
        `;
    }

    if (totalAlerts === 0) {
        html += `
            <div class="alert-section">
                <p class="alert-empty">✅ All clear! No pending alerts.</p>
            </div>
        `;
    }

    html += `
            </div>
        </div>
    `;

    container.innerHTML = html;
}

function renderAlertItem(alert) {
    /**
     * Render a single alert item
     */
    const daysText = alert.days_until !== undefined
        ? (alert.days_until <= 0 ? 'TODAY' : `in ${alert.days_until}d`)
        : '';

    const bgClass = alert.type === 'missed' ? 'missed' : 'pending';

    return `
        <div class="alert-item ${bgClass}">
            <div class="alert-icon">
                ${alert.type === 'missed' ? '❌' : alert.type === 'delayed' ? '⏱️' : '📅'}
            </div>
            <div class="alert-text">
                <strong>${alert.party}</strong>
                ${alert.category ? `<br><small class="category">${alert.category}</small>` : ''}
                <small>${alert.message}</small>
            </div>
            <div class="alert-meta">
                ${alert.amount_display ? `<div class="alert-amount">${alert.amount_display}</div>` : ''}
                ${daysText ? `<div class="alert-date">${daysText}</div>` : ''}
            </div>
        </div>
    `;
}

function toggleAlertsPanel() {
    /**
     * Toggle alerts panel visibility
     */
    const widget = document.querySelector('.alerts-widget');
    if (widget) {
        widget.classList.toggle('collapsed');
    }
}

// Auto-load alerts on page load and refresh periodically
document.addEventListener('DOMContentLoaded', function() {
    loadAlertsWidget();
    // Refresh every 5 minutes
    setInterval(loadAlertsWidget, 5 * 60 * 1000);
});

// Reload alerts when dashboard updates
const originalLoadDashboard = window.loadDashboard;
window.loadDashboard = function() {
    originalLoadDashboard?.apply(this, arguments);
    loadAlertsWidget();
};

// CSS for alerts widget
const alertsStyles = `
    .alerts-widget-container {
        position: fixed;
        top: 80px;
        right: 20px;
        width: 380px;
        max-height: 500px;
        background: white;
        border-radius: 8px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.15);
        z-index: 999;
        overflow: hidden;
    }

    .alerts-widget {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    .alerts-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        border-bottom: 2px solid #ecf0f1;
        background: linear-gradient(135deg, #3498db, #2980b9);
        color: white;
    }

    .alerts-header h3 {
        margin: 0;
        font-size: 16px;
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .alert-badge {
        display: inline-block;
        background: #e74c3c;
        color: white;
        border-radius: 12px;
        padding: 2px 8px;
        font-size: 12px;
        font-weight: bold;
    }

    .btn-close {
        background: none;
        border: none;
        color: white;
        font-size: 20px;
        cursor: pointer;
        padding: 0;
        line-height: 1;
    }

    .alerts-content {
        overflow-y: auto;
        flex: 1;
        padding: 12px;
    }

    .alert-section {
        margin-bottom: 16px;
    }

    .alert-section h4 {
        margin: 0 0 8px 0;
        font-size: 13px;
        text-transform: uppercase;
        font-weight: 600;
        color: #2c3e50;
    }

    .alert-section.urgent h4 {
        color: #c0392b;
    }

    .alert-section.upcoming h4 {
        color: #d68910;
    }

    .alert-section.warning h4 {
        color: #8e44ad;
    }

    .alert-items {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .alert-item {
        display: flex;
        gap: 12px;
        padding: 10px;
        border-radius: 6px;
        background: #ecf0f1;
        border-left: 4px solid #3498db;
    }

    .alert-item.pending {
        background: #fef5e7;
        border-left-color: #f39c12;
    }

    .alert-item.missed {
        background: #fadbd8;
        border-left-color: #e74c3c;
    }

    .alert-item.warning-item {
        background: #f4ecf7;
        border-left-color: #8e44ad;
    }

    .alert-icon {
        font-size: 18px;
        flex-shrink: 0;
        width: 24px;
        text-align: center;
    }

    .alert-text {
        flex: 1;
        font-size: 13px;
        line-height: 1.4;
    }

    .alert-text strong {
        display: block;
        color: #2c3e50;
        font-weight: 600;
        margin-bottom: 2px;
    }

    .alert-text small {
        color: #7f8c8d;
        display: block;
    }

    .alert-text .category {
        display: inline-block;
        background: rgba(52, 152, 219, 0.2);
        padding: 2px 6px;
        border-radius: 3px;
        margin: 4px 0;
        font-size: 11px;
    }

    .alert-meta {
        flex-shrink: 0;
        text-align: right;
        font-size: 12px;
    }

    .alert-amount {
        font-weight: 600;
        color: #2c3e50;
        margin-bottom: 4px;
    }

    .alert-date {
        color: #7f8c8d;
        font-size: 11px;
    }

    .alert-empty {
        text-align: center;
        color: #27ae60;
        padding: 20px;
        margin: 0;
    }

    .alerts-widget.collapsed .alerts-content {
        display: none;
    }

    @media (max-width: 900px) {
        .alerts-widget-container {
            width: 320px;
            top: 90px;
            right: 10px;
        }
    }
`;

// Inject styles
const alertsStyleEl = document.createElement('style');
alertsStyleEl.textContent = alertsStyles;
document.head.appendChild(alertsStyleEl);

// Export
window.loadAlertsWidget = loadAlertsWidget;
window.toggleAlertsPanel = toggleAlertsPanel;
