/**
 * Category Charts - Visualize spending and income by category
 */

async function loadCharts() {
    /**
     * Load and render category breakdown charts
     */
    const appContent = document.getElementById('app-content');

    try {
        let html = '<h2>Category Analysis</h2>';
        html += `
            <div class="charts-controls">
                <div class="form-group">
                    <label>Entry Type:</label>
                    <select id="charts-type" onchange="refreshCharts()">
                        <option value="expense">Expenses</option>
                        <option value="income">Income</option>
                        <option value="">All</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>From Date:</label>
                    <input type="date" id="charts-date-start" onchange="refreshCharts()" />
                </div>
                <div class="form-group">
                    <label>To Date:</label>
                    <input type="date" id="charts-date-end" onchange="refreshCharts()" />
                </div>
                <div class="form-group">
                    <label>Status:</label>
                    <select id="charts-status" onchange="refreshCharts()">
                        <option value="">All</option>
                        <option value="confirmed">Confirmed Only (Paid/Received)</option>
                    </select>
                </div>
            </div>
        `;

        html += '<div id="charts-summary"></div>';
        html += '<div class="charts-container">';
        html += '  <div id="charts-pie-container" class="chart-item"></div>';
        html += '  <div id="charts-bar-container" class="chart-item"></div>';
        html += '</div>';
        html += '<div id="charts-table-container"></div>';

        appContent.innerHTML = html;

        // Load chart data
        await refreshCharts();

    } catch (error) {
        console.error('Load charts error:', error);
        appContent.innerHTML = `<p class="error">Error loading charts: ${error.message}</p>`;
    }
}

async function refreshCharts() {
    /**
     * Refresh charts with current filters
     */
    const entryType = document.getElementById('charts-type')?.value || "";
    const dateStart = document.getElementById('charts-date-start')?.value || "";
    const dateEnd = document.getElementById('charts-date-end')?.value || "";
    const statusFilter = document.getElementById('charts-status')?.value || "";

    try {
        let url = '/api/summary/category-breakdown?';
        if (entryType) url += `entry_type=${entryType}&`;
        if (dateStart) url += `date_start=${dateStart}&`;
        if (dateEnd) url += `date_end=${dateEnd}&`;
        if (statusFilter) url += `status_filter=${statusFilter}&`;

        console.log('Fetching charts:', url);
        const response = await fetch(url);

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || `API error: ${response.status}`);
        }

        const data = await response.json();
        console.log('Charts data:', data);

        if (!data || !data.categories || data.categories.length === 0) {
            document.getElementById('charts-summary').innerHTML =
                '<div class="alert alert-info">No data found for selected filters.</div>';
            document.getElementById('charts-pie-container').innerHTML = '';
            document.getElementById('charts-bar-container').innerHTML = '';
            document.getElementById('charts-table-container').innerHTML = '';
            return;
        }

        // Render summary
        renderChartsSummary(data);

        // Render pie chart
        renderPieChart(data);

        // Render bar chart
        renderBarChart(data);

        // Render table
        renderCategoryTable(data);

    } catch (error) {
        console.error('Refresh charts error:', error);
        document.getElementById('charts-table-container').innerHTML =
            `<p class="error">Error loading charts: ${error.message}</p>`;
        document.getElementById('charts-summary').innerHTML = '';
        document.getElementById('charts-pie-container').innerHTML = '';
        document.getElementById('charts-bar-container').innerHTML = '';
    }
}

function renderChartsSummary(data) {
    /**
     * Render summary statistics
     */
    const container = document.getElementById('charts-summary');

    let html = `
        <div class="charts-summary-panel">
            <div class="summary-row">
                <div class="summary-item">
                    <div class="summary-label">Total Amount</div>
                    <div class="summary-value">${data.total_amount_display}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Total Count</div>
                    <div class="summary-value">${data.total_count}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Categories</div>
                    <div class="summary-value">${data.categories.length}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Type</div>
                    <div class="summary-value">${data.entry_type === 'expense' ? '📉 Expenses' : data.entry_type === 'income' ? '📈 Income' : 'All'}</div>
                </div>
            </div>
        </div>
    `;

    container.innerHTML = html;
}

function renderPieChart(data) {
    /**
     * Render pie chart using Chart.js
     */
    const container = document.getElementById('charts-pie-container');

    if (!window.Chart) {
        console.warn('Chart.js not loaded, skipping pie chart');
        return;
    }

    const labels = data.categories.map(c => c.category);
    const amounts = data.categories.map(c => c.amount / 100); // Convert to rupees
    const colors = generateColors(data.categories.length);

    container.innerHTML = `
        <div style="position: relative; height: 400px;">
            <canvas id="charts-pie"></canvas>
        </div>
    `;

    const canvas = document.getElementById('charts-pie');
    const ctx = canvas.getContext('2d');

    new window.Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [
                {
                    data: amounts,
                    backgroundColor: colors,
                    borderColor: '#fff',
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        padding: 15,
                        font: { size: 12 }
                    }
                }
            }
        }
    });
}

function renderBarChart(data) {
    /**
     * Render horizontal bar chart
     */
    const container = document.getElementById('charts-bar-container');

    if (!window.Chart) {
        console.warn('Chart.js not loaded, skipping bar chart');
        return;
    }

    const labels = data.categories.map(c => c.category);
    const amounts = data.categories.map(c => c.amount / 100);
    const colors = generateColors(data.categories.length);

    container.innerHTML = `
        <div style="position: relative; height: 400px;">
            <canvas id="charts-bar"></canvas>
        </div>
    `;

    const canvas = document.getElementById('charts-bar');
    const ctx = canvas.getContext('2d');

    new window.Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: data.entry_type === 'expense' ? 'Amount Spent' : 'Amount Received',
                    data: amounts,
                    backgroundColor: colors,
                    borderColor: colors.map(c => c.replace('0.7', '1')),
                    borderWidth: 1
                }
            ]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    ticks: {
                        callback: function(value) {
                            if (value >= 1000000) return (value / 1000000).toFixed(1) + 'M';
                            if (value >= 100000) return (value / 100000).toFixed(1) + 'L';
                            return '₹' + value.toLocaleString();
                        }
                    }
                }
            }
        }
    });
}

function renderCategoryTable(data) {
    /**
     * Render detailed category table
     */
    const container = document.getElementById('charts-table-container');

    let html = `
        <h3 style="margin-top: 32px;">Category Breakdown</h3>
        <table class="charts-table">
            <thead>
                <tr>
                    <th>Category</th>
                    <th>Amount</th>
                    <th>Count</th>
                    <th>% of Total</th>
                </tr>
            </thead>
            <tbody>
    `;

    data.categories.forEach(cat => {
        html += `
            <tr>
                <td><strong>${cat.category}</strong></td>
                <td>${cat.amount_display}</td>
                <td>${cat.count}</td>
                <td>
                    <div class="percentage-bar">
                        <div class="percentage-fill" style="width: ${cat.percentage}%"></div>
                        <span class="percentage-text">${cat.percentage}%</span>
                    </div>
                </td>
            </tr>
        `;
    });

    html += `
            </tbody>
            <tfoot>
                <tr style="font-weight: bold; background-color: var(--color-bg);">
                    <td>TOTAL</td>
                    <td>${data.total_amount_display}</td>
                    <td>${data.total_count}</td>
                    <td>100%</td>
                </tr>
            </tfoot>
        </table>
    `;

    container.innerHTML = html;
}

function generateColors(count) {
    /**
     * Generate distinct colors for charts
     */
    const baseColors = [
        'rgba(52, 152, 219, 0.7)',    // Blue
        'rgba(46, 204, 113, 0.7)',    // Green
        'rgba(231, 76, 60, 0.7)',     // Red
        'rgba(241, 196, 15, 0.7)',    // Yellow
        'rgba(155, 89, 182, 0.7)',    // Purple
        'rgba(26, 188, 156, 0.7)',    // Teal
        'rgba(230, 126, 34, 0.7)',    // Orange
        'rgba(52, 73, 94, 0.7)',      // Dark gray
        'rgba(149, 165, 166, 0.7)',   // Light gray
        'rgba(192, 57, 43, 0.7)'      // Dark red
    ];

    const colors = [];
    for (let i = 0; i < count; i++) {
        colors.push(baseColors[i % baseColors.length]);
    }
    return colors;
}

// CSS for charts
const chartsStyles = `
    .charts-controls {
        display: flex;
        gap: 16px;
        margin-bottom: 24px;
        padding: 16px;
        background-color: var(--color-bg);
        border-radius: 6px;
        flex-wrap: wrap;
    }

    .charts-controls .form-group {
        flex: 1;
        min-width: 200px;
        margin-bottom: 0;
    }

    .charts-summary-panel {
        background: white;
        border-radius: 8px;
        padding: 20px;
        margin: 16px 0;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .summary-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 20px;
    }

    .summary-item {
        padding: 12px;
        background: var(--color-bg);
        border-radius: 4px;
    }

    .summary-label {
        font-size: 11px;
        color: #7f8c8d;
        text-transform: uppercase;
        font-weight: 600;
        margin-bottom: 4px;
    }

    .summary-value {
        font-size: 20px;
        font-weight: bold;
        color: var(--color-primary);
    }

    .charts-container {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
        gap: 20px;
        margin: 20px 0;
    }

    .chart-item {
        background: white;
        border-radius: 8px;
        padding: 16px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .charts-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 16px;
        background: white;
        border-radius: 4px;
        overflow: hidden;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .charts-table th {
        background-color: var(--color-primary);
        color: white;
        padding: 12px;
        text-align: left;
        font-weight: 600;
        border: 1px solid #ecf0f1;
    }

    .charts-table td {
        padding: 12px;
        border-bottom: 1px solid #ecf0f1;
    }

    .charts-table tbody tr:hover {
        background-color: var(--color-bg);
    }

    .charts-table tfoot td {
        background-color: var(--color-bg);
        font-weight: bold;
        border-top: 2px solid var(--color-primary);
    }

    .percentage-bar {
        position: relative;
        height: 24px;
        background-color: #ecf0f1;
        border-radius: 3px;
        overflow: hidden;
    }

    .percentage-fill {
        position: absolute;
        top: 0;
        left: 0;
        height: 100%;
        background-color: var(--color-primary);
        transition: width 0.3s ease;
    }

    .percentage-text {
        position: absolute;
        top: 50%;
        left: 8px;
        transform: translateY(-50%);
        font-size: 12px;
        font-weight: 600;
        color: white;
        text-shadow: 0 1px 2px rgba(0,0,0,0.2);
    }
`;

// Inject styles
const chartsStyleEl = document.createElement('style');
chartsStyleEl.textContent = chartsStyles;
document.head.appendChild(chartsStyleEl);

// Export
window.loadCharts = loadCharts;
window.refreshCharts = refreshCharts;
