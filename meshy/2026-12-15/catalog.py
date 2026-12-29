"""Build a local, browsable asset catalog from verified Meshy receipts."""
from collections import defaultdict
from html import escape
import json
from urllib.parse import quote

from pilot import root
from run import read_log

labels = {
    "skyline": "Skyline and rooftop details", "nightlife": "Nightlife",
    "shore": "Waterfront and Mermaid Cove", "fair": "Fairground and attractions",
    "heritage": "Little Manila and the east district", "arts": "Shops and galleries",
    "trophies": "Minigame and event trophies",
}

def link(file, label):
    return f'<a href="{quote(file, safe="/")}" download>{escape(label)}</a>'

def card(asset):
    quality = asset.get("quality") or {}
    image = asset.get("preview")
    title = escape(asset["name"].replace("-", " ").title())
    raw = link(asset["file"], "Source GLB")
    optimized = link(quality["file"], "Optimized GLB") if quality.get("file") else ""
    preview = (f'<img src="{quote(image, safe="/")}" alt="{title}" width="512" height="512" loading="lazy">'
               if image else '<div class="placeholder">Preview unavailable</div>')
    face_count = quality.get("tris") or asset.get("face_count")
    faces = f"{face_count:,} triangles" if face_count is not None else ""
    draws = f' · {quality["draws"]} draw' if quality.get("draws") == 1 else ""
    if quality.get("draws", 0) > 1:
        draws = f' · {quality["draws"]} draws'
    texture = " · Untextured" if not asset["request"]["should_texture"] else ""
    flags = "; ".join(quality.get("failures", []) + quality.get("warnings", []))
    review = f'<p class="flag">{escape(flags)}</p>' if flags else ""
    if quality.get("status") != "passed" and not flags:
        review = '<p class="flag">Optimized copy needs review</p>'
    prompt = escape(asset["request"]["prompt"])
    return f'''<article>{preview}<div class="body"><h3>{title}</h3><p>{faces}{draws}{texture}</p>
    {review}<div class="links">{optimized} {raw}</div><details><summary>Prompt and task ID</summary>
    <p>{prompt}</p><code>{escape(asset["id"])}</code></details></div></article>'''

def build():
    quality = {row["id"]: row for row in read_log("quality.jsonl")}
    saved = [{**asset, "quality": quality.get(asset["id"])} for asset in read_log("downloads.jsonl")]
    groups = defaultdict(list)
    for row in saved:
        groups[row["group"]].append(row)
    total = sum(asset["consumed_credits"] for asset in saved)
    passed = sum((asset["quality"] or {}).get("status") == "passed" for asset in saved)
    nav = " ".join(f'<a href="#{key}">{label}</a>' for key, label in labels.items() if groups[key])
    sections = "\n".join(f'<section id="{key}"><h2>{label} <small>{len(groups[key])}</small></h2><div class="grid">'
                         + "\n".join(map(card, groups[key])) + "</div></section>" for key, label in labels.items() if groups[key])
    job_status = read_log("statuses.jsonl")
    manifest = {
        "project": "Daydaze",
        "provider": "Meshy",
        "created": "2026-12-15",
        "texture_processing": "Meshopt and WebP, 1024 px maximum, 512 px for trophies",
        "provenance": "Generated in paid Meshy account from original asset briefs. No uploaded third-party sources.",
        "ownership_reference": "https://help.meshy.ai/en/articles/10137554-what-is-the-ownership-of-the-generated-models",
        "wallet": json.loads((root / "balance.json").read_text()) if (root / "balance.json").exists() else None,
        "submitted_tasks": read_log("jobs.jsonl"),
        "terminal_statuses": job_status,
        "assets": saved,
    }
    (root / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (root / "index.html").write_text(f'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Daydaze Meshy Asset Catalog</title>
<style>
*{{box-sizing:border-box}}body{{background:#151225;color:#f8f4fb;font:16px system-ui,sans-serif;max-width:1440px;margin:0 auto;padding:32px clamp(18px,4vw,60px) 72px}}header{{border-bottom:1px solid #453850;padding-bottom:24px}}h1{{font:600 clamp(2rem,5vw,3.8rem) Georgia,serif;margin:0 0 14px}}h2{{font:600 1.8rem Georgia,serif;margin:34px 0 14px}}h3{{margin:0 0 6px;font-size:1rem}}small{{color:#d1b3de;font:500 .95rem system-ui}}p{{color:#d9cde3;line-height:1.5;margin:.25em 0 .65em}}a{{color:#f4d0a1}}a:focus-visible,summary:focus-visible{{outline:2px solid #ffd8ad;outline-offset:3px}}nav,.links{{display:flex;gap:10px 16px;flex-wrap:wrap}}nav{{margin-top:18px}}.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,225px),1fr));gap:16px}}article{{overflow:hidden;background:#251e35;border:1px solid #473953;border-radius:10px;min-width:0}}article img,.placeholder{{display:block;width:100%;height:auto;aspect-ratio:1;object-fit:contain;background:#e6dee9}}.placeholder{{color:#251e35;padding:1rem}}.body{{padding:14px}}.links{{margin:10px 0}}details{{font-size:.84rem;overflow-wrap:anywhere}}summary{{cursor:pointer;color:#ead7f0}}.flag{{color:#ffbf99}}
</style>
<header><h1>Daydaze Meshy assets</h1><p>{len(saved)} downloaded GLBs · {total:,} credits used · {passed} optimized copies passed loader checks</p>
<p>Meshy previews and source files from December 15, 2026. Use the optimized copies for placement tests. Scale, pivots, and appearance in the game still need review.</p>
<p><a href="manifest.json">Asset manifest and provenance</a> · <a href="review/index.html">First model review</a> · <a href="creative-review/index.html">Creative variants</a></p><nav aria-label="Asset categories">{nav}</nav></header>
<main>{sections}</main></html>
''')
    print(f"{len(saved)} downloaded; {total} credits; {passed} passed loader checks")

if __name__ == "__main__":
    build()
