# PROJECT CONTEXT: AI Legal Advisor and Analyzer (FYP)

> Read this file before working on the project.
> Everything here is current as of 11 December 2026. Where something says **Planned**, it is NOT built yet: never describe it as working.

---

## 1. Quick facts

| Item | Detail |
|---|---|
| Project | AI Legal Advisor and Analyzer (BS Computer Science Final Year Project) |
| University | Capital University of Science and Technology (CUST), Islamabad |
| Supervisor | Ms. Khadija Iftikhar |
| Jurisdiction | Pakistan only |
| Legal areas | Property law and family law only |
| Nature | Legal **information** platform, not legal advice, not a law firm |
| Portals | Citizen, Lawyer, Admin |
| Built so far | Requirements, design, all diagrams, database design, full report (116 pages), front-end prototype of all three portals with mock data |
| Not built (Planned) | Back-end API, real login, AI / RAG pipeline, OCR, knowledge-base ingestion |

---

## 2. Problem and idea

People in Pakistan with property problems (rent, eviction, inheritance, ownership, transfer) or family problems (khula, maintenance, custody, dower) usually do not know which law applies. The law is scattered and written in technical language. General chatbots can invent sections and give no source. Finding a trustworthy lawyer is also hard.

The platform lets a citizen:
1. Ask the AI assistant about the problem and get plain-language guidance that cites only verified Pakistani law.
2. Attach a document in the AI chat and see which sections apply to the case and why.
3. Get top verified lawyers recommended in the chat, or pick any lawyer from Find a Lawyer, and send a request describing the problem.
4. Talk to the lawyer in a private chat (opened only after the lawyer accepts) and share documents there privately.

Admins verify lawyers and maintain the verified legal knowledge base, so AI answers come only from checked sources.

### Objectives
1. Cited, plain-language guidance on property and family problems.
2. Ask only the missing facts (follow-up questions).
3. Check a document attached in the AI chat: list applicable sections, the reason for each and a match score.
4. A verified, versioned knowledge base of Pakistani law controlled by admins.
5. Connect citizens with verified lawyers, with consent and private chat.
6. Admin tools for verification, moderation, AI monitoring and audit.

### Out of scope
Criminal, corporate and tax law; other countries; filing cases; online fee payment; predicting case outcomes; replacing a lawyer.

---

## 3. Core design rules (keep these in every change)

- **Citation first:** every AI statement cites a retrieved, verified section. If no verified source supports it, the system says so and suggests a lawyer.
- **Grounded generation:** the language model sees only retrieved sections and the case facts.
- **Consent:** a lawyer sees case items only after the citizen agrees. Consent can be withdrawn.
- **Private documents:** documents go to a lawyer only inside the private chat of an accepted request. There is **no** separate document-upload page and **no** "send documents to a lawyer from the panel" flow.
- **Chat locked until accepted:** before the lawyer accepts, messages and document sharing are locked.
- **Audit:** status changes and admin actions go to append-only history / audit tables.
- **Disclaimer:** every AI answer is labelled "legal information, not legal advice".

---

## 4. Actors

| Actor | What they do |
|---|---|
| Citizen | Register, ask the AI (Agent / Chat mode), attach a document in chat, track cases, find lawyers, send requests, chat and share documents after acceptance, review lawyers |
| Lawyer | Register with bar council and enrolment number, build profile, get verified, accept or decline requests, chat with clients, update cases, calendar, analytics |
| Admin | Verify lawyers, manage users, maintain the legal knowledge base, monitor AI usage, moderate content, reports, audit log |
| AI services (secondary, Planned) | Embeddings, vector search, language model, OCR |
| Email service (secondary, Planned) | Verification and reset links, notifications |

---

## 5. Main citizen flow (current, final)

1. **Ask AI Assistant** (`/user/advisor`)
   - **Agent mode:** finds resources (relevant verified sections, each with the reason it matters), gives cited guidance, and lists **top lawyers** for the detected area with a **Connect** button and a profile link.
   - **Chat mode:** explains any resource in simple words and answers follow-up questions, still citing sources.
   - **Attach a document** (PDF/JPG/PNG) in the chat: the system shows a table of **applicable sections, why each applies, the related text and a match %**.
2. **Find a Lawyer** (`/user/lawyers`): lists all verified lawyers with filters. A citizen who already knows the problem can send a request directly.
3. **Request** (from Connect or Find a Lawyer): step 1 describe the problem (at least 15 characters, pre-filled from the AI chat when available); step 2 consent to what will be shared. Only one open request per lawyer. No documents are attached to the request.
4. **Request states:** Pending → Accepted (chat opens) or Declined.
5. **Messages** (`/user/messages`): locked while Pending. After acceptance, private messages and private document sharing with that lawyer only.
6. **My Cases:** status steps (Submitted, Under Review, Lawyer Assigned, In Progress, Resolved, Closed) and timeline.

## 6. How the three portals are linked

1. Admin adds and verifies official Pakistani Acts → the knowledge base (only source for AI answers).
2. Lawyer registers with bar council licence → Admin approves or rejects with a reason.
3. An approved lawyer appears in Find a Lawyer and in AI recommendations.
4. Citizen asks the AI (Agent mode) → the platform retrieves verified sections and ranks verified lawyers.
5. Citizen presses Connect / Request, describes the problem and gives consent → request is Pending.
6. Lawyer sees the request in Clients & Requests → Accept or Decline.
7. On Accept, the private chat opens for both sides.
8. Citizen shares documents privately in that chat; the lawyer replies and posts case updates.
9. The citizen is notified of every update.
10. Admin monitors AI usage and the audit log.

In the prototype this link is real across portals in the same browser: `src/components/consults.jsx` stores requests in `localStorage` (key `ala-consults`). A request sent to **Adv. Sana Imtiaz** appears in the Lawyer portal (log in as Sana) under **Clients & Requests → "From the citizen portal"**, where she can Accept / Decline / reply. Other lawyers auto-accept after about 8 seconds in the demo.

---

## 7. Functional requirements (42, report Chapter 2)

Priority: H = High, M = Medium, L = Low.

**Account and access**
- FR-01 Register account (citizen or lawyer) – H
- FR-02 Verify email – H
- FR-03 Log in by role – H
- FR-04 Reset password – M
- FR-05 Role-based access – H

**Citizen and lawyers**
- FR-06 Citizen dashboard – M
- FR-07 Find a Lawyer: list all verified lawyers with filters; contact directly without the AI – H
- FR-08 View lawyer profile – H
- FR-09 Request consultation: from Find a Lawyer, a profile or an AI recommendation; problem description required; one open request per lawyer; no documents attached – H
- FR-10 Consent-based sharing (withdrawable) – H
- FR-11 Private chat and document sharing, opened only after acceptance – H
- FR-12 Review lawyer after a completed consultation – L

**AI assistant**
- FR-13 Classify legal problem (area and topic, correctable) – H
- FR-14 Ask follow-up questions (only missing facts) – H
- FR-15 Agent mode: find resources (sections + reasons) with cited guidance – H
- FR-16 Chat mode: explain resources in plain words – H
- FR-17 Verify citations (regenerate or withhold) – H
- FR-18 Recommend top lawyers in chat with Connect – H
- FR-19 Decline unsupported questions and show disclaimer – H

**Documents in the AI chat**
- FR-20 Attach document in AI chat (PDF/JPG/PNG; no separate upload page) – H
- FR-21 Extract text (PDF text layer or OCR) – H
- FR-22 Identify applicable sections – H
- FR-23 Explain why each section applies, with match score – H
- FR-24 Share document with a lawyer only inside the private chat of an accepted consultation – H

**Cases**
- FR-25 Create case – H
- FR-26 Track case progress – H
- FR-27 Evidence checklist – M
- FR-28 Record status history – M

**Lawyer**
- FR-29 Lawyer dashboard – M
- FR-30 Manage professional profile – H
- FR-31 Submit verification – H
- FR-32 Handle consultation requests (accept opens chat) – H
- FR-33 Update shared case – H
- FR-34 Calendar – L

**Admin**
- FR-35 Admin dashboard – M
- FR-36 Verify lawyers – H
- FR-37 Manage users – H
- FR-38 Manage legal knowledge base – H
- FR-39 Moderate content – M
- FR-40 Monitor AI usage – M
- FR-41 Audit log – H
- FR-42 Reports – L

### Non-functional requirements (NFR-01 to NFR-12)
1. Performance: pages within 2 s; AI answer about 15 s with progress shown. Target only, not measured.
2. Security: hashed passwords, HTTPS, JWT, role checks.
3. Data privacy: consent and deletion.
4. AI accuracy: every statement cited.
5. Reliability: no data loss.
6. Availability.
7. Scalability: separate API, database, vector store and file storage.
8. Usability: plain language, consistent navigation, themes, reduced motion.
9. Maintainability: versioned Acts.
10. Compatibility: Chrome, Edge and Firefox. The prototype was tested in Chrome only.
11. Auditability.
12. Legal scope: Pakistan property and family law only.

---

## 8. Use cases (12)

| ID | Title | Actor |
|---|---|---|
| UC-01 | Register and Authenticate | Citizen, Lawyer, Admin |
| UC-02 | Create Case and Clarify Facts | Citizen |
| UC-03 | Obtain AI Legal Guidance (Agent and Chat Modes) | Citizen |
| UC-04 | Check Document in AI Chat | Citizen |
| UC-05 | Find a Lawyer and View Profile | Citizen |
| UC-06 | Request Consultation, Chat and Share Documents | Citizen (Lawyer notified) |
| UC-07 | Track Case Progress | Citizen |
| UC-08 | Manage Public Profile and Verification Request | Lawyer |
| UC-09 | Handle Consultation Requests and Update Case | Lawyer |
| UC-10 | Verify Lawyer Accounts | Admin |
| UC-11 | Manage Legal Knowledge Base | Admin |
| UC-12 | Manage Users and Monitor Activity | Admin |

The full specifications (pre/postconditions, main and alternative flows) are in the report, Chapter 2.

---

## 9. Domain model (21 concepts, 32 associations)

**Concepts and attributes**

| Group | Concept | Attributes |
|---|---|---|
| Users | Account (abstract) | fullName, email, phone, accountStatus, registeredOn |
| Users | Citizen | cnic, city, preferredLanguage |
| Users | Lawyer | barCouncil, enrolmentNo, practiceAreas, experienceYears, languages, feeRange |
| Users | Admin | adminLevel |
| Users | Notification | title, message, createdOn, isRead |
| Users | AuditEntry | action, details, performedOn |
| Case and AI | Case | title, legalArea, topic, facts, status, openedOn |
| Case and AI | Clarification | question, answer |
| Case and AI | LegalGuidance | mode (agent / chat), answerText, generatedOn, isVerified |
| Case and AI | Citation | quotedText |
| Case and AI | ChecklistItem | requiredDocument, isAvailable |
| Case and AI | CaseUpdate | note, newStatus, postedOn |
| Documents in chat | LegalDocument | fileName, fileType, extractedText, extractionMethod, uploadedOn |
| Documents in chat | ApplicableSection | reason, relatedText, matchScore |
| Lawyer consultation | Consultation | mode, preferredTime, status, requestedOn |
| Lawyer consultation | ConsentRecord | sharedItems, grantedOn, revokedOn |
| Lawyer consultation | Message | text, sentBy, sentOn |
| Lawyer consultation | Review | rating, comment, isHidden |
| Verification and knowledge | VerificationRequest | credentials, submittedOn, decision, reason, decidedOn |
| Verification and knowledge | LegalAct | title, year, jurisdiction, version, sourceStatus |
| Verification and knowledge | LegalProvision | sectionNo, heading, text |

**Important relationships**
- Citizen, Lawyer and Admin are kinds of Account.
- Citizen opens Case.
- Case receives LegalGuidance, which is supported by Citation, which quotes LegalProvision.
- LegalGuidance **recommends** Lawyer.
- Case contains LegalDocument.
- LegalDocument has ApplicableSection, which refers to LegalProvision.
- Citizen requests Consultation; Lawyer handles it; Consultation is governed by ConsentRecord and has Message.
- Message **shares** LegalDocument (documents are shared privately in chat).
- Admin decides VerificationRequest and maintains LegalAct, which is divided into LegalProvision.

Old concepts **Clause** and **IssueFlag** were removed and replaced by **ApplicableSection**.

---

## 10. Database design (Planned implementation, design complete)

- PostgreSQL 16: 45 tables, 72 foreign keys, 6 modules.
  1. Authentication and Access Control
  2. Lawyer Management
  3. Case and Document Management
  4. AI Legal Analysis
  5. Pakistani Legal Knowledge Base
  6. Communication and Monitoring
- Design rules: BIGINT identity PKs, junction tables, CHECK constraints, soft deletes, append-only history and audit tables, RBAC and row-level security.
- Vector search: Qdrant.
- The full data dictionary is in the report and in the project doc `PROJECT_CONTEXT_FOR_AI.md` (older file; its DB section is still valid).
- **Known gap:** the ERD and data dictionary still use `extracted_clauses` and do not yet show documents shared in chat or lawyer recommendations. They need updating to match the new domain model (`ApplicableSection`, Message shares Document, Guidance recommends Lawyer).

---

## 11. Architecture and AI pipeline (Planned)

Layers:
- React SPA with three portals.
- REST API: FastAPI, JWT and RBAC (Planned).
- PostgreSQL for data.
- Object storage for files.
- Qdrant for law-section vectors.
- AI services: Sentence Transformers embeddings, an open-source language model, PyMuPDF and OCR.

### RAG with verification (Planned)
1. Classify area and topic.
2. Ask missing facts.
3. Embed the query and retrieve top-k verified sections from Qdrant, filtered by area.
4. Generate an answer using only the retrieved sections.
5. Check every citation; regenerate or withhold on failure.
6. Fallback: decline and suggest a lawyer.
7. Store the guidance and its citations.

### Document check (Planned)
1. File attached in chat.
2. Text extracted (OCR if needed).
3. Matched with the knowledge base.
4. Applicable sections with reason and match score.

---

## 12. Front-end prototype (built)

**Folder:** this repository (the first prototype was built in a separate local folder).

**Stack:** React 19, Vite 8, React Router 7, framer-motion, recharts, lucide-react, Poppins font.

**Run:**
```
npm install
npm run dev            # opens http://localhost:5173
```
Or double-click `start-windows.bat`.

**Demo logins** (choose the role on the login page):

| Role | Email | Password |
|---|---|---|
| Citizen | ali@example.com | Citizen@123 |
| Lawyer | sana@example.com | Lawyer@123 |
| Admin | admin@example.com | Admin@123 |

Register has a Citizen/Lawyer toggle. For lawyers, bar council and enrolment number are required.

**File structure**
```
src/
  App.jsx                 routes for /login, /register, /user/*, /lawyer/*, /admin/*
  main.jsx
  components/
    Shell.jsx             sidebar, top bar, breadcrumbs, help dialog, page titles (portal prop)
    CommandPalette.jsx    Ctrl+K search (portal prop)
    consults.jsx          ConsultProvider: requests, accept/decline, messages, shared docs (localStorage 'ala-consults')
    ui.jsx                shared UI (buttons, cards, dialogs, toasts, PageHeader ...)
    HeroArt.jsx, UserAvatar.jsx
  data/
    nav.js                PORTALS, NAV for all 3 portals, breadcrumbs
    mock.js               all mock data (lawyers, cases, users, acts ...)
  pages/
    auth/Auth.jsx         Login (role picker), Register, Forgot password
    user/                 Dashboard, Advisor (AI chat), Lawyers (Find a Lawyer + ConsultFlow + ReqBtn),
                          Cases, Other (Messages, Settings), Extra (Notifications, Laws, NotFound)
    lawyer/               Dashboard, ClientsRequests (live requests from citizen portal), Cases, Profile,
                          Analytics, Other (Documents, Calendar, Settings)
    admin/                Dashboard, Analytics, Users, Lawyers (verification), Cases,
                          Other (Moderation, AI Monitoring, Knowledge Base, Reports, Audit Log, Settings)
  styles/index.css        whole design system
qa/                       Playwright (Python) tests + axe-core
```

**Navigation**

| Portal | Pages |
|---|---|
| Citizen | Dashboard, Ask AI Assistant, My Cases, Find a Lawyer, Messages, Notifications, Profile. `/user/documents` and `/user/analyzer` redirect to the AI Assistant. |
| Lawyer | Dashboard, Analytics, Cases, Clients & Requests, Documents, Calendar, Profile, Settings |
| Admin | Dashboard, Analytics, Users, Lawyers (verification), Cases, Moderation, AI Monitoring, Knowledge Base, Reports, Audit Log, Settings |

**Colour scheme** (taken from the reference picture; all three portals use the same look)

| Use | Colour |
|---|---|
| Primary | #366C2C |
| Primary dark | #24501D |
| Active menu pill | gradient #6A9563 → #527D4C |
| Sidebar / frame | #ECF1EA |
| Justice card | #CCDFC9 |
| Hero band | gradient #D5E6CF → #E8F0E4 |
| Tiles | #E3EFDF |

Font: Poppins. Soft rounded cards.

**HCI / accessibility**
- Followed Nielsen's heuristics and Shneiderman's rules.
- WCAG 2.1 AA checked with axe-core: clean on all pages.
- Every page has a unique title and one h1.
- Keyboard navigation and command palette.
- Responsive at 390 px and 768 px.

**Test results** (Playwright)

| Test file | Result |
|---|---|
| qa_citizen.py | 112 / 112 passed |
| qa_portals.py (login per role, registration, nav, lawyer/admin actions, cross-portal link, axe, keyboard, responsive) | 78 / 78 passed |

---

## 13. Deliverables produced so far

**Report**
- FYP_Report_AI_Legal_Advisor_and_Analyzer.pdf / .docx: 116 pages, updated for the new AI chat flow.

**Diagrams** (all draw.io, original)
- Use case diagrams: system, citizen, lawyer, admin.
- Domain model: normal and presentation colour versions, plus a discussion guide.
- System sequence diagrams SSD 01–09.
- Sequence diagrams SEQ 01–06.
- Class diagram, architecture, ERD.
- Workflows: overall, document, RAG.
- Portal flows: Citizen, Lawyer, Admin, plus the Portal Integration Flow (4 swimlanes, 10 steps).
- Files: DrawIO_Diagrams_All.zip, Portal_Flows_drawio.zip.

**Front end**
- AI_Legal_Platform_All_Portals.zip: the main app.
- Citizen_Portal.zip: older citizen-only app.
- Screenshot zips.

**Videos** (in `C:\Users\muham\OneDrive\Desktop\videos`)

| File | Content |
|---|---|
| Video_1_Use_Case_Diagrams.mp4 | Use case diagrams, English narration |
| Video_2_Domain_Model.mp4 | Domain model, English narration |
| Video_3_System_Sequence_Diagrams.mp4 | SSD 01–09, English narration |
| Video_4_System_Design_Diagrams.mp4 | Architecture, class, SEQ, ERD; English narration |
| Video_5_System_Flow.mp4 | Overall flow, portal flows, integration, RAG, document; English narration |
| Complete_Platform_Flow_Video.mp4 | Screen walkthrough of all three portals linked; no voice |

**Still to do**
- Update the ERD for chat document sharing and lawyer recommendations.
- QA report PDF for the 190 tests.
- Back end and AI (Planned).

---

## 14. Pakistan legal context (orientation only, verify before use)

These are examples of the kinds of laws the knowledge base is meant to hold. They are NOT a source for answers; verify every one from pakistancode.gov.pk or the provincial law departments.

- **Property:** Transfer of Property Act 1882; Registration Act 1908; Specific Relief Act 1877; Limitation Act 1908; Stamp Act 1899; Punjab Rented Premises Act 2009; Sindh Rented Premises Ordinance 1979; KP Rented Buildings Act 2001; ICT Rent Restriction Ordinance 2001; Punjab Land Revenue Act 1967.
- **Family:** Muslim Family Laws Ordinance 1961; Family Courts Act 1964; Dissolution of Muslim Marriages Act 1939; Guardians and Wards Act 1890; Muslim Personal Law (Shariat) Application Act 1962; Dowry and Bridal Gifts (Restriction) Act 1976.
- **Federal vs provincial:** many rent and land laws are provincial, so store the jurisdiction with each provision.
- **Forums citizens deal with:** Civil Courts, Family Courts, Rent Controllers, revenue courts, High Courts, Supreme Court.

---

## 15. Working rules for this project

- Replies may be in Roman Urdu/Hindi mixed with English; keep them short and clear.
- Documents use black-and-white plain tables and Times New Roman.
- Pakistan only, everywhere.
- Diagrams must be original draw.io diagrams.
- Writing must sound like a real student wrote it, not AI.
- Never invent results. The back end and AI are not built, so do not claim accuracy figures, benchmarks or user studies; label them Planned or Proposed.
- Do not give legal advice in the product or in examples.
- Teacher feedback history: relationships in the ERD/domain model must be clear, with verb labels and multiplicities.
- When something changes (for example a flow), update it everywhere: front end, FRs, use cases, domain model, diagrams and report.

## 16. Glossary

| Term | Meaning |
|---|---|
| Agent mode | AI finds resources (sections) and recommends lawyers |
| Chat mode | AI explains resources in plain words |
| Applicable section | A law section that applies to an attached document, with a reason and match score |
| Consent | The citizen's permission for a lawyer to see shared items |
| RAG | Retrieval-augmented generation (answer only from retrieved text) |
| OCR | Reading text from scanned pages or images |
| Khula | Wife's right to seek dissolution of marriage through court |
| Haq mehr | Dower |
| Nafaqa | Maintenance |
| Audit log | Permanent record of who did what and when |
