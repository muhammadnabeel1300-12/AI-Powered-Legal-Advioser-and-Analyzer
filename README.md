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
- Ask AI Assistant: quotes the sections that match a question, with a link to the official text. Agent mode also shows its steps and suggests verified lawyers. Attach a PDF with text to find sections on the same subject.
- Find a Lawyer: verified lawyers only, filtered by city, with fee and experience. Book a consultation with explicit consent for what is shared.
- Messages open only after the lawyer accepts. Documents are shared privately inside that chat.
- Track cases, keep personal documents (PDF/JPG/PNG up to 4 MB), see appointments, payment records and notifications.

**Lawyer portal**
- Accept or decline consultation requests, chat with clients, manage cases, appointments, calendar, earnings and reviews.
- New lawyers register with bar council details and wait for an administrator to verify them.

**Admin portal**
- Verify, suspend or reject lawyers. Manage citizens, cases, the legal knowledge base and announcements.
- Super Admin and Permissioned Admin roles. A Permissioned Admin sees only the modules the Super Admin allows, and the server enforces this too.
- Audit log, admin activity log, lawyer approval history, analytics and AI usage, all computed from the database.

### Current status

- The portals, the API and the database are working.
- The assistant **finds and quotes sections of verified laws** (`backend/app/services/law_search.py`). Two searches are joined: a word search with everyday and Roman Urdu words mapped to legal ones, and a search by meaning (`services/meaning.py`: the Qdrant engine and a small open model, both inside the API, so a question never leaves the server). 32 laws are included: federal, Punjab, Islamabad, Sindh, Khyber Pakhtunkhwa and Balochistan. After changing a law text run `python -m scripts.embed_laws`. With `LLM_API_KEY` set (free at https://console.groq.com/keys), a language model also explains the quoted sections in simple words; every sentence must cite a section and may not contain a number the section does not (`services/explain.py`). Photos and scans with printed English text are read inside the browser (`src/lib/ocr.js`). Load the laws with `python -m scripts.load_laws`; an administrator must then read and verify each one under Legal Knowledge Base before the assistant uses it.
- The **legal knowledge base is empty** until verified Acts are ingested.
- **No payment gateway is connected.** Payments are recorded as "initiated" and are never marked paid without the provider's confirmation.

## Run it on your computer

The front end always works on the real API and MongoDB. Pages show what is in the database, or an empty state. If the API is not running, the app says that the service is not available.

### Requirements

- Node.js 20 or newer: https://nodejs.org
- Python 3.12 and MongoDB Community Server running on `127.0.0.1:27017`. See [MONGODB_SETUP.md](MONGODB_SETUP.md).

### Start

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

Citizens and lawyers sign up from the app. Administrators have no sign-up and use their own page, `/admin/login`. A lawyer appears in Find a Lawyer only after an administrator approves them.

Optional, for development only: `backend\.venv\Scripts\python -m scripts.seed_dev` loads fictional demo accounts into the database (listed in MONGODB_SETUP.md).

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
  lib/api.js        API client
  data/             menus and fixed lists (mock.js is the old prototype data and is not used)
backend/            FastAPI + MongoDB API
  app/routers/      endpoints (auth, cases, conversations, documents, AI, admin, ...)
  scripts/          setup, admin, backup and QA helpers
  tests/            pytest suite
qa/                 Playwright browser tests
```

## Tests

| Test | What it covers | How to run |
|---|---|---|
| `backend/tests` | 85 API, database, hosting and knowledge base tests, run on a separate test database | `cd backend` then `.venv\Scripts\python -m pytest` |
| `qa/qa_api_integration.py` | 33 browser checks on the real API. Creates its own `qa.*@example.com` accounts and removes them afterwards, so it works on an empty database | Backend + `npm run dev`, then `python qa/qa_api_integration.py` |
| `qa/qa_accounts.py` | 13 checks of account creation through the web forms: citizen sign-up, login by email and mobile, 4-step lawyer registration with code and licence upload, forgot password. Removes its accounts afterwards | Backend + `npm run dev`, then `python qa/qa_accounts.py` |
| `qa/qa_flows.py` | 18 main flows in a browser: sign-up, login by role, case, upload, lawyer approval, consultation, chat, private notes | See the top of the file. Use a throwaway database |
| `qa/qa_pages.py` | Opens all 40 portal pages and reports browser and API errors | After `qa_flows.py` |

The browser tests use Python Playwright. Set `CHROME_PATH` to your Chrome executable. `qa_citizen.py` and `qa_portals.py` test the old demo prototype and no longer apply. `qa_api_integration.py` and `qa_accounts.py` were written before the pages changed and have not been rerun since.

Sign-ups are rate-limited to 10 per 10 minutes, so wait about 10 minutes between runs of `qa_api_integration.py`.

## Put it online

- `vercel.json` and `api/index.py`: the website and the API together on Vercel, on one address. `MONGODB_URI` and `JWT_SECRET` are set as environment variables in Vercel, never in a file.
- `render.yaml`: an alternative, the API on Render (Render asks for a bank card).
- Uploaded files are stored inside MongoDB (`STORAGE_PROVIDER=gridfs`), because these hosts do not keep files on disk.

## Documentation

- [DATABASE_ARCHITECTURE.md](DATABASE_ARCHITECTURE.md): how the data is organised and why
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md): every collection, field and index
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md): endpoints, requests and responses
- [DATABASE_SECURITY.md](DATABASE_SECURITY.md): passwords, tokens, permissions and privacy
- [MONGODB_SETUP.md](MONGODB_SETUP.md): installing MongoDB, backup and restore
- [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md): project background and requirements

## Disclaimer

This is a student project. It gives general legal information, not legal advice. For a real case, consult a qualified lawyer.
