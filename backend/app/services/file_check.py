"""Is an uploaded file really what it says, and free of programs? Decided from the content, never from the name alone."""
import io
import re
import zipfile

from fastapi import HTTPException

PDF, JPG, PNG = "application/pdf", "image/jpeg", "image/png"
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
DOC, TXT = "application/msword", "text/plain"
EXT = {PDF: ".pdf", JPG: ".jpg", PNG: ".png", DOCX: ".docx", DOC: ".doc", TXT: ".txt"}
MAGIC = {PDF: b"%PDF-", JPG: b"\xff\xd8\xff", PNG: b"\x89PNG\r\n\x1a\n", DOC: b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", DOCX: b"PK\x03\x04"}
MAX_UNPACKED, MAX_PARTS = 40 * 1024 * 1024, 2000
EICAR = b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE"
UNSAFE = "This file contains a program or a hidden attachment, so it was not accepted. Save it again as a plain PDF and upload that."


def check(data: bytes, name: str, scans_only: bool = False) -> str:
    """The MIME type. Raises 415 for a type we do not take and 422 for a harmful or damaged file."""
    mime = next((m for m, sig in MAGIC.items() if data.startswith(sig)), None)
    if mime is None and name.lower().endswith(".txt") and text_of(data) is not None:
        mime = TXT
    if mime is None or (scans_only and mime not in (PDF, JPG, PNG)):
        raise HTTPException(415, "Use a PDF, JPG or PNG file." if scans_only else "Use a PDF, Word (DOC, DOCX), TXT, JPG or PNG file.")
    if EICAR in data:
        raise HTTPException(422, UNSAFE)
    if mime == PDF and _pdf_active(data) or mime == DOCX and _docx_active(data) or mime == DOC and _doc_active(data):
        raise HTTPException(422, UNSAFE)
    return mime


def text_of(data: bytes) -> str | None:
    """The text of a .txt file, or None when it is not plain text."""
    for enc in ("utf-16",) if data[:2] in (b"\xff\xfe", b"\xfe\xff") else ("utf-8-sig", "cp1252"):
        try:
            text = data.decode(enc)
        except UnicodeDecodeError:
            continue
        if any(ord(c) < 32 and c not in "\r\n\t\f" for c in text) or re.match(r"\s*(<!doctype|<html|<script|<\?php|#!)", text, re.I):
            return None
        return text
    return None


def _pdf_active(data: bytes) -> bool:
    names = re.sub(rb"#([0-9a-fA-F]{2})", lambda m: bytes([int(m[1], 16)]), data)      # /J#61vaScript is /JavaScript
    if re.search(rb"/(JavaScript|JS|Launch|EmbeddedFile|RichMedia)\b", names):
        return True
    from pypdf import PdfReader      # the same names can hide inside a compressed part
    try:
        r = PdfReader(io.BytesIO(data))
        root = r.trailer["/Root"]
        first = root.get("/OpenAction")
        first = first.get_object() if first is not None else None
        tree = root.get("/Names")
        tree = tree.get_object() if tree is not None else {}
        if "/JavaScript" in tree or "/EmbeddedFiles" in tree or (isinstance(first, dict) and first.get("/S") in ("/JavaScript", "/Launch")):
            return True
        for page in r.pages[:200]:
            for a in page.get("/Annots") or []:
                act = a.get_object().get("/A")
                if act is not None and act.get_object().get("/S") in ("/JavaScript", "/Launch"):
                    return True
    except Exception:      # a locked or damaged PDF cannot be looked into; it is kept as a file and never opened by the server
        return False
    return False


def _docx_active(data: bytes) -> bool:
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        parts = z.infolist()
        names = {p.filename for p in parts}
        if "word/document.xml" not in names:
            raise HTTPException(415, "Use a PDF, Word (DOC, DOCX), TXT, JPG or PNG file.")
        if len(parts) > MAX_PARTS or sum(p.file_size for p in parts) > MAX_UNPACKED:
            return True                                  # a small file that unpacks to a huge one
        if any(n.lower().endswith((".bin", ".exe", ".js", ".vbs", ".ole")) or "/embeddings/" in n.lower() or "activex" in n.lower() for n in names):
            return True
        for n in names:
            if n.endswith(".xml.rels") and re.search(rb"(attachedTemplate|oleObject|frame)[^>]*TargetMode=.External", z.read(n)):
                return True
        return b"<!DOCTYPE" in z.read("word/document.xml")[:2000]
    except (zipfile.BadZipFile, OSError, RuntimeError, NotImplementedError):
        raise HTTPException(422, "This Word file is damaged or locked with a password.")


def _doc_active(data: bytes) -> bool:
    import olefile
    try:
        ole = olefile.OleFileIO(io.BytesIO(data))
        names = ["/".join(x).lower() for x in ole.listdir(streams=True, storages=True)]
    except Exception:
        raise HTTPException(422, "This Word file is damaged.")
    if "worddocument" not in names:
        raise HTTPException(415, "Use a PDF, Word (DOC, DOCX), TXT, JPG or PNG file.")
    return any("vba" in n or n.startswith(("macros", "objectpool/")) for n in names)
