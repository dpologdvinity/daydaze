"""Submit the staged requests within the expiring Meshy balance and record terminal jobs."""
from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo
import fcntl
import json
import sys
import time
import urllib.error

from pilot import api_call, append, balance_path, generation, make_request, root, rows

terminal = {"SUCCEEDED", "FAILED", "CANCELED", "EXPIRED"}
initial_monthly = 2285
initial_permanent = 1500
initial_reset = 1797406759000
stop_at = datetime(2026, 12, 16, 0, 30, tzinfo=ZoneInfo("America/New_York")).timestamp()

def read_log(filename):
    path = root / filename
    return [json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []

def poll(jobs, statuses):
    for job in jobs:
        if statuses.get(job["id"], {}).get("status") in terminal:
            continue
        try:
            result = api_call("/openapi/v2/tasks/" + job["id"])
        except (urllib.error.URLError, TimeoutError) as error:
            print("status read deferred", job["name"], type(error).__name__, flush=True)
            continue
        record = {
            "name": job["name"], "id": job["id"], "status": result["status"],
            "consumed_credits": result.get("consumed_credits"),
        }
        if record["status"] in terminal:
            append(record, "statuses.jsonl")
            print("finished", job["name"], record["status"], record["consumed_credits"], flush=True)
        statuses[job["id"]] = record

def submit(row, balance):
    group, name, cost, faces, detail = row
    request = make_request(detail, cost, faces)
    append({"event": "submit_attempt", "name": name, "request": request, "balance_before": balance})
    try:
        result = api_call(generation, request)
    except urllib.error.HTTPError as error:
        message = error.read(500).decode(errors="replace")
        if error.code == 429:
            append({"event": "throttled", "name": name, "http": 429})
            return None, int(error.headers.get("Retry-After") or 15)
        append({"event": "rejected", "name": name, "http": error.code})
        raise SystemExit(f"Meshy rejected {name}: HTTP {error.code}: {message}")
    except (urllib.error.URLError, TimeoutError):
        raise SystemExit(f"Acceptance uncertain for {name}; check Meshy tasks before any retry.")
    job = {"group": group, "name": name, "cost": cost, "id": result.get("id") or result["result"], "request": request}
    append(job, "jobs.jsonl")
    print("accepted", name, job["id"], cost, flush=True)
    return job, 0

def run(target):
    jobs = read_log("jobs.jsonl")
    statuses = {status["id"]: status for status in read_log("statuses.jsonl")}
    names = {job["name"] for job in jobs}
    last_poll = 0
    last_reported = None
    hold_until = 0
    while True:
        now = time.time()
        if now - last_poll >= 25:
            poll(jobs, statuses)
            last_poll = time.time()
        balance = api_call(balance_path)
        monthly = min(balance["monthly_credits"], balance["balance"] - initial_permanent)
        state = Counter(statuses.get(job["id"], {}).get("status", "UNKNOWN") for job in jobs)
        snapshot = (monthly, len(jobs), tuple(sorted(state.items())))
        if snapshot != last_reported:
            print("balance", monthly, "expiring", balance["permanent_credits"], "permanent", "jobs", len(jobs), dict(state), flush=True)
            last_reported = snapshot
        if balance["permanent_credits"] != initial_permanent or balance["monthly_resets_at"] != initial_reset:
            raise SystemExit("Meshy wallet changed; rerun downloads without submitting.")
        if not 0 <= monthly <= initial_monthly:
            raise SystemExit("Unexpected expiring balance; check Meshy wallet.")
        remaining_rows = [row for row in rows() if row[1] not in names]
        running = sum(state[key] for key in state if key not in terminal)
        if now >= stop_at or len(jobs) >= target or (not remaining_rows and not running):
            break
        row = next((row for row in remaining_rows if row[2] <= min(monthly, balance["balance"])), None)
        if row is None and not running:
            break
        if row and now >= hold_until and running < 30 and now < stop_at - 20:
            job, delay = submit(row, balance)
            if job:
                jobs.append(job)
                names.add(job["name"])
                statuses[job["id"]] = {"status": "PENDING"}
                updated = api_call(balance_path)
                if updated["permanent_credits"] != initial_permanent or updated["balance"] > balance["balance"] - job["cost"]:
                    # A concurrent refund can temporarily obscure the debit. Pause and
                    # reconcile before sending another paid request.
                    append({"event": "wallet_reconcile", "name": job["name"], "before": balance, "after": updated})
                    raise SystemExit("Debit differed from forecast. Check recorded wallet and task status before resuming.")
            else:
                hold_until = time.time() + delay
        else:
            time.sleep(10)

if __name__ == "__main__":
    with (root / "runner.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        run(int(sys.argv[1]) if len(sys.argv) > 1 else 1000)
