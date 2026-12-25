# Running the automatic tests

Needed: the project set up ([README](../README.md)) and MongoDB running on this computer. For the browser tests also Google Chrome and, once, `pip install playwright pillow`.

All commands start in the project folder.

**Server and database** (about 4 minutes)

```powershell
cd backend; .\.venv\Scripts\python -m pytest
```

One file: add `tests/test_complaints.py`. Side by side in two windows: set `$env:TEST_DB_SUFFIX='_a'` in one of them.

**Website parts**

```powershell
npm test
```

**API collection** (start the test environment first)

```powershell
npm run test:api
```

It can also be opened in Postman: import `qa/api/insaaf.postman_collection.json` and fill in `adminPassword`.

**Browser** (about 2 minutes; starts and stops its own server)

```powershell
npm run build
```
```powershell
npm run test:browser
```

**Speed** (start the test environment first)

```powershell
python qa/load.py 20 15
```

## Reports

In `qa/results/` (not on GitHub): `browser_report.html`, `api_report.xml`, pictures, and `server.log` with the time of every request. For a server report add `--junitxml=../qa/results/server_report.xml`.

## On GitHub

`.github/workflows/tests.yml` runs the server and website tests at every push. See the tab **Actions**. The browser and API tests run on your computer.

## Adding a test

A server test goes in `backend/tests/test_<subject>.py`, a website test in `src/tests/`, a browser test in `qa/browser/` with its name in `SUITES` in `run.py`.
