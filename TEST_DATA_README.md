# Test Data for Cash Flow Tracker

This folder contains clean test data for 2 months (June-July 2026) to comprehensively test all features of the Cash Flow Tracker application.

## Files Overview

### 1. **test_data_entries.csv** (36 entries)
Complete transaction log with both expenses and income entries.

**Contains:**
- 18 June 2026 entries (expenses + income)
- 18 July 2026 entries (expenses + income)
- Mixed statuses: `paid`, `received`, `planned`, `missed`, `delayed`
- All categories: admin, production, employee, sales, ip, statutory
- All income categories: invoice, milestone, advance
- Real-world vendors: Acme Corp, XYZ Solutions, Payroll, GST, etc.

**Key Test Scenarios:**
- ✅ `paid` / `received` entries (normal path)
- ⏱️ `delayed` entries (July 20 - Raw Materials payment)
- ❌ `missed` entries (June 18 - Event sponsorship)
- 📅 `planned` entries (future/not yet acted)

**Data Patterns:**
- Fixed monthly costs: Rent (₹500k), Payroll (₹2M), Insurance (₹100k)
- Variable production costs: Raw materials, packaging
- Seasonal items: Quarterly tax, quarterly GST
- Revenue sources: Monthly invoices, project advances, milestone payments

---

### 2. **test_data_recurring_templates.csv** (8 templates)
Pre-configured recurring entry templates for testing the Phase 4 recurring system.

**Templates Included:**
- **Monthly** (6 templates):
  - Office Rent: ₹500k on day 1
  - Payroll: ₹2M on day 5
  - Utilities: ₹75k on day 12
  - Insurance: ₹100k on day 30
  - Software Licenses: ₹100k on day 15
  - Recurring Revenue (Acme Corp): ₹1M on day 15
  - Retainer Client: ₹500k on day 20

- **Quarterly** (1 template):
  - GST Payment: ₹300k on day 5

**How to Use:**
1. Import this file via the Import Entries page
2. These templates will auto-generate planned entries for future months
3. Test the "Generate Recurring" feature for date ranges
4. Verify that generated entries match the template parameters

---

### 3. **test_data_bank_statement.csv** (33 transactions)
Realistic bank statement for June-July 2026 matching the actual entries.

**Structure:**
```
date, description, debit, credit, balance
```

**Features:**
- Opening balance: ₹500,000 (June 1st)
- 16 June transactions
- 16 July transactions
- Closing balance: ₹905,000 (July 31st)
- Running balance calculated for each transaction

**Reconciliation Test Scenarios:**
- ✅ **Exact matches**: Same amount, same date → auto-match (score 100)
- ⚠️ **Fuzzy matches**: Date ±1 day, amount within 2% → possible match
- ❌ **Unmatched planned**: June 18 sponsorship not in bank (missed payment)
- ❌ **Unplanned transactions**: Transactions in bank not in planned entries

**How to Use:**
1. Go to Reconciliation page
2. Upload this CSV
3. Observe auto-matching algorithm:
   - Should match ~30/33 transactions automatically
   - 2-3 flagged as "Possible Match" for manual review
   - 0-1 unplanned (depends on timing)

---

### 4. **test_data_settings.csv** (4 configuration items)
Initial settings for the application.

**Settings:**
- `opening_balance`: ₹500,000 (June 1st opening)
- `company_name`: Quench Chargers
- `currency`: INR (Indian Rupee)
- `fiscal_week_start`: Monday

**How to Use:**
1. These are loaded automatically when you initialize the database
2. Update via Settings → Configuration panel in the app
3. Opening balance can be edited (affects all day-wise calculations)

---

## Complete Test Flow (2-3 hours)

### Phase 1: Setup ✅
- [ ] Start fresh with empty database
- [ ] Import `test_data_settings.csv` (opening balance set)
- [ ] Verify dashboard shows ₹500,000 opening balance

### Phase 2: Entries CRUD ✅
- [ ] Import `test_data_entries.csv`
- [ ] Verify all 36 entries appear in grid
- [ ] Check both June and July weeks are visible
- [ ] Filter by status: paid, planned, missed, delayed
- [ ] Check KPIs: Total planned inflow (₹5.25M), Total actual outflow (₹11M)

### Phase 3: Inline Editing ✅
- [ ] Double-click a planned entry to edit
- [ ] Change actual_amount and status to paid
- [ ] Tab to next cell, Esc to cancel
- [ ] Verify changes persist in database

### Phase 4: Recurring Templates ✅
- [ ] Import `test_data_recurring_templates.csv`
- [ ] Verify 8 templates appear in Settings → Recurring
- [ ] Click "Generate for August" to create next month's entries
- [ ] Verify generated entries have status "planned"

### Phase 5: Alerts ✅
- [ ] Open Dashboard
- [ ] Alerts widget (top-right) should show:
  - 🔴 URGENT: June 18 missed sponsorship
  - 🔴 URGENT: July 20 delayed raw materials (if date is past)
  - 🟡 UPCOMING: Any entries in next 7 days with status "planned"
  - ⚡ COST WARNINGS: June expense for marketing (₹225k vs ₹200k = +11% overspend)

### Phase 6: Bank Reconciliation ✅
- [ ] Go to Reconciliation page
- [ ] Upload `test_data_bank_statement.csv`
- [ ] Observe auto-matching:
  - Space Rental June 1: auto-matched (exact)
  - Office Supplies June 1: auto-matched (exact)
  - Acme Corp June 2: auto-matched (exact)
  - etc.
- [ ] Review "Possible Match" entries (if any)
- [ ] Check unmatched planned entries (should be sponsorship)
- [ ] Click "Accept All Matches"
- [ ] Verify matched entries now show "paid" status

### Phase 7: Forecasting ✅
- [ ] Go to Forecast page
- [ ] Should show projections for Aug-Sep 2026
- [ ] Closing balance should be ₹905k (from bank statement) as baseline
- [ ] Forecast should include generated recurring entries
- [ ] Look for confidence scoring:
  - 100% for confirmed paid/received
  - 70% for planned entries
  - 50% for delayed entries

### Phase 8: Charts ✅
- [ ] Go to Charts page
- [ ] View expense breakdown by category:
  - Production: ~₹3.5M (largest)
  - Payroll: ₹4M
  - Admin: ~₹1.2M
  - Sales: ~₹1M
  - etc.
- [ ] Toggle between pie and bar charts
- [ ] Filter by date range (June only vs July only)

### Phase 9: Comparison ✅
- [ ] Go to Compare page
- [ ] Select "Week-over-Week" 
- [ ] Compare June weeks to July weeks
- [ ] View variance analysis (↑↓ trends)
- [ ] Verify June Week 1 vs July Week 1 shows different balances

### Phase 10: Export ✅
- [ ] Go to Export section (bottom of page)
- [ ] Download "Export Entries as CSV"
- [ ] Open in Excel → verify all 36 entries exported
- [ ] Download "Export Forecast"
- [ ] Download "Export Summary"

### Phase 11: Audit Log ✅
- [ ] Go to Audit Log page
- [ ] Should show entries for:
  - All imports (entries, recurring templates)
  - All reconciliation matches
  - All inline edits
  - Status changes
- [ ] Filter by action type: create, update, status_change
- [ ] Filter by date range

### Phase 12: Custom Categories ✅
- [ ] Go to Settings → Categories
- [ ] Add new category: "Rent Expense" (custom)
- [ ] Try to delete "admin" (should be protected)
- [ ] Change an entry's category to custom
- [ ] Verify in grid and charts

---

## Expected Results Summary

### After All Imports:
- **Total Entries**: 36
- **Total Planned Inflow**: ₹5,250,000
- **Total Actual Inflow**: ₹5,250,000
- **Total Planned Outflow**: ₹10,965,000
- **Total Actual Outflow**: ₹10,985,000
- **Opening Balance**: ₹500,000
- **Closing Balance (Actual)**: ₹(5,235,000)
- **Status Breakdown**:
  - Paid/Received: 31
  - Planned: 3
  - Missed: 1
  - Delayed: 1

### Recurring Templates:
- 8 templates created
- 6 monthly, 1 quarterly, 1 (retainer)
- When generated for August: should create 8 new planned entries

### Bank Reconciliation:
- 33 bank transactions
- ~30 auto-matched (90%+ match rate)
- 1 unmatched planned (sponsorship)
- 0-1 unplanned bank transactions (depending on timing)

### Alerts:
- 1 urgent (missed sponsorship)
- 1 urgent (delayed raw materials)
- 2-3 upcoming (within 7 days)
- 2-3 cost warnings (actual > planned by >10%)

---

## Troubleshooting

### "CSV Import Failed"
- Check column headers match exactly (case-sensitive)
- Ensure amounts are numeric (no ₹ symbol)
- Dates must be ISO format: YYYY-MM-DD
- Status must be one of: paid, received, planned, missed, delayed

### "Reconciliation Matched 0 Entries"
- Verify dates in bank statement match dates in entries (±1 day is OK)
- Check amounts are exact or within 2%
- Ensure party names in bank narration match party field

### "Recurring Template Not Generating"
- Verify frequency is one of: daily, weekly, biweekly, monthly, quarterly, yearly
- Check day_of_month is 1-31
- Ensure end_date is after current date

---

## Next Steps

After testing:
1. **Customize for your company:**
   - Update company_name and opening_balance in settings
   - Add your real vendor/customer names
   - Adjust category names to match your accounting

2. **Load real data:**
   - Export from your accounting system as CSV
   - Use the same format as test_data_entries.csv
   - Import in bulk via Import Entries page

3. **Set up recurring templates:**
   - Identify recurring payments (salary, rent, subscriptions)
   - Create templates for each
   - Let the system auto-generate future months

4. **Enable bank reconciliation:**
   - Export bank statement as CSV from your bank
   - Upload monthly via Reconciliation page
   - System will auto-match and flag discrepancies

---

**Created:** 2026-06-11  
**Test Data Period:** June 1 - July 31, 2026  
**Total Transactions:** 36 entries + 8 templates + 33 bank transactions  
**Estimated Test Time:** 2-3 hours (all features)
