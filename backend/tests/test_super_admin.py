"""The seeded Super Admin: made from settings, stored as bcrypt, never doubled, and the only way in is the admin login."""
import pytest
from conftest import PW, login, make_admin

from app.config import Settings, settings
from app.services.admin_setup import seed_super_admin

MAIL, START = "seeded.boss@example.com", "Start@123456"


def test_settings_come_from_the_environment(monkeypatch):
    monkeypatch.setenv("SUPER_ADMIN_EMAIL", MAIL)
    monkeypatch.setenv("SUPER_ADMIN_PASSWORD", START)
    s = Settings(_env_file=None)
    assert (s.initial_admin_email, s.initial_admin_password, s.initial_admin_name) == (MAIL, START, "Super Admin")


def test_seed_makes_one_account_with_a_bcrypt_hash(db):
    assert seed_super_admin(db, " Seeded.Boss@Example.com ", START) == "created"
    user = db.users.find_one({"email": MAIL})
    assert user["passwordHash"].startswith("$2") and START not in str(user) and user["role"] == "admin"
    assert db.administrators.find_one({"userId": user["_id"]})["roleCode"] == "super_admin"
    assert seed_super_admin(db, MAIL, "Other@123456") == "exists"             # a second run, or a restart, changes nothing
    assert db.users.count_documents({"email": MAIL}) == 1 and db.administrators.count_documents({"userId": user["_id"]}) == 1
    assert db.users.find_one({"email": MAIL})["passwordHash"] == user["passwordHash"]


def test_script_reads_the_settings(db, monkeypatch, capsys):
    from scripts import seed_super_admin as script
    monkeypatch.setattr(settings, "initial_admin_email", MAIL)
    monkeypatch.setattr(settings, "initial_admin_password", START)
    script.main()
    said = capsys.readouterr().out
    assert "already exists" in said and START not in said


def test_seed_refuses_bad_input(db, api):
    api.post("/api/auth/register/citizen", json={"fullName": "Plain Person", "email": "plain.person@example.com", "password": PW, "acceptTerms": True})
    for args in ((MAIL.replace("seeded", "weak"), "weak"), ("not-an-email", START), ("plain.person@example.com", START)):
        with pytest.raises(ValueError):
            seed_super_admin(db, *args)
    assert db.users.find_one({"email": "plain.person@example.com"})["role"] == "citizen"


def test_only_the_admin_login_lets_the_super_admin_in(api):
    assert api.post("/api/auth/login", json={"identifier": MAIL, "password": START}).status_code == 403
    r = api.post("/api/auth/admin/login", json={"identifier": MAIL, "password": START}).json()
    assert r["user"]["portal"] == "admin" and r["user"]["admin"]["roleCode"] == "super_admin" and r["user"]["mustChangePassword"] is True


def test_nobody_registers_as_an_administrator(api, db):
    for extra in ({"role": "admin"}, {"role": "super_admin", "roleCode": "super_admin"}):
        n = db.administrators.count_documents({})
        mail = f"sneaky.{extra['role']}@example.com"
        api.post("/api/auth/register/citizen", json={"fullName": "Sneaky Person", "email": mail, "password": PW, "acceptTerms": True, **extra})
        assert db.administrators.count_documents({}) == n and db.users.find_one({"email": mail})["role"] == "citizen"
    assert api.post("/api/auth/register/admin", json={}).status_code in (404, 405)


def test_super_admin_routes_are_closed_to_everyone_else(api, db):
    make_admin(db, "helper.admin@example.com", perms=["users.view"])
    helper, citizen = login(api, "helper.admin@example.com", admin=True), login(api, "plain.person@example.com")
    boss = login(api, MAIL, START, admin=True)
    for path in ("/api/admin/admins", "/api/admin/activity", "/api/admin/lawyer-decisions"):
        assert api.get(path).status_code == 401 and api.get(path, headers=citizen).status_code == 403
        assert api.get(path, headers=helper).status_code == 403 and api.get(path, headers=boss).status_code == 200


def test_change_password(api):
    h = login(api, MAIL, START, admin=True)
    change = lambda old, new: api.post("/api/auth/password/change", headers=h, json={"currentPassword": old, "newPassword": new})      # noqa: E731
    assert change("Wrong@12345", "Fresh@123456").status_code == 400
    assert change(START, "short").status_code == 422 and change(START, START).status_code == 422
    r = change(START, "Fresh@123456")
    assert r.status_code == 200 and r.json()["user"]["mustChangePassword"] is False
    assert api.get("/api/auth/me", headers=h).status_code == 401              # the older session ended
    assert api.post("/api/auth/admin/login", json={"identifier": MAIL, "password": START}).status_code == 401
    assert login(api, MAIL, "Fresh@123456", admin=True)
