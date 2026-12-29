"""Download completed Meshy GLBs and previews with hashes and provenance."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
import struct
import sys
import time
import urllib.error
from urllib.parse import urlsplit
import urllib.request

from pilot import api_call, append, root
from run import read_log

class AssetRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def validate_url(url):
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.netloc != "assets.meshy.ai":
        raise ValueError("Meshy returned an unexpected asset host")

def download(url, path):
    if path.exists():
        return
    validate_url(url)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".part")
    with urllib.request.build_opener(AssetRedirect()).open(url, timeout=45) as response, temp.open("wb") as output:
        total = 0
        while chunk := response.read(262144):
            total += len(chunk)
            if total > 64 * 1024 * 1024:
                raise ValueError("source asset exceeds 64 MiB")
            output.write(chunk)
    if path.suffix == ".glb":
        inspect_glb(temp)
    elif temp.stat().st_size == 0:
        raise ValueError("empty preview")
    temp.replace(path)

def inspect_glb(path):
    with path.open("rb") as file:
        magic, version, length, json_size, json_type = struct.unpack("<4sIII4s", file.read(20))
        if magic != b"glTF" or version != 2 or length != path.stat().st_size:
            raise ValueError("invalid GLB header or length")
        if json_type != b"JSON" or not 0 < json_size <= 4 * 1024 * 1024:
            raise ValueError("missing or oversized GLB JSON chunk")
        gltf = json.loads(file.read(json_size))
    if not gltf.get("meshes") or not gltf.get("scenes"):
        raise ValueError("GLB contains no model")
    if any("uri" in item for field in ("buffers", "images") for item in gltf.get(field, [])):
        raise ValueError("GLB references data outside the binary container")
    return {"meshes": len(gltf["meshes"]), "materials": len(gltf.get("materials", [])),
            "embedded_images": len(gltf.get("images", []))}

def retrieve(job):
    task = api_call("/openapi/v2/tasks/" + job["id"])
    output = task["output"]
    slug = Path(job["group"]) / job["name"]
    model = root / "models" / slug.with_suffix(".glb")
    download(output["model_urls"]["glb"], model)
    with model.open("rb") as asset:
        digest = hashlib.file_digest(asset, "sha256").hexdigest()
    result = {
        **job, "status": task["status"], "consumed_credits": task["consumed_credits"],
        "file": str(model.relative_to(root)), "bytes": model.stat().st_size, "sha256": digest,
        "face_count": output.get("face_count"), **inspect_glb(model),
    }
    preview = root / "previews" / slug.with_suffix(".png")
    if output.get("thumbnail_url"):
        download(output["thumbnail_url"], preview)
        result["preview"] = str(preview.relative_to(root))
    return result

def collect(watch):
    saved = {row["id"] for row in read_log("downloads.jsonl")}
    with ThreadPoolExecutor(max_workers=4) as executor:
        while True:
            ready = {row["id"] for row in read_log("statuses.jsonl") if row["status"] == "SUCCEEDED"}
            jobs = [row for row in read_log("jobs.jsonl") if row["id"] in ready - saved]
            futures = {executor.submit(retrieve, job): job for job in jobs}
            for future, job in futures.items():
                try:
                    receipt = future.result()
                except (ValueError, OSError, KeyError, TypeError, struct.error) as error:
                    print("download retry pending", job["name"], type(error).__name__, flush=True)
                    continue
                append(receipt, "downloads.jsonl")
                saved.add(job["id"])
                print("saved", receipt["file"], receipt["face_count"], receipt["bytes"], flush=True)
            if not watch:
                break
            if (root / "generation-complete").exists() and ready <= saved:
                break
            time.sleep(12)

if __name__ == "__main__":
    collect("--watch" in sys.argv)
