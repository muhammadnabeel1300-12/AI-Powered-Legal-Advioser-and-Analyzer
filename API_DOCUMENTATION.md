# API Documentation

> The current version, made from the code, is [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md). This page has more explanation but may be older.

Base URL: `http://127.0.0.1:8000/api` (through the front end: `/api`). Live, clickable docs: http://127.0.0.1:8000/api/docs.

## Conventions

- **Auth:** `Authorization: Bearer <accessToken>` (15 minutes). The refresh token is an httpOnly cookie (`ala_rt`, path `/api/auth`, SameSite=Strict) used only by `/auth/refresh`.
- **Errors:** `{"detail": "One readable sentence"}`; validation errors also carry `fields: {fieldName: message}`. Submitted values (passwords) are never echoed.
- **Status codes:** 200/201 ok, 204 no content, 401 not signed in / session ended, 403 wrong portal or missing permission, 404 not found *or not yours* (other people's records are reported as not found), 409 conflict (duplicate, wrong state), 413 file too large, 415 wrong file type, 422 invalid input, 429 too many attempts, 501 not configured, 503 database unreachable.
- **Lists:** `?page=1&limit=20` (max 100) → `{items, page, limit, total, pages}`.
- **Ids:** strings of MongoDB ObjectIds; cases also accept their number (`PK-2042`).
- Roles: **C** citizen, **L** lawyer (✔ = must be approved), **A** admin (with the named permission), **S** Super Admin, **any** = any signed-in user, **public** = no sign-in.

## System
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | /health | public | API + MongoDB status, environment |

## Auth (`/auth`)
| Method | Path | Who | Body / notes |
|---|---|---|---|
| POST | /auth/register/citizen | public | `fullName, email, phone?, password, city?, acceptTerms` → 201 `{user, verification}`. Account is active at once |
| POST | /auth/register/lawyer | public | citizen fields + `phone, barCouncil, enrolmentNo, practiceAreas[], experienceYears, city, languages?, consultationFee?` → account pending code, profile pending admin |
| POST | /auth/verify | public | `identifier, code` (6 digits) → activates the account |
| POST | /auth/verify/resend | public | `identifier` |
| POST | /auth/login | public | `identifier` (email or 03xx mobile), `password`, `remember` → `{accessToken, expiresIn, user}` + refresh cookie. 5 wrong passwords lock the account for 15 min |
| GET | /auth/options | public | `googleClientId`, or null while Google sign-in is off |
| POST | /auth/google | public | `credential` (ID token from Google), `remember` → same answer as `/auth/login`. The signature, site and confirmed e-mail are checked on the server. Opens a citizen account for a new person; 409 when an account with that e-mail exists and its e-mail was never confirmed; administrators are refused |
| POST | /auth/refresh | cookie | rotates the refresh token; a reused token ends the whole session family |
| POST | /auth/logout | cookie | revokes the refresh token, clears the cookie (204) |
| POST | /auth/logout-all | any | ends every session of the account (tokenVersion + 1) |
| GET | /auth/me | any | signed-in user (+ lawyer profile or admin role and permissions) |
| POST | /auth/password/forgot | public | `identifier`; same answer whether or not the account exists |
| POST | /auth/password/verify-code | public | `identifier, code` (does not use up the code) |
| POST | /auth/password/reset | public | `identifier, code, newPassword`; signs out every device |
| POST | /auth/email/change | any | `currentPassword, newEmail`; signs out other devices, cancels open reset codes, returns a fresh session. 409 when the address is taken |
| POST | /auth/password/change | any | `currentPassword` (not asked while `hasPassword` is false), `newPassword`; returns a fresh session |

Password rule: 8–128 characters with upper and lower case, a number and a symbol. In development (`DEV_EXPOSE_CODES=true`) code responses include `devCode`.

## Users
| PATCH | /users/me | any | `fullName?, city?, preferredLanguage?, phone?` |
|---|---|---|---|

## Lawyers (`/lawyers`)
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | /lawyers | any | approved lawyers only. `city, area (property/family), q, sort (rating/experience/fee)`, paging |
| GET | /lawyers/{id} | any | approved profile + latest visible reviews |
| GET | /lawyers/me | L | own profile + latest verification request |
| PATCH | /lawyers/me | L | `city, experienceYears, languages, consultationFee, bio, practiceAreas` |
| POST | /lawyers/me/verification | L | `documents: [{kind, documentId}]` (files uploaded first to /documents with purpose `verification`) |

## Cases (`/cases`)
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /cases | C | `title, legalArea, topic?, facts?, checklist?[]` → `PK-<n>`, status submitted |
| GET | /cases | C own · L assigned · A `cases.view` all | `status, area`, paging; includes lawyerName, ownerName |
| GET | /cases/{id or PK-n} | same scope | full case with history |
| POST | /cases/{ref}/status | L (assigned) or C (close only) | `status, note`; only the next allowed step; the citizen is notified |
| PUT | /cases/{ref}/checklist | C (owner) | `items: [{item, isAvailable}]` |

## Documents (`/documents`)
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /documents | C, L | multipart `file` (PDF/JPG/PNG checked by content, ≤4 MB), `purpose`, `caseId?` |
| GET | /documents | C, L | own files (metadata only) |
| GET | /documents/{id}/download | owner · chat partner with consent · A `lawyers.verify` for verification files | streams the file |
| DELETE | /documents/{id} | owner | file removed, metadata kept with `deletedAt` |

## Consultations and chat (`/conversations`)
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /conversations | C | `lawyerId, problem (≥15), source, caseId?, sharedItems[], preferredMode?, preferredTime?`. One open request per lawyer (409) |
| GET | /conversations | C, L (participant) | with lawyer card, citizen name, case number |
| GET | /conversations/{id} | participant | + messages (marks the other side's messages read) |
| POST | /conversations/{id}/accept | L ✔ | opens the chat; a linked case becomes "lawyer assigned" |
| POST | /conversations/{id}/decline | L ✔ | `reason?` |
| POST | /conversations/{id}/cancel | C | pending only |
| POST | /conversations/{id}/close | participant | accepted only |
| POST | /conversations/{id}/consent/revoke | C | lawyer loses access to shared files at once |
| POST | /conversations/{id}/messages | participant | `body, documentIds[]` (own files); only while accepted |

## Appointments (`/appointments`)
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /appointments | C or L in an accepted consultation | `conversationId, scheduledAt (≥30 min ahead, ≤6 months), durationMinutes, mode, notes?`. Citizen → requested; lawyer → confirmed. Double booking → 409 |
| GET | /appointments | C, L | `from, to, status`, paging; with citizenName, lawyerName |
| PATCH | /appointments/{id} | L: confirm/complete/no_show/cancel · C: cancel | `status, reason?` |

## AI Assistant history (`/ai`)
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /ai/sessions | C | `mode, title?, legalArea?, topic?, caseId?` |
| GET | /ai/sessions | C | own sessions (`status=active|archived`) |
| GET | /ai/sessions/{id} | C (owner) | session + messages |
| PATCH | /ai/sessions/{id} | C | `title, status, mode, legalArea, uiState` |
| DELETE | /ai/sessions/{id} | C | deletes the conversation and its messages |
| POST | /ai/ask | C | `question, place? (punjab/islamabad/other)`. Returns `status (found/no_match/outside/empty/greeting), area, place, sections[] (exact quote, act, sectionNo, officialUrl, appliesIn), steps[], urgent` |
| POST | /ai/explain | C | `question, sections[{sourceId, sectionNo}] (max 4), language (en/ur)`. `status (ok/withheld/limit/off), sentences[{text, sources[]}]`. Phone, ID numbers and e-mail are removed before the AI service sees the question |
| POST | /ai/match-document | C | `documentId, sessionId?, place?, ocrText?`. Reads the text of the citizen's own PDF. `status: no_text` for scans |
| GET | /laws/{id}/sections | any signed-in user | Full text of a verified law |
| GET | /admin/kb/sources/{id}/sections | A `kb.view` | Full text before verifying |
| POST | /ai/sessions/{id}/messages | C | `role (user/assistant), content, citations[], attachments[], steps[], display?`. Assistant turns are stamped `law-search` when every cited section is in a verified law, otherwise `client-prototype` |
| POST | /ai/messages/{id}/feedback | C | `helpful: bool` |
| POST | /ai/analyses | C | `documentId, sessionId?, extractionMethod?, applicableSections[], summary?` |
| GET | /ai/analyses | C | own analyses |

## Payments (`/payments`)
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /payments | C | `purpose (consultation/appointment), serviceId, provider (jazzcash/easypaisa/payfast/bank_transfer)`. Amount comes from the lawyer's fee on the server. Returns `next.action = gateway_not_configured` today |
| GET | /payments | C own · L received · A `payments.view` | list + `summary` by status |
| POST | /payments/{id}/cancel | C | unpaid only |
| POST | /payments/webhooks/{provider} | provider | **501** until a gateway is configured; must verify the provider signature before changing any status |
| POST | /payments/{id}/refunds | S (`payments.refund`) | paid payments only; records a refund request |
| GET | /payments/subscriptions/me | any | current plan (free if none) |
| GET | /payments/subscriptions | A `payments.view` | all subscriptions |

## Notifications (`/notifications`)
| GET /notifications | any | `unread=true`, `category`, paging; also returns `unread` count |
|---|---|---|
| POST /notifications/{id}/read · /unread | owner | |
| POST /notifications/read-all | any | |
| DELETE /notifications/{id} | owner | |

## Reviews (`/reviews`)
| POST /reviews | C | `conversationId, rating 1–5, comment?` once per accepted/closed consultation; rating recalculated |
|---|---|---|
| GET /reviews/me | L | own visible reviews |
| POST /reviews/{id}/hide | A `moderation.remove` | `reason` |

## Admin (`/admin`)
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /admin/stats | any admin | counts by role / status |
| GET | /admin/roles | any admin | roles, permissions, grantable list |
| GET | /admin/users | users.view | `role, status, q`, paging (citizens and lawyers) |
| PATCH | /admin/users/{id}/status | users.suspend | `active` / `suspended` (suspension signs the user out) |
| DELETE | /admin/users/{id} | users.delete | soft delete |
| GET | /admin/lawyers | lawyers.view | all statuses, with contact details |
| GET | /admin/lawyers/{id} | lawyers.view | profile, account, verification requests and files |
| POST | /admin/lawyers/{id}/decision | lawyers.verify (approve/reject/request documents) · lawyers.suspend (suspend/reinstate) | `decision, reason` (required except approve); lawyer notified |
| DELETE | /admin/lawyers/{id} | lawyers.delete | soft delete |
| GET | /admin/lawyer-decisions | S | who decided what, when |
| GET | /admin/admins | S | administrators |
| POST | /admin/admins | S | `fullName, email, password, permissions[]` → always a Permissioned Admin |
| PATCH | /admin/admins/{id} | S | `permissions?, status?`; Super Admin accounts cannot be changed here |
| GET | /admin/audit-logs | audit.view | platform audit log (sign-in records excluded) |
| GET | /admin/activity | S | every administrator action, sign-ins included |
| POST | /admin/announcements | settings.edit | `audience (all/citizen/lawyer), title, body` → in-app notifications |
| PATCH | /admin/lawyers/{id} | lawyers.verify | `specialization?, city?, languages?, consultationFee?` |
| GET, POST | /admin/kb/sources | kb.view / kb.add | `title, type, year, legalArea, officialUrl` (https) |
| POST | /admin/kb/sources/{id}/status | kb.verify / kb.retire | `verified` or `retired` |

## Laws and case notes
| GET /laws | signed in | verified sources only, `area?` |
|---|---|---|
| GET, POST /cases/{ref}/notes | L (assigned) | private notes, never shown to the citizen |
