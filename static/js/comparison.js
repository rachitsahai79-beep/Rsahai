/**
 * Multi-period Comparison - Compare cash flow across weeks/months
 */

async function loadComparison() {
    /**
     * Load and render period comparison
     */
    const appContent = document.getElementById('app-content');

    try {
        let html = '<h2>Period Comparison</h2>';
        html += `
            <div class="comparison-controls">
                <div class="form-group">
                    <label>Period Type:</label>
                    <select id="comparison-period" onchange="refreshComparison()">
                        <option value="week">Week-over-Week</option>
                        <option value="month">Month-over-Month</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Number of Periods:</label>
                    <select id="comparison-count" onchange="refreshComparison()">
                        <option value="4">Last 4 periods</option>
                        <option value="6">Last 6 periods</option>
                        <option value="8">Last 8 periods</option>
                        <option value="12">Last 12 periods</option>
                    </select>
                </div>
            </div>
        `;

        html += '<div id="comparison-summary"></div>';
        html += '<div id="comparison-chart-container"></div>';
        html += '<div id="comparison-table-container"></div>';

        appContent.innerHTML = html;

        // Load comparison data
        await refreshComparison();

    } catch (error) {
        console.error('Load comparison error:', error);
        appContent.innerHTML = `<p class="error">Error loading comparison: ${error.message}</p>`;
    }
}

async function refreshComparison() {
    /**
     * Refresh comparison with current parameters
     */
    const periodType = document.getElementById('comparison-period')?.value || 'week';
    const periodCount = parseInt(document.getElementById('comparison-count')?.value || 4);

    try {
        // Fetch summary data for current and past periods
        const response = await fetch(`/api/summary?mode=day`);

        if (!response.ok) {
            throw new Error(`API error: ${response.status}`);
        }

        const summaryData = await response.json();

        // Process and compare periods
        const comparisonData = generateComparisonData(summaryData, periodType, periodCount);

        if (!comparisonData || comparisonData.periods.length === 0) {
            document.getElementById('comparison-summary').innerHTML =
                '<div class="alert alert-info">Not enough data for comparison.</div>';
            document.getElementById('comparison-chart-container').innerHTML = '';
            document.getElementById('comparison-table-container').innerHTML = '';
            return;
        }

        // Render summary
        renderComparisonSummary(comparisonData);

        // Render comparison chart
        renderComparisonChart(comparisonData);

        // Render comparison table
        renderComparisonTable(comparisonData);

    } catch (error) {
        console.error('Refresh comparison error:', error);
        document.getElementById('comparison-table-container').innerHTML =
            `<p class="error">Error loading comparison: ${error.message}</p>`;
        document.getElementById('comparison-summary').innerHTML = '';
        document.getElementById('comparison-chart-container').innerHTML = '';
    }
}

function generateComparisonData(summaryData, periodType, periodCount) {
    /**
     * Generate comparison data from summary
     */
    const weeks = summaryData.weeks || [];
    const periods = [];

    // Simple comparison: use weeks (easily extendable to months)
    for (let i = Math.max(0, weeks.length - periodCount); i < weeks.length; i++) {
        const week = weeks[i];
        const weekTotal = week.week_total || {};

        const period = {
            label: `Week ${i + 1}`,
            start_date: week.week_start,
            planned_inflow: weekTotal.planned_inflow || 0,
            actual_inflow: weekTotal.actual_inflow || 0,
            planned_outflow: weekTotal.planned_outflow || 0,
            actual_outflow: weekTotal.actual_outflow || 0,
            inflow_variance: (weekTotal.actual_inflow || 0) - (weekTotal.planned_inflow || 0),
            outflow_variance: (weekTotal.actual_outflow || 0) - (weekTotal.planned_outflow || 0)
        };

        periods.push(period);
    }

    return {
        period_type: periodType,
        periods: periods,
        total_periods: periods.length
    };
}

function renderComparisonSummary(data) {
    /**
     * Render comparison summary metrics
     */
    const container = document.getElementById('comparison-summary');

    if (data.periods.length === 0) {
        container.innerHTML = '<div class="alert alert-info">No periods to compare.</div>';
        return;
    }

    const latestPeriod = data.periods[data.periods.length - 1];
    const previousPeriod = data.periods.length > 1 ? data.periods[data.periods.length - 2] : null;

    let inflowChange = 0, outflowChange = 0;
    if (previousPeriod) {
        inflowChange = latestPeriod.actual_inflow - previousPeriod.actual_inflow;
        outflowChange = latestPeriod.actual_outflow - previousPeriod.actual_outflow;
    }

    const inflowTrend = inflowChange > 0 ? '📈' : inflowChange < 0 ? '📉' : '→';
    const outflowTrend = outflowChange > 0 ? '⬆️' : outflowChange < 0 ? '⬇️' : '→';

    let html = `
        <div class="comparison-summary-panel">
            <h3>Latest Period vs Previous</h3>
            <div class="summary-row">
                <div class="summary-item">
                    <div class="summary-label">Inflow Change</div>
                    <div class="summary-value ${inflowChange > 0 ? 'text-success' : 'text-danger'}">
                        ${inflowTrend} ${formatAmount(Math.abs(inflowChange))}
                    </div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Outflow Change</div>
                    <div class="summary-value ${outflowChange < 0 ? 'text-success' : 'text-danger'}">
                        ${outflowTrend} ${formatAmount(Math.abs(outflowChange))}
                    </div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Latest Actual Inflow</div>
                    <div class="summary-value">${formatAmount(latestPeriod.actual_inflow)}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Latest Actual Outflow</div>
                    <div class="summary-value">${formatAmount(latestPeriod.actual_outflow)}</div>
                </div>
            </div>
        </div>
    `;

    container.innerHTML = html;
}

function renderComparisonChart(data) {
    /**
     * Render comparison chart
     */
    const container = document.getElementById('comparison-chart-container');

    if (!window.Chart) {
        console.warn('Chart.js not loaded, skipping comparison chart');
        return;
    }

    const labels = data.periods.map(p => p.label);
    const inflowData = data.periods.map(p => p.actual_inflow / 100);
    const outflowData = data.periods.map(p => p.actual_outflow / 100);
    const plannedInflowData = data.periods.map(p => p.planned_inflow / 100);
    const plannedOutflowData = data.periods.map(p => p.planned_outflow / 100);

    container.innerHTML = `
        <div style="position: relative; height: 350px; margin-top: 20px;">
            <canvas id="comparison-canvas"></canvas>
        </div>
    `;

    const canvas = document.getElementById('comparison-canvas');
    const ctx = canvas.getContext('2d');

    new window.Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Actual Inflow',
                    data: inflowData,
                    backgroundColor: 'rgba(46, 204, 113, 0.7)',
                    borderColor: 'rgba(46, 204, 113, 1)',
                    borderWidth: 1
                },
                {
                    label: 'Planned Inflow',
                    data: plannedInflowData,
                    backgroundColor: 'rgba(46, 204, 113, 0.3)',
                    borderColor: 'rgba(46, 204, 113, 0.5)',
                    borderWidth: 1,
                    borderDash: [5, 5]
                },
                {
                    label: 'Actual Outflow',
                    data: outflowData,
                    backgroundColor: 'rgba(231, 76, 60, 0.7)',
                    borderColor: 'rgba(231, 76, 60, 1)',
                    borderWidth: 1
                },
                {
                    label: 'Planned Outflow',
                    data: plannedOutflowData,
                    backgroundColor: 'rgba(231, 76, 60, 0.3)',
                    borderColor: 'rgba(231, 76, 60, 0.5)',
                    borderWidth: 1,
                    borderDash: [5, 5]
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                }
            },
            scales: {
                y: {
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

function renderComparisonTable(data) {
    /**
     * Render detailed comparison table
     */
    const container = document.getElementById('comparison-table-container');

    let html = `
        <h3 style="margin-top: 32px;">Period-by-Period Breakdown</h3>
        <table class="comparison-table">
            <thead>
                <tr>
                    <th>Period</th>
                    <th>Planned Inflow</th>
                    <th>Actual Inflow</th>
                    <th>Variance</th>
                    <th>Planned Outflow</th>
                    <th>Actual Outflow</th>
                    <th>Variance</th>
                </tr>
            </thead>
            <tbody>
    `;

    data.periods.forEach(period => {
        const inflowVar = period.inflow_variance;
        const outflowVar = period.outflow_variance;
        const inflowClass = inflowVar > 0 ? 'text-success' : 'text-danger';
        const outflowClass = outflowVar < 0 ? 'text-success' : 'text-danger';

        html += `
            <tr>
                <td><strong>${period.label}</strong></td>
                <td>${formatAmount(period.planned_inflow)}</td>
                <td>${formatAmount(period.actual_inflow)}</td>
                <td class="${inflowClass}">
                    ${inflowVar > 0 ? '+' : ''}${formatAmount(inflowVar)}
                    <span class="variance-pct">(${inflowVar !== 0 ? ((inflowVar / period.planned_inflow * 100).toFixed(1)) : '0'}%)</span>
                </td>
                <td>${formatAmount(period.planned_outflow)}</td>
                <td>${formatAmount(period.actual_outflow)}</td>
                <td class="${outflowClass}">
                    ${outflowVar > 0 ? '+' : ''}${formatAmount(outflowVar)}
                    <span class="variance-pct">(${outflowVar !== 0 ? ((outflowVar / period.planned_outflow * 100).toFixed(1)) : '0'}%)</span>
                </td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
    `;

    container.innerHTML = html;
}

function formatAmount(paise) {
    /**
     * Format paise as INR
     */
    const rupees = paise / 100;
    if (rupees >= 10000000) return `₹${(rupees / 10000000).toFixed(1)}Cr`;
    if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
    return `₹${rupees.toLocaleString('en-IN', {maximumFractionDigits: 0})}`;
}

// CSS for comparison
const comparisonStyles = `
    .comparison-controls {
        display: flex;
        gap: 16px;
        margin-bottom: 24px;
        padding: 16px;
        background-color: var(--color-bg);
        border-radius: 6px;
    }

    .comparison-controls .form-group {
        flex: 1;
        margin-bottom: 0;
    }

    .comparison-summary-panel {
        background: white;
        border-radius: 8px;
        padding: 20px;
        margin: 16px 0;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .comparison-summary-panel h3 {
        margin-top: 0;
        color: var(--color-primary);
        font-size: 16px;
    }

    .comparison-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 16px;
        background: white;
        border-radius: 4px;
        overflow: hidden;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        font-size: 14px;
    }

    .comparison-table th {
        background-color: var(--color-primary);
        color: white;
        padding: 12px;
        text-align: left;
        font-weight: 600;
        border: 1px solid #ecf0f1;
    }

    .comparison-table td {
        padding: 10px 12px;
        border-bottom: 1px solid #ecf0f1;
    }

    .comparison-table tbody tr:hover {
        background-color: var(--color-bg);
    }

    .variance-pct {
        font-size: 12px;
        color: #7f8c8d;
        margin-left: 4px;
    }

    .text-success {
        color: #27ae60;
        font-weight: 600;
    }

    .text-danger {
        color: #e74c3c;
        font-weight: 600;
    }
`;

// Inject styles
const comparisonStyleEl = document.createElement('style');
comparisonStyleEl.textContent = comparisonStyles;
document.head.appendChild(comparisonStyleEl);

// Export
window.loadComparison = loadComparison;
window.refreshComparison = refreshComparison;
