"""Self-test for ref_match.py: synthetic shapes at a known scale must match to < 1 mm.

Run (needs Blender for the image/render parts; exits nonzero on any failure):
    nice -n 19 blender --background --factory-startup --python-exit-code 1 \\
      --python art/lib/blender/test_ref_match.py
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ref_match as rm

MPP = 0.5  # mm per pixel of the synthetic photo
W, H = 800, 600
FAILS: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    """Print PASS/FAIL for one check and remember failures for the exit code."""
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""))
    if not ok:
        FAILS.append(name)


def ellipse(cx: float, cy: float, a: float, b: float) -> np.ndarray:
    """Boolean mask of an ellipse (semi-axes a, b in px)."""
    yy, xx = np.mgrid[0:H, 0:W] + 0.5
    return ((xx - cx) / a) ** 2 + ((yy - cy) / b) ** 2 <= 1


def main() -> None:
    import bpy

    # 1. calibration: two points 300 px apart that are 150 mm apart
    check("calibrate", abs(rm.mm_per_px((100, 50), (400, 50), 150.0) - 0.5) < 1e-9)
    a, b, rms = rm.fit_scale([0, 100, 200], [10, 60, 110])
    check("fit_scale", abs(a - 0.5) < 1e-9 and abs(b - 10) < 1e-9 and rms < 1e-9)

    # 2. silhouette from a gray-backdrop "photo" with a white hole and a thin stray string
    truth = ellipse(400, 300, 200, 120)  # 200 mm x 120 mm semi-axes at 0.5 mm/px
    photo = np.full((H, W, 3), 0.55, np.float32)
    photo[truth] = (0.6, 0.2, 0.1)
    photo[ellipse(380, 290, 40, 25)] = (0.95, 0.95, 0.95)  # pickguard-like hole, near backdrop value
    photo += np.random.default_rng(1).normal(0, 0.01, photo.shape).astype(np.float32)
    got = rm.silhouette_mask(photo)
    iou = (got & truth).sum() / (got | truth).sum()
    check("silhouette_mask IoU > 0.98", iou > 0.98, f"{iou:.4f}")

    # 2a. fill=False keeps a real hole (mug handle window); keep/erase run before the blob step
    ring = ellipse(400, 300, 200, 120) & ~ellipse(400, 300, 60, 40)
    ph = np.full((H, W, 3), 0.55, np.float32)
    ph[ring] = (0.1, 0.1, 0.1)
    check("fill=False keeps the hole", not rm.silhouette_mask(ph, fill=False)[300, 400] and rm.silhouette_mask(ph)[300, 400])
    two = np.full((H, W, 3), 0.55, np.float32)
    two[ellipse(150, 300, 100, 100)] = 0.1
    two[ellipse(600, 300, 60, 60)] = 0.1  # smaller blob: only `keep` can select it
    only = rm.silhouette_mask(two, keep=(480, 0, 800, 600))
    check("keep selects the smaller object", only[300, 600] and not only[300, 150])
    gone = rm.silhouette_mask(two, erase=[(0, 0, 400, 600)])
    check("erase runs before the blob step", gone[300, 600] and not gone[300, 150])
    for label, fn in (("empty keep raises a clear error", lambda: rm.silhouette_mask(two, keep=(0, 0, 10, 10))),
                      ("empty mask in compare_masks", lambda: rm.compare_masks(truth, np.zeros_like(truth), MPP))):
        try:
            fn()
            check(label, False)
        except ValueError as e:
            check(label, "empty" in str(e), str(e))
    grad = np.repeat(np.linspace(0.1, 0.9, H, dtype=np.float32)[:, None, None], W, 1).repeat(3, 2)
    gt = ellipse(400, 300, 150, 100)
    grad[gt] = np.clip(np.repeat(np.linspace(0.1, 0.9, H, dtype=np.float32)[:, None], W, 1)[gt] + 0.25, 0, 1)[:, None]
    rw = rm.silhouette_mask(grad, bg="rowwise", thresh=0.1)
    check("rowwise background handles a gradient", (rw & gt).sum() / (rw | gt).sum() > 0.95)
    poly = rm.polygon_mask([(100, 100), (300, 100), (300, 200), (100, 200)], (H, W))
    check("polygon_mask area", abs(int(poly.sum()) - 200 * 100) < 300 and poly[150, 200] and not poly[250, 200])

    # 2b. anisotropic photo: stretched 1.25x vertically, then squared again with resize_rows(0.8)
    back = rm.resize_rows(rm.resize_rows(truth, 1.25), 0.8)
    check("resize_rows round trip", back.shape == truth.shape and (back & truth).sum() / (back | truth).sum() > 0.98)

    # 3. outline_from_mask recovers the ellipse (compare as a rasterized polygon)
    frame = rm.Frame(W, H, MPP, (W / 2, H / 2), "front")
    loop = rm.outline_from_mask(got, MPP, simplify_tol_mm=1.0, origin_px=(W / 2, H / 2), n=200)
    check("outline in meters", abs(loop[:, 0].max() - 0.1) < 0.001 and abs(loop[:, 1].max() - 0.06) < 0.001,
          f"x {loop[:, 0].max():.4f} y {loop[:, 1].max():.4f}")
    check("outline is CCW", 0.5 * np.sum(loop[:, 0] * np.roll(loop[:, 1], -1) - np.roll(loop[:, 0], -1) * loop[:, 1]) > 0)
    back = rm.rasterize_outline(loop, frame)
    m = rm.compare_masks(truth, back, MPP)
    check("outline round trip IoU > 0.98 and hd < 1 mm", m["iou"] > 0.98 and m["hausdorff_mm"] < 1.0,
          f"iou {m['iou']:.4f} hd {m['hausdorff_mm']:.2f} mm")

    # 4. compare_masks on a known offset: shift the ellipse 10 px = 5 mm right
    sh = ellipse(410, 300, 200, 120)
    m = rm.compare_masks(truth, sh, MPP)
    check("compare detects 5 mm shift", abs(m["bbox_right_mm"] - 5) < 0.6 and abs(m["bbox_width_mm"]) < 0.6
          and 4 < m["hausdorff_mm"] < 6, f"right {m['bbox_right_mm']:.2f} hd {m['hausdorff_mm']:.2f}")

    # 4b. _nearest memory bound and flat-image error
    chunk = rm._nearest_chunk(100_000)  # ~3000x2000 photo edge count
    peak = chunk * 100_000 * 40  # measured: diff + square + sum = 40 B per pair
    check("nearest chunk fits the 128 MB budget", peak <= rm.NEAREST_BUDGET_BYTES and chunk >= 1, f"peak {peak}")
    ra, rb = np.random.default_rng(0).random((50, 2)), np.random.default_rng(1).random((70, 2))
    brute = np.sqrt(((ra[:, None] - rb[None]) ** 2).sum(-1).min(1))
    check("chunked _nearest matches brute force", np.allclose(rm._nearest(ra, rb, chunk=7), brute))
    try:
        rm._otsu(np.zeros(100))
        check("flat image raises ValueError", False)
    except ValueError as e:
        check("flat image raises ValueError", "flat image" in str(e), str(e))

    # 5. render a real Blender mesh and match it in all three views
    #    ellipsoid-ish prism: ellipse outline 400 x 240 mm in XY, 60 mm thick in Z, offset +50 mm in X
    th = np.linspace(0, 2 * np.pi, 96, endpoint=False)
    verts = [(0.05 + 0.2 * np.cos(t), 0.12 * np.sin(t), z) for z in (-0.03, 0.03) for t in th]
    n = len(th)
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new("t")
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.update()
    ob = bpy.data.objects.new("t", me)
    origin = (W / 2 - 0.05 * 1000 / MPP, H / 2)  # world origin is 50 mm left of image center
    for view in ("front", "side", "end"):
        fr = rm.Frame(W, H, MPP, origin, view)
        sil = rm.render_silhouette([ob], fr)
        if view == "front":
            truth_v = ellipse(W / 2, H / 2, 200 / MPP, 120 / MPP)
        elif view == "side":  # 400 x 60 mm box-like silhouette, X right
            truth_v = np.zeros((H, W), bool)
            truth_v[int(H / 2 - 30 / MPP) : int(H / 2 + 30 / MPP), int(W / 2 - 200 / MPP) : int(W / 2 + 200 / MPP)] = True
        else:  # end view: Y right, Z up, 240 x 60 mm; origin column is the image center column offset as above
            truth_v = np.zeros((H, W), bool)
            c = origin[0]
            truth_v[int(H / 2 - 30 / MPP) : int(H / 2 + 30 / MPP), int(c - 120 / MPP) : int(c + 120 / MPP)] = True
        m = rm.compare_masks(truth_v, sil, MPP)
        check(f"render {view}: IoU > 0.98, hd < 1 mm, bbox < 1 mm",
              m["iou"] > 0.98 and m["hausdorff_mm"] < 1.0 and max(abs(m[k]) for k in
              ("bbox_width_mm", "bbox_height_mm", "bbox_left_mm", "bbox_top_mm")) < 1.0,
              f"iou {m['iou']:.4f} hd {m['hausdorff_mm']:.2f} w {m['bbox_width_mm']:.2f} h {m['bbox_height_mm']:.2f}")
        if view == "front":
            out = Path(bpy.app.tempdir) / "ref_match_selftest_diff.png"
            rm.write_diff_png(out, truth_v, sil)
            check("diff png written", out.exists() and out.stat().st_size > 1000)

    # 6. view aliases, Frame helpers and the empty-mask error
    check("view aliases", rm.canonical_view("top") == "front" and rm.canonical_view("photo_side") == "side"
          and rm.canonical_view("front_upright") == "side")
    try:
        rm.Frame(W, H, MPP, (0, 0), "sideways")
        check("unknown view raises", False)
    except ValueError as e:
        check("unknown view raises", "side" in str(e), str(e)[:60])
    fr = rm.Frame.from_photo(W, H, MPP, world_m=(0.0, 0.0), px=(300, 540), view="photo_side")
    w_ = fr.to_world(320, 350)
    check("from_photo/row_of/col_of", fr.origin_px == (300, 540) and abs(fr.row_of(0.095) - (540 - 190)) < 1e-9
          and abs(fr.col_of(0.01) - 320) < 1e-9 and abs(w_[0] - 0.01) < 1e-9 and abs(w_[1] - 0.095) < 1e-9)
    ob2 = bpy.data.objects.new("far", me)
    ob2.location = (50.0, 0, 0)  # outside the frame: the model mask is empty
    empty = rm.render_silhouette([ob2], rm.Frame(W, H, MPP, origin, "side"))
    try:
        rm.compare_masks(ellipse(W / 2, H / 2, 50, 50), empty, MPP)
        check("empty model mask raises a clear ValueError", False)
    except ValueError as e:
        check("empty model mask raises a clear ValueError", "model mask is empty" in str(e) and "view='side'" in str(e))

    if FAILS:
        print("FAILED:", ", ".join(FAILS))
        sys.exit(1)
    print("ALL PASS")


if __name__ == "__main__":
    main()
