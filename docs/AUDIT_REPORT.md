# Audit report

Date: 25 December 2026. Audited version: `49da96f`, the version that was live that day.
Method: reading all server and website code, a dependency scan, a search of the full Git history for secrets, a read-only check of the live database, and the results of the existing tests.

## 1. What the project is made of

| Part | Technology |
|---|---|
| Website (citizen, lawyer, admin) | React 19, Vite 8, React Router 7, framer-motion, recharts, lucide-react |
| Separate admin website | Same code base, own repository folder `admin-panel/`, own Vercel project |
| Server | Python 3.12, FastAPI, PyMongo, 13 routers, 105 endpoints |
| Database | MongoDB (Atlas online, local for development), 25 collections with strict validation rules and indexes |
| Law search | BM25 word search joined with Qdrant (search by meaning, all-MiniLM-L6-v2) |
| Reading scans | tesseract.js and pdf.js inside the visitor's browser |
| Hosting | Vercel (website and server on one address) |

## 2. State before the changes

| Check | Result |
|---|---|
| Server tests | 148 of 148 passed |
| Known vulnerabilities in npm packages | 0 |
| Known vulnerabilities in Python packages | 7, all in Starlette 0.46.2 (see F-18) |
| Secrets in the Git history | None found |
| Duplicates, orphans or invalid records in the live database | None |
| Scripts injected through HTML (`dangerouslySetInnerHTML`, `eval`) | None used |
| Login token in browser storage | No, it is kept in memory; the refresh token is an httpOnly cookie |

Roles are checked on the server for every request. Citizens, lawyers and administrators have separate portals, administrators have a separate login page, and there is no public admin registration.

## 3. Findings

| No. | Area | Finding | Severity |
|---|---|---|---|
| F-01 | Laws | The live site has 32 laws and none is marked verified by an administrator, so the AI Assistant has nothing it may quote | High (needs a person) |
| F-02 | Security | Administrators have no two-factor login | High |
| F-03 | Documents | Uploaded files are not encrypted by the application, only by the database host | High |
| F-04 | Documents | Only PDF, JPG and PNG are accepted. DOC, DOCX and TXT are refused | High |
| F-05 | Documents | Analysis only lists matching sections. No document type, dates, names, summary, clauses, missing information, risks or questions about the document | High |
| F-06 | Documents | PDF files with scripts or programs inside are not refused | Medium |
| F-07 | Documents | No categories, and the owner cannot see who opened a shared file | Medium |
| F-08 | Security | Passwords use bcrypt, which ignores everything after 72 bytes, and longer passwords were accepted | Low |
| F-09 | Security | The website sends no Content-Security-Policy header | Medium |
| F-10 | Admin | No complaints module | Medium |
| F-11 | Admin | No overview of stored documents and no database monitoring | Medium |
| F-12 | Laws | Constitution, PPC, CrPC, CPC, Qanun-e-Shahadat Order and Contract Act are missing | Medium |
| F-13 | Laws | No version or amendment history. Adding the text of a law needs a script | Medium |
| F-14 | Accounts | Password reset by email cannot work online until an email key is set | Medium (needs a person) |
| F-15 | Operations | A backup can be made, but restoring was never tested automatically | Medium |
| F-16 | Operations | No request log with times, so slow pages cannot be found | Low |
| F-17 | Testing | No unit tests for the website, no API collection, no automatic run on GitHub, no written test plan | Medium |
| F-18 | Security | The server framework (Starlette 0.46.2) has 7 published vulnerabilities | High |
| F-19 | Documents | Documentation is spread over the project folder and incomplete | Low |

## 4. Plan

1. Documents: more file types, encryption, checks for harmful files, categories, full analysis, questions, access history (F-03 to F-07).
2. Security: framework update, two-factor login, security headers (F-02, F-08, F-09, F-18). Passwords stay on bcrypt, as the project owner decided on 25 December 2026.
3. Admin: complaints, document overview, database monitoring (F-10, F-11).
4. Laws: the missing core laws from official sites, versions and amendments, adding a text from the admin panel (F-12, F-13).
5. Operations and testing: restore check, request log, unit tests, API collection, automatic run, test environments, test plan and cases (F-15 to F-17).
6. Documentation, then a full test of everything, then publishing.

The result of each finding is in [FINAL_IMPLEMENTATION_REPORT.md](FINAL_IMPLEMENTATION_REPORT.md).
