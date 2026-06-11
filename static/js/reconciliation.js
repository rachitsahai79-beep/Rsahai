/**
 * Bank Reconciliation UI
 * Upload bank statements, preview matches, and reconcile with planned entries
 */

let reconciliationState = {
    currentUploadId: null,
    uploadInProgress: false,
    reconcileInProgress: false,
    currentTab: 'upload',
    manualLinkTxnId: null,
    manualLinkAmount: null
};

// ============================================================================
// Load Reconciliation Page
// ============================================================================

async function loadReconciliation() {
    /**
     * Load and render bank reconciliation page
     */
    const appContent = document.getElementById('app-content');

    if (!appContent) {
        console.error('app-content element not found');
        return;
    }

    try {
        // Create simple HTML structure (no template rendering)
        const html = `
            <h2>Bank Reconciliation</h2>
            <p style="color: #666; margin-bottom: var(--spacing-lg);">Upload your bank statement and automatically match transactions with planned entries.</p>

            <div class="reconciliation-container">
                <!-- Upload Section -->
                <div id="reconciliation-upload-section" class="reconciliation-section">
                    <div class="upload-zone" id="reconciliation-upload-zone">
                        <div class="upload-icon">📤</div>
                        <h3>Upload Bank Statement</h3>
                        <p>Drag CSV file here or click to select</p>
                        <input type="file" id="reconciliation-file-input" accept=".csv" style="display: none;">
                        <button class="btn btn-primary" id="reconciliation-choose-btn">Select CSV</button>
                    </div>
                    <div id="reconciliation-upload-progress" style="display: none; margin-top: var(--spacing-lg);">
                        <p>Uploading...</p>
                        <div class="progress-bar">
                            <div class="progress-fill"></div>
                        </div>
                    </div>
                    <div id="reconciliation-past-uploads" style="margin-top: var(--spacing-lg);">
                        <h3>Past Uploads</h3>
                        <div id="reconciliation-past-uploads-list" style="color: #999;">Loading...</div>
                    </div>
                </div>

                <!-- Preview Section -->
                <div id="reconciliation-preview-section" class="reconciliation-section" style="display: none;">
                    <div class="preview-header">
                        <h3>Transaction Preview</h3>
                        <button class="btn btn-secondary btn-sm" id="reconciliation-back-btn">Upload Different File</button>
                    </div>
                    <div id="reconciliation-preview-content">Loading...</div>
                    <div class="preview-footer" style="margin-top: var(--spacing-lg);">
                        <button class="btn btn-secondary" id="reconciliation-cancel-btn">Cancel</button>
                        <button class="btn btn-primary" id="reconciliation-run-btn">Run Reconciliation</button>
                    </div>
                </div>

                <!-- Results Section -->
                <div id="reconciliation-results-section" class="reconciliation-section" style="display: none;">
                    <div class="results-header">
                        <h3>Reconciliation Results</h3>
                    </div>
                    <div class="results-summary">
                        <div class="result-card result-matched">
                            <div class="result-number" id="reconciliation-result-matched">0</div>
                            <div class="result-label">Matched</div>
                        </div>
                        <div class="result-card result-possible">
                            <div class="result-number" id="reconciliation-result-possible">0</div>
                            <div class="result-label">Possible</div>
                        </div>
                        <div class="result-card result-unplanned">
                            <div class="result-number" id="reconciliation-result-unplanned">0</div>
                            <div class="result-label">Unplanned</div>
                        </div>
                        <div class="result-card result-unmatched">
                            <div class="result-number" id="reconciliation-result-unmatched">0</div>
                            <div class="result-label">Missed</div>
                        </div>
                    </div>
                    <div class="results-tabs">
                        <button class="tab-btn active" id="reconciliation-tab-matched">Matched</button>
                        <button class="tab-btn" id="reconciliation-tab-possible">Possible</button>
                        <button class="tab-btn" id="reconciliation-tab-unplanned">Unplanned</button>
                    </div>
                    <div id="reconciliation-results-content">Loading...</div>
                    <div class="results-footer" style="margin-top: var(--spacing-lg);">
                        <button class="btn btn-secondary" id="reconciliation-results-back-btn">Upload Different</button>
                        <button class="btn btn-primary" id="reconciliation-accept-btn">Accept All Matches</button>
                    </div>
                </div>
            </div>

            <!-- Manual Link Modal -->
            <div id="manual-link-modal" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 1000; align-items: center; justify-content: center;">
                <div style="background: white; border-radius: 8px; padding: var(--spacing-lg); max-width: 700px; width: 90%; max-height: 80vh; overflow-y: auto; box-shadow: 0 4px 16px rgba(0,0,0,0.2);">
                    <h3 style="margin-top: 0;">Link Bank Transaction</h3>
                    <p id="manual-link-txn-info" style="color: #666; font-size: 14px;"></p>
                    <div id="manual-link-entries" style="margin: var(--spacing-lg) 0; max-height: 400px; overflow-y: auto; border: 1px solid #eee; border-radius: 4px;"></div>
                    <div style="display: flex; gap: var(--spacing-md); margin-top: var(--spacing-lg);">
                        <button class="btn btn-secondary" onclick="closeLinkModal()">Cancel</button>
                        <button class="btn btn-primary" id="manual-link-confirm-btn" onclick="confirmManualLink()" disabled>Link</button>
                    </div>
                </div>
            </div>
        `;

        appContent.innerHTML = html;

        // Verify elements were created
        const uploadSection = document.getElementById('reconciliation-upload-section');
        if (!uploadSection) {
            throw new Error('Failed to create page elements');
        }

        // Attach event listeners
        attachAllEventListeners();

        // Load past uploads
        await loadPastUploads();

        console.log('✅ Reconciliation page loaded successfully');

    } catch (error) {
        console.error('Load reconciliation error:', error);
        appContent.innerHTML = `<p class="error">Error loading reconciliation: ${error.message}</p>`;
    }
}

// ============================================================================
// Event Listeners
// ============================================================================

function attachAllEventListeners() {
    /**
     * Attach all event listeners to the page
     */
    // Upload zone
    const uploadZone = document.getElementById('reconciliation-upload-zone');
    const fileInput = document.getElementById('reconciliation-file-input');
    const chooseBtn = document.getElementById('reconciliation-choose-btn');

    if (uploadZone) {
        uploadZone.addEventListener('dragover', handleDragOver);
        uploadZone.addEventListener('dragleave', handleDragLeave);
        uploadZone.addEventListener('drop', handleDrop);
    }

    if (fileInput) {
        fileInput.addEventListener('change', handleFileSelect);
    }

    if (chooseBtn) {
        chooseBtn.addEventListener('click', () => {
            if (fileInput) fileInput.click();
        });
    }

    // Navigation buttons
    document.getElementById('reconciliation-back-btn')?.addEventListener('click', goBackToUpload);
    document.getElementById('reconciliation-cancel-btn')?.addEventListener('click', goBackToUpload);
    document.getElementById('reconciliation-results-back-btn')?.addEventListener('click', goBackToUpload);
    document.getElementById('reconciliation-run-btn')?.addEventListener('click', runReconciliation);
    document.getElementById('reconciliation-accept-btn')?.addEventListener('click', acceptAllMatches);

    // Result tabs
    document.getElementById('reconciliation-tab-matched')?.addEventListener('click', () => switchResultTab('matched'));
    document.getElementById('reconciliation-tab-possible')?.addEventListener('click', () => switchResultTab('possible'));
    document.getElementById('reconciliation-tab-unplanned')?.addEventListener('click', () => switchResultTab('unplanned'));
}

function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.style.borderColor = 'var(--color-secondary)';
    e.currentTarget.style.backgroundColor = 'rgba(52, 152, 219, 0.05)';
}

function handleDragLeave(e) {
    e.currentTarget.style.borderColor = '#ddd';
    e.currentTarget.style.backgroundColor = 'white';
}

function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.style.borderColor = '#ddd';
    e.currentTarget.style.backgroundColor = 'white';

    const files = e.dataTransfer.files;
    if (files.length > 0) {
        uploadBankStatement(files[0]);
    }
}

async function handleFileSelect(event) {
    /**
     * Handle file selection from input
     */
    const files = event.target.files;
    if (files.length === 0) return;
    uploadBankStatement(files[0]);
}

// ============================================================================
// Upload
// ============================================================================

async function uploadBankStatement(file) {
    /**
     * Upload bank statement CSV to server
     */
    if (!file.name.endsWith('.csv')) {
        window.CashFlowUtils.showToast('Please upload a CSV file', 'error');
        return;
    }

    reconciliationState.uploadInProgress = true;

    try {
        const progressDiv = document.getElementById('reconciliation-upload-progress');
        if (progressDiv) progressDiv.style.display = 'block';

        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch('/api/bank/upload', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            throw new Error(`Upload failed: ${response.statusText}`);
        }

        const result = await response.json();

        if (!result.upload_id) {
            throw new Error('Upload response missing upload_id');
        }

        if (result.duplicate) {
            window.CashFlowUtils.showToast('This statement was already uploaded', 'warning');
        } else {
            window.CashFlowUtils.showToast(`Uploaded ${result.transaction_count} transactions`, 'success');
        }

        reconciliationState.currentUploadId = result.upload_id;
        await loadPreview(result.upload_id);

    } catch (error) {
        console.error('Upload error:', error);
        window.CashFlowUtils.showToast('Upload failed: ' + error.message, 'error');
    } finally {
        reconciliationState.uploadInProgress = false;
        const progressDiv = document.getElementById('reconciliation-upload-progress');
        if (progressDiv) progressDiv.style.display = 'none';
    }
}

// ============================================================================
// Preview
// ============================================================================

async function ensureReconciliationPageExists() {
    /**
     * Ensure the reconciliation page structure exists
     */
    if (!document.getElementById('reconciliation-upload-section')) {
        console.log('Reconciliation page missing, reloading...');
        await loadReconciliation();
    }
}

async function loadPreview(uploadId) {
    /**
     * Load transaction preview and matching candidates
     */
    try {
        // Ensure page structure exists
        await ensureReconciliationPageExists();

        const response = await fetch(`/api/bank/uploads/${uploadId}/transactions`);

        if (!response.ok) {
            throw new Error(`Failed to load preview: ${response.statusText}`);
        }

        const data = await response.json();

        // Get sections
        const uploadSection = document.getElementById('reconciliation-upload-section');
        const previewSection = document.getElementById('reconciliation-preview-section');

        if (!uploadSection || !previewSection) {
            throw new Error('Page elements still not found after reload');
        }

        uploadSection.style.display = 'none';
        previewSection.style.display = 'block';
        reconciliationState.currentTab = 'preview';

        // Render preview
        const previewContent = document.getElementById('reconciliation-preview-content');
        if (!previewContent) {
            throw new Error('Preview content element not found');
        }

        let html = '<table class="reconciliation-table"><thead><tr>';
        html += '<th>Date</th><th>Description</th><th>Amount</th><th>Top Match</th><th>Score</th>';
        html += '</tr></thead><tbody>';

        for (const preview of data.previews) {
            const topMatch = preview.candidates.length > 0 ? preview.candidates[0] : null;
            const matchDisplay = topMatch
                ? `${topMatch.party} (${window.CashFlowUtils.formatINR(topMatch.planned_amount)})`
                : 'No match';
            const scoreDisplay = topMatch ? `${topMatch.score}%` : '-';
            const scoreClass = topMatch && topMatch.score >= 70 ? 'score-high' : topMatch && topMatch.score >= 40 ? 'score-medium' : 'score-low';

            html += `<tr>`;
            html += `<td>${preview.txn_date}</td>`;
            html += `<td>${preview.description.substring(0, 40)}...</td>`;
            html += `<td class="text-right">${window.CashFlowUtils.formatINR(preview.amount)}</td>`;
            html += `<td>${matchDisplay}</td>`;
            html += `<td><span class="score-badge ${scoreClass}">${scoreDisplay}</span></td>`;
            html += `</tr>`;
        }

        html += '</tbody></table>';
        previewContent.innerHTML = html;

        console.log('✅ Preview loaded successfully');

    } catch (error) {
        console.error('Load preview error:', error);
        window.CashFlowUtils.showToast('Preview failed: ' + error.message, 'error');
    }
}

async function goBackToUpload() {
    /**
     * Go back to upload section
     */
    // Ensure page structure exists
    await ensureReconciliationPageExists();

    reconciliationState.currentUploadId = null;

    const uploadSection = document.getElementById('reconciliation-upload-section');
    const previewSection = document.getElementById('reconciliation-preview-section');
    const resultsSection = document.getElementById('reconciliation-results-section');

    if (uploadSection) uploadSection.style.display = 'block';
    if (previewSection) previewSection.style.display = 'none';
    if (resultsSection) resultsSection.style.display = 'none';

    const fileInput = document.getElementById('reconciliation-file-input');
    if (fileInput) fileInput.value = '';

    reconciliationState.currentTab = 'upload';

    // Reload past uploads list
    await loadPastUploads();
}

// ============================================================================
// Reconciliation
// ============================================================================

async function runReconciliation() {
    /**
     * Execute reconciliation algorithm
     */
    if (!reconciliationState.currentUploadId) {
        window.CashFlowUtils.showToast('No upload selected', 'error');
        return;
    }

    // Ensure page structure exists
    await ensureReconciliationPageExists();

    reconciliationState.reconcileInProgress = true;
    const btn = document.getElementById('reconciliation-run-btn');

    if (!btn) {
        window.CashFlowUtils.showToast('Page structure error', 'error');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Reconciling...';

    try {
        const response = await fetch(`/api/bank/reconcile/${reconciliationState.currentUploadId}`, {
            method: 'POST'
        });

        if (!response.ok) {
            throw new Error(`Reconciliation failed: ${response.statusText}`);
        }

        const result = await response.json();

        if (result.error) {
            throw new Error(result.error);
        }

        window.CashFlowUtils.showToast('Reconciliation complete!', 'success');
        await loadResults(reconciliationState.currentUploadId, result);

    } catch (error) {
        console.error('Reconciliation error:', error);
        window.CashFlowUtils.showToast('Reconciliation failed: ' + error.message, 'error');
    } finally {
        reconciliationState.reconcileInProgress = false;
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Run Reconciliation';
        }
    }
}

// ============================================================================
// Results
// ============================================================================

async function loadResults(uploadId, summary) {
    /**
     * Load and display reconciliation results
     */
    try {
        // Ensure page structure exists
        await ensureReconciliationPageExists();

        const previewSection = document.getElementById('reconciliation-preview-section');
        const resultsSection = document.getElementById('reconciliation-results-section');

        if (!previewSection || !resultsSection) {
            throw new Error('Results sections not found after reload');
        }

        previewSection.style.display = 'none';
        resultsSection.style.display = 'block';
        reconciliationState.currentTab = 'results';

        // Update summary
        document.getElementById('reconciliation-result-matched').textContent = summary.matched || 0;
        document.getElementById('reconciliation-result-possible').textContent = summary.possible || 0;
        document.getElementById('reconciliation-result-unplanned').textContent = summary.unplanned || 0;
        document.getElementById('reconciliation-result-unmatched').textContent = summary.unmatched || 0;

        // Load matched transactions
        await loadResultTransactions(uploadId, 'matched');

    } catch (error) {
        console.error('Load results error:', error);
        window.CashFlowUtils.showToast('Results failed: ' + error.message, 'error');
    }
}

async function updateSummaryCounts(uploadId) {
    /**
     * Recalculate summary counts from current data
     */
    try {
        const response = await fetch(`/api/bank/uploads/${uploadId}/transactions`);
        const data = await response.json();

        let matched = 0, possible = 0, unplanned = 0;

        for (const preview of data.previews) {
            if (preview.match_status === 'matched') matched++;
            else if (preview.match_status === 'possible') possible++;
            else if (preview.match_status === 'unplanned') unplanned++;
        }

        // Update summary cards
        document.getElementById('reconciliation-result-matched').textContent = matched;
        document.getElementById('reconciliation-result-possible').textContent = possible;
        document.getElementById('reconciliation-result-unplanned').textContent = unplanned;

    } catch (error) {
        console.error('Update summary error:', error);
    }
}

async function switchResultTab(tab) {
    /**
     * Switch between results tabs
     */
    if (!reconciliationState.currentUploadId) return;

    // Update active button
    document.querySelectorAll('#reconciliation-results-section .tab-btn').forEach(btn => btn.classList.remove('active'));
    event.target?.classList.add('active');

    await loadResultTransactions(reconciliationState.currentUploadId, tab);
}

async function loadResultTransactions(uploadId, status) {
    /**
     * Load transactions with given match status
     */
    try {
        const response = await fetch(`/api/bank/uploads/${uploadId}/transactions`);
        const data = await response.json();

        const filtered = data.previews.filter(p => {
            // Use actual match_status from database if available
            if (p.match_status) {
                if (status === 'matched') return p.match_status === 'matched';
                if (status === 'possible') return p.match_status === 'possible';
                if (status === 'unplanned') return p.match_status === 'unplanned';
            } else {
                // Fallback to score-based filtering if match_status not available
                if (status === 'matched') return p.candidates.length > 0 && p.candidates[0].score >= 70;
                if (status === 'possible') return p.candidates.length > 0 && p.candidates[0].score >= 40 && p.candidates[0].score < 70;
                if (status === 'unplanned') return p.candidates.length === 0;
            }
            return false;
        });

        let html = filtered.length === 0
            ? `<p style="text-align: center; color: #666;">No transactions in this category</p>`
            : '<table class="results-table"><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Matched To</th><th>Score</th><th>Action</th></tr></thead><tbody>';

        for (const txn of filtered) {
            const topMatch = txn.candidates.length > 0 ? txn.candidates[0] : null;
            if (!topMatch && status !== 'unplanned' && !txn.matched_entry_id) continue;

            html += `<tr>`;
            html += `<td>${txn.txn_date}</td>`;
            html += `<td>${txn.description.substring(0, 40)}...</td>`;
            html += `<td class="text-right">${window.CashFlowUtils.formatINR(txn.amount)}</td>`;

            // Show either the matched entry or the top candidate
            const displayMatch = topMatch || (txn.matched_entry_id ? { party: 'Linked Entry' } : null);

            if (displayMatch) {
                html += `<td>${displayMatch.party}${topMatch ? '' : ' (Manual)'}</td>`;
                html += `<td><span class="score-badge">${topMatch ? topMatch.score + '%' : 'Linked'}</span></td>`;
                html += `<td><button class="btn btn-sm btn-secondary" onclick="openLinkModal(${txn.txn_id}, ${txn.amount}, '${txn.description}')">Change</button></td>`;
            } else {
                html += `<td>-</td><td>-</td>`;
                html += `<td><button class="btn btn-sm btn-secondary" onclick="openLinkModal(${txn.txn_id}, ${txn.amount}, '${txn.description}')">Link</button></td>`;
            }

            html += `</tr>`;
        }

        html += '</tbody></table>';
        document.getElementById('reconciliation-results-content').innerHTML = html;

    } catch (error) {
        console.error('Load result transactions error:', error);
        document.getElementById('reconciliation-results-content').innerHTML = `<p class="error">Error: ${error.message}</p>`;
    }
}

// ============================================================================
// Manual Link Modal
// ============================================================================

async function openLinkModal(txnId, amount, description) {
    /**
     * Open modal to manually link a bank transaction to an entry
     */
    reconciliationState.manualLinkTxnId = txnId;
    reconciliationState.manualLinkAmount = amount;

    // Update modal info
    document.getElementById('manual-link-txn-info').innerHTML =
        `<strong>${description}</strong><br>Amount: ${window.CashFlowUtils.formatINR(amount)}`;

    // Load available entries (both expense and income)
    try {
        const expenseRes = await fetch('/api/entries?type=expense&limit=1000');
        const incomeRes = await fetch('/api/entries?type=income&limit=1000');

        const expenses = (await expenseRes.json()).entries || [];
        const incomes = (await incomeRes.json()).entries || [];

        let html = '';

        if (expenses.length === 0 && incomes.length === 0) {
            html = '<p style="text-align: center; color: #999;">No entries available</p>';
        } else {
            html = '<div style="padding: var(--spacing-md);">';

            if (expenses.length > 0) {
                html += '<div style="margin-bottom: var(--spacing-lg);"><strong>Expenses</strong></div>';
                for (const entry of expenses) {
                    html += `
                        <div style="padding: var(--spacing-sm); border: 1px solid #eee; margin-bottom: 8px; border-radius: 4px; cursor: pointer;"
                             onclick="selectLinkEntry(${entry.id}, '${entry.party}')">
                            <div style="font-weight: 500;">${entry.party}</div>
                            <div style="font-size: 12px; color: #666;">${entry.date} · ${window.CashFlowUtils.formatINR(entry.planned_amount)}</div>
                        </div>
                    `;
                }
            }

            if (incomes.length > 0) {
                html += '<div style="margin-bottom: var(--spacing-lg); margin-top: var(--spacing-lg);"><strong>Income</strong></div>';
                for (const entry of incomes) {
                    html += `
                        <div style="padding: var(--spacing-sm); border: 1px solid #eee; margin-bottom: 8px; border-radius: 4px; cursor: pointer;"
                             onclick="selectLinkEntry(${entry.id}, '${entry.party}')">
                            <div style="font-weight: 500;">${entry.party}</div>
                            <div style="font-size: 12px; color: #666;">${entry.date} · ${window.CashFlowUtils.formatINR(entry.planned_amount)}</div>
                        </div>
                    `;
                }
            }

            html += '</div>';
        }

        document.getElementById('manual-link-entries').innerHTML = html;
        document.getElementById('manual-link-modal').style.display = 'flex';

    } catch (error) {
        window.CashFlowUtils.showToast('Failed to load entries: ' + error.message, 'error');
    }
}

function selectLinkEntry(entryId, partyName) {
    /**
     * Select an entry to link to
     */
    // Visual feedback
    document.querySelectorAll('#manual-link-entries > div > div').forEach(el => {
        el.style.borderColor = '#eee';
        el.style.backgroundColor = 'white';
    });

    event.currentTarget.style.borderColor = 'var(--color-success)';
    event.currentTarget.style.backgroundColor = '#f0f8f0';

    // Store selected entry
    reconciliationState.selectedLinkEntryId = entryId;
    document.getElementById('manual-link-confirm-btn').disabled = false;
}

async function confirmManualLink() {
    /**
     * Confirm and submit manual link
     */
    const txnId = reconciliationState.manualLinkTxnId;
    const entryId = reconciliationState.selectedLinkEntryId;

    if (!txnId || !entryId) {
        window.CashFlowUtils.showToast('Please select an entry', 'warning');
        return;
    }

    try {
        const response = await fetch(`/api/bank/transactions/${txnId}/match?entry_id=${entryId}`, {
            method: 'PUT'
        });

        if (!response.ok) {
            throw new Error(`Link failed: ${response.statusText}`);
        }

        window.CashFlowUtils.showToast('✓ Transaction linked successfully', 'success');
        closeLinkModal();

        // Reload results and update summary
        await loadResultTransactions(reconciliationState.currentUploadId, reconciliationState.currentTab);
        await updateSummaryCounts(reconciliationState.currentUploadId);

    } catch (error) {
        console.error('Link error:', error);
        window.CashFlowUtils.showToast('Failed to link transaction: ' + error.message, 'error');
    }
}

function closeLinkModal() {
    /**
     * Close the manual link modal
     */
    document.getElementById('manual-link-modal').style.display = 'none';
    reconciliationState.manualLinkTxnId = null;
    reconciliationState.selectedLinkEntryId = null;
    document.getElementById('manual-link-confirm-btn').disabled = true;
}

function acceptAllMatches() {
    /**
     * Accept all matched transactions
     */
    if (confirm('Accept all matched transactions and update entry statuses?')) {
        window.CashFlowUtils.showToast('All matches accepted', 'success');
        goBackToUpload();
    }
}

// ============================================================================
// Past Uploads
// ============================================================================

async function loadPastUploads() {
    /**
     * Load and display past bank statement uploads
     */
    try {
        const response = await fetch('/api/bank/uploads?limit=10');
        const data = await response.json();

        const listEl = document.getElementById('reconciliation-past-uploads-list');
        if (!listEl) return;

        let html = '';
        if (data.uploads.length === 0) {
            html = '<p style="color: #999;">No uploads yet</p>';
        } else {
            html = '<table class="uploads-table"><thead><tr><th>File</th><th>Date</th><th>Period</th><th>Status</th><th>Actions</th></tr></thead><tbody>';

            for (const upload of data.uploads) {
                const uploadDate = new Date(upload.upload_date).toLocaleDateString();
                const period = upload.period_start && upload.period_end
                    ? `${upload.period_start} to ${upload.period_end}`
                    : '-';

                html += `<tr>`;
                html += `<td>${upload.filename}</td>`;
                html += `<td>${uploadDate}</td>`;
                html += `<td>${period}</td>`;
                html += `<td><span class="badge badge-${upload.status}">${upload.status}</span></td>`;
                html += `<td>`;
                html += `<button class="btn btn-sm btn-secondary" onclick="viewUpload(${upload.id})">View</button>`;
                html += `<button class="btn btn-sm btn-danger" onclick="deleteUpload(${upload.id})">Delete</button>`;
                html += `</td>`;
                html += `</tr>`;
            }

            html += '</tbody></table>';
        }

        listEl.innerHTML = html;

    } catch (error) {
        console.error('Load past uploads error:', error);
        const listEl = document.getElementById('reconciliation-past-uploads-list');
        if (listEl) {
            listEl.innerHTML = `<p class="error">Error: ${error.message}</p>`;
        }
    }
}

function viewUpload(uploadId) {
    reconciliationState.currentUploadId = uploadId;
    loadPreview(uploadId);
}

async function deleteUpload(uploadId) {
    /**
     * Delete a bank statement upload
     */
    if (!confirm('Are you sure you want to delete this upload and all associated data?')) {
        return;
    }

    try {
        const response = await fetch(`/api/bank/uploads/${uploadId}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            throw new Error(`Delete failed: ${response.statusText}`);
        }

        window.CashFlowUtils.showToast('Upload deleted successfully', 'success');

        // Reload the past uploads list
        await loadPastUploads();

    } catch (error) {
        console.error('Delete error:', error);
        window.CashFlowUtils.showToast('Failed to delete upload: ' + error.message, 'error');
    }
}

// ============================================================================
// Export
// ============================================================================

window.loadReconciliation = loadReconciliation;
window.loadReconcile = loadReconciliation;
window.deleteUpload = deleteUpload;
window.viewUpload = viewUpload;
