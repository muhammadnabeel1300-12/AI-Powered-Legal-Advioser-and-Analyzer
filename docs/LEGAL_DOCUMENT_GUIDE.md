# Legal documents

## For users

1. My Documents, choose or drop a file: PDF, DOC, DOCX, TXT, JPG or PNG, at most 4 MB.
2. Open it and press **Analyse document**. A photo or scan is read inside your browser first (printed English text).
3. The page shows the type, a short summary, dates, people, amounts, important clauses, what seems to be missing, points to look at, and sections of verified laws on the same subject. Each point shows the words and the page it comes from.
4. Ask a question about the document. The answer is the matching passage. When there is none, the page says so.
5. A wrong type can be corrected. **Who opened it** shows every opening.

Known types: rent agreement, sale deed, agreement to sell, other property agreement, marriage, divorce, family dispute, inheritance, power of attorney, affidavit, legal notice, court order, FIR, other.

A file is private. A lawyer sees it only after you share it in an accepted chat, and only while your consent stands. Administrators see numbers and types in the overview, never names or content. Only a lawyer's licence papers can be opened, by an administrator who checks them.

## Limits

- The analysis uses fixed rules. It can miss a point or name a wrong one, and it does not judge whether a document is valid.
- Handwriting and Urdu script are not read.
- Old DOC files were tested only with a file made for the test.

## For developers

`file_check.py` checks, `doc_reader.py` reads text with pages, `doc_analysis.py` finds the points. Add a type in `KINDS` and `DOC_KINDS`, with a test in `test_documents_analysis.py`. Text and analysis are stored encrypted in `document_analyses`; law sections are looked up at each opening, so a law that is no longer verified disappears.
