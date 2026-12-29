"""Generate a local review gallery with the originals and versioned variants."""
from collections import defaultdict
from html import escape
from pathlib import Path
import json
from urllib.parse import quote

review = Path(__file__).parent
batch = review.parent

def load(name):
    return json.loads((review / name).read_text())

def link(filename, label):
    return f'<a href="{quote(filename, safe="/")}">{escape(label)}</a>'

def asset_link(filename, label):
    return f'<a download href="../{quote(filename, safe="/")}">{escape(label)}</a>'

def opening(rows, name, height):
    return next(m["centerWidth"] for row in rows if row["name"] == name
                for m in row["measurements"] if m["y"] == height)

original_openings = load("opening-checks.json")
revised_openings = load("revised-opening-checks.json")
placement = {row["name"]: row for row in load("placement-manifest.json")}
night = {row["name"]: row for row in load("night-material-manifest.json")}
geometry = {
    "lagoon-links-pearl-obstacle": ("A closed rear and solid base blocked the ball. The revised model has a continuous low tunnel.", .045),
    "galleria-celestial-runway-backdrop": ("The walk-through is wider while the backdrop retains its six-meter span.", 2.05),
    "velvet-moon-stage-crown": ("The inner crescents curve away from the path near the floor.", .18),
    "east-district-jade-tile-moon-gate": ("The oval opening is taller and slightly wider. The raised sill still needs placement review.", 2.05),
    "vinyl-vault-sound-crown": ("The enlarged surround clears a standing avatar at the center.", 2.05),
}
notes = {
    "moon-glass-cupola": "The night version makes the blue glazing emissive for a lit roof silhouette.",
    "pulse-faceted-portal": "The night version brings out the original pink inset. A symmetrical redesign would need matching trim modeled on both sides.",
    "mermaid-cove-pearl-luminaire": "The night version adds a warm emissive mask to the pale pearl.",
    "orbit-saturn-lounge-island": "The center is modeled as a solid table. Use the piece around the table rather than treating the middle as walkable.",
    "skylark-star-pergola": "The stars read as opaque accents in the GLB. Treat them as a pattern if overhead light should pass through.",
    "pulse-suspended-light-crown": "The result is chrome and white. A recolor can add Pulse’s cyan and pink.",
    "fairground-pride-celestial-float": "Use as a static float until a separate vehicle rig or moving platform drives it.",
    "celestial-roof-stone-blockout": "Editable untextured model for a shared city stone material.",
    "haunted-mirror-transom": "The original uses a baked mirror appearance. Use a reflective material for a working mirror.",
    "little-manila-sari-sari-corner-awning": "The fabric is one-sided in appearance from the rear. The rear should sit against the shop corner.",
}

GROUPS = [
    ("skyline", "Skyline"), ("nightlife", "Nightlife"), ("shore", "Waterfront"),
    ("fair", "Fairground"), ("heritage", "Little Manila and east district"),
    ("arts", "Shops and galleries"), ("trophies", "Trophies"),
]

def card(asset):
    name, group = asset["name"], asset["group"]
    title = name.replace("-", " ").title()
    mounted = placement[name]
    images = f'<a href="angles/{name}.jpg"><img loading="lazy" src="angles/{name}.jpg" width="1080" height="270" alt="{escape(title)}. Front, rear, overhead, and side wireframe."></a>'
    links = [asset_link(asset["file"], "Meshy source"), asset_link(asset["quality"]["file"], "Optimized original"),
             asset_link(mounted["file"], "Scaled version")]
    note = notes.get(name)
    if name in geometry:
        note, height = geometry[name]
        original = opening(original_openings, name, height)
        changed = opening(revised_openings, name, height)
        note += f" Center clearance at {height:g} m above the base went from {original:.2f} m to {changed:.2f} m."
        links.extend([asset_link(f"variants/geometry/{group}/{name}.glb","Geometry revision"),
                      asset_link(f"variants/geometry-source/{group}/{name}.glb","Geometry source")])
    if name in night:
        links.append(asset_link(night[name]["file"], "Night material"))
    variant = (f'<details><summary>View local revision from four angles</summary><a href="variant-angles/{name}.jpg">'
               f'<img loading="lazy" src="variant-angles/{name}.jpg" width="1080" height="270" alt="{escape(title)} local revision"></a></details>'
               if name in geometry or name in night else "")
    note_html = f"<p>{escape(note)}</p>" if note else ""
    return f'''<article id="{name}"><div class="card-title"><h3>{escape(title)}</h3>
    <span>{mounted["target_meters"]:g} m · {mounted["mount"]} mount</span></div>
    {images}{note_html}<div class="links">{"".join(links)}</div>{variant}</article>'''

def build():
    assets = json.loads((batch / "manifest.json").read_text())["assets"]
    groups = defaultdict(list)
    for asset in assets:
        groups[asset["group"]].append(asset)
    nav = " ".join(link(f"#{name}", label).replace("%23", "#") for name,label in GROUPS)
    sections = "\n".join(f'<section id="{name}"><h2>{label} <small>{len(groups[name])}</small></h2>'
                          + "\n".join(map(card, groups[name])) + "</section>" for name,label in GROUPS)
    findings = "".join(f'<li><a href="#{name}">{escape(name.replace("-"," ").title())}</a></li>' for name in geometry)
    wallet = "https://help.meshy.ai/en/articles/12618267-meshy-interface-tour-workspace-tabs-and-navigation"
    (review / "index.html").write_text(f'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Daydaze model review</title>
<style>
*{{box-sizing:border-box}}body{{margin:0 auto;max-width:1180px;padding:32px clamp(16px,4vw,60px) 64px;background:#151828;color:#f9f5fc;font:16px/1.55 system-ui,sans-serif}}h1,h2{{font-family:Georgia,serif;line-height:1.15}}h1{{margin:0 0 14px;font-size:clamp(2.25rem,6vw,4rem)}}h2{{font-size:2rem;margin:40px 0 16px}}h3{{margin:0;font-size:1.1rem}}p{{margin:0.55em 0;color:#e1d9ed}}a{{color:#f7c995}}header{{border-bottom:1px solid #554c64;padding-bottom:22px}}small,span{{font:0.84rem system-ui;color:#cfc3da}}article{{background:#23273b;border:1px solid #49485c;border-radius:11px;padding:13px 16px;margin-bottom:16px}}.card-title,nav,.links{{display:flex;align-items:baseline;gap:8px 19px;flex-wrap:wrap}}.card-title{{justify-content:space-between}}nav{{margin-top:18px}}img{{display:block;width:100%;height:auto;border-radius:5px;margin:10px 0}}details{{border-top:1px solid #49485c;margin:9px 0 0;padding-top:9px}}summary{{cursor:pointer}}.top{{max-width:70ch}}a:focus-visible,summary:focus-visible{{outline:2px solid #f7c995;outline-offset:3px}}
</style>
<header><p><a href="../index.html">Original Meshy catalog</a> · <a href="../creative-review/index.html">Creative variants</a></p><h1>Daydaze model review</h1>
<p class="top">77 originals reviewed from four angles. Every model has a scaled copy with a floor, wall, or ceiling placement point. Local edits add five geometry revisions and three night material alternatives.</p>
<p class="top">Sizes are starting points based on the original briefs. The clearance measurements come from the GLB geometry. Collision and appearance in Daydaze still need placement tests.</p>
<p class="top">The variants were made locally. Meshy lists its workspace Free Retry for white, untextured models. <a href="{wallet}">Meshy’s Free Retry documentation</a></p>
<nav aria-label="Asset categories">{nav}</nav></header>
<main><section><h2>Geometry revisions</h2><ul>{findings}</ul>
<p>{link("opening-checks.json","Original clearance measurements")} · {link("revised-opening-checks.json","Revised clearance measurements")} · {link("placement-manifest.json","Dimensions and pivots")}</p></section>{sections}</main>
</html>''')
    print(f"Review gallery includes {len(assets)} assets.")

if __name__ == "__main__":
    build()
