/**
 * Audit Log page - view all changes to the system
 */

async function loadAudit() {
    /**
     * Load and render audit log page
     */
    const appContent = document.getElementById('app-content');

    try {
        let html = '<h2>Audit Log</h2>';

        html += `
            <div class="audit-controls">
                <div class="form-group">
                    <label>Filter by Entity Type:</label>
                    <select id="audit-filter-type" onchange="filterAuditLog()">
                        <option value="">All</option>
                        <option value="entry">Entry</option>
                        <option value="settings">Settings</option>
                        <option value="bank_transaction">Bank Transaction</option>
                    </select>
                </div>
            </div>

            <div id="audit-table-container">
                <p class="text-center">Loading audit log...</p>
            </div>
        `;

        // Add detail modal HTML
        html += `
            <div id="audit-detail-modal" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 1000; align-items: center; justify-content: center;">
                <div style="background: white; border-radius: 8px; padding: var(--spacing-lg); max-width: 700px; max-height: 80vh; overflow-y: auto; box-shadow: 0 4px 16px rgba(0,0,0,0.2);">
                    <h3 style="margin-top: 0;">Audit Log Details</h3>
                    <div id="audit-detail-content"></div>
                    <button class="btn btn-secondary" onclick="closeAuditDetail()" style="margin-top: var(--spacing-lg);">Close</button>
                </div>
            </div>
        `;

        appContent.innerHTML = html;

        // Load audit data
        loadAuditData();
    } catch (error) {
        console.error('Load audit error:', error);
        appContent.innerHTML = `<p class="error">Error loading audit log: ${error.message}</p>`;
    }
}

async function loadAuditData(entityType = null) {
    /**
     * Load and render audit log table
     * Calls /api/audit endpoint to fetch audit logs
     * @param {string|null} entityType - Optional filter by entity type
     */
    const tableContainer = document.getElementById('audit-table-container');

    try {
        let url = '/api/audit';
        if (entityType) {
            url += `?entity_type=${encodeURIComponent(entityType)}`;
        }

        const response = await fetch(url, { method: 'GET' });
        const logs = await response.json() || [];

        // Build table with actual logs
        let html = `
        <table class="audit-table">
            <thead>
                <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Entity Type</th>
                    <th>Entity ID</th>
                    <th>Changes</th>
                </tr>
            </thead>
            <tbody>`;

        if (logs.length === 0) {
            html += `<tr><td colspan="5" style="text-align: center; padding: var(--spacing-md);">No audit log entries</td></tr>`;
        } else {
            for (const log of logs) {
                const timestamp = new Date(log.timestamp).toLocaleString();
                const badgeClass = `badge-${log.action}`;
                let changes = '';
                let description = '';

                if (log.action === 'create') {
                    changes = `Created new ${log.entity_type}`;
                } else if (log.action === 'update' && log.new_value) {
                    const fields = Object.keys(log.new_value).slice(0, 2).join(', ');
                    changes = `Updated: ${fields}`;

                    // Add special description for reconciliation links
                    if (log.entity_type === 'entry' && log.new_value.bank_txn_id) {
                        description = ` → Linked to transaction ${log.new_value.bank_txn_id}`;
                    } else if (log.entity_type === 'bank_transaction' && log.new_value.matched_entry_id) {
                        description = ` → Linked to entry ${log.new_value.matched_entry_id}`;
                    }
                } else if (log.action === 'delete') {
                    changes = `Deleted`;
                }

                html += `
                <tr onclick="showAuditDetail(${JSON.stringify(log).replace(/"/g, '&quot;')})" style="cursor: pointer;">
                    <td>${timestamp}</td>
                    <td><span class="badge ${badgeClass}">${log.action}</span></td>
                    <td>${log.entity_type}</td>
                    <td>${log.entity_id}</td>
                    <td><small>${changes}${description} <strong style="color: var(--color-secondary);">→ View Details</strong></small></td>
                </tr>`;
            }
        }

        html += `
            </tbody>
        </table>
    `;

        tableContainer.innerHTML = html;
    } catch (error) {
        console.error('Load audit data error:', error);
        tableContainer.innerHTML = `<p class="error">Error loading audit log: ${error.message}</p>`;
    }
}

async function filterAuditLog() {
    /**
     * Filter audit log by entity type
     * Fetches filtered data from /api/audit endpoint
     */
    const filterType = document.getElementById('audit-filter-type').value;
    console.log('Filter audit by:', filterType);

    // Reload audit data with the selected filter
    await loadAuditData(filterType || null);
}

async function showAuditDetail(log) {
    /**
     * Show detailed view of audit log entry with human-readable information
     */
    const modal = document.getElementById('audit-detail-modal');
    const content = document.getElementById('audit-detail-content');

    if (!modal || !content) return;

    const timestamp = new Date(log.timestamp).toLocaleString();
    let html = `
        <div style="background: #f8f9fa; padding: var(--spacing-md); border-radius: 6px; margin-bottom: var(--spacing-lg);">
            <div style="margin-bottom: var(--spacing-md);">
                <strong>When:</strong> ${timestamp}
            </div>
            <div>
                <strong>Action:</strong> <span style="background: var(--color-secondary); color: white; padding: 2px 8px; border-radius: 3px; text-transform: uppercase; font-size: 11px;">${log.action}</span>
            </div>
        </div>
    `;

    // Fetch and display readable entry/transaction details
    if (log.entity_type === 'entry') {
        try {
            const response = await fetch(`/api/entries/${log.entity_id}`);
            if (response.ok) {
                const entry = await response.json();
                html += `
                    <div style="background: white; padding: var(--spacing-md); border-radius: 4px; border: 1px solid #eee; margin-bottom: var(--spacing-lg);">
                        <strong>${entry.type === 'expense' ? '💸 Expense Entry' : '💰 Income Entry'}</strong><br>
                        <div style="margin-top: 8px; font-size: 14px;">
                            <div style="margin-bottom: 4px;"><strong>${entry.date}</strong> • ${entry.party}</div>
                            <div style="color: #666; font-size: 13px; margin-bottom: 8px;">${entry.description || '(no description)'}</div>
                            <div style="color: var(--color-success); font-weight: 600;">₹${window.CashFlowUtils?.formatINR(entry.planned_amount) || entry.planned_amount}</div>
                        </div>
                    </div>
                `;
            }
        } catch (error) {
            console.error('Error fetching entry details:', error);
        }
    } else if (log.entity_type === 'bank_transaction') {
        try {
            const response = await fetch(`/api/bank/uploads`);
            if (response.ok) {
                const data = await response.json();
                // Find the transaction in the uploads
                for (const upload of data.uploads) {
                    const txnResponse = await fetch(`/api/bank/uploads/${upload.id}/transactions`);
                    if (txnResponse.ok) {
                        const txnData = await txnResponse.json();
                        const txn = txnData.previews?.find(p => p.txn_id === log.entity_id);
                        if (txn) {
                            html += `
                                <div style="background: white; padding: var(--spacing-md); border-radius: 4px; border: 1px solid #eee; margin-bottom: var(--spacing-lg);">
                                    <strong>🏦 Bank Transaction</strong><br>
                                    <div style="margin-top: 8px; font-size: 14px;">
                                        <div style="margin-bottom: 4px;"><strong>${txn.txn_date}</strong></div>
                                        <div style="color: #666; font-size: 13px; margin-bottom: 8px;">${txn.description}</div>
                                        <div style="color: var(--color-secondary); font-weight: 600;">₹${window.CashFlowUtils?.formatINR(txn.amount) || txn.amount}</div>
                                    </div>
                                </div>
                            `;
                            break;
                        }
                    }
                }
            }
        } catch (error) {
            console.error('Error fetching transaction details:', error);
        }
    }

    // Show what changed
    if (log.action === 'update' && log.new_value) {
        html += `
            <div style="margin-bottom: var(--spacing-lg);">
                <strong style="display: block; margin-bottom: 8px;">Changes Made:</strong>
                <div style="background: #fff3cd; padding: var(--spacing-md); border-radius: 4px; border-left: 4px solid #ffc107;">
        `;

        // Format changes in readable way
        for (const [key, newVal] of Object.entries(log.new_value)) {
            const oldVal = log.old_value?.[key];
            let displayKey = key
                .replace(/_/g, ' ')
                .replace(/^./, c => c.toUpperCase());

            if (key === 'status') {
                displayKey = 'Status';
                html += `<div style="margin-bottom: 8px;"><strong>${displayKey}:</strong> <span style="color: #666;">${oldVal || 'planned'}</span> → <span style="color: var(--color-success); font-weight: 600;">${newVal}</span></div>`;
            } else if (key === 'bank_txn_id') {
                displayKey = 'Linked to Bank Transaction';
                html += `<div style="margin-bottom: 8px;"><strong>${displayKey}:</strong> <span style="color: var(--color-secondary); font-weight: 600;">#${newVal}</span></div>`;
            } else if (key === 'matched_entry_id') {
                displayKey = 'Linked to Entry';
                html += `<div style="margin-bottom: 8px;"><strong>${displayKey}:</strong> <span style="color: var(--color-secondary); font-weight: 600;">#${newVal}</span></div>`;
            } else if (key === 'actual_amount') {
                displayKey = 'Actual Amount';
                if (newVal) {
                    html += `<div style="margin-bottom: 8px;"><strong>${displayKey}:</strong> <span style="color: var(--color-success); font-weight: 600;">₹${window.CashFlowUtils?.formatINR(newVal) || newVal}</span></div>`;
                }
            } else if (key === 'match_status') {
                displayKey = 'Match Status';
                html += `<div style="margin-bottom: 8px;"><strong>${displayKey}:</strong> <span style="color: var(--color-secondary); font-weight: 600;">${newVal}</span></div>`;
            }
        }

        html += `</div></div>`;
    }

    if (log.action === 'create') {
        html += `<p style="color: #666; font-style: italic; background: #e8f5e9; padding: var(--spacing-md); border-radius: 4px;">✓ New ${log.entity_type} created</p>`;
    } else if (log.action === 'delete') {
        html += `<p style="color: #d32f2f; font-style: italic; background: #ffebee; padding: var(--spacing-md); border-radius: 4px;">✗ This record was deleted</p>`;
    }

    content.innerHTML = html;
    modal.style.display = 'flex';
}

function closeAuditDetail() {
    /**
     * Close the audit detail modal
     */
    const modal = document.getElementById('audit-detail-modal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// CSS for audit table badges
const auditStyles = `
    .audit-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: var(--spacing-md);
    }

    .audit-table th {
        background-color: var(--color-primary);
        color: white;
        padding: var(--spacing-md);
        text-align: left;
        font-weight: 600;
        border: 1px solid var(--color-border);
    }

    .audit-table td {
        padding: var(--spacing-md);
        border-bottom: 1px solid var(--color-border);
        border-right: 1px solid #ecf0f1;
    }

    .audit-table tbody tr:hover {
        background-color: #f0f4f8;
        cursor: pointer;
        box-shadow: inset 0 0 0 1px var(--color-border);
    }

    .badge-create {
        background-color: rgba(39, 174, 96, 0.2);
        color: var(--color-success);
    }

    .badge-update {
        background-color: rgba(52, 152, 219, 0.2);
        color: var(--color-secondary);
    }

    .badge-delete {
        background-color: rgba(231, 76, 60, 0.2);
        color: var(--color-danger);
    }

    .audit-controls {
        margin-bottom: var(--spacing-lg);
        padding: var(--spacing-md);
        background-color: var(--color-bg);
        border-radius: 6px;
    }

    .audit-controls .form-group {
        margin-bottom: 0;
    }
`;

// Inject styles
const auditStyleEl = document.createElement('style');
auditStyleEl.textContent = auditStyles;
document.head.appendChild(auditStyleEl);

// Export
window.loadAudit = loadAudit;
window.filterAuditLog = filterAuditLog;
window.showAuditDetail = showAuditDetail;
window.closeAuditDetail = closeAuditDetail;
