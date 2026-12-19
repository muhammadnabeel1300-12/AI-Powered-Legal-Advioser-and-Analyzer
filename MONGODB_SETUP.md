# MongoDB Setup and Running the Project

Everything below was checked on the team PC (Windows 10, 19 Dec 2026).

## 1. What is installed

| Component | Status | Where |
|---|---|---|
| MongoDB Community Server 9.0.9 | Installed, Windows service `MongoDB`, **Running**, starts automatically | `C:\Program Files\MongoDB\Server\9.0\` (config `bin\mongod.cfg`, data `data\`, log `log\mongod.log`) |
| Listening address | `127.0.0.1:27017` only (not reachable from the network) | `net.bindIp: 127.0.0.1` in `mongod.cfg` |
| MongoDB Compass 1.54.1 | Installed | `%LOCALAPPDATA%\MongoDBCompass\MongoDBCompass.exe` |
| mongosh (MongoDB Shell) | **Not installed** (optional) | see section 8 |
| MongoDB Database Tools (mongodump / mongorestore) | **Not installed** (optional) | see section 7 |
| Python 3.12, Node.js 26 | Installed | |

The server may also hold other databases that are not part of this project. Nothing here reads or changes them.

## 2. Start / stop MongoDB

MongoDB starts with Windows. To check or control it (PowerShell **as administrator** for start/stop):

```powershell
Get-Service MongoDB
```
```powershell
net start MongoDB
```
```powershell
net stop MongoDB
```

## 3. Connect MongoDB Compass

1. Open MongoDB Compass.
2. New connection → URI: `mongodb://127.0.0.1:27017` → Connect.
3. Open the database **pakistan_legal_advisor**. Each collection's *Validation* tab shows its `$jsonSchema` rules and the *Indexes* tab its indexes.

## 4. First-time backend setup

```powershell
cd backend
powershell -ExecutionPolicy Bypass -File setup.ps1
```

`setup.ps1` creates `backend\.venv`, installs `requirements.txt`, creates `backend\.env` from `.env.example` with a random 64-character `JWT_SECRET` (it never overwrites an existing `.env`), then creates the collections, validators, indexes, roles and permissions.

Optional fictional demo data (refuses to run unless `APP_ENV=development`):

```powershell
cd backend
.\.venv\Scripts\python -m scripts.seed_dev
```

Demo logins it creates (same as the login page list): `ali@example.com / Citizen@123`, `sana@example.com / Lawyer@123`, `admin@example.com / Admin@123` (Super Admin), `maryam@example.com / Admin@123` (Permissioned Admin). Six more sample lawyers use `Lawyer@123`.

## 5. Environment variables (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| APP_ENV | development | `development`, `test` or `production` |
| MONGODB_URI | mongodb://127.0.0.1:27017 | Connection string. With authentication: `mongodb://USER:PASSWORD@127.0.0.1:27017/?authSource=admin` |
| MONGODB_DB | pakistan_legal_advisor | Database name |
| JWT_SECRET | (random) | 32+ characters. Changing it signs everybody out |
| ACCESS_TOKEN_MINUTES | 15 | Access token life |
| REFRESH_TOKEN_DAYS | 7 | "Remember me" session length (otherwise 1 day) |
| COOKIE_SECURE | false | Set `true` when served over HTTPS |
| CORS_ORIGINS | http://localhost:5173,http://localhost:4173 | Allowed browser origins |
| UPLOAD_DIR / OUTBOX_DIR | ./uploads / ./outbox | Uploaded files / codes that would be e-mailed or texted |
| MAX_UPLOAD_MB | 5 | Upload limit |
| DEV_EXPOSE_CODES | true | Development only: shows verification/reset codes on screen. The API refuses to start with this on in production |
| PAYMENT_PROVIDER | (empty) | No gateway connected: payments stay "initiated" |

`.env` is in `.gitignore`. Never commit it and never put these values in the React code.

## 6. Run the project

Two terminals (or double-click `start-backend.bat`, then `start-windows.bat`):

```powershell
cd backend
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
```powershell
npm run dev
```

Open http://localhost:5173. Interactive API docs: http://127.0.0.1:8000/api/docs (hidden in production).

The Vite dev server (and `npm run preview`) forwards `/api` to port 8000, so the browser sees one origin. If the backend is not running, the front end falls back to demo mode with mock data, exactly as before.

## 7. Collections, indexes and connectivity

Create or update collections, validators and indexes (safe to repeat; never deletes anything):

```powershell
cd backend
.\.venv\Scripts\python -m scripts.init_db
```

The API also runs this at start-up. Connectivity checks:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
```

Expected: `ok: True, database: pakistan_legal_advisor, mongodb: 9.0.9`.

Automated tests (use a separate `pakistan_legal_advisor_test` database that they create and drop):

```powershell
cd backend
.\.venv\Scripts\python -m pytest
```

Browser end-to-end test on the real API (backend + `npm run dev` running; needs Chrome):

```powershell
$env:CHROME_PATH='C:\Program Files\Google\Chrome\Application\chrome.exe'; python qa\qa_api_integration.py http://localhost:5173
```

The older QA suites test the demo mode. Build a demo-only copy for them so no API call is made:

```powershell
$env:VITE_API_MODE='demo'; npx vite build --outDir dist-demo; npx vite preview --outDir dist-demo --port 4173
```
```powershell
$env:CHROME_PATH='C:\Program Files\Google\Chrome\Application\chrome.exe'; python qa\qa_citizen.py http://localhost:4173; python qa\qa_portals.py http://localhost:4173
```

## 8. Back up and restore

**Without extra tools** (Extended JSON, keeps ObjectIds and dates):

```powershell
cd backend
.\.venv\Scripts\python -m scripts.backup
```

Writes `backend\backups\<date-time>\<collection>.json`. To restore into a new or empty database (collections that already have data are skipped, never overwritten):

```powershell
cd backend
.\.venv\Scripts\python -m scripts.init_db
.\.venv\Scripts\python -m scripts.backup --restore backups\20261219-222545
```

**With MongoDB Database Tools** (recommended for real data). Install once from https://www.mongodb.com/try/download/database-tools, or:

```powershell
winget install MongoDB.DatabaseTools
```
```powershell
mongodump --uri "mongodb://127.0.0.1:27017" --db pakistan_legal_advisor --out D:\backups\ala
```
```powershell
mongorestore --uri "mongodb://127.0.0.1:27017" --db pakistan_legal_advisor D:\backups\ala\pakistan_legal_advisor
```

`mongorestore` without `--drop` adds documents and does not delete anything. Only use `--drop` when you really mean to replace the database.

Uploaded files live in `backend\uploads`; copy that folder together with the database backup.

**mongosh** (optional shell): https://www.mongodb.com/try/download/shell or `winget install MongoDB.Shell`, then `mongosh mongodb://127.0.0.1:27017/pakistan_legal_advisor`.

## 9. Going to production (checklist)

1. Turn on MongoDB authentication: create an admin user, add `security: authorization: enabled` to `mongod.cfg`, restart the service, and create an application user with `readWrite` on `pakistan_legal_advisor` only. Put that user in `MONGODB_URI`.
2. Keep `bindIp: 127.0.0.1` (or a private network address). Never expose port 27017 to the internet.
3. `APP_ENV=production`, `DEV_EXPOSE_CODES=false`, `COOKIE_SECURE=true`, a new `JWT_SECRET`, HTTPS in front of the API.
4. Connect real e-mail/SMS delivery for codes (today they are written to `backend\outbox`).
5. Schedule daily `mongodump` backups and test a restore.
6. For transactions, run MongoDB as a single-node replica set.
