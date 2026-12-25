# System architecture

```
Browser (React)  --/api-->  FastAPI server  -->  MongoDB (records, encrypted files)
   |                            |
   |- reads scans (OCR)         |- word search (BM25)        \  joined result,
   |  inside the browser        |- search by meaning (Qdrant) /  quoted sections
```

| Part | Technology | Folder |
|---|---|---|
| Website | React 19, Vite 8, React Router 7. Every page is loaded only when opened | `src/` |
| Administrator website | The same pages, copied by `tools/sync_admin_panel.py`. It uses the same server | `admin-panel/` (own repository) |
| Server | Python 3.12, FastAPI, PyMongo | `backend/app/` |
| Law search | `services/law_search.py`, `services/meaning.py`. The model all-MiniLM-L6-v2 runs in the server, so a question is not sent to another company | `backend/app/model/` |
| Documents | `file_check.py` (is it safe), `doc_reader.py` (text), `doc_analysis.py` (rules), `vault.py` (encryption), `storage.py` | `backend/app/services/` |
| Hosting | Vercel (website and server on one address), MongoDB Atlas free plan | `vercel.json`, `api/index.py` |

## Path of one question

1. The browser sends the question and the province to `POST /api/ai/ask`.
2. The server finds the subject and maps everyday and Roman Urdu words to legal ones.
3. Two searches run over the verified sections of that province and of Pakistan, and their results are joined.
4. The answer holds the exact quotes with section, page, date of the text and official link, or it says that nothing fits.

General laws (Constitution, PPC, CrPC, CPC, Qanun-e-Shahadat, Contract Act) have their own index. They are used when a question names them or is about their subject, so they never change an answer on property or family law.

## Measured speed

On the project computer (one server process, local database), 20 people at once, 15 seconds, 704 requests, no failed request:

| Request | Middle | 95 % under |
|---|---|---|
| My cases | 112 ms | 176 ms |
| Laws | 118 ms | 176 ms |
| Ask the assistant | 653 ms | 843 ms |

One question alone takes about 50 ms. The first question after a start takes about 2.7 s, because the search engine is loaded then. These numbers say nothing about more than 20 people or about the free online plans. Nobody has measured those.

## Limits of the free plans

- Vercel accepts requests up to 4.5 MB, so files may have 4 MB. The server sleeps when nobody uses it.
- Atlas M0 has 512 MB for everything, files included, and no automatic backups. See [BACKUP_RESTORE_GUIDE.md](BACKUP_RESTORE_GUIDE.md).
