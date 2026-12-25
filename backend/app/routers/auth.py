"""Registration, login, refresh, logout, account verification and password reset (UC-01, FR-01..FR-05)."""
import secrets
from datetime import timedelta

from fastapi import APIRouter, Cookie, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field, field_validator
from pymongo import ReturnDocument
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..config import settings
from ..db import get_db
from ..deps import client_info, current_user
from ..schema import BAR_COUNCILS, LEGAL_AREAS, VERIF_DOC_KINDS
from ..security import DUMMY_HASH, check_password, hash_password, new_refresh_token, password_problem, rate_limit, token_hash
from ..services import auth_service as A
from ..services import google, two_factor
from ..services.activity import audit, notify_admins
from ..services.applications import attach_to_application
from ..services.platform import platform
from ..utils import now, oid
from .documents import store_document

router = APIRouter(prefix="/api/auth", tags=["auth"])
WRONG = "The email, phone number or password is not correct. Check them and try again."


def _pw(v: str) -> str:
    p = password_problem(v)
    if p:
        raise ValueError(p)
    return v


def _phone(v: str | None) -> str | None:
    if v in (None, ""):
        return None
    p = A.normalize_phone(v)
    if not p:
        raise ValueError("Enter a Pakistani mobile number, for example 0300 1234567.")
    return p


class CitizenIn(BaseModel):
    fullName: str = Field(min_length=2, max_length=100)
    email: EmailStr
    phone: str | None = None
    password: str
    city: str | None = Field(None, max_length=60)
    acceptTerms: bool

    @field_validator("password")
    @classmethod
    def pw_ok(cls, v):
        return _pw(v)

    @field_validator("phone")
    @classmethod
    def phone_ok(cls, v):
        return _phone(v)

    @field_validator("fullName")
    @classmethod
    def name_ok(cls, v):
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Enter your full name.")
        return v

    @field_validator("acceptTerms")
    @classmethod
    def terms(cls, v):
        if not v:
            raise ValueError("Please accept the Terms and Privacy Policy.")
        return v


class LawyerIn(CitizenIn):
    phone: str
    barCouncil: str
    enrolmentNo: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9/\-]+$")
    practiceAreas: list[str] = Field(min_length=1, max_length=2)
    experienceYears: int = Field(ge=0, le=70)
    city: str = Field(min_length=2, max_length=60)
    languages: list[str] = Field(default_factory=lambda: ["Urdu", "English"], max_length=8)
    consultationFee: int = Field(0, ge=0, le=1_000_000)

    @field_validator("barCouncil")
    @classmethod
    def bar(cls, v):
        if v not in BAR_COUNCILS:
            raise ValueError("Choose your bar council from the list.")
        return v

    @field_validator("practiceAreas")
    @classmethod
    def areas(cls, v):
        v = sorted({a.lower() for a in v})
        if any(a not in LEGAL_AREAS for a in v):
            raise ValueError("Practice areas can be property and/or family.")
        return v


class LoginIn(BaseModel):
    identifier: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    remember: bool = False


class IdentIn(BaseModel):
    identifier: str = Field(min_length=3, max_length=254)


class CodeIn(IdentIn):
    code: str = Field(pattern=r"^\d{6}$")


class ResetIn(CodeIn):
    newPassword: str

    @field_validator("newPassword")
    @classmethod
    def pw_ok(cls, v):
        return _pw(v)


class GoogleIn(BaseModel):
    credential: str = Field(min_length=20, max_length=4096)
    remember: bool = False


class ChangeIn(BaseModel):
    currentPassword: str = Field("", max_length=128)      # empty only for people who signed up with Google and have no password yet
    newPassword: str

    @field_validator("newPassword")
    @classmethod
    def pw_ok(cls, v):
        return _pw(v)


def _new_user(body: CitizenIn, role: str, status: str) -> dict:
    t = now()
    return {"email": body.email.lower(), "phone": body.phone, "passwordHash": hash_password(body.password), "role": role,
            "status": status, "fullName": body.fullName, "city": body.city, "preferredLanguage": "en",
            "emailVerifiedAt": None, "phoneVerifiedAt": None,
            "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0},
            "deletedAt": None, "createdAt": t, "updatedAt": t}


def _insert_user(db: Database, doc: dict) -> dict:
    try:
        doc["_id"] = db.users.insert_one(doc).inserted_id
    except DuplicateKeyError as e:
        field = next(iter((e.details or {}).get("keyPattern", {})), "email")
        what = "phone number" if field == "phone" else "email"
        if db.users.find_one({field: doc[field], "deletedAt": {"$ne": None}}, {"_id": 1}):
            raise HTTPException(409, f"This {what} belongs to a closed account. Use another one or contact support.")
        raise HTTPException(409, f"An account with this {what} already exists. Log in or reset your password.")
    return doc


@router.post("/register/citizen", status_code=201, dependencies=[Depends(rate_limit("register", 10, 600))])
def register_citizen(body: CitizenIn, request: Request, db: Database = Depends(get_db)):
    """Citizens can use the platform at once (no verification step), and may verify their e-mail later."""
    if not platform(db)["citizenSignup"]:
        raise HTTPException(403, "New citizen registrations are closed at the moment. Please try again later.")
    user = _insert_user(db, _new_user(body, "citizen", "active"))
    audit(db, user, "user.register", "auth", "user", user["_id"], {"role": "citizen"}, client_info(request))
    return {"user": A.public_user(db, user), "verification": A.send_code(db, user, "verify_account")}


@router.post("/register/lawyer", status_code=201, dependencies=[Depends(rate_limit("register", 10, 600))])
def register_lawyer(body: LawyerIn, request: Request, db: Database = Depends(get_db)):
    """Lawyer: account (pending code) + professional profile (pending admin approval) + verification request.
    Without an e-mail service there is no code step; the profile still stays hidden until an administrator approves it."""
    if not platform(db)["lawyerSignup"]:
        raise HTTPException(403, "New lawyer applications are closed at the moment. Please try again later.")
    if db.lawyers.find_one({"barCouncil": body.barCouncil, "enrolmentNo": body.enrolmentNo.upper()}):
        raise HTTPException(409, "This enrolment number is already registered with this bar council.")
    user = _insert_user(db, _new_user(body, "lawyer", "pending_verification" if settings.can_deliver_codes else "active"))
    t = now()
    try:
        lp = {"userId": user["_id"], "barCouncil": body.barCouncil, "enrolmentNo": body.enrolmentNo.upper(),
              "practiceAreas": body.practiceAreas, "specialization": "Family Law" if body.practiceAreas == ["family"] else "Property Disputes" if body.practiceAreas == ["property"] else "Property and Family Law",
              "experienceYears": body.experienceYears, "city": body.city, "languages": body.languages,
              "consultationFee": {"amount": body.consultationFee, "currency": "PKR"}, "feeRange": None, "bio": None,
              "verificationStatus": "pending", "verifiedAt": None, "ratingAvg": 0.0, "reviewCount": 0, "createdAt": t, "updatedAt": t}
        try:
            lp["_id"] = db.lawyers.insert_one(lp).inserted_id
        except DuplicateKeyError:
            raise HTTPException(409, "This enrolment number is already registered with this bar council.")
        db.lawyer_verifications.insert_one({"lawyerId": lp["_id"], "status": "submitted", "documents": [], "decisions": [], "createdAt": t, "updatedAt": t})
    except Exception:
        db.users.delete_one({"_id": user["_id"]})          # no half-created lawyer (standalone server: no transactions)
        db.lawyers.delete_one({"userId": user["_id"]})
        raise
    audit(db, user, "lawyer.register", "lawyer", "lawyer", lp["_id"], {"barCouncil": body.barCouncil}, client_info(request))
    notify_admins(db, "lawyers.verify", "verification", "New lawyer registration", f"{body.fullName} ({body.barCouncil}) is waiting for review.",
                  f"/admin/lawyers/{lp['_id']}")
    ticket = new_refresh_token()          # lets the sign-up form attach licence files without signing the lawyer in
    db.auth_tokens.insert_one({"userId": user["_id"], "purpose": "registration_upload", "tokenHash": token_hash(ticket), "attempts": 0,
                               "expiresAt": t + timedelta(minutes=30), "usedAt": None, "revokedAt": None, "createdAt": t})
    return {"user": A.public_user(db, user), "verification": A.send_code(db, user, "verify_account"), "uploadToken": ticket}


@router.post("/register/lawyer/documents", status_code=201, dependencies=[Depends(rate_limit("reg-docs", 40, 600))])
async def registration_document(file: UploadFile = File(...), uploadToken: str = Form(..., max_length=200), kind: str = Form("other"),
                                db: Database = Depends(get_db)):
    """One licence or identity file for the application that was just made (ticket valid 30 minutes, at most 10 files)."""
    if kind not in VERIF_DOC_KINDS:
        raise HTTPException(422, "Unknown document type")
    tok = db.auth_tokens.find_one_and_update({"tokenHash": token_hash(uploadToken), "purpose": "registration_upload", "revokedAt": None,
                                              "expiresAt": {"$gt": now()}, "attempts": {"$lt": 10}}, {"$inc": {"attempts": 1}})
    if not tok:
        raise HTTPException(401, "The upload time has ended. Log in and add the file under Documents.")
    lp = db.lawyers.find_one({"userId": tok["userId"]})
    user = db.users.find_one({"_id": tok["userId"]})
    doc = await store_document(db, user, file, "verification")
    attach_to_application(db, lp, [{"kind": kind, "documentId": doc["_id"]}])
    return {"id": str(doc["_id"]), "fileName": doc["fileName"], "kind": kind}


@router.post("/verify", dependencies=[Depends(rate_limit("code", 20, 600))])
def verify_account(body: CodeIn, db: Database = Depends(get_db)):
    user = A.find_by_identifier(db, body.identifier)
    if not user:
        raise HTTPException(400, "That code is not correct. Check the message and try again.")
    A.check_code(db, user, "verify_account", body.code, consume=True)
    t = now()
    upd = {"emailVerifiedAt": user.get("emailVerifiedAt") or t, "updatedAt": t}
    if user["status"] == "pending_verification":
        upd["status"] = "active"
    db.users.update_one({"_id": user["_id"]}, {"$set": upd})
    audit(db, user, "user.verify", "auth", "user", user["_id"])
    return {"verified": True, "status": upd.get("status", user["status"])}


@router.post("/verify/resend", dependencies=[Depends(rate_limit("code", 20, 600))])
def resend_code(body: IdentIn, db: Database = Depends(get_db)):
    user = A.find_by_identifier(db, body.identifier)
    if user and not user.get("emailVerifiedAt"):
        return A.send_code(db, user, "verify_account")
    return {"sentTo": None, "expiresInMinutes": settings.code_minutes}


@router.post("/login", dependencies=[Depends(rate_limit("login", 20, 60))])
def login(body: LoginIn, request: Request, response: Response, db: Database = Depends(get_db)):
    """Citizens and lawyers. Administrators have their own sign-in."""
    return _login(db, body, request, response, admin_page=False)


@router.post("/admin/login", dependencies=[Depends(rate_limit("admin-login", 10, 60))])
def admin_login(body: LoginIn, request: Request, response: Response, db: Database = Depends(get_db)):
    """Administrators only. Any other account is refused, even with the right password."""
    return _login(db, body, request, response, admin_page=True)


def _login(db: Database, body: LoginIn, request: Request, response: Response, admin_page: bool) -> dict:
    user = A.find_by_identifier(db, body.identifier)
    info = client_info(request)
    if not user:
        check_password(body.password, DUMMY_HASH)          # same time as a real check
        raise HTTPException(401, WRONG)
    sec = user["security"]
    if sec.get("lockedUntil") and sec["lockedUntil"] > now():
        raise HTTPException(429, "Too many wrong attempts. Try again in 15 minutes or reset your password.")
    if not check_password(body.password, user["passwordHash"]):
        u = db.users.find_one_and_update({"_id": user["_id"]}, {"$inc": {"security.failedLoginCount": 1}}, return_document=ReturnDocument.AFTER)
        lock = now() + timedelta(minutes=settings.lock_minutes) if u["security"]["failedLoginCount"] >= settings.max_failed_logins else None
        if lock:
            db.users.update_one({"_id": user["_id"]}, {"$set": {"security.failedLoginCount": 0, "security.lockedUntil": lock}})
        audit(db, user, "auth.login_failed", "auth", "user", user["_id"], {"locked": bool(lock)}, info)
        raise HTTPException(401, WRONG)
    if admin_page != (user["role"] == "admin"):
        audit(db, user, "auth.wrong_portal", "auth", "user", user["_id"], {"page": "admin" if admin_page else "public"}, info)
        raise HTTPException(403, "This page is only for administrators. Use the normal login page." if admin_page
                            else "Administrators sign in on the admin login page.")
    return _enter(db, user, response, info, body.remember, "password")


def _enter(db: Database, user: dict, response: Response, info: dict, remember: bool, method: str) -> dict:
    """The checks after somebody has proved who they are, then a new session."""
    if user["status"] == "pending_verification":
        raise HTTPException(403, "Please verify your account with the code we sent before logging in.")
    if user["status"] != "active":
        raise HTTPException(403, "This account is not active. Contact support.")
    if user["role"] == "admin":
        adm = db.administrators.find_one({"userId": user["_id"]})
        if not adm or adm["status"] != "active":
            raise HTTPException(403, "This admin account is turned off. Ask the Super Admin to turn it on.")
    if user["role"] != "admin" and platform(db)["maintenance"]:
        raise HTTPException(503, "The platform is under maintenance. Please try again later.")
    if two_factor.is_on(user) and method not in ("app", "recovery"):
        return {"twoFactor": True, "ticket": two_factor.ticket(user, remember)}
    db.users.update_one({"_id": user["_id"]}, {"$set": {"security.failedLoginCount": 0, "security.lockedUntil": None, "security.lastLoginAt": now()}})
    audit(db, user, "auth.login", "auth", "user", user["_id"], {"method": method} if method != "password" else None, info)
    return A.issue_session(db, response, user, info["userAgent"], remember)


class TwoFactorLoginIn(BaseModel):
    ticket: str = Field(max_length=1000)
    code: str = Field(min_length=6, max_length=20)


class TwoFactorCodeIn(BaseModel):
    code: str = Field(min_length=6, max_length=20)


class TwoFactorPasswordIn(BaseModel):
    password: str = Field(min_length=1, max_length=128)


@router.post("/2fa/login", dependencies=[Depends(rate_limit("2fa", 20, 600))])
def two_factor_login(body: TwoFactorLoginIn, request: Request, response: Response, db: Database = Depends(get_db)):
    """The second step of a login: the code from the authenticator app, or a recovery code."""
    t = two_factor.read_ticket(body.ticket)
    user = db.users.find_one({"_id": oid(t["sub"], "Account"), "deletedAt": None})
    if not user or user["security"]["tokenVersion"] != t["tv"] or not two_factor.is_on(user):
        raise HTTPException(401, "This took too long. Please log in again.")
    info = client_info(request)
    try:
        method = two_factor.check(db, user, body.code)
    except HTTPException:
        audit(db, user, "auth.2fa_failed", "auth", "user", user["_id"], None, info)
        raise
    return _enter(db, user, response, info, t["rem"], method)


@router.post("/2fa/setup", dependencies=[Depends(rate_limit("2fa", 20, 600))])
def two_factor_setup(body: TwoFactorPasswordIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """A new secret for the authenticator app. Nothing changes until a code from the app confirms it."""
    if user.get("passwordSet") is False or not check_password(body.password, user["passwordHash"]):
        raise HTTPException(400, "Your current password is not correct.")
    return two_factor.start(db, user)


@router.post("/2fa/enable", dependencies=[Depends(rate_limit("2fa", 20, 600))])
def two_factor_enable(body: TwoFactorCodeIn, request: Request, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Turns it on. The recovery codes are shown this one time."""
    codes = two_factor.confirm(db, user, body.code)
    audit(db, user, "auth.2fa_on", "auth", "user", user["_id"], None, client_info(request))
    return {"recoveryCodes": codes}


@router.post("/2fa/disable", dependencies=[Depends(rate_limit("2fa", 20, 600))])
def two_factor_disable(body: TwoFactorPasswordIn, request: Request, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if not two_factor.is_on(user) or user.get("passwordSet") is False or not check_password(body.password, user["passwordHash"]):
        raise HTTPException(400, "Your current password is not correct.")
    db.users.update_one({"_id": user["_id"]}, {"$set": {"twoFactor": None, "updatedAt": now()}})
    audit(db, user, "auth.2fa_off", "auth", "user", user["_id"], None, client_info(request))
    return {"off": True}


@router.get("/options")
def options():
    """What the login page may offer."""
    return {"googleClientId": settings.google_client_id or None}


@router.post("/google", dependencies=[Depends(rate_limit("login", 20, 60))])
def google_login(body: GoogleIn, request: Request, response: Response, db: Database = Depends(get_db)):
    """Signs in with a token from Google, or opens a citizen account. Lawyers register with their licence, administrators with a password."""
    if not settings.google_client_id:
        raise HTTPException(503, "Google sign-in is not available yet. Please use your email or phone.")
    g = google.read(body.credential)
    if not g:
        raise HTTPException(401, "Google could not confirm this sign-in. Please try again.")
    info = client_info(request)
    user = db.users.find_one({"googleId": g["sub"]})
    if not user:
        user = db.users.find_one({"email": g["email"]})
        if user and user["role"] == "admin":
            raise HTTPException(403, "Administrators sign in on the admin login page.")
        if user and not user.get("emailVerifiedAt"):
            # somebody may have typed this address without owning it, so the two are not joined without the password
            raise HTTPException(409, "An account with this email already exists. Please log in with its password.")
        if user and not user.get("deletedAt"):
            db.users.update_one({"_id": user["_id"]}, {"$set": {"googleId": g["sub"], "updatedAt": now()}})
            audit(db, user, "auth.google_linked", "auth", "user", user["_id"], None, info)
    if user and (user.get("deletedAt") or user["role"] == "admin"):
        raise HTTPException(403, "This account is not active. Contact support.")
    if not user:
        if not platform(db)["citizenSignup"]:
            raise HTTPException(403, "New citizen registrations are closed at the moment. Please try again later.")
        name = g["name"] if len(g["name"]) >= 2 else "Citizen"
        t = now()
        user = _insert_user(db, {**_new_user(CitizenIn.model_construct(fullName=name, email=g["email"], phone=None, password=secrets.token_urlsafe(48), city=None, acceptTerms=True), "citizen", "active"),
                                 "googleId": g["sub"], "passwordSet": False, "emailVerifiedAt": t})
        audit(db, user, "user.register", "auth", "user", user["_id"], {"role": "citizen", "method": "google"}, info)
    return _enter(db, user, response, info, body.remember, "google")


@router.post("/refresh")
def refresh(request: Request, response: Response, db: Database = Depends(get_db), ala_rt: str | None = Cookie(None)):
    return A.rotate_session(db, response, request.cookies.get(settings.refresh_cookie) or ala_rt, client_info(request)["userAgent"])


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Database = Depends(get_db)):
    scheme, _, access = (request.headers.get("authorization") or "").partition(" ")
    A.revoke_refresh(db, request.cookies.get(settings.refresh_cookie), access if scheme.lower() == "bearer" else None)
    A.clear_cookie(response)
    response.status_code = 204
    return response


@router.post("/logout-all", status_code=204)
def logout_all(response: Response, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    A.revoke_all(db, user["_id"])
    A.clear_cookie(response)
    audit(db, user, "auth.logout_all", "auth", "user", user["_id"])
    response.status_code = 204
    return response


@router.get("/me")
def me(user: dict = Depends(current_user), db: Database = Depends(get_db)):
    return A.public_user(db, user)


@router.post("/password/forgot", dependencies=[Depends(rate_limit("forgot", 10, 600))])
def forgot(body: IdentIn, db: Database = Depends(get_db)):
    """Same answer whether or not the account exists (no account enumeration)."""
    if not settings.can_deliver_codes:
        raise HTTPException(503, "Password reset by email is not available yet. Please contact support.")
    user = A.find_by_identifier(db, body.identifier)
    res = {"message": "If an account exists, a reset code has been sent.", "expiresInMinutes": settings.code_minutes}
    if user and user["status"] in ("active", "pending_verification"):
        sent = A.send_code(db, user, "reset_password")
        if "devCode" in sent:
            res["devCode"] = sent["devCode"]
    return res


@router.post("/password/verify-code", dependencies=[Depends(rate_limit("code", 20, 600))])
def verify_reset_code(body: CodeIn, db: Database = Depends(get_db)):
    user = A.find_by_identifier(db, body.identifier)
    if not user:
        raise HTTPException(400, "That code is not correct. Check the message and try again.")
    A.check_code(db, user, "reset_password", body.code, consume=False)
    return {"valid": True}


@router.post("/password/reset", dependencies=[Depends(rate_limit("code", 20, 600))])
def reset_password(body: ResetIn, request: Request, db: Database = Depends(get_db)):
    user = A.find_by_identifier(db, body.identifier)
    if not user:
        raise HTTPException(400, "That code is not correct. Check the message and try again.")
    A.check_code(db, user, "reset_password", body.code, consume=True)
    db.users.update_one({"_id": user["_id"]}, {"$set": {"passwordHash": hash_password(body.newPassword), "passwordSet": True, "security.mustChangePassword": False, "security.passwordChangedAt": now(),
                                                         "security.failedLoginCount": 0, "security.lockedUntil": None, "updatedAt": now()}})
    A.revoke_all(db, user["_id"])
    audit(db, user, "auth.password_reset", "auth", "user", user["_id"], None, client_info(request))
    return {"reset": True}


class EmailIn(BaseModel):
    currentPassword: str = Field(min_length=1, max_length=128)
    newEmail: EmailStr


@router.post("/email/change", dependencies=[Depends(rate_limit("email-change", 10, 600))])
def change_email(body: EmailIn, request: Request, response: Response, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Changes the address a person signs in with. Needs the password, and signs out every other device."""
    if user.get("passwordSet") is False or not check_password(body.currentPassword, user["passwordHash"]):
        raise HTTPException(400, "Your current password is not correct.")
    new = str(body.newEmail).strip().lower()
    if new == user["email"]:
        raise HTTPException(422, "This is already your email address.")
    try:
        db.users.update_one({"_id": user["_id"]}, {"$set": {"email": new, "emailVerifiedAt": None, "updatedAt": now()}})
    except DuplicateKeyError:
        raise HTTPException(409, "This email is used by another account.")
    # a reset code sent to the old address must not work any more
    db.auth_tokens.update_many({"userId": user["_id"], "usedAt": None, "revokedAt": None}, {"$set": {"revokedAt": now()}})
    A.revoke_all(db, user["_id"])
    audit(db, user, "auth.email_change", "auth", "user", user["_id"], {"from": user["email"], "to": new}, client_info(request))
    fresh = db.users.find_one({"_id": user["_id"]})
    return A.issue_session(db, response, fresh, client_info(request)["userAgent"])


@router.post("/password/change", dependencies=[Depends(rate_limit("pw-change", 10, 600))])
def change_password(body: ChangeIn, request: Request, response: Response, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if user.get("passwordSet") is not False and not check_password(body.currentPassword, user["passwordHash"]):
        raise HTTPException(400, "Your current password is not correct.")
    if check_password(body.newPassword, user["passwordHash"]):
        raise HTTPException(422, "Choose a password that is different from the current one.")
    db.users.update_one({"_id": user["_id"]}, {"$set": {"passwordHash": hash_password(body.newPassword), "passwordSet": True, "security.mustChangePassword": False, "security.passwordChangedAt": now(), "updatedAt": now()}})
    A.revoke_all(db, user["_id"])
    audit(db, user, "auth.password_change", "auth", "user", user["_id"], None, client_info(request))
    fresh = db.users.find_one({"_id": user["_id"]})
    return A.issue_session(db, response, fresh, client_info(request)["userAgent"])
