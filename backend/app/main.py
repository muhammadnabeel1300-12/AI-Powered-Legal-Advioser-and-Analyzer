"""AI Legal Advisor and Analyzer: REST API on MongoDB.  Run:  uvicorn app.main:app --port 8000"""
import logging
import secrets
import time
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import DuplicateKeyError, PyMongoError, ServerSelectionTimeoutError, WriteError

from . import db as database
from .config import settings
from .routers import admin, ai, appointments, auth, cases, complaints, conversations, documents, kb, lawyers, notifications, payments, reviews, system, users
from .schema import ensure_schema, seed_rbac
from .services.admin_setup import ensure_initial_admin
from .utils import now

log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        db = database.get_db()
        database.ping()
        if settings.auto_setup:
            ensure_schema(db)        # idempotent: collections, validators, indexes
            seed_rbac(db, now())     # roles and permissions reference data
        log.info("MongoDB ready: %s", settings.mongodb_db)
        try:
            if ensure_initial_admin(db, settings.initial_admin_email, settings.initial_admin_password, settings.initial_admin_name):
                log.warning("First Super Admin created from SUPER_ADMIN_EMAIL. Now remove SUPER_ADMIN_PASSWORD from .env.")
        except ValueError as e:
            log.error("SUPER_ADMIN_PASSWORD was refused, no Super Admin created: %s", e)
    except ServerSelectionTimeoutError:
        log.error("MongoDB is not reachable at %s. Start the MongoDB service.", settings.mongodb_host)
    yield
    database.close()


app = FastAPI(title="AI Legal Advisor and Analyzer API", version="1.0.0", lifespan=lifespan,
              docs_url=None if settings.is_production else "/api/docs", openapi_url=None if settings.is_production else "/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
                   allow_credentials=True, allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"])


def record_error(rid: str, method: str, path: str, error: str):
    try:
        t = now()
        database.get_db().server_errors.insert_one({"requestId": rid, "method": method, "path": path[:200], "error": error[:200], "at": t, "expiresAt": t + timedelta(days=30)})
    except PyMongoError:
        log.warning("Request %s: the error could not be stored", rid)


@app.middleware("http")
async def secure_headers(request: Request, call_next):
    rid, t0 = secrets.token_hex(8), time.perf_counter()
    try:
        r = await call_next(request)
    except Exception as e:                                   # a fault nobody handled: a readable answer, and a record for the System page
        log.exception("Request %s failed", rid)
        request.state.error = type(e).__name__
        r = JSONResponse({"detail": "Something went wrong. Please try again."}, 500)
    route = getattr(request.scope.get("route"), "path", None) or "(unknown address)"      # the pattern, so no id or name is written down
    if r.status_code >= 500:
        await run_in_threadpool(record_error, rid, request.method, route, getattr(request.state, "error", f"HTTP {r.status_code}"))
    ms = (time.perf_counter() - t0) * 1000
    if request.url.path.startswith("/api") and request.url.path != "/api/health":
        log.info("%s %s %s %d %.0f ms", rid, request.method, route, r.status_code, ms)
    r.headers["X-Request-Id"] = rid
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["X-Frame-Options"] = "DENY"
    r.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api") and "Cache-Control" not in r.headers:
        r.headers["Cache-Control"] = "no-store"
    return r


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, e: RequestValidationError):
    """One readable sentence per field. Submitted values (passwords!) are never echoed back."""
    fields = {}
    for err in e.errors():
        name = str(err["loc"][-1]) if err["loc"] else "form"
        fields.setdefault(name, err["msg"].removeprefix("Value error, "))
    first = next(iter(fields.items()))
    return JSONResponse({"detail": first[1] if first[0] in ("body", "form") else f"{first[0]}: {first[1]}", "fields": fields}, 422)


@app.exception_handler(DuplicateKeyError)
async def duplicate(_: Request, e: DuplicateKeyError):
    return JSONResponse({"detail": "This record already exists."}, 409)


@app.exception_handler(WriteError)
async def write_error(_: Request, e: WriteError):
    if e.code == 121:                    # document failed the collection's $jsonSchema validator
        log.warning("Schema validation failed: %s", e.details.get("errInfo") if e.details else e)
        return JSONResponse({"detail": "The data did not pass validation."}, 422)
    log.exception("Database write error")
    return JSONResponse({"detail": "Something went wrong while saving. Please try again."}, 500)


@app.exception_handler(ServerSelectionTimeoutError)
async def db_down(_: Request, e: ServerSelectionTimeoutError):
    return JSONResponse({"detail": "The database is not reachable. Please try again shortly."}, 503)


@app.exception_handler(PyMongoError)
async def db_error(req: Request, e: PyMongoError):
    req.state.error = type(e).__name__
    log.exception("Database error")
    return JSONResponse({"detail": "Something went wrong. Please try again."}, 500)


for r in (auth, users, lawyers, cases, documents, conversations, appointments, ai, payments, notifications, reviews, admin, kb, complaints, system):
    app.include_router(r.router)


@app.get("/api/health", tags=["system"])
def health():
    try:
        database.ping()
        return {"ok": True, "env": settings.app_env, "paymentGateway": bool(settings.payment_provider), "aiGeneration": "law-search"}
    except PyMongoError:
        return JSONResponse({"ok": False, "env": settings.app_env, "detail": "The database is not reachable"}, 503)
