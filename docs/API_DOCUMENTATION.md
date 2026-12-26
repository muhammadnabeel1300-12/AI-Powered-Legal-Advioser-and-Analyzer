# API documentation

Made from the code by `tools/make_docs.py`. 130 endpoints. A development server also shows them with forms at `/api/docs` (switched off on the live server).

## Rules for all requests

- Address: the website's own address plus `/api`. JSON in and out, times in UTC (ISO 8601), money in whole paisa.
- Login: send `Authorization: Bearer <accessToken>`. The token lives 15 minutes; `POST /api/auth/refresh` gives a new one with the httpOnly cookie.
- Lists: `?page=1&limit=20` (at most 100) and the answer `{items, total, page, pages}`.
- Errors: `{"detail": "a readable sentence"}`, and for forms `fields` with one sentence per field. Submitted values are never repeated.
- Codes: 400 not possible, 401 log in, 403 not allowed, 404 not found (also for records of other people), 409 already exists, 413 too large, 415 wrong file type, 422 wrong input, 429 too many requests, 503 database or service not available.
- Every answer has an `X-Request-Id`. An administrator finds a server error by this number on the System page.

In the tables, `?` marks a field that may be left out.

## Accounts and login

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/auth/register/citizen` | Everyone (10 in 10 min per address) | Citizens can use the platform at once (no verification step), and may verify their e-mail later. | fullName, email, phone?, password, city?, acceptTerms |
| `POST /api/auth/register/lawyer` | Everyone (10 in 10 min per address) | Lawyer: account (pending code) + professional profile (pending admin approval) + verification request. | fullName, email, phone, password, city, acceptTerms, barCouncil, enrolmentNo, practiceAreas, experienceYears, languages?, consultationFee? |
| `POST /api/auth/register/lawyer/documents` | Everyone (40 in 10 min per address) | One licence or identity file for the application that was just made (ticket valid 30 minutes, at most 10 files). | file, uploadToken, kind? |
| `POST /api/auth/verify` | Everyone (20 in 10 min per address) | Verify account | identifier, code |
| `POST /api/auth/verify/resend` | Everyone (20 in 10 min per address) | Resend code | identifier |
| `POST /api/auth/login` | Everyone (20 in 1 min per address) | Citizens and lawyers. | identifier, password, remember? |
| `POST /api/auth/admin/login` | Everyone (10 in 1 min per address) | Administrators only. | identifier, password, remember? |
| `POST /api/auth/2fa/login` | Everyone (20 in 10 min per address) | The second step of a login: the code from the authenticator app, or a recovery code. | ticket, code |
| `POST /api/auth/2fa/setup` | Logged in (20 in 10 min per address) | A new secret for the authenticator app. | password |
| `POST /api/auth/2fa/enable` | Logged in (20 in 10 min per address) | Turns it on. | code |
| `POST /api/auth/2fa/disable` | Logged in (20 in 10 min per address) | Two factor disable | password |
| `GET /api/auth/options` | Everyone | What the login page may offer. |  |
| `POST /api/auth/google` | Everyone (20 in 1 min per address) | Signs in with a token from Google, or opens a citizen account. | credential, remember? |
| `POST /api/auth/refresh` | Everyone | Refresh |  |
| `POST /api/auth/logout` | Everyone | Logout |  |
| `POST /api/auth/logout-all` | Logged in | Logout all |  |
| `GET /api/auth/me` | Logged in | Me |  |
| `POST /api/auth/password/forgot` | Everyone (10 in 10 min per address) | Same answer whether or not the account exists (no account enumeration). | identifier |
| `POST /api/auth/password/verify-code` | Everyone (20 in 10 min per address) | Verify reset code | identifier, code |
| `POST /api/auth/password/reset` | Everyone (20 in 10 min per address) | Reset password | identifier, code, newPassword |
| `POST /api/auth/email/change` | Logged in (10 in 10 min per address) | Changes the address a person signs in with. | currentPassword, newEmail |
| `POST /api/auth/password/change` | Logged in (10 in 10 min per address) | Change password | currentPassword?, newPassword |

## My account

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `PATCH /api/users/me` | Logged in | Update me | fullName?, city?, preferredLanguage?, phone?, mutedCategories? |
| `GET /api/users/me/export` | Logged in | Everything the platform stores about this person, as JSON (files are downloaded from My Documents). |  |
| `POST /api/users/me/delete` | Logged in (5 in 10 min per address) | Closes the caller's own account after a password check. | password |

## Lawyers

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/lawyers` | Logged in | List lawyers |  |
| `GET /api/lawyers/me` | Lawyer | My profile |  |
| `PATCH /api/lawyers/me` | Lawyer | Update profile | city?, experienceYears?, languages?, consultationFee?, bio?, practiceAreas?, specialization?, officeAddress?, isListed?, acceptingRequests?, availability? |
| `POST /api/lawyers/me/verification` | Lawyer | Attach uploaded documents (owned by the lawyer) to the open application, or open a new one after a decision. | documents |
| `GET /api/lawyers/{lawyer_id}` | Logged in | Public profile |  |

## Cases

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/cases` | Citizen | Create case | title, legalArea, topic?, facts?, checklist?, clientRequestId? |
| `GET /api/cases` | Logged in | List cases |  |
| `GET /api/cases/{ref}` | Logged in | Get case |  |
| `POST /api/cases/{ref}/status` | Logged in | Change status | status, note? |
| `GET /api/cases/{ref}/notes` | Approved lawyer | The lawyer's private notes. |  |
| `POST /api/cases/{ref}/notes` | Approved lawyer | Add note | body |
| `PUT /api/cases/{ref}/checklist` | Logged in | Set checklist | items |

## Documents

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/documents` | Logged in | Upload | file, purpose?, caseId? |
| `GET /api/documents` | Logged in | My documents |  |
| `GET /api/documents/{doc_id}/download` | Logged in | Download |  |
| `DELETE /api/documents/{doc_id}` | Logged in | The owner deletes the file. |  |
| `POST /api/documents/{doc_id}/analyse` | Logged in | Finds the main points with fixed rules. | kind?, scanText? |
| `GET /api/documents/{doc_id}/analysis` | Logged in | Analysis |  |
| `POST /api/documents/{doc_id}/ask` | Logged in | The passages of the document that answer the question, word for word with the page. | question |
| `GET /api/documents/{doc_id}` | Logged in | One |  |
| `PATCH /api/documents/{doc_id}` | Logged in | Set category | category |
| `GET /api/documents/{doc_id}/history` | Logged in | Who opened the file and when. |  |

## Requests and messages

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/conversations` | Citizen | Request consultation | lawyerId, problem, source?, caseId?, sharedItems?, preferredMode?, preferredTime? |
| `GET /api/conversations` | Logged in | My conversations |  |
| `GET /api/conversations/{conv_id}` | Logged in | The conversation with its newest 500 messages. |  |
| `POST /api/conversations/{conv_id}/read` | Logged in | The person has the chat open: the other one's messages and the notifications about this chat are read. |  |
| `POST /api/conversations/{conv_id}/accept` | Approved lawyer | Accept |  |
| `POST /api/conversations/{conv_id}/decline` | Approved lawyer | Decline | reason? |
| `POST /api/conversations/{conv_id}/cancel` | Citizen | Cancel |  |
| `POST /api/conversations/{conv_id}/close` | Logged in | Close |  |
| `POST /api/conversations/{conv_id}/consent/revoke` | Citizen | FR-10: the lawyer immediately loses access to shared documents. |  |
| `POST /api/conversations/{conv_id}/consent/grant` | Citizen | The citizen shares again after stopping. |  |
| `POST /api/conversations/{conv_id}/messages` | Logged in | Send message | body?, documentIds? |

## Appointments

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/appointments` | Logged in | Book | conversationId, scheduledAt, durationMinutes?, mode?, notes? |
| `GET /api/appointments` | Logged in | List appointments |  |
| `PATCH /api/appointments/{appt_id}` | Logged in | Change status | status, reason? |

## AI Assistant

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/ai/ask` | Citizen | The sections that match a question, word for word. | question, place? |
| `POST /api/ai/explain` | Citizen | Simple words for sections already found. | question, sections, language? |
| `POST /api/ai/match-document` | Citizen | Reads the citizen's own document (PDF, Word or text) and finds the sections on the same subject. | documentId, sessionId?, place?, ocrText? |
| `POST /api/ai/sessions` | Citizen | New session | mode?, title?, legalArea?, topic?, caseId? |
| `GET /api/ai/sessions` | Citizen | List sessions |  |
| `GET /api/ai/sessions/{sid}` | Citizen | Get session |  |
| `PATCH /api/ai/sessions/{sid}` | Citizen | Update session | title?, status?, mode?, legalArea?, uiState? |
| `DELETE /api/ai/sessions/{sid}` | Citizen | The citizen deletes their own conversation history (privacy, NFR-03). |  |
| `POST /api/ai/sessions/{sid}/messages` | Citizen | Add turn | role, content, citations?, attachments?, steps?, display? |
| `POST /api/ai/messages/{mid}/feedback` | Citizen | Feedback | helpful |
| `POST /api/ai/analyses` | Citizen | Stores the sections found for a document. | documentId, sessionId?, caseId?, extractionMethod?, applicableSections?, summary? |
| `GET /api/ai/analyses` | Citizen | My analyses |  |

## Law library

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/laws` | Logged in | Verified sources only: what everyone signed in may read. |  |
| `GET /api/laws/search` | Logged in | Sections of verified laws, by words, by meaning or both, with filters. |  |
| `GET /api/laws/{sid}/sections` | Logged in | Read law |  |

## Complaints

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/complaints` | Logged in | Create | kind, subject, body, lawyerId? |
| `GET /api/complaints` | Logged in | Mine |  |
| `POST /api/complaints/{cid}/replies` | Logged in | The person adds something. | text |

## Payment records

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/payments` | Citizen | Create payment | purpose, serviceId, provider |
| `GET /api/payments` | Logged in | List payments |  |
| `POST /api/payments/{pid}/cancel` | Citizen | Cancel |  |
| `POST /api/payments/webhooks/{provider}` | Everyone | Placeholder for the gateway callback. |  |
| `POST /api/payments/{pid}/refunds` | Admin with `payments.refund` | Request refund | amountMinor, reason |
| `GET /api/payments/subscriptions/me` | Logged in | My subscription |  |
| `GET /api/payments/subscriptions` | Admin with `payments.view` | All subscriptions |  |

## Notifications

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/notifications` | Logged in | My notifications |  |
| `POST /api/notifications/{nid}/read` | Logged in | Mark read |  |
| `POST /api/notifications/{nid}/unread` | Logged in | Mark unread |  |
| `POST /api/notifications/read-all` | Logged in | Read all |  |
| `DELETE /api/notifications/{nid}` | Logged in | Delete |  |

## Reviews

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `POST /api/reviews` | Citizen | Add review | conversationId, rating, comment? |
| `GET /api/reviews/me` | Lawyer | My reviews |  |
| `POST /api/reviews/{rid}/hide` | Admin with `moderation.remove` | Hide | reason |

## Administrator: laws

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/admin/kb/sources/{sid}/sections` | Admin with `kb.view` | Source text |  |
| `GET /api/admin/kb/sources` | Admin with `kb.view` | Sources |  |
| `POST /api/admin/kb/sources` | Admin with `kb.add` | Add source | title, type, year, legalArea, officialUrl, appliesIn? |
| `POST /api/admin/kb/sources/{sid}/status` | Admin with `kb.view` | Set source status | status |
| `PATCH /api/admin/kb/sources/{sid}` | Admin with `kb.add` | Note, date of the text and amending laws. | note?, textDate?, amendments? |
| `POST /api/admin/kb/sources/{sid}/text` | Admin with `kb.add` | Without save: shows what would be stored and what changes. | file, save?, textDate?, reason? |
| `GET /api/admin/kb/sources/{sid}/versions` | Admin with `kb.view` | Versions |  |
| `GET /api/admin/kb/sources/{sid}/versions/{no}` | Admin with `kb.view` | An earlier text, with what the text after it changed. |  |

## Administrator: complaints

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/admin/complaints` | Admin with `complaints.view` | All complaints |  |
| `PATCH /api/admin/complaints/{cid}` | Admin with `complaints.manage` | Handle | status?, reply? |

## Administrator: documents and system

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/admin/system` | Super Admin | System |  |
| `GET /api/admin/system/check` | Super Admin | Looks for duplicate, orphaned or invalid records. |  |
| `GET /api/admin/documents` | Admin with `documents.view` | Counts and facts about the stored files. |  |

## Administrator: users, lawyers and settings

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/admin/stats` | Admin | Stats |  |
| `GET /api/admin/overview` | Admin | Real numbers for the admin dashboard, analytics, AI monitoring and reports (nothing invented: empty database -> zeros). |  |
| `GET /api/admin/roles` | Admin | Roles |  |
| `GET /api/admin/users` | Admin with `users.view` | Users |  |
| `PATCH /api/admin/users/{uid}/status` | Admin with `users.suspend` | Set user status | status, reason? |
| `DELETE /api/admin/users/{uid}` | Admin with `users.delete` | Soft delete: the account is closed and hidden; records stay for the audit trail. |  |
| `GET /api/admin/lawyers` | Admin with `lawyers.view` | Lawyers |  |
| `GET /api/admin/lawyers/{lid}` | Admin with `lawyers.view` | Lawyer detail |  |
| `PATCH /api/admin/lawyers/{lid}` | Admin with `lawyers.verify` | Correct listing details. | specialization?, city?, languages?, consultationFee? |
| `POST /api/admin/lawyers/{lid}/decision` | Admin | Decide | decision, reason? |
| `DELETE /api/admin/lawyers/{lid}` | Admin with `lawyers.delete` | Soft delete: hidden from the directory, account closed, history kept for the audit trail. |  |
| `GET /api/admin/lawyer-decisions` | Super Admin | Who approved / rejected / suspended which lawyer (Super Admin only). |  |
| `GET /api/admin/applications` | Super Admin | Every lawyer application ever sent, with where it stands and who decided it last (Super Admin only). |  |
| `GET /api/admin/reviews` | Admin with `moderation.view` | All reviews |  |
| `GET /api/admin/settings` | Admin with `settings.edit` | Get platform |  |
| `PUT /api/admin/settings` | Admin with `settings.edit` | Set platform | citizenSignup?, lawyerSignup?, maintenance? |
| `GET /api/admin/admins` | Super Admin | Admins |  |
| `POST /api/admin/admins` | Super Admin | Creates a Permissioned Admin. | fullName, email, password, permissions? |
| `PATCH /api/admin/admins/{aid}` | Super Admin | Update admin | permissions?, status? |
| `GET /api/admin/audit-logs` | Admin with `audit.view` | Admin actions and platform events. |  |
| `GET /api/admin/activity` | Super Admin | scope=admins: every action by administrators, sign-ins included. |  |
| `POST /api/admin/announcements` | Admin with `settings.edit` | Announce | audience, title, body? |

## Other

| Endpoint | Who | What it does | Body |
|---|---|---|---|
| `GET /api/health` | Everyone | Health |  |
