"""Runs the API collection with Newman against the local test environment (start-test-env.bat, port 8001).
The administrator's password is read from TEST_ACCOUNTS_AND_ACCESS.md, so it is not written anywhere else."""
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8001"
if not re.match(r"http://(127\.0\.0\.1|localhost)[:/]", base + "/"):
    sys.exit("The collection makes and deletes accounts, so it runs only on this computer.")
pw = re.search(r"\| admin@example\.com \| `([^`]+)`", (ROOT / "TEST_ACCOUNTS_AND_ACCESS.md").read_text(encoding="utf-8"))[1]
out = ROOT / "qa" / "results"
out.mkdir(exist_ok=True)
sys.exit(subprocess.run([shutil.which("npx"), "--yes", "newman@6", "run", str(Path(__file__).with_name("insaaf.postman_collection.json")), "--env-var", f"baseUrl={base}", "--env-var", f"adminPassword={pw}",
                         "--reporters", "cli,junit", "--reporter-junit-export", str(out / "api_report.xml"), "--color", "off"]).returncode)
