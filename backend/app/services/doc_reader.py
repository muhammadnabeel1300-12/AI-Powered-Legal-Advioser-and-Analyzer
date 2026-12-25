"""The text of an uploaded document, page by page: PDF text layer, Word (DOCX, DOC) and TXT. Scans and photos are read by the visitor's browser."""
import io
import re
import struct
import zipfile
from xml.etree import ElementTree as ET

from . import file_check as F

MAX_CHARS, MAX_PAGES = 200_000, 60
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def pages(data: bytes, mime: str, chars: int = MAX_CHARS, most: int = MAX_PAGES) -> list[dict]:
    """[{page: number or None, text}]. page is None when the file does not say where its pages begin. Empty list: no readable text."""
    try:
        got = {F.PDF: lambda d: _pdf(d, most), F.DOCX: _docx, F.DOC: _doc, F.TXT: _txt}.get(mime, lambda _: [])(data)
    except Exception:      # a damaged or locked file is treated like a file without text
        got = []
    out, total = [], 0
    for no, text in got:
        text = re.sub(r"[ \t\u00a0]+", " ", text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")).strip()[: chars - total]
        total += len(text)
        if text:
            out.append({"page": no, "text": text})
    return out if readable(out) else []


def readable(got: list[dict]) -> bool:
    return sum(len(re.findall(r"[A-Za-z\u0600-\u06ff]{3,}", p["text"])) for p in got) >= 25


def from_scan(text: str) -> list[dict]:
    """Text the browser read from a picture; pages are separated by a form feed."""
    parts = text.split("\f")
    got = [{"page": i, "text": p.strip()} for i, p in enumerate(parts, 1) if p.strip()]
    return got if readable(got) else []


def _pdf(data, most):
    from pypdf import PdfReader
    return [(i, p.extract_text() or "") for i, p in enumerate(PdfReader(io.BytesIO(data)).pages[:most], 1)]


def _txt(data):
    parts = (F.text_of(data) or "").split("\f")
    return [(i if len(parts) > 1 else None, t) for i, t in enumerate(parts, 1)]


def _docx(data):
    body = ET.fromstring(zipfile.ZipFile(io.BytesIO(data)).read("word/document.xml"))
    page, lines, got, marks = 1, [], [], False
    for p in body.iter(W + "p"):
        line = ""
        for el in p.iter():
            if el.tag == W + "t":
                line += el.text or ""
            elif el.tag in (W + "tab", W + "cr"):
                line += " "
            elif el.tag == W + "lastRenderedPageBreak" or (el.tag == W + "br" and el.get(W + "type") == "page"):      # Word notes where it broke the page
                lines.append(line)
                got.append((page, "\n".join(lines)))
                line, lines, page, marks = "", [], page + 1, True
            elif el.tag == W + "br":
                line += "\n"
        lines.append(line)
    got.append((page, "\n".join(lines)))
    return got if marks else [(None, got[0][1])]


def _doc(data):
    """Word 97-2003: the text pieces are listed in the 'piece table' of the file (MS-DOC, section 2.4.1)."""
    import olefile
    ole = olefile.OleFileIO(io.BytesIO(data))
    main = ole.openstream("WordDocument").read()
    flags = struct.unpack_from("<H", main, 0x0A)[0]
    if flags & 0x0100:                      # locked with a password
        return []
    table = ole.openstream("1Table" if flags & 0x0200 else "0Table").read()
    length = struct.unpack_from("<i", main, 0x4C)[0]
    start, size = struct.unpack_from("<II", main, 0x1A2)
    clx, i = table[start:start + size], 0
    while clx[i] == 1:                      # formatting records before the table
        i += 3 + struct.unpack_from("<H", clx, i + 1)[0]
    n = (struct.unpack_from("<I", clx, i + 1)[0] - 4) // 12
    at = i + 5
    cps = struct.unpack_from(f"<{n + 1}I", clx, at)
    text = ""
    for k in range(n):
        fc = struct.unpack_from("<I", clx, at + 4 * (n + 1) + 8 * k + 2)[0]
        chars = cps[k + 1] - cps[k]
        if fc & 0x40000000:
            pos = (fc & 0x3FFFFFFF) // 2
            text += main[pos:pos + chars].decode("cp1252", "replace")
        else:
            text += main[fc:fc + 2 * chars].decode("utf-16-le", "replace")
    text = re.sub(r"\x13[^\x14\x15]*\x14?|\x15", "", text[:length]).replace("\x07", "\n").replace("\x0b", "\n")
    parts = re.sub(r"[\x00-\x08\x0e-\x1f]", "", text).split("\x0c")
    return [(i if len(parts) > 1 else None, t) for i, t in enumerate(parts, 1)]
