"""AI Legal Advisor and Analyzer: REST API on MongoDB.  Run:  uvicorn app.main:app --port 8000"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import DuplicateKeyError, PyMongoError, ServerSelectionTimeoutError, WriteError

from . import db as database
from .config import settings
from .routers import admin, ai, appointments, auth, cases, conversations, documents, kb, lawyers, notifications, payments, reviews, users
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
                log.warning("First Super Admin created from INITIAL_ADMIN_EMAIL. Now remove INITIAL_ADMIN_PASSWORD from .env.")
        except ValueError as e:
            log.error("INITIAL_ADMIN_PASSWORD was refused, no Super Admin created: %s", e)
    except ServerSelectionTimeoutError:
        log.error("MongoDB is not reachable at %s. Start the MongoDB service.", settings.mongodb_host)
    yield
    database.close()


app = FastAPI(title="AI Legal Advisor and Analyzer API", version="1.0.0", lifespan=lifespan,
              docs_url=None if settings.is_production else "/api/docs", openapi_url=None if settings.is_production else "/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
                   allow_credentials=True, allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"])


@app.middleware("http")
async def secure_headers(request: Request, call_next):
    r = await call_next(request)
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
async def db_error(_: Request, e: PyMongoError):
    log.exception("Database error")
    return JSONResponse({"detail": "Something went wrong. Please try again."}, 500)


for r in (auth, users, lawyers, cases, documents, conversations, appointments, ai, payments, notifications, reviews, admin, kb):
    app.include_router(r.router)


@app.get("/api/health", tags=["system"])
def health():
    try:
        database.ping()
        return {"ok": True, "env": settings.app_env, "paymentGateway": bool(settings.payment_provider), "aiGeneration": "client-prototype"}
    except PyMongoError:
        return JSONResponse({"ok": False, "env": settings.app_env, "detail": "The database is not reachable"}, 503)
