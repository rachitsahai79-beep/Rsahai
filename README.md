# Cash Flow Tracker

AI-powered cash flow planning and bank reconciliation platform for small and mid-size businesses.

**Status:** Phase 1 (Foundation) - Complete ✅  
**Version:** 1.0 (Draft)  
**Built with:** FastAPI + SQLite + HTML/CSS/Vanilla JavaScript

---

## Quick Start

### Prerequisites
- Python 3.9+
- pip

### Installation

1. **Clone/navigate to project**
   ```bash
   cd D:\Tools\CashFlow
   ```

2. **Create virtual environment**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Create .env file**
   ```bash
   cp .env.example .env
   # Edit .env with your settings (ANTHROPIC_API_KEY for Phase 3)
   ```

5. **Run the app**
   ```bash
   python app.py
   ```

   The app will start on `http://localhost:8000`

---

## Project Structure

```
cashflow-app/
├── app.py                    # FastAPI entry point
├── requirements.txt          # Python dependencies
├── .env.example             # Environment template
├── .gitignore
├── README.md
│
├── /api/                     # REST API routes
│   ├── __init__.py
│   ├── health.py            # Health check endpoint
│   ├── entries.py           # CRUD for expenses/income
│   ├── settings.py          # App configuration
│   ├── summary.py           # Cash flow grid aggregation
│   └── (Phase 2+: bank.py)
│
├── /services/               # Business logic
│   ├── __init__.py
│   ├── db.py                # SQLAlchemy ORM models
│   ├── audit_service.py     # Audit logging
│   ├── entries_service.py   # Entry validation & state machine
│   └── (Phase 2+: reconcile.py, pdf_parser.py, ai_matcher.py)
│
├── /static/                 # Frontend (HTML/CSS/JS)
│   ├── index.html           # SPA shell
│   ├── /css/
│   │   ├── style.css        # Global styles
│   │   ├── grid.css         # Grid-specific styling
│   │   └── reconcile.css    # Reconciliation UI
│   └── /js/
│       ├── app.js           # Router & page management
│       ├── api.js           # API wrapper
│       ├── utils.js         # Helper functions
│       └── (Phase 2+: dashboard.js, entries.js, reconcile.js, etc.)
│
└── /uploads/                # Temp storage for bank statements (gitignored)
```

---

## Features (Phase 1)

✅ **Cash Flow Grid**
- Day-by-day cash position tracking
- Week-by-week aggregation
- Opening/closing balance chains
- Today highlight
- Day/Week view toggle

✅ **Entry Management**
- Expense tracking (7 categories)
- Income tracking (4 categories)
- Status tracking (Planned, Paid, Received, Missed, Delayed)
- Soft-delete with audit trail

✅ **Settings & KPIs**
- Editable opening balance
- Company name, currency, fiscal week
- KPI dashboard (opening, inflows, outflows, cash in hand, alerts)

✅ **Audit Log**
- Every change logged (create, update, delete)
- Timestamp, user, old/new values
- JSON storage for complex changes

✅ **Validation & State Machine**
- Field-level validation (date, amount, category)
- Status transition rules (planned → paid/missed/delayed, etc.)
- Duplicate detection warnings

---

## API Endpoints (Phase 1)

### Entries
- `GET /api/entries` - List entries (filters: type, status, date range, pagination)
- `POST /api/entries` - Create entry
- `PUT /api/entries/{id}` - Update entry (partial updates)
- `DELETE /api/entries/{id}` - Soft-delete entry
- `GET /api/entries/{id}` - Get single entry

### Settings
- `GET /api/settings` - Get app settings
- `PUT /api/settings` - Update settings

### Summary & KPIs
- `GET /api/summary?mode=day|week&date_start=&date_end=` - Cash flow grid data
- `GET /api/kpi?date_start=&date_end=` - KPI snapshot

### Health
- `GET /api/health` - Health check

---

## Technology Stack

| Layer | Technology | Version | Notes |
|-------|-----------|---------|-------|
| API | FastAPI | 0.104+ | Async-ready, auto-docs (Swagger) |
| ORM | SQLAlchemy | 2.0+ | SQLite + PostgreSQL-ready |
| DB | SQLite | Built-in | WAL mode for concurrent reads |
| Frontend | HTML5/CSS3/JS | Vanilla | No build tools, no dependencies |
| Charts | Chart.js | 3.9+ | (Phase 3) |
| CSV Parse | Papa Parse | 5.4+ | (Phase 2) |

---

## Development Notes

### Database
- **Location:** `cashflow.db` (SQLite file)
- **Mode:** WAL (Write-Ahead Logging) for concurrent access
- **Schema Versioning:** `schema_version` table tracks migrations
- **Monetary Values:** All amounts stored as **paise** (integers, no floats)
  - ₹1 = 100 paise
  - Example: ₹10,000 = 1,000,000 paise

### Frontend
- No build step required
- Pure vanilla JavaScript (ES6)
- SPA (Single Page Application) pattern
- Responsive design (mobile-friendly)
- All styling via CSS custom properties

### Validation
- Server-side validation (Pydantic models)
- Client-side validation (JavaScript helpers)
- Status state machine enforced on backend
- Soft-delete preserves audit trail

---

## Next Steps (Phase 2 & Beyond)

### Phase 2 (Weeks 3-4): CSV Reconciliation
- [ ] CSV upload endpoint
- [ ] Papa Parse integration (in-browser)
- [ ] Three-factor scoring engine (date, amount, narration)
- [ ] Reconciliation result UI (Matched/Possible/Unmatched tabs)
- [ ] Manual link modal

### Phase 3 (Weeks 5-6): PDF + AI Matching
- [ ] PDF extraction (pdfplumber)
- [ ] Claude API integration for narration parsing
- [ ] Cost guards and rate limiting
- [ ] Offline fallback (fuzzy matching)
- [ ] Category spend charts

### Phase 4 (Weeks 7-8): Advanced Features
- [ ] Recurring entries + auto-generation
- [ ] Cash flow forecasting
- [ ] Multi-period comparison
- [ ] User-defined categories
- [ ] Data export (CSV/Excel)
- [ ] Performance optimization & archival

---

## Troubleshooting

### App won't start
- Check Python version: `python --version` (need 3.9+)
- Check database: delete `cashflow.db` to reset
- Check CORS: ensure `localhost:8000` is in allowed origins

### Database locked
- Stop the app
- Delete `cashflow.db-wal` and `cashflow.db-shm` files
- Restart

### Port already in use
- Change port in `app.py`: `uvicorn.run(app, host="0.0.0.0", port=8001)`

---

## Deployment

See `PRD.md` §26 for detailed deployment guide:
- Production server (Gunicorn + Uvicorn)
- Reverse proxy (Caddy/nginx)
- Intranet access via DNS
- Backup strategy

---

## Support & Documentation

- **PRD:** Full Product Requirements Document (Version 1.0)
- **Implementation Plan:** 8-week phased delivery (in `docs/`)
- **API Docs:** Swagger UI at `http://localhost:8000/docs`
- **Issues:** Log to `docs/ISSUES.md`

---

**Built for Quench Chargers Finance Team**  
*Automating cash flow management — saving 2-3 hours per month per team member*
