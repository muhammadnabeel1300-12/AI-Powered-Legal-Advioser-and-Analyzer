# QA test plan

## What is tested

| Level | Tool | Amount | What |
|---|---|---|---|
| Server and database | Pytest | 265 tests in 16 files | Login, roles, each module, law search quality, documents, encryption, database rules and indexes, backup, guards |
| Website parts | Vitest | 47 tests | Form checks, file checks, law text, talking to the server, View Laws page |
| API | Postman collection with Newman | 34 requests, 43 checks | Accounts, wrong input, roles, assistant, complaints, administrator |
| Browser | Playwright | 104 checks | Super Admin login, complaints, documents, law library, 18 main flows, all 40 pages |
| Speed | `qa/load.py` | 20 people, 15 s | Response times on the local test server |
| By hand | [MANUAL_TEST_CASES.md](MANUAL_TEST_CASES.md) | 40 cases | The same areas from a user's view |

Many of these are negative tests: wrong passwords, foreign records, false file types, database operators as input, missing rights.

## Rules

- Tests never use the live database. The server tests make and remove their own database; the browser tests use `insaaf_e2e`; hand testing uses `insaaf_test`. The scripts that fill or empty a database stop when it is not on this computer.
- Accounts are invented (`...@example.com`). Their passwords are in `TEST_ACCOUNTS_AND_ACCESS.md`, a local file that is not on GitHub.
- A bug gets a number in [the bug register](../qa/BUG_REGISTER.csv) and, where possible, an automatic test.

## When it is ready to publish

All automatic tests pass, no open bug with severity High or Critical that the project can fix itself, `npm audit` shows nothing high, and a backup was checked with `scripts.verify_backup`.

## Result of 25 December 2026

| Area | Passed | Failed | Blocked | Not tested |
|---|---|---|---|---|
| Server tests | 265 | 0 | 0 | 0 |
| Website tests | 47 | 0 | 0 | 0 |
| API checks | 43 | 0 | 0 | 0 |
| Browser checks | 104 | 0 | 0 | 0 |

**Blocked, needs a key or person:** real emails, Google login, simple-word answers, verified laws online.
**Not tested:** Safari and Firefox, real iPhones, screen readers with a user, more than 20 people at once, the free online plans under load, old DOC files made by many different Word versions.

One browser check failed in an earlier run (first document analysis took 11 s while five browsers and a rebuild of the law index ran on the same computer). Alone it takes 2.7 s. The test now waits longer; nothing in the program was changed for it.
