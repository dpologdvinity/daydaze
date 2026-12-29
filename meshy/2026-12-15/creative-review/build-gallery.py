"""Build the local side-by-side gallery for the alternative Daydaze designs."""
from collections import defaultdict
from html import escape
import json
from pathlib import Path
from urllib.parse import quote

review = Path(__file__).parent
batch = review.parent
entries = json.loads((review / "creative-manifest.json").read_text())
groups = defaultdict(list)
for entry in entries:
    groups[entry["group"]].append(entry)
labels = [("skyline", "Observatory District"), ("nightlife", "Nightclubs and lounges"),
          ("shore", "Waterfront"), ("fair", "Fairground"), ("heritage", "Little Manila and the east district"),
          ("arts", "Shops and galleries"), ("trophies", "Trophies")]
openings = {"lagoon-links-pearl-obstacle", "velvet-moon-stage-crown", "galleria-celestial-runway-backdrop",
            "vinyl-vault-sound-crown", "east-district-jade-tile-moon-gate"}

def url(file):
    return quote(file, safe="/.")

def relative_original(name):
    directory = "variant-angles" if name in openings else "angles"
    return f"../review/{directory}/{name}.jpg"

def card(asset):
    name, title = escape(asset["name"]), escape(asset["title"])
    original = relative_original(name)
    preview = f"previews/{name}.jpg"
    chips = "".join(f'<span class="chip" style="--chip:#{color}" aria-hidden="true"></span>' for color in asset["colors"])
    return f'''<article id="{name}">
      <h3>{title}</h3>
      <div class="comparison">
        <figure><a href="{original}" aria-label="Open source four-view sheet"><img src="{original}" alt="Source model" loading="lazy"></a><figcaption>Source</figcaption></figure>
        <figure><a href="{preview}" aria-label="Open variant four-view sheet"><img src="{preview}" alt="{title}" loading="lazy"></a><figcaption>{escape(asset["finish"].capitalize())} variant</figcaption></figure>
      </div>
      <p class="description">{escape(asset["summary"])}</p>
      <div class="links">{chips}<a href="../{url(asset["file"])}" download>Download GLB</a><a href="{preview}">Four views</a></div>
    </article>'''

sections = chr(10).join(f'<section id="{group}"><h2>{label}</h2><div class="grid">'
                     + chr(10).join(map(card, groups[group])) + "</div></section>" for group, label in labels)
nav = " ".join(f'<a href="#{group}">{label}</a>' for group, label in labels)
(review / "index.html").write_text(f'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Daydaze alternate designs</title>
<style>
*{{box-sizing:border-box}}body{{margin:0 auto;padding:28px clamp(16px,4vw,60px) 64px;max-width:1420px;background:#171424;color:#fcf7f7;font:16px/1.45 system-ui,sans-serif}}header{{border-bottom:1px solid #58485f;padding-bottom:20px}}h1,h2{{font-family:Georgia,serif;line-height:1.14}}h1{{font-size:clamp(2.5rem,5vw,4rem);margin:10px 0 12px}}h2{{font-size:1.9rem;margin:34px 0 14px}}h3{{font-size:1.13rem;margin:0 0 10px}}p{{margin:0.55em 0 1em;color:#e6d8e9}}a{{color:#ffd1a4}}a:focus-visible{{outline:2px solid #ffd1a4;outline-offset:4px}}nav,.links{{display:flex;flex-wrap:wrap;gap:8px 14px}}.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:16px}}article{{display:flex;flex-direction:column;background:#242039;border:1px solid #463958;border-radius:10px;padding:14px}}.comparison{{display:grid;grid-template-columns:1fr 1fr;gap:7px}}figure{{margin:0;min-width:0}}figure a{{display:block;height:auto;aspect-ratio:1;overflow:hidden;border-radius:5px;background:#b8bcc7}}figure img{{width:100%;height:100%;display:block;object-fit:cover;object-position:left center}}figcaption{{font-size:.75rem;color:#dcd1e7;margin-top:4px}}.description{{flex:1;font-size:.9rem;margin:10px 0 16px}}.links{{align-items:center;font-size:.85rem;column-gap:10px}}.chip{{background:var(--chip);width:12px;height:12px;border:1px solid #ffffff38;border-radius:50%;margin-right:-6px}}.chip:last-of-type{{margin-right:4px}}
</style>
<header><p><a href="../index.html">Original Meshy catalog</a> · <a href="../review/index.html">First model review</a></p>
<h1>Daydaze alternate designs</h1><p>{len(entries)} local creative variants. Choose a model to compare the original and the new design, or download its GLB.</p>
<nav aria-label="Browse by venue">{nav}</nav></header>
<main>{sections}</main></html>''')
