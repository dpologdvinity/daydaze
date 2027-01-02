"""Downloaded tops, bottoms, dresses and outerwear, fitted to the doll
(src/garments.json).

Each entry names a MakeHuman community proxy (pinned with its checksums in
src/garments-community.json, fetched by fetch_footwear.py) and how to wear
it:

- "slot": "Top", "Bottom", "Dress" (a dress or a one-piece) or "Outer", the
  object name's prefix (<Slot>_<id>, GARMENTS in src/game/avatar/wardrobe.ts).
- "swim": fitted swimwear (doll_outfits.fit_swim); its waistband stays
  outside the skin when worn alone in the swim slot.
- "skirt": the garment hangs loose below the hips (a skirt, a dress): its
  hem swings between the thighs (doll_outfits.ease_skirt).
- "ratio": decimate a proxy denser than a worn garment needs (1 keeps all).
- "drop_clogs": remove the separate clogs bundled with the bathrobe.
- "split": the proxy is a whole suit; keep only its top (doll_outfits.split).
- "material": the Blender material's name before its "_<id>": the client
  gives "satin", "sequin", "knit" and "leather" their sheen (FEEL in
  HumanDoll.tsx); anything else is plain "cloth".
- "texture": a texture of our own (under src/) instead of the proxy's: the
  pieces no free download has (a barong, a varsity jacket...) are a free
  proxy repainted by Meshy's retexture on the proxy's own UVs.
- "contrast": how far the detail map's gray may spread (proxies.
  detail_texture; 0.35 by default): more for faint white-on-white work
  such as the barong's embroidery.
- "fit": the garment whose body tuck key this one shares: a repainted proxy
  has the very same cloth, so a second key would only repeat the first
  (garmentAsset in src/game/avatar/wardrobe.ts maps it on the client).

The proxy's own texture becomes a gray detail map the chosen color tints;
the few community proxies that ship without one are plain cloth.
doll_outfits.build does the layering (snug weights, outerwear clearance and
the body's cover masks) the same way for these as for its own garments.
Imported by doll_outfits.build (headless Blender); not run on its own. The
downloads come from fetch_footwear.py (see src/README.md).
"""

import json
import os
import re
from pathlib import Path

import bpy

import proxies

# The garment catalog (see the module docstring for its fields).
SOURCES = Path(__file__).parent / "src" / "garments.json"
# meters: cloth this near the skin takes the skin's bone weights
# (proxies.snug_weights). doll_outfits.SNUG's 3 cm leaves a roomy top's
# folds on the proxy's own weights; pressed under a jacket (layer), they then
# swing out through its sleeves in a pose. Tops follow the skin out to 8 cm,
# jackets to 6 cm (a coat's tails, further out, keep their own swing).
# Trousers and dresses follow it to 6 cm: a wide leg further out keeps its
# own leg's weights, and ease_skirt then takes over a skirt's loose hem.
SNUG = {"Top": 0.08, "Bottom": 0.06, "Dress": 0.06, "Outer": 0.06, "Glove": 0.025, "Legwear": 0.03}
# pixels: knit, lace and sequin detail maps barely compress, and each garment
# (and its far-LOD twin) carries its own: at 1024 a long cardigan was 800 KB
HIGH_DETAIL = os.environ.get("DOLL_DETAIL") == "high"
DETAIL = 1024 if HIGH_DETAIL else 512


def spec():
    """The garments, in catalog order."""
    return json.loads(SOURCES.read_text())


def texture_of(folder):
    """The diffuse texture a proxy's .mhmat names, if it was downloaded."""
    (material,) = folder.glob("*.mhmat")
    for line in material.read_text(errors="replace").splitlines():
        words = line.split(maxsplit=1)
        if len(words) == 2 and words[0] == "diffuseTexture":
            path = folder / Path(words[1].strip()).name
            return path if path.is_file() else None
    return None


def build(ctx, skin):
    """Yields (object, entry) for every garment in src/garments.json."""
    # OUTFIT_PARTS (doll_outfits.build's dev shortcut) skips the rest here
    # already: fitting fifty proxies only to drop them takes minutes
    only = os.environ.get("OUTFIT_PARTS")
    for name, entry in spec().items():
        if only and not re.search(only, f"{entry['slot']}_{name}"):
            continue
        folder = Path(proxies.ASSETS) / "clothes" / entry["source"]
        (definition,) = folder.glob("*.mhclo")
        kind = "fishnet" if entry.get("alpha") else entry.get("material", "cloth")
        texture = SOURCES.parent / entry["texture"] if "texture" in entry else texture_of(folder)
        if texture is None:
            mat = bpy.data.materials.new(f"{kind}_{name}")
        else:
            # an absolute path: os.path.join in detail_texture keeps it as is
            img = proxies.detail_texture(str(texture), 1024 if entry.get("alpha") else DETAIL, contrast=entry.get("contrast", 0.35))
            mat = proxies.textured(f"{kind}_{name}", img, alpha=entry.get("alpha", False))
        ob = proxies.build(
            ctx,
            f"{entry['slot']}_{name}",
            str(definition.relative_to(proxies.ASSETS)),
            mat,
            snug=SNUG[entry["slot"]],
            ratio=1.0 if HIGH_DETAIL and entry.get("cover") else entry.get("ratio", 1.0),
            skin=skin if "skin_gap" in entry else None,
            skin_gap=entry.get("skin_gap"),
        )
        if entry.get("alpha"):
            ob["sheer"] = True
        if "fit" in entry:
            ob["fit"] = entry["fit"]
        print(f"Fitted {entry['slot']}_{name}: {len(ob.data.polygons)} faces", flush=True)
        yield ob, entry
