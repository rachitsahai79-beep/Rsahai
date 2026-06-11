/**
 * CSV Bulk Import Page - Upload, validate, preview, and import entries
 */

let importState = {
    csvData: null,           // Parsed rows
    validRows: [],           // Rows passing validation
    errorRows: [],           // Row + error object pairs
    importResult: null       // Response from API
};

async function loadImportEntries() {
    /**
     * Load and render the CSV import page
     */
    const appContent = document.getElementById('app-content');

    try {
        // Initialize category cache
        if (window.CategoryCache && typeof window.CategoryCache.initialize === 'function') {
            await window.CategoryCache.initialize();
        }

        let html = '<h2>Bulk Import Entries</h2>';
        html += '<p style="color: #666; margin-bottom: var(--spacing-lg);">Upload a CSV file to import multiple entries at once. CSV must have columns: type, date, category, party, planned_amount, and optionally actual_amount, description, status.</p>';

        // Step 1: Upload Zone
        html += `
            <div id="import-step-1" class="import-step">
                <h3>Step 1: Upload CSV File</h3>
                <div class="upload-zone" id="upload-zone" ondrop="handleDrop(event)" ondragover="handleDragOver(event)" ondragleave="handleDragLeave(event)">
                    <div style="text-align: center; padding: var(--spacing-lg);">
                        <div style="font-size: 48px; margin-bottom: var(--spacing-md);">📁</div>
                        <p style="font-weight: 600; margin-bottom: var(--spacing-sm);">Drag & drop your CSV file here</p>
                        <p style="color: #999; font-size: 14px; margin-bottom: var(--spacing-md);">or</p>
                        <input type="file" id="csv-file-input" accept=".csv" onchange="handleFileSelect(event)" style="display: none;">
                        <button class="btn btn-primary" onclick="document.getElementById('csv-file-input').click()">Choose File</button>
                    </div>
                </div>
                <div id="upload-progress" style="display: none; margin-top: var(--spacing-md);">
                    <p id="upload-message" style="color: #666;"></p>
                </div>
            </div>

            <!-- Step 2: Preview (initially hidden) -->
            <div id="import-step-2" class="import-step" style="display: none;">
                <h3>Step 2: Preview & Validate</h3>
                <div id="preview-container"></div>
            </div>

            <!-- Step 3: Results (initially hidden) -->
            <div id="import-step-3" class="import-step" style="display: none;">
                <h3>Step 3: Import Results</h3>
                <div id="results-container"></div>
            </div>
        `;

        appContent.innerHTML = html;

    } catch (error) {
        console.error('Load import page error:', error);
        appContent.innerHTML = `<p class="error">Error loading import page: ${error.message}</p>`;
    }
}

function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    const zone = document.getElementById('upload-zone');
    zone.classList.add('dragover');
}

function handleDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    const zone = document.getElementById('upload-zone');
    zone.classList.remove('dragover');
}

function handleDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    const zone = document.getElementById('upload-zone');
    zone.classList.remove('dragover');

    const files = event.dataTransfer.files;
    if (files.length > 0) {
        handleFileSelect({ target: { files } });
    }
}

async function handleFileSelect(event) {
    /**
     * Handle file selection from input or drop
     */
    const files = event.target.files;
    if (files.length === 0) return;

    const file = files[0];
    if (!file.name.toLowerCase().endsWith('.csv')) {
        window.CashFlowUtils.showToast('Please select a CSV file', 'warning');
        return;
    }

    try {
        // Show progress
        const progressDiv = document.getElementById('upload-progress');
        const messageDiv = document.getElementById('upload-message');

        if (!progressDiv || !messageDiv) {
            throw new Error('Page elements not found. Please refresh and try again.');
        }

        progressDiv.style.display = 'block';
        messageDiv.textContent = 'Parsing CSV file...';

        // Parse CSV
        importState.csvData = await parseCSVFile(file);

        // Validate rows
        messageDiv.textContent = `Validating ${importState.csvData.length} rows...`;
        validateCSVRows(importState.csvData);

        messageDiv.textContent = `✓ Validation complete: ${importState.validRows.length} valid, ${importState.errorRows.length} errors`;

        // Hide step 1, show step 2
        const step1 = document.getElementById('import-step-1');
        const step2 = document.getElementById('import-step-2');

        if (!step1 || !step2) {
            throw new Error('Import steps not found. Please refresh and try again.');
        }

        step1.style.display = 'none';
        step2.style.display = 'block';

        // Render preview
        renderPreviewTable();

    } catch (error) {
        console.error('File handling error:', error);
        console.error('Stack:', error.stack);
        console.error('Error type:', error.constructor.name);
        window.CashFlowUtils.showToast('Upload failed: ' + error.message, 'error');
    }
}

function parseCSVFile(file) {
    /**
     * Parse CSV file using Papa Parse
     * Returns promise that resolves with array of objects (one per row)
     */
    return new Promise((resolve, reject) => {
        if (!window.Papa) {
            reject(new Error('Papa Parse library not loaded'));
            return;
        }

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            dynamicTyping: false,
            complete: (results) => {
                if (results.errors && results.errors.length > 0) {
                    console.warn('Papa Parse errors:', results.errors);
                }
                resolve(results.data || []);
            },
            error: (error) => {
                reject(new Error(`CSV parsing failed: ${error.message}`));
            }
        });
    });
}

function validateCSVRows(csvData) {
    /**
     * Validate each CSV row and populate importState.validRows and importState.errorRows
     */
    importState.validRows = [];
    importState.errorRows = [];

    const validStatuses = ['planned', 'paid', 'received', 'missed', 'delayed'];

    // Get categories from cache
    let expenseCategories = [];
    let incomeCategories = [];

    if (!window.CategoryCache) {
        console.warn('CategoryCache not available, proceeding without category validation');
    } else {
        try {
            expenseCategories = window.CategoryCache.getRootCategories('expense') || [];
            incomeCategories = window.CategoryCache.getRootCategories('income') || [];
        } catch (e) {
            console.warn('Error getting categories:', e);
        }
    }

    const expenseCategoryMap = {};
    expenseCategories.forEach(c => {
        expenseCategoryMap[c.key.toLowerCase()] = c.id;
    });

    const incomeCategoryMap = {};
    incomeCategories.forEach(c => {
        incomeCategoryMap[c.key.toLowerCase()] = c.id;
    });

    for (let rowNum = 1; rowNum <= csvData.length; rowNum++) {
        const row = csvData[rowNum - 1];
        const errors = [];

        // Validate type
        const type = (row.type || '').toLowerCase().trim();
        if (!['expense', 'income'].includes(type)) {
            errors.push({ field: 'type', message: 'Must be "expense" or "income"' });
        }

        // Validate date
        const date = (row.date || '').trim();
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(date)) {
            errors.push({ field: 'date', message: 'Must be YYYY-MM-DD format' });
        }

        // Validate category and resolve to ID
        const category = (row.category || '').toLowerCase().trim();
        const categoryMap = type === 'income' ? incomeCategoryMap : expenseCategoryMap;
        const categoryId = categoryMap[category];

        if (!category) {
            errors.push({ field: 'category', message: 'Required' });
        } else if (!categoryId) {
            const validCats = Object.keys(categoryMap);
            errors.push({ field: 'category', message: `Invalid for ${type}. Valid: ${validCats.join(', ')}` });
        }

        // Validate party
        const party = (row.party || '').trim();
        if (!party) {
            errors.push({ field: 'party', message: 'Required' });
        }

        // Validate planned_amount
        const plannedAmount = (row.planned_amount || '').trim();
        if (!plannedAmount) {
            errors.push({ field: 'planned_amount', message: 'Required' });
        } else if (isNaN(parseInt(plannedAmount))) {
            errors.push({ field: 'planned_amount', message: 'Must be a number' });
        }

        // Validate actual_amount (optional)
        const actualAmount = (row.actual_amount || '').trim();
        if (actualAmount && isNaN(parseInt(actualAmount))) {
            errors.push({ field: 'actual_amount', message: 'Must be a number' });
        }

        // Validate status (optional, defaults to 'planned')
        const status = (row.status || 'planned').toLowerCase().trim();
        if (!validStatuses.includes(status)) {
            errors.push({ field: 'status', message: `Must be one of: ${validStatuses.join(', ')}` });
        }

        if (errors.length > 0) {
            importState.errorRows.push({ row: rowNum, errors });
        } else {
            // Convert to API format (amounts in paise = rupees * 100)
            const validRow = {
                type,
                date,
                category,
                category_id: categoryId,  // Include resolved category ID
                party,
                description: (row.description || '').trim() || undefined,
                planned_amount: Math.round(parseFloat(plannedAmount) * 100),  // Convert to paise
                actual_amount: actualAmount ? Math.round(parseFloat(actualAmount) * 100) : undefined,  // Convert to paise
                status: status
            };
            console.log(`Row ${rowNum}: Created entry:`, validRow);  // Debug log
            importState.validRows.push(validRow);
        }
    }
}

function renderPreviewTable() {
    /**
     * Render a preview table showing valid and invalid rows
     */
    const container = document.getElementById('preview-container');

    if (!container) {
        console.error('preview-container not found');
        window.CashFlowUtils.showToast('Page error: Preview container not found', 'error');
        return;
    }

    let html = '';

    // Summary
    html += `
        <div style="background-color: #f8f9fa; padding: var(--spacing-md); border-radius: 6px; margin-bottom: var(--spacing-md);">
            <p style="font-weight: 600; margin-bottom: 8px;">📊 Import Summary</p>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--spacing-md);">
                <div>
                    <div style="font-size: 24px; font-weight: 600; color: var(--color-success);">${importState.validRows.length}</div>
                    <div style="font-size: 12px; color: #666;">Valid Rows</div>
                </div>
                <div>
                    <div style="font-size: 24px; font-weight: 600; color: ${importState.errorRows.length > 0 ? 'var(--color-danger)' : '#999'};">${importState.errorRows.length}</div>
                    <div style="font-size: 12px; color: #666;">Errors</div>
                </div>
            </div>
        </div>
    `;

    // Valid rows preview (first 10)
    if (importState.validRows.length > 0) {
        html += '<h4>Valid Rows (showing first 10)</h4>';
        html += '<div class="preview-table-wrapper" style="overflow-x: auto; margin-bottom: var(--spacing-lg);">';
        html += '<table class="preview-table" style="border-collapse: collapse; width: 100%; font-size: 12px;">';
        html += '<thead style="background-color: var(--color-success); color: white;"><tr>';
        html += '<th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Type</th>';
        html += '<th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Date</th>';
        html += '<th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Category</th>';
        html += '<th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Party</th>';
        html += '<th style="padding: 8px; border: 1px solid #ddd; text-align: right;">Planned</th>';
        html += '<th style="padding: 8px; border: 1px solid #ddd; text-align: left;">Status</th>';
        html += '</tr></thead><tbody>';

        for (let i = 0; i < Math.min(10, importState.validRows.length); i++) {
            const row = importState.validRows[i];
            html += '<tr style="border-bottom: 1px solid #eee;">';
            html += `<td style="padding: 8px; border: 1px solid #ddd;">${row.type}</td>`;
            html += `<td style="padding: 8px; border: 1px solid #ddd;">${row.date}</td>`;
            html += `<td style="padding: 8px; border: 1px solid #ddd;">${row.category}</td>`;
            html += `<td style="padding: 8px; border: 1px solid #ddd;">${row.party}</td>`;
            html += `<td style="padding: 8px; border: 1px solid #ddd; text-align: right;">${window.CashFlowUtils.formatINR(row.planned_amount)}</td>`;
            html += `<td style="padding: 8px; border: 1px solid #ddd;">${row.status}</td>`;
            html += '</tr>';
        }

        html += '</tbody></table>';
        html += '</div>';

        if (importState.validRows.length > 10) {
            html += `<p style="color: #999; font-size: 12px;">+ ${importState.validRows.length - 10} more rows...</p>`;
        }
    }

    // Error rows
    if (importState.errorRows.length > 0) {
        html += '<h4>Rows with Errors</h4>';
        html += '<div style="margin-bottom: var(--spacing-lg);">';

        for (const errorRow of importState.errorRows.slice(0, 5)) {
            html += `
                <div style="background-color: #fff5f5; border-left: 4px solid var(--color-danger); padding: var(--spacing-md); margin-bottom: var(--spacing-md); border-radius: 4px;">
                    <p style="font-weight: 600; margin-bottom: 4px;">Row ${errorRow.row}:</p>
                    <ul style="margin: 0; padding-left: 20px; font-size: 12px;">
            `;

            for (const err of errorRow.errors) {
                html += `<li><strong>${err.field}:</strong> ${err.message}</li>`;
            }

            html += `
                    </ul>
                </div>
            `;
        }

        if (importState.errorRows.length > 5) {
            html += `<p style="color: #999; font-size: 12px;">+ ${importState.errorRows.length - 5} more errors...</p>`;
        }

        html += '</div>';
    }

    // Buttons
    html += '<div style="display: flex; gap: var(--spacing-md); margin-top: var(--spacing-lg);">';
    html += '<button class="btn btn-secondary" onclick="cancelImport()">← Back</button>';

    if (importState.validRows.length > 0) {
        html += `<button class="btn btn-primary" onclick="submitImport()">✓ Import ${importState.validRows.length} Entries</button>`;
    } else {
        html += '<button class="btn" style="opacity: 0.5; cursor: not-allowed;">No Valid Rows</button>';
    }

    html += '</div>';

    container.innerHTML = html;
}

function cancelImport() {
    /**
     * Cancel import and go back to upload step
     */
    importState = {
        csvData: null,
        validRows: [],
        errorRows: [],
        importResult: null
    };

    document.getElementById('import-step-1').style.display = 'block';
    document.getElementById('import-step-2').style.display = 'none';
    document.getElementById('import-step-3').style.display = 'none';
    document.getElementById('upload-progress').style.display = 'none';
    document.getElementById('csv-file-input').value = '';
}

async function submitImport() {
    /**
     * Submit import to API
     */
    const container = document.getElementById('preview-container');
    container.innerHTML = '<p style="color: #666;">Importing entries...</p>';

    try {
        console.log('Submitting', importState.validRows.length, 'entries to API:', importState.validRows);

        const response = await window.CashFlowAPI.bulkImportEntries(importState.validRows);

        console.log('API Response:', response);
        importState.importResult = response;

        // Hide step 2, show step 3
        document.getElementById('import-step-2').style.display = 'none';
        document.getElementById('import-step-3').style.display = 'block';

        renderResults(response);

        // Show success message
        if (response.summary && response.summary.created > 0) {
            window.CashFlowUtils.showToast(`✓ Successfully imported ${response.summary.created} entries!`, 'success');
        }

    } catch (error) {
        console.error('Import error:', error);
        container.innerHTML = `<p class="error">Error submitting import: ${error.message}</p>`;
        window.CashFlowUtils.showToast('Import failed: ' + error.message, 'error');
    }
}

function renderResults(response) {
    /**
     * Render the import results screen
     */
    const container = document.getElementById('results-container');

    if (!container) {
        console.error('results-container not found');
        window.CashFlowUtils.showToast('Page error: Results container not found', 'error');
        return;
    }

    const summary = response.summary || {};
    const errors = response.errors || [];

    let html = '';

    // Results summary
    html += `
        <div style="background-color: #f0f8ff; padding: var(--spacing-lg); border-radius: 6px; margin-bottom: var(--spacing-lg);">
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--spacing-md);">
                <div>
                    <div style="font-size: 32px; font-weight: 600; color: var(--color-success);">✓</div>
                    <div style="font-size: 18px; font-weight: 600; color: var(--color-success);">${summary.created || 0}</div>
                    <div style="font-size: 12px; color: #666;">Entries Created</div>
                </div>
                <div>
                    <div style="font-size: 32px; font-weight: 600; color: var(--color-danger);">!</div>
                    <div style="font-size: 18px; font-weight: 600; color: var(--color-danger);">${summary.failed || 0}</div>
                    <div style="font-size: 12px; color: #666;">Failed</div>
                </div>
                <div>
                    <div style="font-size: 32px; font-weight: 600; color: #999;">📊</div>
                    <div style="font-size: 18px; font-weight: 600; color: #999;">${summary.total_rows || 0}</div>
                    <div style="font-size: 12px; color: #666;">Total Rows</div>
                </div>
            </div>
        </div>
    `;

    // Error details (if any)
    if (errors && errors.length > 0) {
        html += '<h4>Error Details</h4>';
        html += '<div style="background-color: #fff5f5; padding: var(--spacing-md); border-radius: 6px; margin-bottom: var(--spacing-lg);">';

        for (const err of errors.slice(0, 10)) {
            html += `
                <div style="margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid #ffe0e0;">
                    <p style="font-weight: 600; margin-bottom: 4px; color: var(--color-danger);">Row ${err.row} - ${err.field}</p>
                    <p style="margin: 0; color: #666; font-size: 12px;">${err.message}</p>
                </div>
            `;
        }

        if (errors.length > 10) {
            html += `<p style="color: #999; font-size: 12px;">+ ${errors.length - 10} more errors...</p>`;
        }

        html += '</div>';
    }

    // Buttons
    html += `
        <div style="display: flex; gap: var(--spacing-md); margin-top: var(--spacing-lg);">
            <button class="btn btn-secondary" onclick="navigateTo('expenses')">View Expenses</button>
            <button class="btn btn-secondary" onclick="navigateTo('inflows')">View Inflows</button>
            <button class="btn btn-primary" onclick="loadImportEntries()">Import More</button>
        </div>
    `;

    container.innerHTML = html;
}

// Export globally
window.loadImportEntries = loadImportEntries;
window.handleDragOver = handleDragOver;
window.handleDragLeave = handleDragLeave;
window.handleDrop = handleDrop;
window.handleFileSelect = handleFileSelect;
window.cancelImport = cancelImport;
window.submitImport = submitImport;
