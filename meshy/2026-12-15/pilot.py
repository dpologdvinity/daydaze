"""Submit the first budget-checked Daydaze Meshy request and retain its receipt."""
import datetime
import json
import os
from pathlib import Path
import urllib.error
import urllib.request

root = Path(__file__).parent
api = "https://api.meshy.ai"
generation = "/openapi/v2/text-to-3d"
balance_path = "/openapi/v1/balance"

def api_call(path, data=None):
    req = urllib.request.Request(
        api + path,
        json.dumps(data).encode() if data is not None else None,
        {"Authorization": "Bearer " + os.environ["MESHY_API_KEY"], "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=15) as response:
        return json.load(response)

def make_request(detail, cost, faces):
    base = {
        "prompt": detail + " Single isolated game asset, clean readable silhouette, semi-realistic finished materials, no surrounding scene, no people, no letters, no logos.",
        "target_polycount": faces,
        "target_formats": ["glb"],
        "moderation": True,
    }
    if cost == 5:
        return {**base, "ai_model": "meshy-t2.5", "should_texture": False}
    return {
        **base,
        "ai_model": "meshy-7.5" if cost == 30 else "meshy-t2.5",
        "should_texture": True,
        "texture_model": "meshy-7",
        "should_remesh": cost == 30,
        "topology": "triangle",
        "enable_pbr": True,
        "texture_resolution": "2k",
    }

def append(event, name="events.jsonl"):
    with (root / name).open("a", encoding="utf-8") as log:
        log.write(json.dumps({"at": datetime.datetime.now().astimezone().isoformat(), **event}) + "\n")
        log.flush()
        os.fsync(log.fileno())

def rows():
    for line in (root / "queue.tsv").read_text().splitlines():
        if line:
            group, name, cost, faces, detail = line.split("\t", 4)
            yield group, name, int(cost), int(faces), detail

if __name__ == "__main__":
    assert not (root / "jobs.jsonl").exists()
    group, name, cost, faces, detail = next(rows())
    body = make_request(detail, cost, faces)
    (root / "pilot-request.json").write_text(json.dumps(body, indent=2) + "\n")
    balance = api_call(balance_path)
    assert balance["monthly_credits"] == 2285 and balance["permanent_credits"] == 1500
    append({"event": "submit_attempt", "name": name, "request": body, "balance_before": balance})
    try:
        result = api_call(generation, body)
    except urllib.error.HTTPError as error:
        raise SystemExit(f"Meshy HTTP {error.code}: {error.read(400).decode()}")
    job_id = result.get("id") or result["result"]
    append({"name": name, "group": group, "cost": cost, "id": job_id, "request": body}, "jobs.jsonl")
    print(json.dumps({"name": name, "task": job_id, "status": result.get("status"), "balance": api_call(balance_path)}))
