"""Speed of the server with several people at once. Local test environment only.

    python qa/load.py [people] [seconds]        default: 20 people for 15 seconds"""
import json
import re
import statistics
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE, PEOPLE, SECONDS = "http://127.0.0.1:8001", int(sys.argv[1]) if len(sys.argv) > 1 else 20, int(sys.argv[2]) if len(sys.argv) > 2 else 15
DOC = (Path(__file__).parents[1] / "TEST_ACCOUNTS_AND_ACCESS.md").read_text(encoding="utf-8")


def call(method, path, token=None, body=None):
    q = urllib.request.Request(BASE + path, json.dumps(body).encode() if body else None, {"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})}, method=method)
    t = time.perf_counter()
    try:
        with urllib.request.urlopen(q, timeout=30) as r:
            return r.status, (time.perf_counter() - t) * 1000, r.read()
    except urllib.error.HTTPError as e:
        return e.code, (time.perf_counter() - t) * 1000, b""
    except OSError:
        return 0, (time.perf_counter() - t) * 1000, b""


pw = re.search(r"\| ali@example\.com \| `([^`]+)`", DOC)[1]
token = json.loads(call("POST", "/api/auth/login", body={"identifier": "ali@example.com", "password": pw})[2])["accessToken"]
WORK = [("My cases", "GET", "/api/cases", None), ("Notifications", "GET", "/api/notifications", None), ("Lawyers", "GET", "/api/lawyers", None), ("Laws", "GET", "/api/laws?limit=100", None),
        ("Ask the assistant", "POST", "/api/ai/ask", {"question": "My landlord wants me to leave the shop", "place": "punjab"})]
call(*WORK[-1][1:3], token, WORK[-1][3])      # the first question builds the search index
times, codes, stop, lock = {w[0]: [] for w in WORK}, {}, time.time() + SECONDS, threading.Lock()


def person(n):
    i = n
    while time.time() < stop:
        name, m, p, b = WORK[i % len(WORK)]
        code, ms, _ = call(m, p, token, b)
        with lock:
            times[name].append(ms)
            codes[code] = codes.get(code, 0) + 1
        i += 1
        time.sleep(.2)      # a person does not click without a pause


threads = [threading.Thread(target=person, args=(n,)) for n in range(PEOPLE)]
[t.start() for t in threads]
[t.join() for t in threads]
print(f"{PEOPLE} people, {SECONDS} s, {sum(codes.values())} requests, answers by status: {codes}")
for name, t in times.items():
    t.sort()
    print(f"{name:20} {len(t):5} requests   middle {statistics.median(t):6.0f} ms   95 % under {t[int(len(t) * .95) - 1]:6.0f} ms   slowest {t[-1]:6.0f} ms")
sys.exit(any(c == 0 or c >= 500 for c in codes))
