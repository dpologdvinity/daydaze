"""Appearance critic: how does a render differ from a reference photo beyond its outline?

`ref_match.py` answers "is the silhouette right". This module answers "does it
LOOK right": color, tonal range, glossiness and surface detail, measured only
inside the object (masked crop), with concrete fix hints for the agent.

Pure numpy except `_load` (reads PNG/JPG through `bpy`, so run inside Blender).
All colors are compared in CIE Lab after a correct sRGB -> linear conversion.
PNG/JPG values are display-referred sRGB; the render is already tone-mapped by
Blender's view transform, so both images are compared as the viewer sees them.

Usage:
    import appearance as ap
    rep = ap.report("photo.jpg", "render.png")        # masks found automatically
    ap.write_report_png("diff.png", "photo.jpg", "render.png", rep)
    for hint in ap.verdict(rep): print(hint)

Masks: the photo mask comes from `ref_match.silhouette_mask` (plain backdrop),
the render mask from its alpha channel when it has one (render with
`scene.render.film_transparent = True`), else from `silhouette_mask` too.
Pass your own boolean masks (rows top to bottom) to judge one part, e.g. just
the body without the pickguard.

Detail metrics are scale-normalized (each crop is resized to the same masked
area) so a 1280 px photo and a 640 px render compare fairly.
"""

from __future__ import annotations

import importlib
import math
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
rm = importlib.import_module("ref_match")  # sibling module; works from any cwd

Mask = np.ndarray
# D65 white point and the sRGB -> XYZ matrix used by the Lab conversion.
_D65 = np.array([0.95047, 1.0, 1.08883])
_M_RGB2XYZ = np.array(
    [[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]]
)
DETAIL_AREA = 40000  # masked area (px) every crop is normalized to before detail metrics
BOX_RADII = (1, 2, 4, 8)  # band-pass radii for the detail spectrum


# ------------------------------------------------------------- color spaces
def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    """sRGB 0..1 (display values) -> linear light, the IEC 61966-2-1 curve."""
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c: np.ndarray) -> np.ndarray:
    """Inverse of `srgb_to_linear`."""
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def rgb_to_lab(rgb: np.ndarray) -> np.ndarray:
    """sRGB (..., 3) 0..1 -> CIE Lab (..., 3), D65. L in 0..100."""
    xyz = (srgb_to_linear(rgb) @ _M_RGB2XYZ.T) / _D65
    f = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], axis=-1)


def lab_to_rgb(lab: np.ndarray) -> np.ndarray:
    """CIE Lab -> sRGB 0..1 (clipped)."""
    fy = (lab[..., 0] + 16) / 116
    f = np.stack([fy + lab[..., 1] / 500, fy, fy - lab[..., 2] / 200], axis=-1)
    xyz = np.where(f**3 > 216 / 24389, f**3, (116 * f - 16) / (24389 / 27)) * _D65
    return linear_to_srgb(np.clip(xyz @ np.linalg.inv(_M_RGB2XYZ).T, 0, 1))


def luminance(rgb: np.ndarray) -> np.ndarray:
    """Linear relative luminance Y (Rec.709 weights on linear light) of sRGB pixels."""
    return srgb_to_linear(rgb) @ np.array([0.2126729, 0.7151522, 0.0721750])


def hsv_of(rgb: tuple[float, float, float]) -> tuple[float, float, float]:
    """(hue deg 0..360, saturation 0..1, value 0..1) of one sRGB color."""
    r, g, b = rgb
    mx, mn = max(rgb), min(rgb)
    d = mx - mn
    if d < 1e-9:
        return 0.0, 0.0, mx
    h = ((g - b) / d) % 6 if mx == r else ((b - r) / d + 2 if mx == g else (r - g) / d + 4)
    return 60.0 * h, d / mx, mx


# (upper bound in degrees, name) pairs for hue_name(); red wraps around at 361.
_HUE_NAMES = ((15, "red"), (45, "orange"), (70, "yellow"), (165, "green"), (255, "blue"), (330, "purple"), (361, "red"))


def hue_name(h: float) -> str:
    """Coarse color name for a hue angle in degrees."""
    return next(n for lim, n in _HUE_NAMES if h % 360 < lim)


# ------------------------------------------------------------------ loading
def _load(path: str | Path) -> tuple[np.ndarray, np.ndarray | None]:
    """(rgb float (h,w,3) sRGB 0..1, alpha (h,w) or None if fully opaque / absent), row 0 on top."""
    import bpy

    im = bpy.data.images.load(str(path))
    try:
        im.colorspace_settings.name = "Non-Color"
        w, h = im.size
        buf = np.empty(w * h * im.channels, np.float32)
        im.pixels.foreach_get(buf)
        arr = np.ascontiguousarray(buf.reshape(h, w, im.channels)[::-1])
    finally:
        bpy.data.images.remove(im)
    alpha = arr[..., 3] if arr.shape[2] == 4 and float(arr[..., 3].min()) < 0.99 else None
    return arr[..., :3], alpha


def visible_mask(scene: bpy.types.Scene, objs: list[bpy.types.Object]) -> Mask:
    """Pixels where `objs` are what the active camera sees (hidden behind other objects counts as not visible).

    Flat-color Workbench render (objs white, everything else black, ~1 s), so
    you can judge one part, e.g. only the body finish without pickguard,
    hardware or neck: `report(..., mask_model=visible_mask(scene, [body]))`.
    Scene settings are restored afterwards. Row 0 is the top.
    """
    import tempfile

    import bpy

    r, sh, vs = scene.render, scene.display.shading, scene.view_settings
    keep = (r.engine, r.filepath, r.film_transparent, r.image_settings.file_format, sh.light, sh.color_type,
            vs.view_transform, scene.display.render_aa, [(o, tuple(o.color)) for o in scene.objects])
    r.engine, r.film_transparent, r.image_settings.file_format = "BLENDER_WORKBENCH", False, "PNG"
    sh.light, sh.color_type, vs.view_transform, scene.display.render_aa = "FLAT", "OBJECT", "Standard", "OFF"
    want = set(objs)
    for o in scene.objects:
        o.color = (1, 1, 1, 1) if o in want else (0, 0, 0, 1)
    world, scene.world = scene.world, None  # no world color behind the objects
    with tempfile.TemporaryDirectory() as d:
        r.filepath = str(Path(d) / "m.png")
        try:
            bpy.ops.render.render(write_still=True)
            rgb, _ = _load(r.filepath)
        finally:
            scene.world = world
            (r.engine, r.filepath, r.film_transparent, r.image_settings.file_format, sh.light, sh.color_type,
             vs.view_transform, scene.display.render_aa, colors) = keep
            for o, c in colors:
                o.color = c
    return rgb[..., 0] > 0.5


_FLOOR_WORDS = frozenset({"floor", "ground", "backdrop", "shadow", "catcher", "cyc", "cyclorama"})


def _is_floor(o: bpy.types.Object) -> bool:
    """Heuristic: shadow catchers and objects (or materials) named like a floor/backdrop are not the subject."""
    names = [o.name, *(s.material.name for s in o.material_slots if s.material)]
    # whole tokens only ("bicycle", "background_lamp" are subjects); split on non-alphanumerics and camelCase
    tokens = {t.lower() for n in names for t in re.findall(r"[A-Z]?[a-z]+|[A-Z]+(?![a-z])", n)}
    return bool(getattr(o, "is_shadow_catcher", False)) or bool(tokens & _FLOOR_WORDS)


def _model_mask(mask_model: Mask | str | None, mdl: np.ndarray, ma: np.ndarray | None) -> Mask:
    """Resolve `mask_model`: an array, None (alpha / silhouette) or 'auto_visible' (see `report`)."""
    if isinstance(mask_model, str):
        if mask_model != "auto_visible":
            raise ValueError(f"mask_model must be a mask, None or 'auto_visible', got {mask_model!r}")
        import bpy

        sc = bpy.context.scene
        subject = [o for o in sc.objects if o.type in {"MESH", "CURVE", "SURFACE", "META", "FONT"}
                   and not o.hide_render and not _is_floor(o)]
        if not subject:
            raise ValueError("auto_visible: no subject objects in the scene (every mesh looks like a floor/backdrop)")
        return visible_mask(sc, subject)
    return mask_model if mask_model is not None else _auto_mask(mdl, ma)


def _auto_mask(rgb: np.ndarray, alpha: np.ndarray | None) -> Mask:
    """Foreground mask from the alpha channel if present, else from the silhouette heuristic."""
    return alpha > 0.5 if alpha is not None else rm.silhouette_mask(rgb)


# --------------------------------------------------------------- image ops
def _resize(a: np.ndarray, new_h: int, new_w: int) -> np.ndarray:
    """Area-averaging resize of (h, w[, c]) floats (exact box filter via cumulative sums, any ratio)."""
    out = a.astype(np.float64)
    for axis, new in ((0, new_h), (1, new_w)):
        n = out.shape[axis]
        c = np.concatenate([np.zeros_like(np.take(out, [0], axis=axis)), np.cumsum(out, axis=axis)], axis=axis)
        edges = np.linspace(0, n, new + 1)
        i0 = np.minimum(np.floor(edges).astype(int), n - 1)
        frac = (edges - i0).reshape([-1 if k == axis else 1 for k in range(out.ndim)])
        cc = np.take(c, i0, axis=axis) + frac * (np.take(c, i0 + 1, axis=axis) - np.take(c, i0, axis=axis))
        out = np.diff(cc, axis=axis) / (n / new)
    return out


def _box(a: np.ndarray, r: int) -> np.ndarray:
    """Mean over a (2r+1) square with edge replication; (h, w) in, (h, w) out."""
    p = np.pad(a, r, mode="edge")
    c = np.cumsum(np.cumsum(p, 0), 1)
    c = np.pad(c, ((1, 0), (1, 0)))
    k = 2 * r + 1
    s = c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]
    return s / (k * k)


def _crop_norm(rgb: np.ndarray, mask: Mask) -> tuple[np.ndarray, Mask]:
    """Crop to the mask bbox, then resize so the masked area is ~DETAIL_AREA px."""
    rows, cols = np.where(mask)
    if rows.size < 50:
        raise ValueError("mask is empty (fewer than 50 pixels); cannot judge appearance")
    r0, r1, c0, c1 = rows.min(), rows.max() + 1, cols.min(), cols.max() + 1
    sub, m = rgb[r0:r1, c0:c1], mask[r0:r1, c0:c1]
    s = math.sqrt(DETAIL_AREA / m.sum())
    nh, nw = max(8, round(sub.shape[0] * s)), max(8, round(sub.shape[1] * s))
    return _resize(sub, nh, nw), _resize(m.astype(np.float32), nh, nw) > 0.5


def _inside(rgb_crop: np.ndarray, mask: Mask, erode: int = 3) -> np.ndarray:
    """Pixels (N, 3) strictly inside the mask (eroded so antialiased silhouette edges do not count)."""
    return rgb_crop[rm._shift_or(mask, erode, "and")]


# ------------------------------------------------------------------ palette
@dataclass
class Swatch:
    """One dominant color: sRGB 0..1, its Lab value and the share of masked pixels."""

    rgb: tuple[float, float, float]
    lab: tuple[float, float, float]
    weight: float


def palette(rgb: np.ndarray, k: int = 5, mask: Mask | None = None, seed: int = 0) -> list[Swatch]:
    """Dominant colors of the masked pixels by k-means in Lab, sorted by weight (largest first)."""
    px = rgb[mask] if mask is not None else rgb.reshape(-1, rgb.shape[-1])
    rng = np.random.default_rng(seed)
    if len(px) > 20000:
        px = px[rng.choice(len(px), 20000, replace=False)]
    lab = rgb_to_lab(px[:, :3])
    k = max(1, min(k, len(lab)))
    cen = [lab[rng.integers(len(lab))]]  # k-means++ seeding
    for _ in range(k - 1):
        d2 = np.min([((lab - c) ** 2).sum(1) for c in cen], axis=0)
        cen.append(lab[rng.choice(len(lab), p=d2 / d2.sum())] if d2.sum() > 0 else lab[0])
    c = np.array(cen)
    for _ in range(15):
        lab_idx = ((lab[:, None] - c[None]) ** 2).sum(2).argmin(1)
        c = np.array([lab[lab_idx == i].mean(0) if (lab_idx == i).any() else c[i] for i in range(k)])
    lab_idx = ((lab[:, None] - c[None]) ** 2).sum(2).argmin(1)
    out = []
    for i in range(k):
        n = int((lab_idx == i).sum())
        if n:
            col = lab_to_rgb(c[i])
            out.append(Swatch((float(col[0]), float(col[1]), float(col[2])), tuple(float(v) for v in c[i]), n / len(lab)))
    return sorted(out, key=lambda s: -s.weight)


def delta_e(a: Swatch | tuple[float, float, float], b: Swatch | tuple[float, float, float]) -> float:
    """CIE76 color difference between two swatches (or raw Lab triples). ~2.3 is just noticeable, >10 is clearly different."""
    la = a.lab if isinstance(a, Swatch) else a
    lb = b.lab if isinstance(b, Swatch) else b
    return float(np.linalg.norm(np.subtract(la, lb)))


def _role(s: Swatch) -> str:
    """Plain-language role of a swatch from its lightness (Lab L), hue and saturation, e.g. "dark red"."""
    L = s.lab[0]
    tone = "dark" if L < 28 else "shadow" if L < 45 else "mid" if L < 62 else "light" if L < 80 else "bright"
    h, sat, _ = hsv_of(s.rgb)
    return f"{tone} {hue_name(h)}" if sat > 0.15 else f"{tone} neutral"


def _swatch_note(model: Swatch, ref: Swatch) -> str:
    """Human-readable description of how a model swatch differs from the reference swatch it should match."""
    hm, sm, _ = hsv_of(model.rgb)
    hr, sr, _ = hsv_of(ref.rgb)
    parts = []
    if sm > 0.15 and sr > 0.15:
        dh = (hm - hr + 180) % 360 - 180
        if abs(dh) >= 5:
            parts.append(f"is hue {hm:.0f} deg vs reference hue {hr:.0f} deg ({hue_name(hm)} vs {hue_name(hr)})")
    if sr > 0.05 and abs(sm - sr) / sr >= 0.1:
        parts.append(f"{abs(sm - sr) / sr * 100:.0f}% {'more' if sm > sr else 'less'} saturated")
    dl = model.lab[0] - ref.lab[0]
    if abs(dl) >= 4:
        parts.append(f"{abs(dl):.0f} L* {'lighter' if dl > 0 else 'darker'}")
    return f"{_role(ref)} ({ref.weight * 100:.0f}% of object) " + (", ".join(parts) if parts else "differs slightly")


def compare_palettes(
    ref: np.ndarray, render: np.ndarray, mask_ref: Mask | None = None, mask_model: Mask | None = None, k: int = 5
) -> dict[str, object]:
    """Compare dominant colors. Each reference swatch is paired with the nearest model swatch (and vice versa).

    Returns `delta` (weighted mean Delta E, symmetric), `worst` (the swatch pair
    with the largest weight x error), `notes` (text per pair, worst first),
    plus both palettes. Bigger `delta` is worse; under ~6 reads as the same finish.
    """
    pr, pm = palette(ref, k, mask_ref), palette(render, k, mask_model)
    fwd: list[tuple[float, float, str]] = []  # (weight x error, error, note) per reference swatch
    total = 0.0
    for a, b_list, is_ref in ((pr, pm, True), (pm, pr, False)):
        for s in a:
            n = min(b_list, key=lambda t: delta_e(s, t))
            d = delta_e(s, n)
            total += 0.5 * s.weight * d
            if is_ref:
                fwd.append((s.weight * d, d, _swatch_note(n, s)))
    fwd.sort(key=lambda p: -p[0])
    notes = fwd
    return {
        "delta": total,
        "palette_ref": pr,
        "palette_model": pm,
        "worst": notes[0][2] if notes else "",
        "notes": [n[2] for n in notes],
        "pair_deltas": [round(n[1], 1) for n in notes],
    }


# -------------------------------------------------- tone, highlights, detail
def tone_stats(pixels: np.ndarray) -> dict[str, float]:
    """Perceptual lightness (L*) distribution of (N, 3) pixels: mean, p5, p95, contrast = p95 - p5, plus a 16-bin histogram."""
    L = rgb_to_lab(pixels)[:, 0]
    p5, p50, p95 = np.percentile(L, [5, 50, 95])
    hist = np.histogram(L, bins=16, range=(0, 100))[0] / len(L)
    return {"mean": float(L.mean()), "p5": float(p5), "p50": float(p50), "p95": float(p95),
            "contrast": float(p95 - p5), "hist": [float(h) for h in hist]}


def highlight_stats(crop: np.ndarray, mask: Mask) -> dict[str, float]:
    """Specular highlight measures inside the object.

    `top1` = mean linear luminance of the brightest 1% of pixels. A pixel is a
    highlight when it is 20 L* brighter than its surroundings (a box of ~8% of
    the object width), which finds glints on a dark finish but ignores big
    flat white parts like a pickguard. `area` = highlight share of the object.
    `stops` = log2(p99 / median luminance): how far the glints rise over the base color.
    `gloss` = min(1, stops / 5): a rough 0 (matte) .. 1 (mirror-glossy) estimate.
    """
    inner = rm._shift_or(mask, 3, "and")
    Y = luminance(crop)
    L = rgb_to_lab(crop)[..., 0]
    r = max(3, int(crop.shape[1] * 0.08))
    local = _box(np.where(mask, L, L[mask].mean()), r)
    hl = inner & (L - local > 20)
    y = Y[inner]
    n1 = max(1, int(len(y) * 0.01))
    top = np.sort(y)[-n1:]
    stops = math.log2(max(float(np.percentile(y, 99)), 1e-4) / max(float(np.median(y)), 1e-4))
    return {"top1": float(top.mean()), "area": float(hl.sum() / max(inner.sum(), 1)), "stops": stops,
            "gloss": float(min(1.0, max(0.0, stops / 5)))}


def detail_stats(crop: np.ndarray, mask: Mask) -> dict[str, object]:
    """Texture richness inside the object, on the scale-normalized crop.

    `edge` = share of inner pixels whose L* gradient is above 3 per px (grain,
    seams, speckle). `spectrum` = std of L* band-passed at radii 1, 2, 4, 8 px
    (fine -> coarse grain). `score` = RMS of the spectrum. Real wood, fabric
    and paint have a score of a few L*; a flat CG material is under 1.
    """
    L = rgb_to_lab(crop)[..., 0]
    inner = rm._shift_or(mask, 4, "and")
    gy, gx = np.gradient(L)
    edge = float((np.hypot(gx, gy)[inner] > 3).mean()) if inner.any() else 0.0
    spec = [float((L - _box(L, r))[inner].std()) for r in BOX_RADII] if inner.any() else [0.0] * len(BOX_RADII)
    return {"edge": edge, "spectrum": spec, "score": float(np.sqrt(np.mean(np.square(spec))))}


# ------------------------------------------------------------------- report
def analyze(rgb: np.ndarray, mask: Mask, k: int = 5) -> dict[str, object]:
    """All single-image measures of the masked object: palette, tone, highlights, detail."""
    crop, m = _crop_norm(rgb, mask)
    px = _inside(crop, m)
    return {"palette": palette(crop, k, m), "tone": tone_stats(px), "highlights": highlight_stats(crop, m),
            "detail": detail_stats(crop, m), "area_px": int(mask.sum())}


def report(
    ref_png: str | Path, render_png: str | Path, mask_ref: Mask | None = None, mask_model: Mask | str | None = None, k: int = 5
) -> dict[str, object]:
    """Measure `render_png` against the reference photo `ref_png`, inside the object only.

    `mask_model="auto_visible"` renders the CURRENT scene's camera with a flat Workbench pass of every mesh that is
    not a floor/backdrop/shadow catcher (name, material name or is_shadow_catcher), so a render with an opaque floor
    still masks only the subject. Call it while the scene that made `render_png` is still open.

    Keys: `palette` (compare_palettes result, includes `delta`, `worst`,
    `notes`), `ref` / `model` (analyze() of each image), `ratios` (model / ref
    for contrast, highlight brightness, highlight area, gloss and detail) and
    `paths`. Feed it to `verdict()` for fix hints.
    """
    ref, ra = _load(ref_png)
    mdl, ma = _load(render_png)
    mr = mask_ref if mask_ref is not None else _auto_mask(ref, ra)
    mm = _model_mask(mask_model, mdl, ma)
    a, b = analyze(ref, mr, k), analyze(mdl, mm, k)
    # compare palettes on the same normalized crops
    cr, cmr = _crop_norm(ref, mr)
    cm, cmm = _crop_norm(mdl, mm)
    pal = compare_palettes(cr, cm, cmr, cmm, k)

    def ratio(x: float, y: float) -> float:
        return 1.0 if x < 1e-6 and y < 1e-6 else (x / y if y > 1e-6 else float("inf"))

    ratios = {
        "contrast": ratio(b["tone"]["contrast"], a["tone"]["contrast"]),
        "mean_L_diff": b["tone"]["mean"] - a["tone"]["mean"],
        "top1": ratio(b["highlights"]["top1"], a["highlights"]["top1"]),
        "hl_area": ratio(b["highlights"]["area"], a["highlights"]["area"]),
        "gloss": ratio(b["highlights"]["gloss"], a["highlights"]["gloss"]),
        "detail": ratio(b["detail"]["score"], a["detail"]["score"]),
        "edge": ratio(b["detail"]["edge"], a["detail"]["edge"]),
        # contrast per unit of mean lightness: stays ~1 when only exposure/light strength differs
        "rel_contrast": ratio(b["tone"]["contrast"] / max(b["tone"]["mean"], 1.0),
                              a["tone"]["contrast"] / max(a["tone"]["mean"], 1.0)),
    }
    warnings = [f"{name} mask covers {m.mean():.0%} of the frame: a floor or backdrop is probably in it; pass "
                "mask_ref / mask_model (visible_mask(scene, objs) for renders, a hand polygon for photos)"
                for name, m in (("ref", mr), ("model", mm)) if m.mean() > 0.8]
    return {"palette": pal, "ref": a, "model": b, "ratios": ratios, "warnings": warnings,
            "paths": [str(ref_png), str(render_png)]}


def verdict(rep: dict[str, object]) -> list[str]:
    """Prioritized, concrete fix hints (most severe first). Empty list means the appearance matches."""
    rt = rep["ratios"]
    pal = rep["palette"]
    out: list[tuple[float, str]] = [(9.0, f"WARNING: {w}") for w in rep.get("warnings", [])]
    if pal["delta"] > 6:
        sev = pal["delta"] / 6
        out.append((sev + 1, f"COLOR (mean Delta E {pal['delta']:.1f}): {pal['worst']}. Fix the base color / color ramp "
                    "stops first (hue, then saturation, then value), before touching light."))
        for n in pal["notes"][1:3]:
            out.append((sev, f"COLOR: {n}"))
        if "more saturated" in pal["worst"]:
            out.append((sev, "lower saturation of the base color or ramp"))
        elif "less saturated" in pal["worst"]:
            out.append((sev, "raise saturation of the base color or ramp"))
    dl = rt["mean_L_diff"]
    if abs(dl) > 8:
        out.append((abs(dl) / 8, f"OVERALL {'DARK' if dl < 0 else 'BRIGHT'}: object is {abs(dl):.0f} L* "
                    f"{'darker' if dl < 0 else 'lighter'} than the photo: "
                    + ("raise light/world strength or exposure; metals reflect the world, use lookdev.studio('product')"
                       if dl < 0 else "lower exposure or light strength, or darken the albedo")))
    if abs(dl) > 8 and 0.8 <= rt["rel_contrast"] <= 1.25 and 0.6 <= rt["detail"] <= 1.7:
        out.append((99.0, "LIGHTING differs, material probably fine (relative contrast "
                    f"{rt['rel_contrast']:.2f}x, detail {rt['detail']:.2f}x; the palette and highlight hints are skewed by exposure): change exposure / "
                    "lookdev.studio strength first and ignore the contrast and highlight hints below"))
    c = rt["contrast"]
    if c < 0.8:
        out.append((1 / max(c, 0.05), f"TOO FLAT (contrast {c:.2f}x of photo): add darker shadow/edge tones in the ramp, "
                    "stronger key-to-fill ratio, or darken the cavities"))
    elif c > 1.25:
        out.append((c, f"TOO CONTRASTY ({c:.2f}x of photo): add fill light / world ambient, lift the darkest tones"))
    t = rt["top1"]
    if t < 0.6:
        out.append((1 / max(t, 0.05), f"HIGHLIGHTS TOO DIM (top 1% luminance {t:.2f}x of photo): strengthen the key light "
                    "or its softbox panels, or lower roughness / raise coat weight"))
    elif t > 1.6:
        out.append((t, f"HIGHLIGHTS TOO HOT ({t:.2f}x): lower light strength or raise roughness"))
    ha = rt["hl_area"]
    if ha < 0.4:
        out.append((1 / max(ha, 0.05) * 0.7, f"GLOSS TOO WEAK (highlight area {ha:.2f}x): use a larger softbox/panel, "
                    "lower roughness, add coat"))
    elif ha > 2.5:
        out.append((ha * 0.5, f"TOO SHINY (highlight area {ha:.2f}x): raise roughness or shrink the light panels"))
    d = rt["detail"]
    if d < 0.6:
        out.append((1 / max(d, 0.05), f"TOO SMOOTH (detail {d:.2f}x of photo): add roughness variation, normal/bump detail "
                    "and stronger grain contrast (stretched noise, 2-3 scales)"))
    elif d > 1.7:
        out.append((d, f"TOO NOISY ({d:.2f}x detail of photo): reduce texture contrast, raise samples/denoise"))
    return [h for _, h in sorted(out, key=lambda x: -x[0])]


# ------------------------------------------------------------- report image
# Built-in 3x5 pixel font for the report image: 15 bits per glyph, row by row, so no font file is needed.
_GLYPHS = {
    "A": "010101111101101", "B": "110101110101110", "C": "011100100100011", "D": "110101101101110",
    "E": "111100110100111", "F": "111100110100100", "G": "011100101101011", "H": "101101111101101",
    "I": "111010010010111", "J": "001001001101010", "K": "101101110101101", "L": "100100100100111",
    "M": "101111111101101", "N": "110101101101101", "O": "010101101101010", "P": "110101110100100",
    "Q": "010101101111011", "R": "110101110101101", "S": "011100010001110", "T": "111010010010010",
    "U": "101101101101111", "V": "101101101101010", "W": "101101111111101", "X": "101101010101101",
    "Y": "101101010010010", "Z": "111001010100111", "0": "111101101101111", "1": "010110010010111",
    "2": "110001010100111", "3": "110001010001110", "4": "101101111001001", "5": "111100110001110",
    "6": "011100111101111", "7": "111001010010010", "8": "111101111101111", "9": "111101111001110",
    ".": "000000000000010", "-": "000000111000000", "%": "101001010100101", ":": "000010000010000",
    "/": "001001010100100", "+": "000010111010000", "=": "000111000111000", "(": "010100100100010",
    ")": "010001001001010", " ": "000000000000000",
}


def _text(img: np.ndarray, x: int, y: int, s: str, scale: int = 3, col: tuple[float, float, float] = (0, 0, 0)) -> None:
    """Draw `s` (A-Z 0-9 and a few symbols, upper-cased) with a built-in 3x5 pixel font."""
    for ch in s.upper():
        g = _GLYPHS.get(ch, _GLYPHS[" "])
        for i, bit in enumerate(g):
            if bit == "1":
                r, c = y + (i // 3) * scale, x + (i % 3) * scale
                img[r:r + scale, c:c + scale] = col
        x += 4 * scale


def write_report_png(
    path: str | Path, ref_png: str | Path, render_png: str | Path, rep: dict[str, object],
    mask_ref: Mask | None = None, mask_model: Mask | str | None = None,
) -> None:
    """Side-by-side masked crops (photo left, render right) with palette swatches and the key numbers underneath."""
    ref, ra = _load(ref_png)
    mdl, ma = _load(render_png)
    mr = mask_ref if mask_ref is not None else _auto_mask(ref, ra)
    mm = _model_mask(mask_model, mdl, ma)
    H = 360
    panels = []
    for img, m in ((ref, mr), (mdl, mm)):
        rows, cols = np.where(m)
        sub = img[rows.min():rows.max() + 1, cols.min():cols.max() + 1]
        sm = m[rows.min():rows.max() + 1, cols.min():cols.max() + 1]
        sub = np.where(sm[..., None], sub, 0.5)  # grey outside the object
        w = max(8, round(sub.shape[1] * H / sub.shape[0]))
        panels.append(_resize(sub, H, w))
    W = max(p.shape[1] for p in panels)
    pal = rep["palette"]
    lines = [
        f"DELTA E {pal['delta']:.1f}   CONTRAST X{rep['ratios']['contrast']:.2f}   TOP1 X{rep['ratios']['top1']:.2f}",
        f"HL AREA X{rep['ratios']['hl_area']:.2f}   GLOSS {rep['ref']['highlights']['gloss']:.2f} / "
        f"{rep['model']['highlights']['gloss']:.2f}   DETAIL X{rep['ratios']['detail']:.2f}",
        f"MEAN L {rep['ref']['tone']['mean']:.0f} / {rep['model']['tone']['mean']:.0f}   (PHOTO / RENDER)",
    ]
    canvas = np.ones((H + 70 + 24 * len(lines) + 10, 2 * W + 30, 3), np.float32)
    for j, (p, sw) in enumerate(zip(panels, (pal["palette_ref"], pal["palette_model"]))):
        x0 = 10 + j * (W + 10)
        canvas[0:H, x0:x0 + p.shape[1]] = np.clip(p, 0, 1)
        x = x0
        for s in sw:  # swatch strip, width proportional to weight
            wpx = max(2, int(s.weight * W))
            canvas[H + 10:H + 60, x:x + wpx] = s.rgb
            x += wpx
    for i, line in enumerate(lines):
        _text(canvas, 10, H + 70 + 24 * i, line, 3)
    rm.save_image(path, canvas)
