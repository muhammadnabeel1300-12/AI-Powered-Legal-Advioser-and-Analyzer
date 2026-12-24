# Database Architecture

AI Legal Advisor and Analyzer (FYP, CUST Islamabad). This file explains how the MongoDB database is organised and why. Field-level detail is in `DATABASE_SCHEMA.md`.

## 1. The big picture

```
React SPA (Vite, port 5173)
   │  /api/*  (same origin through the Vite proxy; httpOnly refresh cookie)
   ▼
FastAPI backend  (backend/, port 8000)
   │  routers → services → PyMongo
   ▼
MongoDB 9.0 (Windows service, 127.0.0.1:27017)
   ├── pakistan_legal_advisor        ← application records (this document)
   └── Qdrant engine inside the API   ← law-section embeddings, kept out of MongoDB
Uploaded files → backend/uploads/  (only metadata and a random storage key are in MongoDB)
```

- **Database name:** `pakistan_legal_advisor`. Tests use `pakistan_legal_advisor_test`, which the tests create and drop.
- **Backend:** Python FastAPI + PyMongo. The project had no backend in this folder; the team's other backend (`D:\project\insaaf-platform\api`) is FastAPI too, so the same stack, security style (bcrypt, JWT) and layout were kept.
- **Front end:** unchanged design. `src/lib/api.js` talks to the API. If the API is not running, the app says that the service is not available. There is no demo copy.

## 2. Collections (25)

| Group | Collection | Purpose |
|---|---|---|
| Identity & access | `users` | One login identity per person (citizen, lawyer or admin). Email and phone are unique across all portals, so the login page finds the portal from the email. |
| | `lawyers` | Professional profile of a lawyer (1:1 with a `users` document). |
| | `administrators` | Admin profile (1:1 with a `users` document): Super Admin or Permissioned Admin, and the permissions granted. |
| | `roles` | Reference data: citizen, lawyer, admin, super_admin and their permission codes. |
| | `permissions` | Reference data: every permission code (`users.view`, `lawyers.verify` ...). |
| | `auth_tokens` | Hashed refresh tokens, verification codes and reset codes. Expire automatically (TTL index). |
| Legal work | `cases` | A citizen's case with status history and evidence checklist. |
| | `case_documents` | Metadata of uploaded files (never the file content). |
| | `appointments` | Meetings between a citizen and a lawyer. |
| Communication | `conversations` | Consultation request + private chat between a citizen and a lawyer (pending → accepted / declined / cancelled → closed), including consent. |
| | `messages` | Chat messages; attachments are references to `case_documents`. |
| | `notifications` | In-app notifications for every portal. |
| | `reviews` | One review per consultation; drives the lawyer's rating. |
| AI | `ai_sessions` | AI Assistant conversations (Chat mode / Agent mode) per citizen. |
| | `ai_messages` | Turns of an AI conversation, with citations and agent steps (tool log). |
| | `legal_analyses` | Result of checking a document in the AI chat: applicable sections, reason, match %. |
| Money | `payments` | Payment records, ready for JazzCash / Easypaisa / PayFast / bank transfer. |
| | `subscriptions` | Plans for future paid tiers (e.g. lawyer plans). |
| Oversight | `audit_logs` | Append-only record of who did what and when. |
| | `lawyer_verifications` | Verification requests and every admin decision on them. |
| System | `counters` | Atomic sequences for human case numbers (`PK-2042`, ...). |

The requested list had 18 collections. Three were added because the design needs them: `ai_messages` (AI turns grow without limit, so they cannot be embedded in `ai_sessions`), `auth_tokens` (refresh-token rotation and one-time codes) and `counters` (unique, readable case numbers without race conditions).

## 3. Relationships

```
users 1──1 lawyers 1──* lawyer_verifications (decisions embedded, append-only)
users 1──1 administrators *──1 roles (by roleCode)      permissions = reference list
users(citizen) 1──* cases *──0..1 lawyers
users(citizen) 1──* conversations *──1 lawyers ; conversations 1──* messages
messages *──* case_documents (attachments by id; documents get sharedWith entries)
cases 0..1──1 conversations (set when a lawyer accepts a request linked to the case)
users(citizen) 1──* appointments *──1 lawyers ; appointments → conversation (must be accepted)
users(citizen) 1──* ai_sessions 1──* ai_messages ; ai_messages *──* case_documents (attachments)
case_documents 1──* legal_analyses *──0..1 ai_sessions
users 1──* payments *──0..1 lawyers ; payments.serviceRef → conversation | appointment | subscription
users 1──* notifications ; users 1──* audit_logs (actor) ; users 1──* auth_tokens
lawyers 1──* reviews *──1 users(citizen) ; reviews 1──1 conversations
```

## 4. Embed or reference?

| Data | Choice | Reason |
|---|---|---|
| Case status history, evidence checklist | Embedded in `cases` | Small, always read with the case, bounded (validator caps them). |
| Consent (shared items, granted, revoked) | Embedded in `conversations` | One consent per request; checked on every document access. |
| Verification decisions | Embedded in `lawyer_verifications` | A handful per request; read together for the timeline. |
| Payment status history, refunds | Embedded in `payments` | Few entries; needed for reconciliation of one payment. |
| Agent steps (tool execution log) | Embedded in the assistant `ai_messages` document | Bounded (max 20 steps), belongs to one answer. |
| Chat messages, AI turns | Separate collections | Unbounded growth, paged reads. |
| Names of people | Not copied | Looked up with `$lookup` when listing, so a name change shows everywhere. |
| File content | Not in MongoDB | Stored on disk under a random key; MongoDB keeps name, type, size, SHA-256. |

## 5. Privacy rules built into the design

- A citizen sees only their own cases, documents, AI sessions, payments and notifications (every query is filtered by the signed-in user's id).
- A lawyer sees a document only if it was shared in an accepted chat **and** the citizen has not revoked consent. Revoking consent removes access immediately.
- Admins see case metadata only with `cases.view`; verification documents only with `lawyers.verify`.
- No CNIC is stored (the users validator rejects a `cnic` field). No card number, CVV or PIN can be stored (the payments validator rejects them).
- Extracted document text is not copied into the database; analyses store the sections, reasons and scores only.

## 6. AI and RAG separation

The assistant searches the sections of verified laws (`legal_sections`) and quotes them; no language model writes the answer yet. The server stamps a stored answer `law-search` only when every cited section exists in a verified law, otherwise `client-prototype`.

- Search by meaning: `services/meaning.py` turns a question into numbers with all-MiniLM-L6-v2 (Apache-2.0, `app/model/`, computed with numpy to stay inside the size limit of free hosting) and looks for the nearest section pieces with the Qdrant engine, which runs inside the API and is filled from the verified laws. The vectors of the law texts are made beforehand (`scripts/embed_laws.py`) and are **not** stored in the application collections. Set `QDRANT_URL` and `QDRANT_API_KEY` to use a Qdrant server.
- Its result is joined with the word search by rank; if Qdrant fails, the word search answers alone.
- The API writes its answers into `ai_messages` (with citations and `agentRun.steps`) and its document results into `legal_analyses`. No collection change is needed.
- The existing keyword-retrieval code in `D:\project\insaaf-platform\api\app\ai` uses SQL tables for Acts; it was not changed.

## 7. Integrity without transactions

The local MongoDB runs as a standalone server (no replica set), so multi-document transactions are not available. The design copes with that:
- unique and partial unique indexes enforce the important rules (one open request per lawyer, no double booking, one review per consultation, one live subscription, unique provider transaction id);
- state changes use conditional updates (`update_one({"_id": ..., "status": "pending"}, ...)`), so two people cannot accept the same request twice;
- lawyer registration removes the half-created user if the profile insert fails.

To use transactions later, run MongoDB as a single-node replica set; no schema change is needed.
