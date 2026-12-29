"""Measure a model against a reference photo and write an overlay PNG.

Run inside headless Blender 5.3 (arguments after `--`):

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \\
      --python art/lib/blender/ref_check.py -- \\
      --ref photo.png --scale "120,400,820,400=324" --origin "755,470" \\
      --model-script art/guitar/build_guitar.py --objects "^body$" \\
      --view front --erase "835,380,1280,560" --out /tmp/refcheck

  --ref           photo (PNG/JPG); a plain backdrop is assumed for the mask
  --scale         "x1,y1,x2,y2=mm": two photo pixels that are `mm` apart in reality
  --scale-y       "row1,row2=mm": a known VERTICAL length when the photo is not
                  uniformly scaled; the image is stretched to square pixels first
                  (all other pixel arguments stay in ORIGINAL photo coordinates)
  --origin        pixel "col,row" where world (0,0,0) lands (default: image center)
  --model-script  Python file executed with run_name "ref_model"; if it defines
                  `build_for_ref()` that is called (return value ignored), the
                  script may also just create objects when run
  --objects       regex of object names to measure (default: every visible mesh)
  --view          front | side | end, aliases top | front_upright | photo_side (see ref_match.Frame). `front` is the top-down
                  plan (X right, Y up the photo); a STANDING (Z-up) object needs `side`
                  (X right, Z up)
  --flip          mirror the photo left-right first (toe on the left, model +X on the
                  right); every other pixel argument then refers to the FLIPPED image
  --no-fill       keep real holes in the mask (mug handle window, chair back)
  --polygon       "x,y;x,y;..." hand-traced outline in photo pixels; replaces the
                  automatic mask (dark object on a dark backdrop, cluttered photo)
  --bg            "rowwise" for a vertical-gradient backdrop (per-row background)
  --keep/--erase  "x0,y0,x1,y1" photo-pixel boxes: keep only this box / blank
                  this box before the largest-blob step (cut off a neck, a stand,
                  pick one object of several); --erase may repeat
  --stations      "c1,c2,.." photo columns: print the vertical extent (mm) of the
                  reference and the model there (neck/board width, body depth)
  --thresh        mask threshold 0..1 (default Otsu)
  --save-mask PATH  also write the reference mask PNG (to trace outlines from)

Prints the metrics as `key = value` lines and writes <out>/ref_check_<view>.png
(left: photo with reference edge in red; right: render, blue = model sticks out,
orange = model missing, red line = reference edge). Exit code 2 if --min-iou is
given and not reached.
"""

from __future__ import annotations

import re
import runpy
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ref_match as rm


def _box(s: str, ry: float = 1.0) -> tuple[int, int, int, int]:
    """Parse "x0,y0,x1,y1" (original photo pixels) into resized-image pixels."""
    x0, y0, x1, y1 = (float(v) for v in s.split(","))
    return int(x0), int(y0 * ry), int(x1), int(y1 * ry)


def _args(argv: list[str]) -> dict[str, list[str]]:
    """Parse `--key value ...` pairs into lists; --flip and --no-fill are value-less flags."""
    out: dict[str, list[str]] = {}
    i = 0
    while i < len(argv):
        if argv[i] in ("--flip", "--no-fill"):  # boolean flags, no value
            out[argv[i][2:]] = ["1"]
            i += 1
            continue
        if not argv[i].startswith("--") or i + 1 >= len(argv):
            raise SystemExit(f"bad argument near {argv[i]!r}; see the file header")
        out.setdefault(argv[i][2:], []).append(argv[i + 1])
        i += 2
    return out


def main() -> None:
    """Entry point: build the model script, measure it against the photo and write the overlay PNG."""
    import bpy

    a = _args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    for req in ("ref", "scale", "model-script"):
        if req not in a:
            raise SystemExit(f"missing --{req}")
    pts, mm = a["scale"][0].split("=")
    x1, y1, x2, y2 = (float(v) for v in pts.split(","))
    mpp = rm.mm_per_px((x1, y1), (x2, y2), float(mm))
    out = Path(a.get("out", ["/tmp/ref_check"])[0])
    out.mkdir(parents=True, exist_ok=True)
    view = a.get("view", ["front"])[0]

    photo = rm.load_image(a["ref"][0])
    if "flip" in a:
        photo = photo[:, ::-1].copy()
    ry = 1.0
    if "scale-y" in a:  # make pixels square at the x scale; boxes/origin rows are scaled below
        rows, mm_y = a["scale-y"][0].split("=")
        r1, r2 = (float(v) for v in rows.split(","))
        ry = rm.mm_per_px((0, r1), (0, r2), float(mm_y)) / mpp
        photo = rm.resize_rows(photo, ry)
    h, w = photo.shape[:2]
    thr = float(a["thresh"][0]) if "thresh" in a else None
    if "polygon" in a:
        pts = [tuple(float(v) for v in p.split(",")) for p in a["polygon"][0].split(";")]
        ref = rm.polygon_mask([(x, y * ry) for x, y in pts], photo.shape[:2])
    else:
        keep = _box(a["keep"][0], ry) if "keep" in a else None
        erase = [_box(e, ry) for e in a.get("erase", [])]
        try:
            ref = rm.silhouette_mask(photo, thresh=thr, bg=a["bg"][0] if "bg" in a else None, fill="no-fill" not in a, keep=keep, erase=erase)
        except ValueError as e:
            raise SystemExit(f"reference mask failed: {e}") from e
    if "save-mask" in a:
        rm.save_image(a["save-mask"][0], np.repeat(ref[..., None].astype(np.float32), 3, axis=2))
    ox, oy = (float(v) for v in a["origin"][0].split(",")) if "origin" in a else (w / 2, h / (2 * ry))
    origin = (ox, oy * ry)

    before = set(bpy.data.objects.keys())  # the factory startup scene has a 2 m Cube; never measure it
    ns = runpy.run_path(a["model-script"][0], run_name="ref_model")
    if "build_for_ref" in ns:
        ns["build_for_ref"]()
    pat = re.compile(a["objects"][0]) if "objects" in a else None
    objs = [o for o in bpy.data.objects if o.type == "MESH" and o.name not in before and (pat.search(o.name) if pat else not o.hide_render)]
    if not objs:
        raise SystemExit("no mesh objects matched")

    frame = rm.Frame(w, h, mpp, (origin[0], origin[1]), view)
    mdl = rm.render_silhouette(objs, frame)
    m = rm.compare_masks(ref, mdl, mpp)
    print(f"mm_per_px = {mpp:.5f}   objects = {len(objs)}")
    for k, v in m.items():
        print(f"{k} = {v:.4f}")
    for c in a.get("stations", [""])[0].split(","):
        if c:
            col = int(c)
            r_mm, m_mm = ref[:, col].sum() * mpp, mdl[:, col].sum() * mpp
            print(f"station col {col}: ref {r_mm:.1f} mm  model {m_mm:.1f} mm  diff {m_mm - r_mm:+.1f} mm")
    rm.write_diff_png(out / f"ref_check_{view}.png", ref, mdl, photo)
    print(f"overlay = {out / f'ref_check_{view}.png'}")
    if "min-iou" in a and m["iou"] < float(a["min-iou"][0]):
        sys.exit(2)


if __name__ == "__main__":
    main()
