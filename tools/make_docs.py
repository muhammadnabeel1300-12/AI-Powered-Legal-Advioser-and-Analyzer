"""Writes docs/API_DOCUMENTATION.md and docs/DATABASE_SCHEMA.md from the code, so they are always what the server really does.

    cd backend, then  .venv\\Scripts\\python ..\\tools\\make_docs.py      (reads the code only, no database is opened)"""
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
os.environ.update({"JWT_SECRET": "x" * 40, "APP_ENV": "development"})
from fastapi.routing import APIRoute  # noqa: E402

from app import schema  # noqa: E402
from app.main import app  # noqa: E402

GROUPS = {"/api/auth": "Accounts and login", "/api/users": "My account", "/api/lawyers": "Lawyers", "/api/cases": "Cases", "/api/documents": "Documents", "/api/conversations": "Requests and messages", "/api/appointments": "Appointments",
          "/api/ai": "AI Assistant", "/api/laws": "Law library", "/api/complaints": "Complaints", "/api/payments": "Payment records", "/api/subscriptions": "Payment records", "/api/notifications": "Notifications", "/api/reviews": "Reviews",
          "/api/admin/kb": "Administrator: laws", "/api/admin/complaints": "Administrator: complaints", "/api/admin/documents": "Administrator: documents and system", "/api/admin/system": "Administrator: documents and system", "/api/admin": "Administrator: users, lawyers and settings"}


def routes():
    seen = []
    for r in app.routes:
        for x in (r.original_router.routes if hasattr(r, "original_router") else [r]):
            if isinstance(x, APIRoute):
                seen.append(x)
    return seen


def access(route) -> str:
    names, limits, perms = set(), [], []

    def walk(d):
        for x in d.dependencies:
            f = x.call
            q, cells = getattr(f, "__qualname__", ""), dict(zip(getattr(getattr(f, "__code__", None), "co_freevars", ()), [c.cell_contents for c in getattr(f, "__closure__", None) or ()]))
            names.add(q.split(".")[0])
            if q.startswith("require_role"):
                names.update(f"role:{r}" for r in cells["roles"])
            if q.startswith("require_permission"):
                perms.append(cells["code"])
            if q.startswith("rate_limit"):
                limits.append(f"{cells['limit']} in {cells['seconds'] // 60} min")
            walk(x)
    walk(route.dependant)
    roles = {n[5:] for n in names if n.startswith("role:")}
    who = "Super Admin" if "super_admin" in names else f"Admin with `{perms[0]}`" if perms else "Admin" if roles == {"admin"} else "Approved lawyer" if "verified_lawyer" in names else " or ".join(sorted(x.capitalize() for x in roles)) if roles else "Logged in" if "current_user" in names else "Everyone"
    return who + (f" ({limits[0]} per address)" if limits else "")


def api():
    groups: dict = {}
    for r in routes():
        g = next((v for k, v in sorted(GROUPS.items(), key=lambda x: -len(x[0])) if r.path.startswith(k)), "Other")
        for m in sorted(r.methods - {"HEAD"}):
            body = r.body_field
            t = getattr(getattr(body, "field_info", None), "annotation", None) if body else None
            fields = ", ".join(f"{n}{'' if f.is_required() else '?'}" for n, f in t.model_fields.items()) if hasattr(t, "model_fields") else ""
            text = re.split(r"(?<=[.])\s", " ".join((r.endpoint.__doc__ or r.endpoint.__name__.replace("_", " ").capitalize()).split()))[0]
            groups.setdefault(g, []).append(f"| `{m} {r.path}` | {access(r)} | {text.replace('|', '/')} | {fields} |")
    n = sum(map(len, groups.values()))
    out = f"""# API documentation

Made from the code by `tools/make_docs.py`. {n} endpoints. A development server also shows them with forms at `/api/docs` (switched off on the live server).

## Rules for all requests

- Address: the website's own address plus `/api`. JSON in and out, times in UTC (ISO 8601), money in whole paisa.
- Login: send `Authorization: Bearer <accessToken>`. The token lives 15 minutes; `POST /api/auth/refresh` gives a new one with the httpOnly cookie.
- Lists: `?page=1&limit=20` (at most 100) and the answer `{{items, total, page, pages}}`.
- Errors: `{{"detail": "a readable sentence"}}`, and for forms `fields` with one sentence per field. Submitted values are never repeated.
- Codes: 400 not possible, 401 log in, 403 not allowed, 404 not found (also for records of other people), 409 already exists, 413 too large, 415 wrong file type, 422 wrong input, 429 too many requests, 503 database or service not available.
- Every answer has an `X-Request-Id`. An administrator finds a server error by this number on the System page.

In the tables, `?` marks a field that may be left out.
"""
    for g in dict.fromkeys([*GROUPS.values(), "Other"]):
        if g in groups:
            out += f"\n## {g}\n\n| Endpoint | Who | What it does | Body |\n|---|---|---|---|\n" + "\n".join(groups[g]) + "\n"
    (ROOT / "docs" / "API_DOCUMENTATION.md").write_text(out, encoding="utf-8")
    return n


def kind(s: dict) -> tuple[str, str]:
    t = s.get("bsonType", "")
    t = [t] if isinstance(t, str) else list(t)
    null = "null" in t or None in s.get("enum", [])
    name = "/".join(x for x in t if x != "null") or ("string" if "enum" in s else "any")
    rule = []
    if "enum" in s:
        rule.append(", ".join(f"`{x}`" for x in s["enum"] if x is not None))
    lo, hi = s.get("minLength", s.get("minimum")), s.get("maxLength", s.get("maximum"))
    if lo is not None or hi is not None:
        rule.append(f"{lo if lo is not None else 0} to {hi}" if hi is not None else f"at least {lo}")
    if "pattern" in s:
        rule.append(f"pattern `{s['pattern']}`".replace("|", "\\|"))
    if "properties" in s:
        rule.append("{" + ", ".join(s["properties"]) + "}")
    if isinstance(s.get("items"), dict):
        i = s["items"]
        rule.append("list of " + ("{" + ", ".join(i["properties"]) + "}" if "properties" in i else kind(i)[0] + (": " + kind(i)[1] if kind(i)[1] else "")))
    return name, "; ".join(rule) + (" (may be empty)" if null else "")


def database():
    out = f"""# Database schema

Made from `backend/app/schema.py` by `tools/make_docs.py`. {len(schema.V)} collections. MongoDB itself refuses a record that breaks these rules (`validationLevel: strict`), not only the server. **R** = required.

`python -m scripts.init_db` (in `backend`) creates or updates collections, rules and indexes. It never deletes a record.
"""
    for c, v in schema.V.items():
        v = v.get("$jsonSchema", v)
        req = set(v.get("required", []))
        out += f"\n## {c}\n\n| Field | Type | R | Rules |\n|---|---|---|---|\n"
        for f, s in v.get("properties", {}).items():
            t, r = kind(s)
            out += f"| {f} | {t} | {'R' if f in req else ''} | {r} |\n"
        idx = [i.document for i in schema.IX.get(c, [])]
        if idx:
            out += "\nIndexes: " + "; ".join(f"`{i['name']}` ({', '.join(i['key'])}{', unique' if i.get('unique') else ''}{', deletes itself' if 'expireAfterSeconds' in i else ''})" for i in idx) + "\n"
    (ROOT / "docs" / "DATABASE_SCHEMA.md").write_text(out, encoding="utf-8")


if __name__ == "__main__":
    print(api(), "endpoints")
    database()
    print(len(schema.V), "collections")
