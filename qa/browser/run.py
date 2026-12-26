"""Runs all browser tests on a throwaway local database and writes qa/results/browser_report.html.

    backend\\.venv\\Scripts\\python qa/browser/run.py [suite …]          (the website must be built first: npm run build)

It starts its own server (8021) and websites (5291 and, when admin-panel/ exists, 5292) and stops them at the end.
The database insaaf_e2e on this computer is emptied first. No other database is touched."""
import html
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACK, OUT = ROOT / "backend", ROOT / "qa" / "results"
VENV = BACK / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
PY = str(VENV) if VENV.exists() else sys.executable
SUITES = ["super_admin", "operations", "library", "documents", "messages"]
CHOSEN = [s for s in SUITES if s in sys.argv[1:]]            # none named: everything, with the older checks
sys.path.insert(0, str(BACK))


def main():
    import base64
    import secrets
    env = {**os.environ, "MONGODB_URI": "mongodb://127.0.0.1:27017", "MONGODB_DB": "insaaf_e2e", "APP_ENV": "development", "STORAGE_PROVIDER": "gridfs", "DEV_EXPOSE_CODES": "true",
           "JWT_SECRET": secrets.token_urlsafe(48), "DATA_KEY": base64.b64encode(os.urandom(32)).decode(), "CORS_ORIGINS": "http://localhost:5291", "OUTBOX_DIR": str(OUT / "outbox"),
           "SUPER_ADMIN_EMAIL": "", "SUPER_ADMIN_PASSWORD": "", "PYTHONIOENCODING": "utf-8"}
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob("*.json"):
        f.unlink()
    run = lambda *a, **k: subprocess.run([PY, *a], cwd=BACK, env={**env, **k}, check=True, capture_output=True)      # noqa: E731
    run("-c", "from app.config import settings as s; from app.db import client; assert s.mongodb_host == '127.0.0.1:27017' and s.mongodb_db == 'insaaf_e2e'; client().drop_database('insaaf_e2e')")
    run("-m", "scripts.qa_fixture", "super-admin", "--email", "qa.super.1@example.com", "--password", "Qa@test2026")
    run("-m", "scripts.seed_super_admin", SUPER_ADMIN_EMAIL="seed.boss@example.com", SUPER_ADMIN_PASSWORD="Start@123456")
    run("-m", "scripts.load_laws")
    # only in this throwaway database: the property and family laws count as verified
    run("-c", "from app.db import get_db; get_db().legal_sources.update_many({'legalArea': {'$ne': 'general'}}, {'$set': {'status': 'verified'}})")
    node = shutil.which("node")
    vite = [node, str(ROOT / "node_modules" / "vite" / "bin" / "vite.js"), "preview", "--strictPort", "--port"]
    web = {**os.environ, "VITE_API_TARGET": "http://127.0.0.1:8021"}
    panel = ROOT / "admin-panel"
    started = [subprocess.Popen([PY, "-m", "uvicorn", "app.main:app", "--port", "8021"], cwd=BACK, env=env, stdout=(OUT / "server.log").open("w"), stderr=subprocess.STDOUT), subprocess.Popen([*vite, "5291"], cwd=ROOT, env=web, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)]
    if (panel / "dist").exists():
        started.append(subprocess.Popen([*vite, "5292"], cwd=panel, env=web, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen("http://localhost:5291/api/health", timeout=2)
                break
            except OSError:
                time.sleep(.5)
        qa = {**os.environ, "QA_ADMIN_SITE": "http://localhost:5292" if len(started) == 3 else "http://localhost:5291", "QA_OUT": str(OUT), "PYTHONIOENCODING": "utf-8"}
        shots = OUT / "flows"
        shots.mkdir(exist_ok=True)
        flow = lambda f, *a: subprocess.Popen([sys.executable, str(ROOT / "qa" / f), "http://localhost:5291", str(shots), *a], env=qa, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8")      # noqa: E731
        extra = {}

        def one(s):
            try:
                subprocess.run([sys.executable, str(Path(__file__).with_name(f"{s}.py"))], env=qa, timeout=100)
            except subprocess.TimeoutExpired:
                pass                                 # reported below as not finished

        def older():
            extra["flows"] = flow("qa_flows.py").communicate(timeout=120)[0]                  # makes the accounts that the page check uses
            for w in ("user", "lawyer", "admin"):
                extra[f"pages_{w}"] = flow("qa_pages.py", w).communicate(timeout=120)[0]

        with ThreadPoolExecutor(2) as pool:          # two browsers at a time: more of them slow an ordinary computer down so much that checks fail
            jobs = [*([] if CHOSEN else [pool.submit(older)]), *[pool.submit(one, s) for s in CHOSEN or SUITES]]
        [j.result() for j in jobs]
    finally:
        for p in started:
            p.terminate()
    rows = []
    for s in CHOSEN or SUITES:
        f = OUT / f"{s}.json"
        rows += json.loads(f.read_text(encoding="utf-8")) if f.exists() else [{"suite": s, "test": "the whole file", "result": "Not Tested", "info": "it did not finish"}]
    for s, text in extra.items():
        found = re.findall(r"^(PASS|FAIL) (.+)$", text, re.M)
        rows += [{"suite": s, "test": t.strip()[:120], "result": "Passed" if r == "PASS" else "Failed", "info": "" if r == "PASS" else t[:300]} for r, t in found] or [{"suite": s, "test": "the whole file", "result": "Failed", "info": text[-300:]}]
        print(s, sum(r == "PASS" for r, _ in found), "of", len(found), *[f"\n  FAIL {t[:300]}" for r, t in found if r == "FAIL"], *[f"\n  {x[:250]}" for x in text.split("\n") if x.strip() and not x.startswith(("PASS", "FAIL"))][-6:])
    good = sum(r["result"] == "Passed" for r in rows)
    cells = "".join(f"<tr class='{r['result'].split()[0]}'><td>{r['suite']}</td><td>{html.escape(r['test'])}</td><td>{r['result']}</td><td>{html.escape(r['info'])}</td></tr>" for r in rows)
    (OUT / "browser_report.html").write_text(f"<!doctype html><meta charset=utf-8><title>Browser tests</title><style>body{{font:15px sans-serif;margin:30px}}td,th{{border:1px solid #ccc;padding:6px 10px;text-align:left}}table{{border-collapse:collapse}}.Failed,.Not{{background:#fde2e2}}</style><h1>Browser tests</h1><p>{time.strftime('%d %B %Y, %H:%M')}. Passed: {good} of {len(rows)}.</p><table><tr><th>Part</th><th>Test</th><th>Result</th><th>Details</th></tr>{cells}</table>", encoding="utf-8")
    print(f"\n{good} of {len(rows)} passed. Report: {OUT / 'browser_report.html'}")
    sys.exit(good != len(rows))


if __name__ == "__main__":
    main()
