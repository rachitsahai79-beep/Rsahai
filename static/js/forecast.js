/**
 * Cash Flow Forecast - Projects future cash positions and flags shortfalls
 */

async function loadForecast() {
    /**
     * Load and render cash flow forecast
     */
    const appContent = document.getElementById('app-content');

    try {
        let html = '<h2>Cash Flow Forecast</h2>';
        html += `
            <div class="forecast-controls">
                <div class="form-group">
                    <label>Days to Forecast:</label>
                    <select id="forecast-days" onchange="refreshForecast()">
                        <option value="7">Next 7 days</option>
                        <option value="14">Next 2 weeks</option>
                        <option value="30" selected>Next 30 days</option>
                        <option value="60">Next 60 days</option>
                        <option value="90">Next 90 days</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Opening Balance (₹):</label>
                    <input type="number" id="forecast-opening" placeholder="0" onchange="refreshForecast()" />
                </div>
            </div>
        `;

        html += '<div id="forecast-summary"></div>';
        html += '<div id="forecast-chart-container"></div>';
        html += '<div id="forecast-table-container"></div>';

        appContent.innerHTML = html;

        // Load forecast data
        await refreshForecast();

    } catch (error) {
        console.error('Load forecast error:', error);
        appContent.innerHTML = `<p class="error">Error loading forecast: ${error.message}</p>`;
    }
}

async function refreshForecast() {
    /**
     * Refresh forecast with current parameters
     */
    const daysAhead = parseInt(document.getElementById('forecast-days')?.value || 30);
    const openingBalance = parseInt(document.getElementById('forecast-opening')?.value || 0) * 100; // Convert to paise

    try {
        const url = `/api/forecast?days_ahead=${daysAhead}&opening_balance=${openingBalance}`;
        console.log('Fetching forecast:', url);
        const response = await fetch(url);

        console.log('Response status:', response.status);
        const forecast = await response.json();
        console.log('Forecast data:', forecast);

        if (!response.ok) {
            throw new Error(forecast.detail || `API error: ${response.status}`);
        }

        // Validate forecast structure
        if (!forecast || !forecast.forecast || !Array.isArray(forecast.forecast)) {
            console.error('Invalid structure:', forecast);
            throw new Error(`Invalid forecast structure. Expected array, got: ${typeof forecast.forecast}`);
        }

        if (forecast.forecast.length === 0) {
            document.getElementById('forecast-summary').innerHTML =
                '<div class="alert alert-info">No planned entries found for forecast period. Add entries to see projections.</div>';
            document.getElementById('forecast-chart-container').innerHTML = '';
            document.getElementById('forecast-table-container').innerHTML = '';
            return;
        }

        // Render summary
        renderForecastSummary(forecast);

        // Render chart
        renderForecastChart(forecast);

        // Render table
        renderForecastTable(forecast);

    } catch (error) {
        console.error('Refresh forecast error:', error);
        const errorMsg = error.message || 'Unknown error';
        document.getElementById('forecast-table-container').innerHTML =
            `<p class="error">Error loading forecast: ${errorMsg}</p>`;
        document.getElementById('forecast-summary').innerHTML = '';
        document.getElementById('forecast-chart-container').innerHTML = '';
    }
}

function renderForecastSummary(forecast) {
    /**
     * Render summary statistics and warnings
     */
    const container = document.getElementById('forecast-summary');
    const summary = forecast.summary;

    let html = `
        <div class="forecast-summary-panel">
            <div class="summary-row">
                <div class="summary-item">
                    <div class="summary-label">Opening Balance</div>
                    <div class="summary-value">${forecast.opening_balance_display}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Minimum Balance</div>
                    <div class="summary-value ${summary.has_shortfall ? 'text-danger' : 'text-success'}">
                        ${summary.min_balance_display}
                    </div>
                    <div class="summary-detail">${summary.min_balance_date}</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Confidence Level</div>
                    <div class="summary-value">${summary.avg_confidence}%</div>
                </div>
                <div class="summary-item">
                    <div class="summary-label">Forecast Period</div>
                    <div class="summary-detail">${forecast.start_date} to ${forecast.end_date}</div>
                </div>
            </div>
    `;

    // Add shortfall warning
    if (summary.has_shortfall) {
        const daysUntilShortfall = summary.days_until_shortfall || 0;
        html += `
            <div class="alert alert-danger" style="margin-top: 16px;">
                <strong>⚠️ Cash Shortfall Alert</strong><br>
                Projected cash shortage in ${daysUntilShortfall} days (${summary.shortfall_dates[0]}).<br>
                Plan inflows or defer expenses to avoid cash crunch.
            </div>
        `;
    } else {
        html += `
            <div class="alert alert-success" style="margin-top: 16px;">
                <strong>✓ Healthy Cash Position</strong><br>
                No cash shortfalls detected in forecast period.
            </div>
        `;
    }

    html += '</div>';
    container.innerHTML = html;
}

function renderForecastChart(forecast) {
    /**
     * Render forecast as line chart using Chart.js
     */
    const container = document.getElementById('forecast-chart-container');

    if (!window.Chart) {
        console.warn('Chart.js not loaded, skipping chart rendering');
        return;
    }

    // Prepare data
    const dates = forecast.forecast.map(d => {
        const [y, m, d_] = d.date.split('-');
        return `${d_}/${m}`;
    });

    const balances = forecast.forecast.map(d => d.closing_balance / 100); // Convert to rupees
    const zeroLine = Array(balances.length).fill(0);

    // Create canvas
    container.innerHTML = `
        <div style="position: relative; height: 300px; margin-top: 24px;">
            <canvas id="forecast-canvas"></canvas>
        </div>
    `;

    const canvas = document.getElementById('forecast-canvas');
    const ctx = canvas.getContext('2d');

    // Color scheme
    const dataColor = '#3498db';
    const shortfallColor = '#e74c3c';

    // Determine if any points are below zero
    const hasShortfall = balances.some(b => b < 0);

    new window.Chart(ctx, {
        type: 'line',
        data: {
            labels: dates,
            datasets: [
                {
                    label: 'Projected Cash Balance',
                    data: balances,
                    borderColor: hasShortfall ? shortfallColor : dataColor,
                    backgroundColor: hasShortfall ? 'rgba(231, 76, 60, 0.1)' : 'rgba(52, 152, 219, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 2,
                    pointHoverRadius: 4,
                },
                {
                    label: 'Zero Balance (Threshold)',
                    data: zeroLine,
                    borderColor: '#95a5a6',
                    borderDash: [5, 5],
                    fill: false,
                    pointRadius: 0,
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
                    title: {
                        display: true,
                        text: 'Cash Balance (₹)'
                    },
                    ticks: {
                        callback: function(value) {
                            if (value >= 1000000) return (value / 10000000).toFixed(1) + ' Cr';
                            if (value >= 100000) return (value / 100000).toFixed(1) + ' L';
                            return '₹' + value.toLocaleString();
                        }
                    }
                }
            }
        }
    });
}

function renderForecastTable(forecast) {
    /**
     * Render detailed forecast table
     */
    const container = document.getElementById('forecast-table-container');

    let html = `
        <h3 style="margin-top: 32px;">Daily Forecast Details</h3>
        <table class="forecast-table">
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Inflow</th>
                    <th>Outflow</th>
                    <th>Net Flow</th>
                    <th>Closing Balance</th>
                    <th>Confidence</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
    `;

    forecast.forecast.forEach((day, idx) => {
        const inflow = (day.planned_inflow / 100).toLocaleString();
        const outflow = (day.planned_outflow / 100).toLocaleString();
        const netFlow = (day.net_planned_flow / 100);
        const balance = day.closing_balance_display;
        const confidence = day.confidence;

        const balanceClass = day.closing_balance < 0 ? 'text-danger' : 'text-success';
        const statusBadge = day.has_shortfall
            ? '<span class="badge badge-danger">Shortfall</span>'
            : '<span class="badge badge-success">OK</span>';

        // Show only important dates (every 3 days) unless in last 7 days
        const isImportant = idx % 3 === 0 || forecast.forecast.length - idx <= 7;
        const displayStyle = isImportant ? '' : 'display: none;';

        html += `
            <tr style="${displayStyle}">
                <td>${day.date}</td>
                <td>₹${inflow}</td>
                <td>₹${outflow}</td>
                <td>${day.net_planned_flow >= 0 ? '+' : ''}₹${netFlow.toLocaleString()}</td>
                <td class="${balanceClass}"><strong>${balance}</strong></td>
                <td>${confidence}%</td>
                <td>${statusBadge}</td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
    `;

    container.innerHTML = html;
}

// CSS for forecast
const forecastStyles = `
    .forecast-controls {
        display: flex;
        gap: 24px;
        margin-bottom: 24px;
        padding: 16px;
        background-color: var(--color-bg);
        border-radius: 6px;
    }

    .forecast-controls .form-group {
        flex: 1;
        margin-bottom: 0;
    }

    .forecast-summary-panel {
        background: white;
        border-radius: 8px;
        padding: 20px;
        margin: 16px 0;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }

    .summary-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 20px;
    }

    .summary-item {
        padding: 12px;
        background: var(--color-bg);
        border-radius: 4px;
    }

    .summary-label {
        font-size: 12px;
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

    .summary-detail {
        font-size: 12px;
        color: #7f8c8d;
        margin-top: 4px;
    }

    .forecast-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 16px;
    }

    .forecast-table th {
        background-color: var(--color-primary);
        color: white;
        padding: 12px;
        text-align: left;
        font-weight: 600;
        border: 1px solid #ecf0f1;
    }

    .forecast-table td {
        padding: 10px 12px;
        border-bottom: 1px solid #ecf0f1;
    }

    .forecast-table tbody tr:hover {
        background-color: var(--color-bg);
    }

    .text-danger {
        color: #e74c3c;
    }

    .text-success {
        color: #27ae60;
    }

    .badge {
        display: inline-block;
        padding: 4px 8px;
        border-radius: 3px;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
    }

    .badge-danger {
        background-color: rgba(231, 76, 60, 0.2);
        color: #e74c3c;
    }

    .badge-success {
        background-color: rgba(39, 174, 96, 0.2);
        color: #27ae60;
    }
`;

// Inject styles
const forecastStyleEl = document.createElement('style');
forecastStyleEl.textContent = forecastStyles;
document.head.appendChild(forecastStyleEl);

// Export
window.loadForecast = loadForecast;
window.refreshForecast = refreshForecast;
