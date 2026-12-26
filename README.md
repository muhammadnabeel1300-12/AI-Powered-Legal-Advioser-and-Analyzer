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
- AI Legal Chat (citizen and lawyer portal): one conversation page with chat history, New Chat and times. It uses the same assistant and the same saved conversations; each person opens only their own. Lawyers need approval first.
- Ask AI Assistant: quotes the sections that match a question, with a link to the official text. Agent mode also shows its steps and suggests verified lawyers. Attach a document to find sections on the same subject.
- Find a Lawyer: verified lawyers only, filtered by city, with fee and experience. Book a consultation with explicit consent for what is shared.
- Messages open only after the lawyer accepts. Documents are shared privately inside that chat.
- My Documents (PDF, Word, TXT, JPG, PNG up to 4 MB): type, dates, people, amounts, clauses, missing points, questions, and who opened a file. Files are stored encrypted.
- View Laws with search inside the verified laws. Cases, appointments, complaints, payment records and notifications.

**Lawyer portal**
- Accept or decline consultation requests, chat with clients, manage cases, appointments, calendar, earnings and reviews.
- New lawyers register with bar council details and wait for an administrator to verify them.

**Admin portal**
- Verify, suspend or reject lawyers. Manage citizens, cases, the legal knowledge base and announcements.
- Super Admin and Permissioned Admin roles. A Permissioned Admin sees only the modules the Super Admin allows, and the server enforces this too.
- Complaints, an overview of documents without names or content, and a System page with database sizes, record checks and server errors.
- Audit log, admin activity log, lawyer approval history, analytics and AI usage, all computed from the database.

### Current status

- The portals, the API and the database are working.
- The assistant **finds and quotes sections of verified laws** (`backend/app/services/law_search.py`). Two searches are joined: a word search with everyday and Roman Urdu words mapped to legal ones, and a search by meaning (`services/meaning.py`: the Qdrant engine and a small open model, both inside the API, so a question never leaves the server). 38 laws are included: property and family laws of Pakistan, Punjab, Islamabad, Sindh, Khyber Pakhtunkhwa and Balochistan, and six general ones (Constitution, PPC, CrPC, CPC, Qanun-e-Shahadat, Contract Act). After changing a law text run `python -m scripts.embed_laws`. With `LLM_API_KEY` set (free at https://console.groq.com/keys), a language model also explains the quoted sections in simple words; every sentence must cite a section and may not contain a number the section does not (`services/explain.py`). Photos and scans with printed English text are read inside the browser (`src/lib/ocr.js`). Load the laws with `python -m scripts.load_laws`; an administrator must then read and verify each one under Legal Knowledge Base before the assistant uses it.
- **A law is shown only after an administrator has verified it.** An administrator can also add or replace a text without code; earlier texts are kept.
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

| Test | Amount | Command (project folder) |
|---|---|---|
| Server and database | 265 | `cd backend`, then `.venv\Scripts\python -m pytest` |
| Website parts | 47 | `npm test` |
| API collection (Postman/Newman) | 43 checks | `start-test-env.bat`, then `npm run test:api` |
| Browser (Playwright) | 104 checks | `npm run build`, then `npm run test:browser` |

All use local test databases, never the live one. Details: [docs/AUTOMATION_TESTING_GUIDE.md](docs/AUTOMATION_TESTING_GUIDE.md). `qa_api_integration.py` and `qa_accounts.py` are older and have not been run since the pages changed; `qa_citizen.py` and `qa_portals.py` test a removed prototype.

`start-test-env.bat` opens a separate test website with one account for every role. The logins are written to `TEST_ACCOUNTS_AND_ACCESS.md`, a local file that is not on GitHub.

## Put it online

- `vercel.json` and `api/index.py`: the website and the API together on Vercel, on one address. `MONGODB_URI` and `JWT_SECRET` are set as environment variables in Vercel, never in a file.
- `render.yaml`: an alternative, the API on Render (Render asks for a bank card).
- Uploaded files are stored inside MongoDB (`STORAGE_PROVIDER=gridfs`), because these hosts do not keep files on disk.

## Documentation

| | |
|---|---|
| Start | [Overview](docs/PROJECT_OVERVIEW.md), [Architecture](docs/SYSTEM_ARCHITECTURE.md), [Final report](docs/FINAL_IMPLEMENTATION_REPORT.md) |
| Use | [Legal documents](docs/LEGAL_DOCUMENT_GUIDE.md), [Knowledge base](docs/LEGAL_KNOWLEDGE_BASE_GUIDE.md), [Super Admin](docs/SUPER_ADMIN_GUIDE.md) |
| Technical | [API](docs/API_DOCUMENTATION.md), [Database](docs/DATABASE_SCHEMA.md), [Login and roles](docs/AUTHENTICATION_GUIDE.md), [Security](docs/SECURITY_AUDIT.md), [First audit](docs/AUDIT_REPORT.md) |
| Testing | [Plan](docs/QA_TEST_PLAN.md), [Manual cases](docs/MANUAL_TEST_CASES.md), [Automatic tests](docs/AUTOMATION_TESTING_GUIDE.md), [Bug report](docs/BUG_REPORT_TEMPLATE.md), [Bug register](qa/BUG_REGISTER.csv) |
| Operation | [Deployment](docs/DEPLOYMENT_GUIDE.md), [Backup](docs/BACKUP_RESTORE_GUIDE.md), [Troubleshooting](docs/TROUBLESHOOTING.md), [MongoDB setup](MONGODB_SETUP.md) |
| Background | [Database design](DATABASE_ARCHITECTURE.md), [Database security](DATABASE_SECURITY.md), [Project context](PROJECT_CONTEXT.md) |

## Disclaimer

This is a student project. It gives general legal information, not legal advice. For a real case, consult a qualified lawyer.
