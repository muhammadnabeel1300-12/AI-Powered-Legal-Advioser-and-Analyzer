"""Sets a new password, and if wanted a new email, for an administrator who cannot log in. Run it on the server's own computer.

    python -m scripts.set_admin_login --email admin@example.com                               # asks for the new password
    python -m scripts.set_admin_login --email old@example.com --new-email new@example.com     # changes the email too

The password is typed here and only its hash is stored. Every open session of the account ends."""
import argparse
import getpass
import re
import sys

from app.config import settings
from app.db import get_db
from app.security import hash_password, password_problem
from app.services import auth_service as A
from app.services.activity import audit
from app.utils import now


def set_login(db, email: str, password: str, new_email: str | None = None) -> str:
    user = db.users.find_one({"email": email.strip().lower(), "role": "admin", "deletedAt": None})
    if not user:
        raise ValueError("There is no administrator with this email.")
    problem = password_problem(password)
    if problem:
        raise ValueError(problem)
    to = (new_email or user["email"]).strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]{2,}", to):
        raise ValueError("Enter the new email in the format name@example.com.")
    if to != user["email"] and db.users.find_one({"email": to}):
        raise ValueError("The new email is used by another account.")
    t = now()
    upd = {"email": to, "passwordHash": hash_password(password), "passwordSet": True, "security.passwordChangedAt": t, "security.failedLoginCount": 0, "security.lockedUntil": None, "updatedAt": t}
    db.users.update_one({"_id": user["_id"]}, {"$set": upd | ({"emailVerifiedAt": None} if to != user["email"] else {})})
    db.auth_tokens.update_many({"userId": user["_id"], "usedAt": None, "revokedAt": None}, {"$set": {"revokedAt": t}})
    A.revoke_all(db, user["_id"])
    audit(db, user, "auth.login_set_on_server", "auth", "user", user["_id"], {"from": user["email"], "to": to})
    return to


def holder(db, email: str) -> dict | None:
    """The citizen or lawyer account that already uses this address."""
    return db.users.find_one({"email": email.strip().lower(), "role": {"$ne": "admin"}, "deletedAt": None})


def second_address(email: str) -> str:
    """name@gmail.com -> name+citizen@gmail.com: Gmail delivers both to the same inbox."""
    name, _, domain = email.strip().lower().partition("@")
    return f"{name}+citizen@{domain}"


def make_room(db, email: str) -> str:
    """Moves the citizen or lawyer account to the second address. Its password, cases and files stay as they are."""
    user, to = holder(db, email), second_address(email)
    if db.users.find_one({"email": to}):
        raise ValueError(f"{to} is also used by an account.")
    db.users.update_one({"_id": user["_id"]}, {"$set": {"email": to, "updatedAt": now()}})
    A.revoke_all(db, user["_id"])
    audit(db, None, "auth.email_moved_on_server", "auth", "user", user["_id"], {"from": user["email"], "to": to})
    return to


def ask(prompt: str) -> str:
    """Reads a password and shows a star for every letter (on Windows; other systems show nothing)."""
    try:
        import msvcrt
    except ImportError:
        return getpass.getpass(prompt)
    if not sys.stdin.isatty():
        return getpass.getpass(prompt)
    print(prompt, end="", flush=True)
    got = ""
    while True:
        c = msvcrt.getwch()
        if c in "\r\n":
            print()
            return got
        if c == "\x03":
            raise KeyboardInterrupt
        if c in "\x00\xe0":                 # an arrow or function key sends two codes
            msvcrt.getwch()
        elif c == "\b":
            if got:
                got = got[:-1]
                print("\b \b", end="", flush=True)
        elif c >= " ":
            got += c
            print("*", end="", flush=True)


def new_password() -> str:
    while True:
        pw = ask("New password: ")
        problem = password_problem(pw)
        if problem:
            print(problem, "Try again.\n")
        elif pw != ask("Same password again: "):
            print("The two passwords are not the same. Try again.\n")
        else:
            return pw


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--email", required=True)
    ap.add_argument("--new-email")
    ap.add_argument("--yes", action="store_true", help="move the other account that uses the new email without asking")
    a = ap.parse_args()
    move = a.new_email and holder(get_db(), a.new_email)
    if move:
        if not a.new_email.lower().endswith("@gmail.com"):
            sys.exit("The new email is used by another account. Nothing changed.")
        print(f"{a.new_email} is already used by the {move['role']} account of {move['fullName']}.")
        print(f"That account can move to {second_address(a.new_email)}. Mail to it still arrives in the same Gmail inbox, and its password stays the same.")
        if not a.yes and input("Move it and give the address to the Super Admin? Type yes: ").strip().lower() != "yes":
            sys.exit("Nothing changed.")
    print(f"Database: {settings.mongodb_db}")
    pw = new_password()
    try:
        if move:
            print("The other account now logs in with", make_room(get_db(), a.new_email))
        print("Done. Log in with", set_login(get_db(), a.email, pw, a.new_email))
    except ValueError as e:
        sys.exit(f"{e} Nothing changed.")
