"""Measure a model against a reference photo and write an overlay PNG.

Run inside headless Blender 5.3 (arguments after `--`):

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \\
      --python art/lib/blender/ref_check.py -- \\
      --ref photo.png --scale "120,400,820,400=324" --origin "755,470" \\
      --model-script art/guitar/build_guitar.py --objects "^body$" \\
      --view front --erase "835,380,1280,560" --out /tmp/refcheck

  --ref           photo (PNG/JPG); a plain backdrop is assumed for the mask
  --scale         "x1,y1,x2,y2=mm": two photo pixels that are `mm` apart in reality
  --origin        pixel "col,row" where world (0,0,0) lands (default: image center)
  --model-script  Python file executed with run_name "ref_model"; if it defines
                  `build_for_ref()` that is called (return value ignored), the
                  script may also just create objects when run
  --objects       regex of object names to measure (default: every visible mesh)
  --view          front | side | end (see ref_match.Frame)
  --keep/--erase  "x0,y0,x1,y1" photo-pixel boxes: keep only this box / blank
                  this box in the reference mask (cut off a neck, a stand...);
                  --erase may repeat
  --thresh        mask threshold 0..1 (default Otsu)
  --save-mask     also write the reference mask PNG (to trace outlines from)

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
import ref_match as rm  # noqa: E402


def _box(s: str) -> tuple[int, int, int, int]:
    x0, y0, x1, y1 = (int(float(v)) for v in s.split(","))
    return x0, y0, x1, y1


def _args(argv: list[str]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    i = 0
    while i < len(argv):
        if not argv[i].startswith("--") or i + 1 >= len(argv):
            raise SystemExit(f"bad argument near {argv[i]!r}; see the file header")
        out.setdefault(argv[i][2:], []).append(argv[i + 1])
        i += 2
    return out


def main() -> None:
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
    h, w = photo.shape[:2]
    thr = float(a["thresh"][0]) if "thresh" in a else None
    ref = rm.silhouette_mask(photo, thresh=thr)
    if "keep" in a:
        c0, r0, c1, r1 = _box(a["keep"][0])
        keep = np.zeros_like(ref)
        keep[r0:r1, c0:c1] = True
        ref &= keep
    for e in a.get("erase", []):
        c0, r0, c1, r1 = _box(e)
        ref[r0:r1, c0:c1] = False
    if "save-mask" in a:
        rm.save_image(a["save-mask"][0], np.repeat(ref[..., None].astype(np.float32), 3, axis=2))
    origin = tuple(float(v) for v in a["origin"][0].split(",")) if "origin" in a else (w / 2, h / 2)

    ns = runpy.run_path(a["model-script"][0], run_name="ref_model")
    if "build_for_ref" in ns:
        ns["build_for_ref"]()
    pat = re.compile(a["objects"][0]) if "objects" in a else None
    objs = [o for o in bpy.data.objects if o.type == "MESH" and (pat.search(o.name) if pat else not o.hide_render)]
    if not objs:
        raise SystemExit("no mesh objects matched")

    frame = rm.Frame(w, h, mpp, (origin[0], origin[1]), view)
    mdl = rm.render_silhouette(objs, frame)
    m = rm.compare_masks(ref, mdl, mpp)
    print(f"mm_per_px = {mpp:.5f}   objects = {len(objs)}")
    for k, v in m.items():
        print(f"{k} = {v:.4f}")
    rm.write_diff_png(out / f"ref_check_{view}.png", ref, mdl, photo)
    print(f"overlay = {out / f'ref_check_{view}.png'}")
    if "min-iou" in a and m["iou"] < float(a["min-iou"][0]):
        sys.exit(2)


if __name__ == "__main__":
    main()
