"""Two-factor login, encryption of stored files, and refusal of harmful files."""
import base64
import io
import time
import zipfile

import pytest
from conftest import PW, login
from fastapi import HTTPException

from app.services import file_check, storage, two_factor, vault

PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj trailer<</Root 1 0 R>>"


@pytest.fixture(scope="module")
def cit(api):
    api.post("/api/auth/register/citizen", json={"fullName": "Two Factor", "email": "two.factor@example.com", "password": PW, "acceptTerms": True})
    return login(api, "two.factor@example.com")


def docx(parts=None, body="<w:document/>"):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/document.xml", body)
        for n, d in (parts or {}).items():
            z.writestr(n, d)
    return b.getvalue()


def code(key, off=0):
    return two_factor.code_at(base64.b32decode(key), int(time.time()) // 30 + off)


def test_totp_matches_the_standard():
    assert two_factor.code_at(b"12345678901234567890", 59 // 30) == "287082"            # RFC 6238, appendix B
    assert two_factor.code_at(b"12345678901234567890", 1111111109 // 30) == "081804"


def test_two_factor_login(api, db, cit):
    assert api.post("/api/auth/2fa/setup", headers=cit, json={"password": "Wrong@123"}).status_code == 400
    key = api.post("/api/auth/2fa/setup", headers=cit, json={"password": PW}).json()["key"]
    who = {"identifier": "two.factor@example.com", "password": PW}
    assert "accessToken" in api.post("/api/auth/login", json=who).json()                 # not on before a code confirmed it
    assert api.post("/api/auth/2fa/enable", headers=cit, json={"code": "000000"}).status_code == 400
    rec = api.post("/api/auth/2fa/enable", headers=cit, json={"code": code(key)}).json()["recoveryCodes"]
    user = db.users.find_one({"email": who["identifier"]})
    assert len(rec) == 10 and base64.b32decode(key) not in user["twoFactor"]["secret"] and rec[0] not in str(user)
    r = api.post("/api/auth/login", json=who)
    assert "accessToken" not in r.json() and "ala_rt" not in r.cookies                   # the password alone opens nothing
    t = r.json()["ticket"]
    assert api.get("/api/auth/me", headers={"Authorization": f"Bearer {t}"}).status_code == 401
    step2 = lambda c, k=t: api.post("/api/auth/2fa/login", json={"ticket": k, "code": c}).status_code      # noqa: E731
    assert step2(code(key)) == 400                                                       # the code that switched it on is used up
    assert step2(code(key, 1)) == 200 and step2(code(key, 1)) == 400
    assert step2(rec[0]) == 200 and step2(rec[0]) == 400
    assert step2(code(key, 1), "x" * 40) == 401
    me = api.get("/api/auth/me", headers=cit).json()
    assert me["twoFactor"] is True and "secret" not in str(me)
    assert api.post("/api/auth/2fa/disable", headers=cit, json={"password": PW}).status_code == 200
    assert "accessToken" in api.post("/api/auth/login", json=who).json()


def test_guessing_codes_is_limited(api, db, cit):
    key = api.post("/api/auth/2fa/setup", headers=cit, json={"password": PW}).json()["key"]
    db.rate_limits.delete_many({})
    got = [api.post("/api/auth/2fa/enable", headers=cit, json={"code": "000000"}).status_code for _ in range(11)]
    assert got[-1] == 429 and api.post("/api/auth/2fa/enable", headers=cit, json={"code": code(key)}).status_code == 429
    db.rate_limits.delete_many({})


def test_files_are_encrypted_on_disk(api, db, cit):
    d = api.post("/api/documents", headers=cit, files={"file": ("a.pdf", PDF, "application/pdf")}).json()
    rec = db.case_documents.find_one({"fileName": "a.pdf"})
    raw = storage.full_path(rec["storage"]["key"]).read_bytes()
    assert rec["storage"]["encrypted"] and b"PDF" not in raw
    assert api.get(f"/api/documents/{d['id']}/download", headers=cit).content == PDF
    storage.full_path(rec["storage"]["key"]).write_bytes(raw[:-1] + bytes([raw[-1] ^ 1]))      # somebody changed the file
    assert api.get(f"/api/documents/{d['id']}/download", headers=cit).status_code == 500
    assert vault.unseal(vault.seal(b"x", "one"), "two") is None                          # a file cannot be swapped for another


def test_older_files_still_open(db):
    path = storage.root() / "2020" / "plain.pdf"
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(PDF)
    assert storage.read({"provider": "local", "key": "2020/plain.pdf"}) == PDF


@pytest.mark.parametrize("name,data", [
    ("js.pdf", PDF + b"<</S/JavaScript/JS(app.alert(1))>>"), ("hidden.pdf", PDF + b"<</S/J#61vaScript>>"), ("launch.pdf", PDF + b"<</S/Launch/F(cmd.exe)>>"),
    ("attach.pdf", PDF + b"<</Type/EmbeddedFile>>"), ("eicar.txt", b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"),
    ("macro.docx", docx({"word/vbaProject.bin": b"x"})), ("remote.docx", docx({"word/_rels/settings.xml.rels": '<Relationship Type="x/attachedTemplate" Target="http://e.x/t.dotm" TargetMode="External"/>'})),
    ("bomb.docx", docx({"word/big.xml": b"0" * (41 * 1024 * 1024)})), ("entities.docx", docx(body="<!DOCTYPE a [<!ENTITY b 'c'>]><w:document/>")), ("broken.docx", b"PK\x03\x04rubbish"),
])
def test_harmful_files_are_refused(api, cit, name, data):
    assert api.post("/api/documents", headers=cit, files={"file": (name, data)}).status_code == 422


@pytest.mark.parametrize("name,data", [("program.pdf", b"MZ\x90\x00"), ("page.txt", b"<html><script>1</script>"), ("binary.txt", b"a\x00b"), ("archive.docx", docx()[:0] + b"PK\x05\x06" + b"\0" * 18), ("note.rtf", b"{\\rtf1 a}")])
def test_other_types_are_refused(api, cit, name, data):
    assert api.post("/api/documents", headers=cit, files={"file": (name, data)}).status_code == 415


def test_word_and_text_files_are_taken(api, cit):
    for name, data in (("ok.docx", docx()), ("ok.txt", "Kirayanama between A and B. Rs. 40,000".encode())):
        assert api.post("/api/documents", headers=cit, files={"file": (name, data)}).status_code == 201, name
    with pytest.raises(HTTPException):
        file_check.check(b"plain words", "licence.txt", scans_only=True)                 # licence papers: PDF or picture only
