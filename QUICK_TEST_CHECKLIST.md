# Quick Test Checklist - Cash Flow Tracker

**Database**: Empty (freshly cleared)  
**Test Period**: June 1 - July 31, 2026  
**Opening Balance**: ₹500,000  
**Company**: Quench Chargers  

---

## 🚀 Setup (5 min)

- [ ] Stop server: `Ctrl+C`
- [ ] Restart: `python app.py`
- [ ] Browser: `Ctrl+F5` (hard refresh)
- [ ] Open: `http://localhost:5000`

---

## 📊 Dashboard (5 min)

- [ ] Opening Balance: ₹500,000 ✓
- [ ] Alerts Widget: Shows (check top-right corner) ✓
- [ ] Today's date: Highlighted in grid ✓
- [ ] KPI Strip: Opening/Planned/Actual/Closing visible ✓

---

## 📥 Import Data (10 min)

1. **Entries Import**
   - [ ] Go to: `Import` page
   - [ ] Drag/drop: `test_data_entries.csv`
   - [ ] Click: "Import Entries"
   - [ ] Verify: 36 entries imported ✓
   - [ ] Check: Dashboard KPIs updated ✓

2. **Recurring Templates**
   - [ ] Go to: `Import` page
   - [ ] Drag/drop: `test_data_recurring_templates.csv`
   - [ ] Verify: 8 templates in Settings → Recurring ✓

3. **Settings**
   - [ ] Go to: `Settings`
   - [ ] Check: Company Name = "Quench Chargers" ✓
   - [ ] Check: Currency = INR ✓
   - [ ] Check: Opening Balance = ₹500,000 ✓

---

## 🎛️ Features Test (30 min)

### Grid & Entries
- [ ] Switch to Week View → columns collapse ✓
- [ ] Double-click a cell to edit inline ✓
- [ ] Tab to next cell (keyboard nav) ✓
- [ ] Esc to cancel edit ✓
- [ ] Filter by Status: Show only "planned" ✓
- [ ] Filter by Category: Show only "production" ✓

### Alerts Widget
- [ ] 🔴 Urgent (today/overdue): Shows missed/delayed ✓
- [ ] 🟡 Upcoming (7 days): Shows planned payments ✓
- [ ] ⚡ Cost Warnings: Shows overspends >10% ✓
- [ ] Close button (✕): Collapses widget ✓
- [ ] Auto-refresh: Every 5 minutes ✓

### Expenses & Inflows Tables
- [ ] Go to: `Expenses` page
- [ ] Verify: 25 expense entries shown ✓
- [ ] Click: Add Expense (form opens) ✓
- [ ] Go to: `Inflows` page
- [ ] Verify: 11 income entries shown ✓
- [ ] Click: Edit Inflow (drawer opens) ✓

### Custom Categories
- [ ] Go to: `Settings` → Categories
- [ ] Create: New category "Consulting" ✓
- [ ] Edit: An entry's category to "Consulting" ✓
- [ ] Delete attempt: Try deleting "admin" (protected) ✓
- [ ] Charts: Verify "Consulting" appears ✓

---

## 🏦 Bank Reconciliation (15 min)

- [ ] Go to: `Reconciliation` page
- [ ] Drag/drop: `test_data_bank_statement.csv`
- [ ] Click: "Parse & Preview"
- [ ] Verify: 33 transactions extracted ✓
- [ ] Click: "Run Reconciliation"
- [ ] Wait: 5-10 seconds for AI matching
- [ ] Results:
  - [ ] Matched tab: ~30 entries ✓
  - [ ] Possible Matches: 1-2 ✓
  - [ ] Missed/Unplanned: 1-2 ✓
- [ ] Click: "Accept All Matches"
- [ ] Verify: Entry statuses updated to "paid" ✓

---

## 📈 Forecasting (10 min)

- [ ] Go to: `Forecast` page
- [ ] View: August-September projections ✓
- [ ] Check: Includes recurring entries ✓
- [ ] Look: Confidence scoring (100%/70%/50%) ✓
- [ ] Export: Click "Export Forecast" ✓
- [ ] Verify: CSV downloads ✓

---

## 📊 Charts & Analysis (10 min)

### Charts Page
- [ ] Go to: `Charts` page
- [ ] View: Pie chart of expenses by category ✓
- [ ] View: Bar chart of income by category ✓
- [ ] Toggle: "Doughnut" style ✓
- [ ] Filter: Date range (June only) ✓
- [ ] Filter: Date range (July only) ✓
- [ ] Verify: Percentages add to 100% ✓

### Comparison Page
- [ ] Go to: `Compare` page
- [ ] Select: "Week-over-Week" ✓
- [ ] View: June Week 1 vs Week 2 ✓
- [ ] View: July Week 1 vs Week 2 ✓
- [ ] Check: Variance % and trends (↑/↓) ✓
- [ ] Select: "Month-over-Month" ✓
- [ ] View: June vs July summary ✓

---

## 💾 Data Export (10 min)

- [ ] Go to: `Expenses` page
- [ ] Click: "Export Entries as CSV"
- [ ] Verify: File downloads ✓
- [ ] Open: In Excel/Google Sheets ✓
- [ ] Check: All 36 entries present ✓
- [ ] Go to: `Forecast` page
- [ ] Click: "Export Forecast"
- [ ] Verify: File downloads ✓
- [ ] Go to: `Audit Log` page
- [ ] Click: "Export Audit Log"
- [ ] Verify: File downloads ✓

---

## 🔍 Audit Log (10 min)

- [ ] Go to: `Audit Log` page
- [ ] Filter: By date range (June only) ✓
- [ ] Filter: By action type ("create") ✓
- [ ] Filter: By action type ("status_change") ✓
- [ ] View: Entry details (old value → new value) ✓
- [ ] Pagination: Go to next page ✓
- [ ] Export: Download audit CSV ✓

---

## ⚙️ Settings (5 min)

- [ ] Go to: `Settings`
- [ ] Edit: Company name ✓
- [ ] Edit: Opening balance ✓
- [ ] Edit: Currency symbol ✓
- [ ] Save: Changes persist ✓
- [ ] View: Recurring templates ✓
- [ ] View: Categories list ✓
- [ ] View: Database stats ✓

---

## 🧪 Edge Cases (15 min)

### Performance
- [ ] Scroll grid: 2 months horizontally (should be smooth) ✓
- [ ] Load Audit Log: 500+ entries (should load <1s) ✓
- [ ] Reconciliation: 33 transactions (should match <5s) ✓

### Data Integrity
- [ ] Opening balance = Actual Closing (previous day) ✓
- [ ] Week Total = Sum of daily closing balances ✓
- [ ] Month Total = Sum of weekly closing balances ✓
- [ ] No floating-point errors (amounts in paise) ✓

### Error Handling
- [ ] Upload invalid CSV (bad headers) → error message ✓
- [ ] Delete entry → undo works ✓
- [ ] Close browser → data persists (F5 refresh) ✓
- [ ] Slow API (simulate) → loading spinners show ✓

---

## 📋 Status Verification

After all tests, verify:

| Feature | Status |
|---------|--------|
| Dashboard & KPIs | ✅ |
| Grid (Day/Week view) | ✅ |
| Inline Editing | ✅ |
| Alerts Widget | ✅ |
| CRUD Entries | ✅ |
| Bank Reconciliation | ✅ |
| Recurring Templates | ✅ |
| Forecasting | ✅ |
| Charts | ✅ |
| Multi-period Comparison | ✅ |
| Data Export | ✅ |
| Audit Log | ✅ |
| Custom Categories | ✅ |
| Settings | ✅ |

---

## ⏱️ Timing

- **Setup**: 5 min
- **Data Import**: 10 min
- **Basic Features**: 30 min
- **Bank Reconciliation**: 15 min
- **Analytics**: 30 min
- **Advanced Features**: 15 min
- **Edge Cases**: 15 min
- **Total**: ~2 hours

---

## 🐛 Issues Found?

1. **Screenshot**: Take screenshot of the issue
2. **Reproduce**: Document exact steps
3. **Check**:
   - [ ] Browser console (F12 → Console tab)
   - [ ] Server logs (terminal)
   - [ ] Database: `sqlite3 cashflow.db ".schema"`
4. **Report**: Include screenshots + logs

---

## 📞 Support

**Server won't start:**
```bash
# Check port 5000 is free
lsof -i :5000

# Kill existing process if needed
kill -9 <PID>

# Restart
python app.py
```

**Database corrupted:**
```bash
# Backup and recreate
mv cashflow.db cashflow.db.bak
python app.py
# App will auto-initialize new DB
```

**Clear everything:**
```bash
# Hard reset
rm cashflow.db
rm -rf uploads/
python app.py
```

---

**Test Date**: 2026-06-11  
**Tester**: [Your Name]  
**Result**: ⬜ Not Started | 🟡 In Progress | ✅ Passed | ❌ Failed
