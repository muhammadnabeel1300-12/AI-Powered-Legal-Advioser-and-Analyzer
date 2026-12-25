# Project overview

AI Legal Advisor and Analyzer ("Insaaf") is a final year project of the Capital University of Science and Technology, Islamabad. It gives people in Pakistan legal **information** on property and family law. It does not give legal advice.

## Who uses it

| Portal | What it is for |
|---|---|
| Citizen | Ask the assistant, read the laws, analyse own documents, find a verified lawyer, chat, cases, appointments, complaints |
| Lawyer | Requests, private chats, cases with private notes, appointments, earnings record, reviews, complaints |
| Administrator | Approve lawyers, manage users, laws, complaints and announcements, see logs, documents overview (without names) and the state of the system |

The Super Admin also manages the other administrators. A Permissioned Admin sees only what the Super Admin allowed.

## What makes it careful with law

- The assistant quotes the exact text of a law with section, page and the link to the official file. When nothing fits it says so.
- Only a law that an administrator has read and marked **verified** is shown to citizens.
- Document analysis works with fixed rules and shows the words and page it found. No language model writes there.
- Simple-word explanations by a language model are optional and off until a key is set. Every sentence must cite a quoted section.

## Addresses

| | |
|---|---|
| Website | https://ai-powered-legal-advioser-and-analy.vercel.app |
| Administrator website | https://admin-ai-legal-advisor.vercel.app |

## Not built

Online payment (payments are only recorded), Microsoft login. Google login, email codes and simple-word answers are built but need a free key from the owner. See [FINAL_IMPLEMENTATION_REPORT.md](FINAL_IMPLEMENTATION_REPORT.md).
