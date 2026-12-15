# AI Legal Intelligence & Assistance Platform for Pakistan: all three portals (front end)

One React app with the **Citizen**, **Lawyer** and **Admin** portals, all in the same colour scheme and layout.
It uses sample data: the back end, AI model, OCR and real sign-in are planned and not built yet.

## Run on your computer (localhost)

You need **Node.js 20 or newer** (https://nodejs.org).

- **Windows:** double-click `start-windows.bat`.
- **Any system:** `npm install` then `npm run dev`

The browser opens **http://localhost:5173**. On the sign-in page choose the portal and press **Fill in**:

| Portal | Email | Password |
|---|---|---|
| Citizen | ali@example.com | Citizen@123 |
| Lawyer | sana@example.com | Lawyer@123 |
| Admin | admin@example.com | Admin@123 |

## How the portals are linked (try it)
1. Citizen portal → Find a Lawyer → **Adv. Sana Imtiaz** → Request (or Connect from the AI chat).
2. Sign out, sign in as the Lawyer → Consultation Requests → the request is at the top under "From the citizen portal" → **Accept**.
3. Sign in as the Citizen → Messages → the private chat is open; share a document.
4. Lawyer → Consultation Requests shows the shared document and lets the lawyer reply.

In this prototype the link is kept in the browser (localStorage) to stand in for the back end.

## QA tests
- `qa/qa_citizen.py`: 112 tests for the citizen portal (functional, HCI, WCAG 2.1 AA, keyboard, responsive).
- `qa/qa_portals.py`: 78 tests for the lawyer and admin portals and the link between portals.
Run with Python Playwright: `python qa/qa_citizen.py http://localhost:5173`
