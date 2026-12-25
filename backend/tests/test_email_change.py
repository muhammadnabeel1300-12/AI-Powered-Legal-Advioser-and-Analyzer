"""An administrator changes the address they sign in with, and the password."""
from conftest import PW, login, make_admin


def test_admin_changes_email_and_password(api, db):
    make_admin(db, "old.boss@example.com", role="super_admin")
    make_admin(db, "other.boss@example.com")
    h = login(api, "old.boss@example.com", admin=True)
    ch = lambda pw, em, hd=h: api.post("/api/auth/email/change", json={"currentPassword": pw, "newEmail": em}, headers=hd)
    assert ch("Wrong@1234", "new.boss@example.com").status_code == 400
    assert ch(PW, "Other.Boss@example.com").status_code == 409
    assert ch(PW, "not-an-email").status_code == 422 and ch(PW, "OLD.boss@example.com").status_code == 422
    r = ch(PW, "New.Boss@example.com")
    assert r.status_code == 200 and r.json()["user"]["email"] == "new.boss@example.com"
    assert api.get("/api/auth/me", headers=h).status_code == 401                       # other devices are signed out
    assert api.post("/api/auth/admin/login", json={"identifier": "old.boss@example.com", "password": PW}).status_code == 401
    h = login(api, "new.boss@example.com", admin=True)
    assert api.post("/api/auth/password/change", json={"currentPassword": PW, "newPassword": "Fresh@5678"}, headers=h).status_code == 200
    assert login(api, "new.boss@example.com", "Fresh@5678", admin=True)
    assert db.audit_logs.find_one({"action": "auth.email_change"})["details"] == {"from": "old.boss@example.com", "to": "new.boss@example.com"}


def test_needs_a_login(api):
    assert api.post("/api/auth/email/change", json={"currentPassword": PW, "newEmail": "x@example.com"}).status_code == 401


def test_login_set_on_the_server(api, db):
    import pytest
    from scripts.set_admin_login import set_login
    make_admin(db, "locked.boss@example.com", role="super_admin")
    h = login(api, "locked.boss@example.com", admin=True)
    for args in (("nobody@example.com", "Fresh@5678"), ("locked.boss@example.com", "short"), ("locked.boss@example.com", "Fresh@5678", "other.boss@example.com")):
        with pytest.raises(ValueError):
            set_login(db, *args)
    assert set_login(db, "locked.boss@example.com", "Fresh@5678", "Free.Boss@example.com") == "free.boss@example.com"
    assert api.get("/api/auth/me", headers=h).status_code == 401
    assert login(api, "free.boss@example.com", "Fresh@5678", admin=True)


def test_the_super_admin_takes_an_address_a_citizen_uses(api, db):
    from scripts.set_admin_login import holder, make_room, set_login
    make_admin(db, "old.boss@example.com", role="super_admin")
    api.post("/api/auth/register/citizen", json={"fullName": "Same Person", "email": "same.person@gmail.com", "password": PW, "acceptTerms": True})
    assert holder(db, "Same.Person@gmail.com")["fullName"] == "Same Person" and holder(db, "old.boss@example.com") is None
    assert make_room(db, "same.person@gmail.com") == "same.person+citizen@gmail.com"
    assert set_login(db, "old.boss@example.com", "Fresh@5678", "same.person@gmail.com") == "same.person@gmail.com"
    assert login(api, "same.person@gmail.com", "Fresh@5678", admin=True) and login(api, "same.person+citizen@gmail.com")
