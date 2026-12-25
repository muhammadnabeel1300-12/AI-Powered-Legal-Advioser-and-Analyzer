"""Scripts around the database: guard against the live database, backup and restore, encrypting older files, and the test environment."""
import json

import pytest
from test_audit_fixes import boss, citizen  # noqa: F401  (boss is a fixture)

from app.config import settings
from app.services import storage, vault
from scripts import backup, clear_data, encrypt_files, guard, qa_fixture, seed_dev, test_env, verify_backup


class Untouchable:
    """Stands in for the database, so a script that gets past the guard fails instead of doing something."""
    def __getattr__(self, name):
        raise AssertionError("the script reached the database")


@pytest.mark.parametrize("start", [seed_dev.main, clear_data.main, lambda: qa_fixture.super_admin("qa.super.1@example.com", "x")])
def test_scripts_refuse_a_database_that_is_not_local(monkeypatch, start):
    for m in (seed_dev, clear_data, qa_fixture):
        monkeypatch.setattr(m, "get_db", lambda: Untouchable())
    monkeypatch.setattr(clear_data, "backup", lambda: "nowhere")
    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "mongodb_uri", "mongodb+srv://user:secret@cluster.example.net/x")
    monkeypatch.setattr("sys.argv", ["script", "--yes"])
    with pytest.raises(SystemExit) as e:
        start()
    assert "not on this computer" in str(e.value) and "secret" not in str(e.value)


@pytest.mark.parametrize("uri,good", [("mongodb://127.0.0.1:27017", True), ("mongodb://localhost", True), ("mongodb://localhost.evil.com:27017", False), ("mongodb+srv://a:b@127.0.0.1.example.net", False)])
def test_guard_reads_the_host(monkeypatch, uri, good):
    monkeypatch.setattr(settings, "mongodb_uri", uri)
    if good:
        guard.local_only("x")
    else:
        with pytest.raises(SystemExit):
            guard.local_only("x")


def upload(api, h):
    r = api.post("/api/documents", files={"file": ("note.txt", b"My landlord wants rent of the shop in Lahore.")}, data={"purpose": "personal"}, headers=h)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_a_backup_restores_every_record(api, db, tmp_path, monkeypatch):
    c, _ = citizen(api)
    monkeypatch.setattr(settings, "storage_provider", "gridfs")
    upload(api, c)
    monkeypatch.chdir(tmp_path)
    folder = backup.backup()
    assert verify_backup.verify(folder) == []
    f = folder / "users.json"
    rows = json.loads(f.read_text(encoding="utf-8"))
    assert rows
    files = json.loads((folder / "uploads.files.json").read_text(encoding="utf-8"))
    (folder / "uploads.files.json").write_text(json.dumps(files[:-1]), encoding="utf-8")      # a damaged backup is noticed
    assert any("file of document" in p for p in verify_backup.verify(folder))
    assert not [n for n in db.client.list_database_names() if n.startswith("insaaf_restore_check")]


def test_older_files_are_encrypted_and_still_open(api, db, monkeypatch):
    c, _ = citizen(api)
    key = settings.data_key
    monkeypatch.setattr(settings, "data_key", "")
    did = upload(api, c)
    monkeypatch.setattr(settings, "data_key", key)
    old = db.case_documents.find_one({"storage.encrypted": False})["storage"]
    assert vault.ready() and encrypt_files.encrypt_all(db)[0] >= 1
    assert db.case_documents.count_documents(encrypt_files.PLAIN) == 0 and storage._raw(old) is None
    assert api.get(f"/api/documents/{did}/download", headers=c).content == b"My landlord wants rent of the shop in Lahore."


def test_test_environment_is_separate():
    ignore = (test_env.ROOT / ".gitignore").read_text(encoding="utf-8").split("\n")
    assert test_env.DOC.name in ignore and ".env.*" in ignore and test_env.DB not in ("insaaf", "pakistan_legal_advisor")
    assert set(test_env.WHAT) == {"admin@example.com", *seed_dev.ADMIN_PERMS, "ali@example.com", "ayesha.malik@example.com", "bilal.ahmed@example.com", *(x[1] for x in seed_dev.LAWYERS)}
