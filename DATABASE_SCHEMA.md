# Database Schema

> The current version, made from the code, is [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md). This page has more explanation but may be older.

Database: `pakistan_legal_advisor`. Every collection has a `$jsonSchema` validator with `validationLevel: strict` and `validationAction: error`, so a bad document is rejected by MongoDB itself, not only by the API. The source of truth is `backend/app/schema.py`; this file describes it.

Conventions: field names are camelCase; ids are `ObjectId`; times are UTC `date`; money is an integer number of **paisa** (`amountMinor`), never a floating-point number. "R" = required, "O" = optional (may be null).

## users
| Field | Type | R/O | Rules |
|---|---|---|---|
| email | string | R | lowercase, unique |
| phone | string | O | `+92XXXXXXXXXX`, unique when present |
| passwordHash | string | R | bcrypt only (`$2a/$2b/$2y`) |
| googleId | string | O | Google's number for the account, unique; only for people who sign in with Google |
| passwordSet | bool | O | false = signed up with Google and has not chosen a password yet |
| role | string | R | citizen, lawyer, admin |
| status | string | R | pending_verification, active, suspended, deactivated |
| fullName | string | R | 2–100 |
| city, preferredLanguage (en/ur), avatarDocumentId | | O | |
| emailVerifiedAt, phoneVerifiedAt | date | O | |
| security | object | R | failedLoginCount, lockedUntil, lastLoginAt, passwordChangedAt, tokenVersion |
| deletedAt, createdAt, updatedAt | date | | soft delete |

Forbidden fields: `password`, `plainPassword`, `cnic`.
Indexes: `uniq_email` (unique), `uniq_phone` (unique, partial: phone is a string), `role_status_created`.

## lawyers
| Field | Type | R/O | Rules |
|---|---|---|---|
| userId | ObjectId → users | R | unique |
| barCouncil | string | R | Pakistan / Islamabad / Punjab / Sindh / KP / Balochistan Bar Council |
| enrolmentNo | string | R | 3–40, letters, digits, `/` `-` |
| practiceAreas | array | R | property and/or family |
| specialization, languages, bio (≤1500), feeRange | | O | |
| experienceYears | int | R | 0–70 |
| city | string | R | |
| consultationFee | object | O | `{amount: int PKR, currency: "PKR"}` |
| verificationStatus | string | R | pending, documents_requested, approved, rejected, suspended |
| verifiedAt | date | O | |
| ratingAvg (0–5), reviewCount | number | R | recalculated from visible reviews |

Indexes: `uniq_user`, `uniq_enrolment` (barCouncil + enrolmentNo, unique), `listing` (verificationStatus, city, ratingAvg desc), `area_status`.

## administrators
userId (unique, R), roleCode (`super_admin` / `admin`, R), permissions (array of codes, R), status (active/inactive, R), createdBy (O). Index `uniq_user`.

## roles / permissions (reference data, seeded and upserted at start-up)
- roles: code (unique), name, description, portal, permissions[], isSystem.
- permissions: code (unique, `module.action`), module, action, label, superAdminOnly.

Admin permission codes: `users.view|suspend|delete`, `lawyers.view|verify|suspend|delete`, `cases.view`, `moderation.view|remove`, `kb.view|add|verify|retire`, `ai.view`, `reports.view|export`, `audit.view`, `settings.edit`, `payments.view|refund`, `admins.view|manage`.
Super Admin only (never grantable): `admins.view`, `admins.manage`, `payments.refund`.

## cases
| Field | Type | R/O | Rules |
|---|---|---|---|
| caseNumber | string | R | `PK-<number>`, unique (from `counters`) |
| ownerId | ObjectId → users | R | |
| lawyerId | ObjectId → lawyers | O | set when a lawyer accepts the linked request |
| conversationId | ObjectId → conversations | O | |
| title | string | R | 5–160 |
| legalArea | string | R | property, family |
| topic (≤80), facts (≤5000) | string | O | |
| status | string | R | submitted, under_review, lawyer_assigned, in_progress, resolved, closed |
| statusHistory | array | R | `{status, note, byUserId, at}`, max 200 |
| checklist | array | O | `{item, isAvailable}`, max 40 |
| closedAt, deletedAt | date | O | |

Indexes: `uniq_case_number`, `owner_recent` (ownerId, updatedAt desc), `lawyer_status_recent`, `status_created`.

## case_documents
ownerId (R), caseId (O), purpose (personal, case, chat, verification, ai_analysis), fileName (R), mimeType (pdf/jpeg/png, R), sizeBytes (1 B – 5 MB, R), sha256 (R), storage `{provider: local|s3|azure_blob, key}` (R), sharedWith `[{conversationId, userId, sharedAt}]`, analysisStatus, deletedAt.
Indexes: `owner_recent`, `case` (partial), `shared_with_user`.

## appointments
lawyerId (R), citizenId (R), caseId, conversationId, scheduledAt (R), durationMinutes (15–240, R), mode (online, in_person, phone), status (requested, confirmed, completed, cancelled, no_show), notes, cancelledBy, cancelReason.
Indexes: `lawyer_date`, `citizen_date`, `no_double_booking` (lawyerId + scheduledAt, unique while requested/confirmed).

## conversations
citizenId (R), lawyerId → lawyers (R), participants `[citizen user id, lawyer user id]` (R), status (pending, accepted, declined, cancelled, closed), problem (15–2000, R), source (ai_chat, find_lawyer, profile), caseId, preferredMode, preferredTime, consent `{sharedItems[case_summary, ai_guidance, documents, contact_details], grantedAt, revokedAt}` (R), declineReason, acceptedAt, lastMessageAt.
Indexes: `participant_recent`, `lawyer_inbox`, `one_open_request_per_lawyer` (citizenId + lawyerId, unique while pending/accepted).

## messages
conversationId (R), senderId (R), body (0–4000, R), attachments `[{documentId, fileName}]` (max 5), readAt, createdAt. Index `conversation_time`.

## ai_sessions
userId (R), mode (agent/chat, R), title (1–120, R), legalArea, topic, caseId, status (active/archived), messageCount, lastMessageAt, uiState (small view state, ≤4 KB). Index `owner_recent`.

## ai_messages
sessionId (R), userId (R), role (user/assistant, R), content (≤20000, R), citations `[{act, section, quote}]`, attachments (document ids), display (how the page redraws the message), agentRun `{generator, mode, steps[{name, tool, status ok|skipped|failed, durationMs, summary}]}`, feedback `{helpful, at}`. Index `session_time`.

## legal_analyses
userId (R), documentId (R), sessionId, caseId, status (pending/completed/failed, R), extractionMethod (text_layer/ocr/none), applicableSections `[{act, section, heading, reason, matchScore 0–100}]`, summary, generator, failureReason, completedAt. Indexes `owner_recent`, `document`.

## payments
| Field | Type | R/O | Rules |
|---|---|---|---|
| reference | string | R | `PAY-YYYYMMDD-XXXXXXXX`, unique |
| payerId | ObjectId → users | R | |
| payeeLawyerId | ObjectId → lawyers | O | |
| purpose | string | R | consultation, appointment, subscription |
| serviceRef | object | O | `{type: conversation|appointment|subscription, id}` |
| amountMinor | int/long | R | paisa, ≥1; set by the server from the lawyer's fee |
| currency | string | R | PKR |
| provider | string | R | jazzcash, easypaisa, payfast, bank_transfer, offline |
| providerTxnId | string | O | unique per provider |
| status | string | R | initiated, pending, succeeded, failed, cancelled, refunded, partially_refunded |
| statusHistory | array | R | `{status, at, source: system|provider_webhook|admin|user, note}` |
| refunds | array | O | `{amountMinor, reason, status, providerRefundId, createdAt}` |
| failureReason, paidAt | | O | |

Forbidden fields: `cardNumber`, `cvv`, `cvc`, `pan`, `expiry`, `pin`, `otp`.
Indexes: `uniq_reference`, `uniq_provider_txn` (partial), `payer_recent`, `payee_status_recent`.

## subscriptions
userId (R), planCode (free, lawyer_basic, lawyer_pro), status (trialing, active, past_due, cancelled, expired), provider, providerSubscriptionId, currentPeriodStart/End, cancelAt.
Indexes: `user_status`, `one_live_subscription` (unique while trialing/active/past_due).

## notifications
recipientId (R), category (case_updates, lawyer_responses, documents, requests, verification, system), title (≤160, R), body (≤1000), link (in-app path starting with `/`), readAt, createdAt. Index `inbox` (recipientId, readAt, createdAt desc).

## reviews
lawyerId, citizenId, conversationId (all R), rating (1–5 int, R), comment (≤1000), isHidden (R), hiddenBy, hiddenReason. Indexes `one_review_per_consultation` (unique), `lawyer_visible`.

## audit_logs (append-only)
actorId, actorRole, action (R), category (auth, user, lawyer, admin, case, document, conversation, appointment, payment, ai, system; R), targetType, targetId, details, ip, userAgent, createdAt (R).
Indexes: `recent`, `actor_recent`, `category_recent`, `target`. The API has no update or delete route for this collection.

## lawyer_verifications
lawyerId (R), status (submitted, approved, rejected, documents_requested, suspended), documents `[{kind: bar_licence|cnic_front|cnic_back|degree|photo|other, documentId}]`, decisions `[{decision: approved|rejected|documents_requested|suspended|reinstated, reason, adminId, adminRole, at}]` (append-only).
Indexes: `lawyer_recent`, `queue` (status, createdAt), `decided_by` (decisions.adminId).

## auth_tokens
userId (R), purpose (refresh, verify_account, reset_password; R), tokenHash (HMAC-SHA256 hex, unique, R), familyId (refresh rotation), attempts, expiresAt (R), usedAt, revokedAt, userAgent.
Indexes: `uniq_hash`, `user_purpose`, `ttl_expire` (MongoDB deletes the document when `expiresAt` passes).

## counters
`_id` (sequence name, e.g. `case`), seq (int/long).

## case_notes
A lawyer's private notes on an assigned case. Never shown to the citizen. Index: `case_lawyer_recent`.

## legal_sources
Register of laws: title, type (Act, Ordinance, Rules, Judgment), year, legalArea, officialUrl, status (awaiting_review, verified, retired). Citizens see verified ones only. Indexes: `uniq_title_year`, `library`.

## legal_sections
Text of a source split into sections, loaded from the official PDFs with `scripts/load_laws.py`. The assistant searches the sections of verified sources. `legal_sources.appliesIn` says where a law applies (pakistan, punjab_version, punjab, islamabad, sindh, kp, balochistan). Indexes: `uniq_section_chunk`, `text_search`.

## Index count
81 indexes in total (25 of them are the default `_id` index). Each index exists because a screen or a rule uses it; there are no speculative indexes. Check them with:

```
cd backend
.\.venv\Scripts\python -m scripts.init_db
```
