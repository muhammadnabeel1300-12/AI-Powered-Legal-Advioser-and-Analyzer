"""Reading PDF, Word and text files, the main points, questions about a document, and who may see the result."""
import io
import struct
import zipfile
from xml.sax.saxutils import escape

import pytest
from conftest import PW, login

from app.services import doc_analysis as D
from app.services import doc_reader as R
from app.services import file_check as F

RENT = """RENT AGREEMENT
This Rent Agreement is made at Lahore on this 5th day of March 2026 between Mr. Ahmed Raza S/o Muhammad Raza, CNIC No. 35202-1234567-1 (hereinafter called the Landlord) and Mst. Sara Khan D/o Imran Khan, CNIC No. 35202-7654321-2 (hereinafter called the Tenant).
1. That the Landlord has let out House No. 45, Block C, Johar Town, Lahore to the Tenant at a monthly rent of Rs. 45,000/- payable in advance.
2. That the tenancy shall be for a period of eleven (11) months commencing from 01-04-2026.
3. That the Tenant has paid Rs. 90,000/- in cash as security deposit, which is non-refundable if the Tenant leaves early.
4. The Tenant shall pay all electricity and gas bills.
5. Any dispute shall be decided under section 19 of the Punjab Rented Premises Act 2009.
WITNESSES: 1. ________ 2. ________"""
SAMPLES = {
    "sale_deed": "SALE DEED. This Deed of Absolute Sale is made between the Vendor and the Vendee for a sale consideration of Rs. 50 lacs for Plot No. 5.",
    "sale_agreement": "AGREEMENT TO SELL. The seller agrees to sell and the purchaser has paid earnest money. The balance payment is due on 1 May 2026.",
    "marriage": "FORM OF NIKAH NAMA. Name of the bridegroom. Name of the bride. Amount of dower. Nikah Registrar.",
    "divorce": "DIVORCE DEED (TALAQ NAMA). I pronounce talaq upon my wife. The iddat period starts today.",
    "family_dispute": "IN THE FAMILY COURT. Suit for maintenance and custody of the minor. Maintenance allowance is claimed.",
    "inheritance": "SUCCESSION CERTIFICATE. The legal heirs of the deceased are listed below.",
    "power_of_attorney": "GENERAL POWER OF ATTORNEY. I, the executant, appoint my brother as my attorney with full powers.",
    "affidavit": "AFFIDAVIT. I solemnly affirm on oath that the above is true. DEPONENT",
    "legal_notice": "LEGAL NOTICE. Under instructions from my client you are called upon to pay within 15 days.",
    "court_order": "ORDER SHEET. In the Court of Civil Judge Lahore. The plaintiff and defendant are present. It is hereby ordered that the suit is decreed. Announced in open court.",
    "fir": "FIRST INFORMATION REPORT. FIR No. 12/26, Police Station Gulberg. Complainant: A. Under section 154 Cr.P.C.",
    "property_agreement": "GIFT DEED (HIBA NAMA). The donor gifts the house to the donee.",
}


def docx(text):
    ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    body = "".join(f"<w:p><w:r><w:t>{escape(x)}</w:t></w:r></w:p>" if x != "\f" else '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' for x in text.split("\n"))
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("word/document.xml", f"<w:document {ns}><w:body>{body}</w:body></w:document>")
    return b.getvalue()


def doc97(text):
    """A small Word 97 file made by hand: one piece of 8-bit text and one of 16-bit text."""
    text = text.replace("\n", "\r")
    a, b = text[:200], text[200:]
    fib = bytearray(1024)
    struct.pack_into("<HH", fib, 0, 0xA5EC, 193)
    struct.pack_into("<H", fib, 0x0A, 0x0200)
    struct.pack_into("<i", fib, 0x4C, len(text))
    pieces = struct.pack("<3I", 0, len(a), len(text)) + struct.pack("<HIH", 0, (1024 * 2) | 0x40000000, 0) + struct.pack("<HIH", 0, 1024 + len(a) + len(a) % 2, 0)
    clx = b"\x02" + struct.pack("<I", len(pieces)) + pieces
    struct.pack_into("<II", fib, 0x1A2, 0, len(clx))
    main = bytes(fib) + a.encode("cp1252") + b"\0" * (len(a) % 2) + b.encode("utf-16-le")
    streams = [("WordDocument", main.ljust(4608, b"\0")), ("1Table", clx.ljust(4096, b"\0"))]
    sect = lambda d: d + b"\0" * (-len(d) % 512)                                                  # noqa: E731
    fat, blobs, entries, at = [0xFFFFFFFD, 0xFFFFFFFE], b"", [], 2
    for name, data in streams:
        data = sect(data)
        n = len(data) // 512
        fat += [*range(at + 1, at + n), 0xFFFFFFFE]
        entries.append((name, 2, at, len(data)))
        blobs, at = blobs + data, at + n

    def entry(name, kind, start, size, child=0xFFFFFFFF, right=0xFFFFFFFF):
        n = (name + "\0").encode("utf-16-le")
        return n.ljust(64, b"\0") + struct.pack("<HBBIII", len(n), kind, 1, 0xFFFFFFFF, right, child) + b"\0" * 36 + struct.pack("<IQ", start, size)
    directory = entry("Root Entry", 5, 0xFFFFFFFE, 0, child=2) + entry(*entries[0]) + entry(*entries[1], right=1) + entry("", 0, 0, 0)
    head = F.MAGIC[F.DOC] + b"\0" * 16 + struct.pack("<HHHHH", 0x3E, 3, 0xFFFE, 9, 6) + b"\0" * 6 + struct.pack("<IIIIIIIII", 0, 1, 1, 0, 4096, 0xFFFFFFFE, 0, 0xFFFFFFFE, 0) + struct.pack("<109I", 0, *[0xFFFFFFFF] * 108)
    return head + struct.pack("<128I", *fat, *[0xFFFFFFFF] * (128 - len(fat))) + sect(directory) + blobs


def pdf(*texts):
    """A PDF with one page for each text."""
    objs, kids = {1: "<</Type/Catalog/Pages 2 0 R>>", 3: "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"}, []
    n = 4
    for tx in texts:
        lines = "".join(f"({x.replace(chr(92), '').replace('(', chr(92) + '(').replace(')', chr(92) + ')')}) Tj T* " for x in tx.split("\n"))
        stream = f"BT /F1 8 Tf 12 TL 20 800 Td {lines}ET"
        objs[n] = f"<</Type/Page/Parent 2 0 R/MediaBox[0 0 2000 842]/Resources<</Font<</F1 3 0 R>>>>/Contents {n + 1} 0 R>>"
        objs[n + 1] = f"<</Length {len(stream)}>>stream\n{stream}\nendstream"
        kids.append(f"{n} 0 R")
        n += 2
    objs[2] = f"<</Type/Pages/Count {len(kids)}/Kids[{' '.join(kids)}]>>"
    out, at = b"%PDF-1.4\n", {}
    for i in sorted(objs):
        at[i] = len(out)
        out += f"{i} 0 obj{objs[i]}endobj\n".encode("latin-1")
    x = len(out)
    out += f"xref\n0 {n}\n0000000000 65535 f \n".encode() + b"".join(f"{at[i]:010d} 00000 n \n".encode() for i in range(1, n))
    return out + f"trailer<</Size {n}/Root 1 0 R>>\nstartxref\n{x}\n%%EOF".encode()


# ------------------------------------------------------------ reading
@pytest.mark.parametrize("make,mime", [(pdf, F.PDF), (docx, F.DOCX), (doc97, F.DOC), (lambda x: x.encode(), F.TXT), (lambda x: x.encode("utf-16"), F.TXT)])
def test_every_format_gives_the_same_text(make, mime):
    data = make(RENT)
    assert F.check(data, "a" + F.EXT[mime]) == mime
    text = " ".join(p["text"] for p in R.pages(data, mime)).split()
    assert text == RENT.split()


def test_page_numbers():
    first, second = RENT, "Page two of the agreement. " + "The parties agree to the terms and conditions written above. " * 4 + "Rs. 77,000 is due."
    for data, mime in ((pdf(first, second), F.PDF), (docx(first + "\n\f\n" + second), F.DOCX), ((first + "\f" + second).encode(), F.TXT)):
        a = D.analyse(R.pages(data, mime))
        assert {x["amount"]: x["page"] for x in a["amounts"]}["Rs 77,000"] == 2, mime
    assert R.pages(docx(first), F.DOCX)[0]["page"] is None          # Word did not say where the pages are: no invented number


def test_files_without_text():
    assert R.pages(pdf("", "x"), F.PDF) == [] and R.pages(b"\x89PNG", F.PNG) == [] and R.pages(b"%PDF-broken", F.PDF) == [] and R.pages(b"PK\x03\x04", F.DOCX) == []


# ------------------------------------------------------------ main points
@pytest.mark.parametrize("kind", SAMPLES)
def test_document_type(kind):
    assert D.kind_of(SAMPLES[kind])[0] == kind


def test_unknown_type_is_not_guessed():
    a = D.analyse([{"page": 1, "text": "Recipe for biryani. Wash the rice and boil the water with salt."}])
    assert a["kind"] == "other" and "could not be matched" in a["summary"] and not a["missing"] and not a["people"]


def test_main_points_of_a_rent_agreement():
    a = D.analyse([{"page": 1, "text": RENT}])
    assert a["kind"] == "rent_agreement" and a["area"] == "property"
    assert [(p["name"], p["relation"], p["role"]) for p in a["people"]] == [("Mr. Ahmed Raza", "S/o Muhammad Raza", "landlord"), ("Mst. Sara Khan", "D/o Imran Khan", "tenant")]
    assert [d["date"] for d in a["dates"]] == ["2026-03-05", "2026-04-01"]
    assert [x["amount"] for x in a["amounts"]] == ["Rs 45,000", "Rs 90,000"]
    assert a["lawsNamed"][0]["text"] == "Section 19, Punjab Rented Premises Act 2009"
    assert "35202" not in str(a["idNumbers"]) and len(a["idNumbers"]) == 2
    assert a["missing"] == ["the notice needed to end the tenancy"]
    assert {"Money that is not returned", "Payment in cash"} <= {r["title"] for r in a["risks"]} and "Blank spaces" not in {r["title"] for r in a["risks"]}      # signature lines are not blanks


def test_every_quote_stands_in_the_document():
    flat = " ".join(RENT.split())
    a = D.analyse([{"page": 1, "text": RENT}])
    quotes = [x["quote"] for k in ("dates", "amounts", "clauses", "risks") for x in a[k]] + [x["quote"] for q in ("rent?", "who pays the bills", "when does it start") for x in D.answer([{"page": 1, "text": RENT}], q)]
    assert len(quotes) > 12
    for q in quotes:
        assert q.strip("… ") in flat, q


def test_impossible_dates_are_left_out():
    a = D.analyse([{"page": 1, "text": "This agreement is dated 31-02-2026 and 45/13/2026, but signed on 7 June 2026."}])
    assert [d["date"] for d in a["dates"]] == ["2026-06-07"]


def test_questions():
    ask = lambda q: D.answer([{"page": 3, "text": RENT}], q)                                     # noqa: E731
    assert "45,000" in ask("How much is the monthly rent?")[0]["quote"] and ask("rent")[0]["page"] == 3
    assert "eleven (11) months" in ask("How long is the tenancy?")[0]["quote"]
    assert "electricity" in ask("Who pays the gas bill?")[0]["quote"]
    assert ask("Can I keep a dog?") == [] and ask("??") == []


# ------------------------------------------------------------ API
@pytest.fixture(scope="module")
def two(api):
    for n in ("doc.owner", "doc.stranger"):
        api.post("/api/auth/register/citizen", json={"fullName": n.replace(".", " ").title(), "email": f"{n}@example.com", "password": PW, "acceptTerms": True})
    return login(api, "doc.owner@example.com"), login(api, "doc.stranger@example.com")


def send(api, h, data, name):
    r = api.post("/api/documents", headers=h, files={"file": (name, data)})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_api_flow_is_private_and_encrypted(api, db, two):
    me, other = two
    i = send(api, me, docx(RENT), "rent.docx")
    assert api.get(f"/api/documents/{i}/analysis", headers=me).json() == {"status": "none"}
    assert api.post(f"/api/documents/{i}/ask", headers=me, json={"question": "How much is the rent?"}).status_code == 409
    a = api.post(f"/api/documents/{i}/analyse", headers=me, json={}).json()
    assert a["status"] == "completed" and a["kind"] == a["category"] == "rent_agreement" and "laws" in a and "pages" in a
    raw = db.document_analyses.find_one()
    assert raw["encrypted"] and b"Ahmed" not in bytes(raw["payload"])
    assert api.get(f"/api/documents/{i}/analysis", headers=me).json()["summary"] == a["summary"]
    assert "45,000" in api.post(f"/api/documents/{i}/ask", headers=me, json={"question": "How much is the rent?"}).json()["passages"][0]["quote"]
    assert api.post(f"/api/documents/{i}/ask", headers=me, json={"question": "Can I keep a dog?"}).json() == {"status": "not_found", "passages": []}
    for m, path, body in (("get", "analysis", None), ("get", "history", None), ("post", "analyse", {}), ("post", "ask", {"question": "rent"})):
        assert api.request(m, f"/api/documents/{i}/{path}", headers=other, json=body).status_code == 404, path
        assert api.request(m, f"/api/documents/{i}/{path}", json=body).status_code == 401, path
    assert api.patch(f"/api/documents/{i}", headers=other, json={"category": "fir"}).status_code == 404


def test_the_owner_corrects_the_type(api, two):
    me = two[0]
    i = send(api, me, RENT.encode(), "rent.txt")
    assert api.patch(f"/api/documents/{i}", headers=me, json={"category": "nonsense"}).status_code == 422
    assert api.post(f"/api/documents/{i}/analyse", headers=me, json={"kind": "nonsense"}).status_code == 422
    assert api.patch(f"/api/documents/{i}", headers=me, json={"category": "sale_deed"}).json()["category"] == "sale_deed"
    assert api.post(f"/api/documents/{i}/analyse", headers=me, json={}).json()["kind"] == "sale_deed"      # kept on the next run


def test_scan_needs_the_text_from_the_browser(api, db, two):
    me = two[0]
    i = send(api, me, pdf(""), "scan.pdf")
    assert api.post(f"/api/documents/{i}/analyse", headers=me, json={}).json() == {"status": "no_text"}
    a = api.post(f"/api/documents/{i}/analyse", headers=me, json={"scanText": RENT}).json()
    assert a["source"] == "scan" and a["kind"] == "rent_agreement"
    assert api.post(f"/api/documents/{i}/analyse", headers=me, json={}).json()["source"] == "scan"         # read once is enough
    assert api.delete(f"/api/documents/{i}", headers=me).status_code == 204
    from bson import ObjectId
    assert db.document_analyses.count_documents({"documentId": ObjectId(i)}) == 0
    assert api.get(f"/api/documents/{i}/analysis", headers=me).status_code == 404


def test_history(api, two):
    me = two[0]
    i = send(api, me, RENT.encode(), "h.txt")
    api.get(f"/api/documents/{i}/download", headers=me)
    api.post(f"/api/documents/{i}/analyse", headers=me, json={})
    r = api.get(f"/api/documents/{i}/history", headers=me).json()
    assert [(x["action"], x["by"]) for x in r["items"]] == [("Analysed", "You"), ("Downloaded", "You"), ("Uploaded", "You")]


def test_only_verified_laws_are_shown(api, db, two):
    """The laws are looked up at each reading, so a withdrawn law disappears."""
    me = two[0]
    i = send(api, me, RENT.encode(), "laws.txt")
    a = api.post(f"/api/documents/{i}/analyse", headers=me, json={}).json()
    titles = {s["title"] for s in db.legal_sources.find({"status": "verified"})}
    assert all(s["act"] in titles for s in a["laws"])
