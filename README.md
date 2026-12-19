# AI Legal Advisor and Analyzer (Insaaf)

Final Year Project, Capital University of Science and Technology (CUST), Islamabad.

A web platform that helps people in Pakistan understand **property** and **family** law. A citizen describes the problem in plain language, gets guidance that points to the relevant sections of Pakistani law, and can then send a request to a verified lawyer. Lawyers and administrators have their own portals.

| | |
|---|---|
| Supervisor | Ms. Khadija Iftikhar |
| Front end | React 19, Vite, React Router 7, framer-motion, recharts, lucide-react |
| Back end | FastAPI (Python) + MongoDB, database `pakistan_legal_advisor` |

## What it does

**Citizen portal**
- Ask AI Assistant: Chat mode, and Agent mode, which shows its steps and recommends lawyers. Attach a document to see which sections may apply.
- Find a Lawyer: verified lawyers only, filtered by city, with fee and experience. Book a consultation with explicit consent for what is shared.
- Messages open only after the lawyer accepts. Documents are shared privately inside that chat.
- Track cases, keep personal documents (PDF/JPG/PNG up to 5 MB), see appointments, payment records and notifications.

**Lawyer portal**
- Accept or decline consultation requests, chat with clients, manage cases, appointments, calendar, earnings and reviews.
- New lawyers register with bar council details and wait for an administrator to verify them.

**Admin portal**
- Verify, suspend or reject lawyers. Manage citizens, cases, the legal knowledge base and announcements.
- Super Admin and Permissioned Admin roles. A Permissioned Admin sees only the modules the Super Admin allows, and the server enforces this too.
- Audit log, admin activity log, lawyer approval history, analytics and AI usage, all computed from the database.

### Current status

- The portals, the API and the database are working.
- The **AI answer service (retrieval over verified Pakistani Acts) is still planned**. For now, answers come from a front-end prototype. They are stored with the label `client-prototype` so they are never mistaken for real legal advice.
- The **legal knowledge base is empty** until verified Acts are ingested.
- **No payment gateway is connected.** Payments are recorded as "initiated" and are never marked paid without the provider's confirmation.

## Two ways to run it

The front end checks whether the API answers at `/api/health`:

- **API mode** (backend running): real accounts and data in MongoDB. Pages show only what is in the database, or an empty state.
- **Demo mode** (no backend): a self-contained prototype with sample data kept in the browser (localStorage). Handy for a quick look.

### Requirements

- Node.js 20 or newer: https://nodejs.org
- For API mode: Python 3.12 and MongoDB Community Server running on `127.0.0.1:27017`. See [MONGODB_SETUP.md](MONGODB_SETUP.md).

### Demo mode only

```
npm install
npm run dev
```

On Windows you can double-click `start-windows.bat` instead. Open http://localhost:5173, then use **Try a demo account** under the login card:

| Portal | Email | Password |
|---|---|---|
| Citizen | ali@example.com | Citizen@123 |
| Lawyer | sana@example.com | Lawyer@123 |
| Super Admin | admin@example.com | Admin@123 |
| Permissioned Admin | maryam@example.com | Admin@123 |

These are demo-only accounts with fictional data.

### API mode (FastAPI + MongoDB)

First time only:

```
cd backend
powershell -ExecutionPolicy Bypass -File setup.ps1
.venv\Scripts\python -m scripts.create_super_admin --email you@example.com --name "Your Name" --generate
```

`setup.ps1` creates the virtual environment, the `.env` file (with a random JWT secret), the collections and the indexes. `create_super_admin` creates the first administrator and prints a generated password once. Change it after signing in.

Every time:

```
start-backend.bat        (or: cd backend && .venv\Scripts\python -m uvicorn app.main:app --port 8000)
npm run dev              (in the project folder; http://localhost:5173 forwards /api to port 8000)
```

API documentation: http://127.0.0.1:8000/api/docs.

Citizens and lawyers sign up from the app. A lawyer appears in Find a Lawyer only after an administrator approves them.

Optional, for development only: `backend\.venv\Scripts\python -m scripts.seed_dev` loads the fictional demo accounts listed above into the database.

### Useful backend scripts

Run from `backend/` with `.venv\Scripts\python -m scripts.<name>`:

| Script | What it does |
|---|---|
| `init_db` | Creates collections, validators, indexes, roles and permissions. Never deletes anything. |
| `create_super_admin` | Creates the first Super Admin. |
| `seed_dev` | Loads fictional demo data (development only). |
| `backup` | Backs up to `backups/<date>/`, or restores with `--restore <folder>`. |
| `clear_data --yes` | Takes a backup, then removes every record but keeps roles and permissions. |

## Project structure

```
src/                React front end (pages for the citizen, lawyer and admin portals)
  components/       shared UI, session and data providers
  lib/api.js        API client (API mode) with demo-mode fallback
  data/             sample data used only in demo mode
backend/            FastAPI + MongoDB API
  app/routers/      endpoints (auth, cases, conversations, documents, AI, admin, ...)
  scripts/          setup, admin, backup and QA helpers
  tests/            pytest suite
qa/                 Playwright browser tests
```

## Tests

| Test | What it covers | How to run |
|---|---|---|
| `backend/tests` | 46 API and database tests, run on a separate test database | `cd backend` then `.venv\Scripts\python -m pytest` |
| `qa/qa_api_integration.py` | 33 browser checks on the real API. Creates its own `qa.*@example.com` accounts and removes them afterwards, so it works on an empty database | Backend + `npm run dev`, then `python qa/qa_api_integration.py` |
| `qa/qa_accounts.py` | 13 checks of account creation through the web forms: citizen sign-up, login by email and mobile, 4-step lawyer registration with code and licence upload, forgot password. Removes its accounts afterwards | Backend + `npm run dev`, then `python qa/qa_accounts.py` |
| `qa/qa_citizen.py` | 128 demo-mode tests for the citizen portal (functional, HCI, WCAG 2.1 AA, keyboard, responsive) | See below |
| `qa/qa_portals.py` | 118 demo-mode tests for the lawyer and admin portals, admin roles and the link between portals | See below |

The browser tests use Python Playwright. Set `CHROME_PATH` to your Chrome executable. For the two demo-mode suites, build and serve a demo-only copy first:

```
$env:VITE_API_MODE='demo'; npx vite build --outDir dist-demo; npx vite preview --outDir dist-demo --port 4173
python qa/qa_citizen.py http://localhost:4173
```

Sign-ups are rate-limited to 10 per 10 minutes, so wait about 10 minutes between runs of `qa_api_integration.py`.

## Documentation

- [DATABASE_ARCHITECTURE.md](DATABASE_ARCHITECTURE.md): how the data is organised and why
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md): every collection, field and index
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md): endpoints, requests and responses
- [DATABASE_SECURITY.md](DATABASE_SECURITY.md): passwords, tokens, permissions and privacy
- [MONGODB_SETUP.md](MONGODB_SETUP.md): installing MongoDB, backup and restore
- [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md): project background and requirements

## Disclaimer

This is a student project. It gives general legal information, not legal advice. For a real case, consult a qualified lawyer.
