/**
 * Data Export - Export entries, reconciliation, and audit logs
 */

/**
 * Export entries to CSV
 */
async function exportEntriesCSV(filters = {}) {
    try {
        // Build query params
        let url = '/api/entries?limit=10000';
        if (filters.type) url += `&type=${filters.type}`;
        if (filters.status) url += `&status=${filters.status}`;
        if (filters.date_start) url += `&date_start=${filters.date_start}`;
        if (filters.date_end) url += `&date_end=${filters.date_end}`;

        const response = await fetch(url);
        if (!response.ok) throw new Error(`API error: ${response.status}`);

        const data = await response.json();
        const entries = data.entries || [];

        if (entries.length === 0) {
            showToast('No entries to export', 'info');
            return;
        }

        // Create CSV
        let csv = 'ID,Date,Type,Category,Party,Description,Planned Amount (₹),Actual Amount (₹),Status,Bank Transaction ID,Created At\n';

        entries.forEach(entry => {
            const row = [
                entry.id,
                entry.date,
                entry.type,
                entry.category || '',
                `"${entry.party}"`,
                `"${(entry.description || '').replace(/"/g, '""')}"`,
                (entry.planned_amount / 100).toFixed(2),
                entry.actual_amount ? (entry.actual_amount / 100).toFixed(2) : '',
                entry.status,
                entry.bank_txn_id || '',
                entry.created_at || ''
            ];
            csv += row.join(',') + '\n';
        });

        downloadFile(csv, `entries-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
        showToast(`Exported ${entries.length} entries`, 'success');

    } catch (error) {
        console.error('Export error:', error);
        showToast('Export failed: ' + error.message, 'error');
    }
}

/**
 * Export forecast to CSV
 */
async function exportForecastCSV(params = {}) {
    try {
        const daysAhead = params.days_ahead || 30;
        const openingBalance = params.opening_balance || 0;

        const response = await fetch(`/api/forecast?days_ahead=${daysAhead}&opening_balance=${openingBalance}`);
        if (!response.ok) throw new Error(`API error: ${response.status}`);

        const forecast = await response.json();
        const days = forecast.forecast || [];

        if (days.length === 0) {
            showToast('No forecast data to export', 'info');
            return;
        }

        // Create CSV
        let csv = 'Date,Planned Inflow (₹),Planned Outflow (₹),Net Flow (₹),Closing Balance (₹),Confidence (%),Status\n';

        days.forEach(day => {
            const row = [
                day.date,
                (day.planned_inflow / 100).toFixed(2),
                (day.planned_outflow / 100).toFixed(2),
                (day.net_planned_flow / 100).toFixed(2),
                (day.closing_balance / 100).toFixed(2),
                day.confidence,
                day.has_shortfall ? 'SHORTFALL' : 'OK'
            ];
            csv += row.join(',') + '\n';
        });

        downloadFile(csv, `forecast-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
        showToast(`Exported ${days.length} forecast days`, 'success');

    } catch (error) {
        console.error('Export error:', error);
        showToast('Export failed: ' + error.message, 'error');
    }
}

/**
 * Export audit log to CSV
 */
async function exportAuditCSV(filters = {}) {
    try {
        let url = '/api/audit?limit=10000';
        if (filters.action) url += `&action=${filters.action}`;
        if (filters.entity_type) url += `&entity_type=${filters.entity_type}`;

        const response = await fetch(url);
        if (!response.ok) throw new Error(`API error: ${response.status}`);

        const data = await response.json();
        const logs = data.logs || [];

        if (logs.length === 0) {
            showToast('No audit logs to export', 'info');
            return;
        }

        // Create CSV
        let csv = 'Timestamp,User,Action,Entity Type,Entity ID,Field Changed,Old Value,New Value\n';

        logs.forEach(log => {
            const row = [
                log.timestamp || '',
                log.user || 'system',
                log.action || '',
                log.entity_type || '',
                log.entity_id || '',
                log.field_changed || '',
                `"${(log.old_value || '').toString().replace(/"/g, '""')}"`,
                `"${(log.new_value || '').toString().replace(/"/g, '""')}"`
            ];
            csv += row.join(',') + '\n';
        });

        downloadFile(csv, `audit-log-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
        showToast(`Exported ${logs.length} audit logs`, 'success');

    } catch (error) {
        console.error('Export error:', error);
        showToast('Export failed: ' + error.message, 'error');
    }
}

/**
 * Export summary/grid data to CSV
 */
async function exportSummaryCSV(dateStart, dateEnd) {
    try {
        const response = await fetch('/api/summary?mode=day');
        if (!response.ok) throw new Error(`API error: ${response.status}`);

        const summaryData = await response.json();
        const weeks = summaryData.weeks || [];

        if (weeks.length === 0) {
            showToast('No summary data to export', 'info');
            return;
        }

        // Create CSV from weeks
        let csv = 'Date,Opening Balance (₹),Planned Inflow (₹),Actual Inflow (₹),Planned Outflow (₹),Actual Outflow (₹),Planned Closing (₹),Actual Closing (₹)\n';

        weeks.forEach(week => {
            (week.days || []).forEach(day => {
                const row = [
                    day.date,
                    (day.opening_balance / 100).toFixed(2),
                    (day.planned_inflow / 100).toFixed(2),
                    (day.actual_inflow / 100).toFixed(2),
                    (day.planned_outflow / 100).toFixed(2),
                    (day.actual_outflow / 100).toFixed(2),
                    (day.planned_closing / 100).toFixed(2),
                    (day.actual_closing / 100).toFixed(2)
                ];
                csv += row.join(',') + '\n';
            });
        });

        downloadFile(csv, `cash-flow-summary-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
        showToast('Summary exported successfully', 'success');

    } catch (error) {
        console.error('Export error:', error);
        showToast('Export failed: ' + error.message, 'error');
    }
}

/**
 * Export categories breakdown to CSV
 */
async function exportCategoryBreakdownCSV(filters = {}) {
    try {
        let url = '/api/summary/category-breakdown?';
        if (filters.entry_type) url += `entry_type=${filters.entry_type}&`;
        if (filters.date_start) url += `date_start=${filters.date_start}&`;
        if (filters.date_end) url += `date_end=${filters.date_end}&`;

        const response = await fetch(url);
        if (!response.ok) throw new Error(`API error: ${response.status}`);

        const data = await response.json();
        const categories = data.categories || [];

        if (categories.length === 0) {
            showToast('No category data to export', 'info');
            return;
        }

        // Create CSV
        let csv = 'Category,Amount (₹),Count,Percentage (%)\n';

        categories.forEach(cat => {
            const row = [
                `"${cat.category}"`,
                (cat.amount / 100).toFixed(2),
                cat.count,
                cat.percentage
            ];
            csv += row.join(',') + '\n';
        });

        csv += `\nTOTAL,${(data.total_amount / 100).toFixed(2)},${data.total_count},100\n`;

        downloadFile(csv, `category-breakdown-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
        showToast('Category breakdown exported', 'success');

    } catch (error) {
        console.error('Export error:', error);
        showToast('Export failed: ' + error.message, 'error');
    }
}

/**
 * Download file helper
 */
function downloadFile(content, filename, mimeType) {
    const element = document.createElement('a');
    element.setAttribute('href', 'data:' + mimeType + ';charset=utf-8,' + encodeURIComponent(content));
    element.setAttribute('download', filename);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
}

/**
 * Create export menu
 */
function createExportMenu() {
    /**
     * Returns HTML for export buttons
     */
    return `
        <div class="export-menu">
            <button class="btn btn-secondary" onclick="exportEntriesCSV()">📥 Export Entries (CSV)</button>
            <button class="btn btn-secondary" onclick="exportSummaryCSV()">📥 Export Summary (CSV)</button>
            <button class="btn btn-secondary" onclick="exportForecastCSV()">📥 Export Forecast (CSV)</button>
            <button class="btn btn-secondary" onclick="exportCategoryBreakdownCSV()">📥 Export Categories (CSV)</button>
            <button class="btn btn-secondary" onclick="exportAuditCSV()">📥 Export Audit Log (CSV)</button>
        </div>
    `;
}

// CSS for export menu
const exportStyles = `
    .export-menu {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin: 16px 0;
    }

    .export-menu .btn {
        font-size: 13px;
        padding: 8px 12px;
        white-space: nowrap;
    }
`;

// Inject styles
const exportStyleEl = document.createElement('style');
exportStyleEl.textContent = exportStyles;
document.head.appendChild(exportStyleEl);

// Export functions globally
window.exportEntriesCSV = exportEntriesCSV;
window.exportForecastCSV = exportForecastCSV;
window.exportAuditCSV = exportAuditCSV;
window.exportSummaryCSV = exportSummaryCSV;
window.exportCategoryBreakdownCSV = exportCategoryBreakdownCSV;
window.createExportMenu = createExportMenu;
