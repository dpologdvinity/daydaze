"""Measure a Blender model against a reference photo instead of eyeballing it.

Pure numpy except where noted (`bpy` is only imported lazily by the image and
render helpers, so the mask math can be tested with plain Python + numpy).

Workflow (all lengths in mm unless a name says meters):
  1. `mm_per_px(p1, p2, length_mm)`      calibrate the photo from a known length.
  2. `load_image(path)` / `silhouette_mask(rgb)`   photo -> boolean mask.
  3. `render_silhouette(objs, frame)`    model -> boolean mask at the same scale.
  4. `compare_masks(ref, mdl, mpp)`      IoU, edge distance and bbox error in mm.
  5. `write_diff_png(path, ref, mdl)`    reference edge in red over the render.
  6. `outline_from_mask(mask, mpp, tol)` smooth closed outline in METERS, ready
     to extrude as a body / panel / part.

Pixel conventions: arrays are (rows, cols) with row 0 at the TOP of the image
(the usual photo order). World conventions: meters; a `Frame` maps a world
plane to the photo. View names (Z-up world; STANDING objects use `side`!):

  view          aliases                    X/Y/Z seen as            camera looks from
  `front`       `top`, `plan`              X right / Y up           +Z (a TOP-DOWN plan)
  `side`        `front_upright`,           X right / Z up           -Y (the usual upright photo)
                `photo_side`
  `end`         `end_upright`              Y right / Z up           +X

`Frame.from_photo` builds a frame from the photo's pixel for a known world point
and `Frame.row_of(z_m)` / `col_of(x_m)` give the pixel of a world height/width.

Usage: see `ref_check.py` (CLI) and `.agents/skills/blender-reference-matching`.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence

import numpy as np

Mask = np.ndarray  # bool, shape (h, w), row 0 = top
Pt = tuple[float, float]


# ------------------------------------------------------------- calibration
def mm_per_px(p1: Pt, p2: Pt, length_mm: float) -> float:
    """Photo scale from two pixel points that are `length_mm` apart in reality."""
    d = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
    if d <= 0 or length_mm <= 0:
        raise ValueError("calibration points must differ and the length must be positive")
    return length_mm / d


def resize_rows(arr: np.ndarray, factor: float) -> np.ndarray:
    """Stretch an image/mask vertically by `factor` (linear; bool masks come back as bool).

    Photos are sometimes not uniformly scaled (the Stratocaster reference is
    ~5% too wide). Calibrate x and y separately (`mm_per_px` on a horizontal
    and on a vertical known length), then call this with
    `factor = mm_per_px_y / mm_per_px_x` so pixels become square at the x scale.
    """
    h = arr.shape[0]
    new_h = max(1, int(round(h * factor)))
    src = np.clip((np.arange(new_h) + 0.5) / factor - 0.5, 0, h - 1)
    i0 = np.floor(src).astype(int)
    i1 = np.minimum(i0 + 1, h - 1)
    t = (src - i0).reshape((-1,) + (1,) * (arr.ndim - 1))
    out = arr[i0] * (1 - t) + arr[i1] * t
    return out > 0.5 if arr.dtype == bool else out.astype(arr.dtype)


def fit_scale(px: Sequence[float], mm: Sequence[float]) -> tuple[float, float, float]:
    """Least-squares `mm = a * px + b` from many known features (e.g. fret lines).

    Returns (mm_per_px, offset_mm, rms_mm). The rms tells how consistent the
    photo is (perspective makes it grow); use it instead of trusting two points.
    """
    a, b = np.polyfit(np.asarray(px, float), np.asarray(mm, float), 1)
    res = np.asarray(mm, float) - (a * np.asarray(px, float) + b)
    return float(a), float(b), float(np.sqrt(np.mean(res ** 2)))


# -------------------------------------------------------------- image load
def load_image(path: str | Path) -> np.ndarray:
    """Read PNG/JPG through Blender: float32 (h, w, 3) in 0..1, raw (not tone-mapped), row 0 on top."""
    import bpy  # lazy: only the image/render helpers need Blender

    im = bpy.data.images.load(str(path))
    try:
        im.colorspace_settings.name = "Non-Color"  # keep the file's own values
        w, h = im.size
        buf = np.empty(w * h * im.channels, np.float32)
        im.pixels.foreach_get(buf)
        arr = buf.reshape(h, w, im.channels)[..., :3]
    finally:
        bpy.data.images.remove(im)
    return np.ascontiguousarray(arr[::-1])  # Blender stores rows bottom-up


def save_image(path: str | Path, rgb: np.ndarray) -> None:
    """Write float (h, w, 3|4) 0..1 (row 0 on top) as PNG through Blender."""
    import bpy

    h, w = rgb.shape[:2]
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., : rgb.shape[2]] = rgb
    im = bpy.data.images.new("ref_match_out", w, h, alpha=True)
    try:
        im.colorspace_settings.name = "Non-Color"
        im.pixels.foreach_set(np.ascontiguousarray(rgba[::-1]).ravel())
        im.filepath_raw = str(path)
        im.file_format = "PNG"
        im.save()
    finally:
        bpy.data.images.remove(im)


# ---------------------------------------------------------- mask utilities
def _otsu(values: np.ndarray, bins: int = 256) -> float:
    """Otsu threshold of a 1-D float array."""
    if values.size == 0 or float(values.min()) == float(values.max()):
        raise ValueError("flat image: no foreground/background split")
    hist, edges = np.histogram(values, bins=bins)
    p = hist / hist.sum()
    centers = (edges[:-1] + edges[1:]) / 2
    w0 = np.cumsum(p)
    m0 = np.cumsum(p * centers)
    mt = m0[-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        var = (mt * w0 - m0) ** 2 / (w0 * (1 - w0))
    return float(centers[int(np.nanargmax(var))])


def _label_largest(mask: Mask) -> Mask:
    """Largest 4-connected component (iterative flood fill, no scipy)."""
    h, w = mask.shape
    flat = mask.ravel()
    seen = np.zeros(flat.size, bool)
    best: list[int] = []
    for start in np.flatnonzero(flat):
        if seen[start]:
            continue
        seen[start] = True
        comp, stack = [start], [start]
        while stack:
            i = stack.pop()
            r, c = divmod(i, w)
            for j, ok in ((i - w, r > 0), (i + w, r < h - 1), (i - 1, c > 0), (i + 1, c < w - 1)):
                if ok and flat[j] and not seen[j]:
                    seen[j] = True
                    comp.append(j)
                    stack.append(j)
        if len(comp) > len(best):
            best = comp
    out = np.zeros(flat.size, bool)
    out[best] = True
    return out.reshape(h, w)


def fill_holes(mask: Mask) -> Mask:
    """Fill every hole: background not 4-connected to the image border becomes foreground."""
    pad = np.pad(~mask, 1, constant_values=True)  # pad so the border is one background region
    return ~_label_largest_from(pad, (0, 0))[1:-1, 1:-1] | mask


def _label_largest_from(mask: Mask, seed: tuple[int, int]) -> Mask:
    """The 4-connected component of `mask` containing `seed`."""
    h, w = mask.shape
    out = np.zeros_like(mask)
    stack = [seed[0] * w + seed[1]]
    flat, o = mask.ravel(), out.ravel()
    o[stack[0]] = True
    while stack:
        i = stack.pop()
        r, c = divmod(i, w)
        for j, ok in ((i - w, r > 0), (i + w, r < h - 1), (i - 1, c > 0), (i + 1, c < w - 1)):
            if ok and flat[j] and not o[j]:
                o[j] = True
                stack.append(j)
    return out


def _shift_or(m: Mask, r: int, how: str) -> Mask:
    """Binary dilation (`or`) or erosion (`and`) by a (2r+1) square, separable."""
    f = np.logical_or if how == "or" else np.logical_and
    fill = how == "and"
    out = m
    for axis in (0, 1):
        acc = out.copy()
        for s in range(1, r + 1):
            for sign in (1, -1):
                sh = np.roll(out, sign * s, axis=axis)
                edge = [slice(None)] * 2
                edge[axis] = slice(0, s) if sign == 1 else slice(-s, None)
                sh[tuple(edge)] = fill
                acc = f(acc, sh)
        out = acc
    return out


def morph_close(mask: Mask, r: int) -> Mask:
    """Closing (dilate then erode) with a square of radius r px: seals hairline gaps."""
    return _shift_or(_shift_or(mask, r, "or"), r, "and")


def morph_open(mask: Mask, r: int) -> Mask:
    """Opening (erode then dilate): removes spikes thinner than 2r+1 px (strings, strap pins)."""
    return _shift_or(_shift_or(mask, r, "and"), r, "or")


Box = tuple[int, int, int, int]  # c0, r0, c1, r1 in pixels


def polygon_mask(points_px: Sequence[tuple[float, float]], shape: tuple[int, int]) -> Mask:
    """Hand-traced polygon (col, row pixel points) rasterized to a (rows, cols) mask (even-odd rule).

    Use it when no automatic mask works (dark object on a dark backdrop, cluttered photo).
    """
    if len(points_px) < 3:
        raise ValueError("a polygon mask needs at least 3 points")
    rows, cols = shape
    yy, xx = np.mgrid[0:rows, 0:cols]
    xx, yy = xx + 0.5, yy + 0.5
    inside = np.zeros(shape, bool)
    pts = list(points_px)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1], strict=True):
        if y0 == y1:
            continue
        crosses = (y0 > yy) != (y1 > yy)
        xcross = x0 + (yy - y0) * (x1 - x0) / (y1 - y0)
        inside ^= crosses & (xx < xcross)
    return inside


def silhouette_mask(
    rgb: np.ndarray,
    thresh: float | None = None,
    bg: Sequence[float] | str | None = None,
    close_px: int = 2,
    open_px: int = 0,
    fill: bool = True,
    keep: Box | None = None,
    erase: Sequence[Box] = (),
) -> Mask:
    """Object-vs-background mask from a photo with a plain (white, gray or any flat) backdrop.

    Background color = median of the image border (override with `bg`; `bg="rowwise"`
    uses the median of the left and right border pixels of each row, for a vertical
    gradient backdrop). Pixels whose max channel distance from it exceeds `thresh`
    (Otsu if None) are object. `keep` (only this box) and `erase` (blank these
    boxes) apply BEFORE the largest-blob step, so they can cut an object out of a
    multi-object photo. Then: close small gaps, keep the largest component and, if
    `fill`, fill holes (white pickguards, reflections). Pass `fill=False` for objects
    whose holes are real (a mug handle window, a chair back). `open_px` > 0 also cuts
    thin protrusions. Raises ValueError when nothing is left.
    """
    img = rgb[..., :3].astype(np.float32)
    if isinstance(bg, str):
        if bg != "rowwise":
            raise ValueError("bg must be a color, None or 'rowwise'")
        edge = np.concatenate([img[:, :3], img[:, -3:]], axis=1)  # (rows, 6, 3)
        bgimg = np.median(edge, axis=1)[:, None, :]
    else:
        if bg is None:
            border = np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])
            bg = np.median(border, axis=0)
        bgimg = np.asarray(bg, np.float32)
    dist = np.abs(img - bgimg).max(axis=2)
    t = _otsu(dist.ravel()) if thresh is None else thresh
    m = dist > t
    if keep is not None:
        k = np.zeros_like(m)
        k[keep[1]:keep[3], keep[0]:keep[2]] = True
        m &= k
    for c0, r0, c1, r1 in erase:
        m[r0:r1, c0:c1] = False
    if close_px:
        m = morph_close(m, close_px)
    if open_px:
        m = morph_open(m, open_px)
    if not m.any():
        raise ValueError("silhouette mask is empty: lower thresh, check keep/erase boxes, or use a polygon mask")
    m = _label_largest(m)
    return fill_holes(m) if fill else m


def edge_pixels(mask: Mask) -> np.ndarray:
    """(N, 2) array of (col, row) for mask pixels that touch the background (4-neighborhood)."""
    p = np.pad(mask, 1)
    inner = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    rr, cc = np.nonzero(mask & ~inner)
    return np.stack([cc, rr], axis=1).astype(np.float64)


# ------------------------------------------------------------ model render
@dataclass(frozen=True)
class Frame:
    """How a world plane lines up with a photo.

    `origin_px` is the pixel (col, row) where the world origin lands, `view`
    is one of the names in `VIEW_ALIASES` (see module docstring; `top` = `front`,
    `front_upright`/`photo_side` = `side`), `mm_per_px` the scale.

    Row math (origin_px = pixel of world (0, 0), rows grow DOWN):
        row = origin_row - up_m * 1000 / mm_per_px
        col = origin_col + right_m * 1000 / mm_per_px
    Example: a mug photographed upright, base at row 540, centerline at col 300:
        fr = Frame.from_photo(w, h, mpp, world_m=(0.0, 0.0), px=(300, 540), view="side")
        fr.row_of(0.095)  # row of the rim at 95 mm
    """

    width: int
    height: int
    mm_per_px: float
    origin_px: Pt
    view: str = "front"

    def __post_init__(self) -> None:
        """Validate the view name early so a typo fails before any measuring."""
        canonical_view(self.view)  # fail early with a helpful message

    @classmethod
    def from_photo(cls, width: int, height: int, mm_per_px: float, world_m: Pt, px: Pt, view: str = "side") -> "Frame":
        """Frame where world point `world_m` = (right, up) in meters sits at photo pixel `px` = (col, row)."""
        ox = px[0] - world_m[0] * 1000 / mm_per_px
        oy = px[1] + world_m[1] * 1000 / mm_per_px
        return cls(width, height, mm_per_px, (ox, oy), view)

    def row_of(self, up_m: float) -> float:
        """Photo row of world height `up_m` (the second view axis; Z for upright views)."""
        return self.origin_px[1] - up_m * 1000 / self.mm_per_px

    def col_of(self, right_m: float) -> float:
        """Photo column of world offset `right_m` along the first view axis."""
        return self.origin_px[0] + right_m * 1000 / self.mm_per_px

    def to_world(self, col: float, row: float) -> Pt:
        """Pixel -> (right, up) world meters in the view plane."""
        return ((col - self.origin_px[0]) * self.mm_per_px / 1000, (self.origin_px[1] - row) * self.mm_per_px / 1000)


VIEW_ALIASES = {"front": "front", "top": "front", "plan": "front", "side": "side", "front_upright": "side",
                "photo_side": "side", "end": "end", "end_upright": "end"}


def canonical_view(view: str) -> str:
    """Resolve a view name or alias to 'front' | 'side' | 'end'."""
    try:
        return VIEW_ALIASES[view]
    except KeyError:
        raise ValueError(f"unknown view {view!r}; use one of {sorted(VIEW_ALIASES)} (standing objects: 'side')") from None


# Camera Euler (XYZ radians) per canonical view: front looks down -Z, side looks along +Y (from -Y), end looks along -X (from +X).
_VIEW_ROT = {"front": (0.0, 0.0, 0.0), "side": (math.pi / 2, 0.0, 0.0), "end": (math.pi / 2, 0.0, math.pi / 2)}


def render_silhouette(objs: Sequence["object"], frame: Frame, thresh: float = 0.5) -> Mask:
    """Render `objs` as a white-on-black orthographic silhouette aligned to `frame`.

    Uses a throwaway scene (yours is untouched): emission-white material
    override, black world, Raw view transform, Cycles 4 samples, no lights.
    """
    import bpy
    from mathutils import Euler, Vector

    src = bpy.context.scene
    sc = bpy.data.scenes.new("ref_match_tmp")
    cam_data = bpy.data.cameras.new("ref_match_cam")
    cam = bpy.data.objects.new("ref_match_cam", cam_data)
    mat = bpy.data.materials.new("ref_match_white")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (1, 1, 1, 1)
    emit.inputs["Strength"].default_value = 1.0
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    world = bpy.data.worlds.new("ref_match_world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0, 0, 0, 1)
    try:
        for o in objs:
            sc.collection.objects.link(o)  # type: ignore[arg-type]
        sc.collection.objects.link(cam)
        sc.camera, sc.world = cam, world
        sc.render.engine = "CYCLES"
        sc.cycles.samples = 4
        sc.cycles.use_denoising = False
        sc.cycles.device = "CPU"
        sc.render.threads_mode = "FIXED"
        sc.render.threads = 3
        sc.cycles.filter_width = 1.0
        sc.render.film_transparent = False
        sc.view_settings.view_transform = "Raw"  # no sRGB encode, so 0.5 means 50% coverage
        sc.view_settings.look = "None"
        sc.render.resolution_x, sc.render.resolution_y = frame.width, frame.height
        sc.render.resolution_percentage = 100
        sc.render.image_settings.file_format = "PNG"
        sc.view_layers[0].material_override = mat
        cam_data.type = "ORTHO"
        cam_data.sensor_fit = "AUTO"  # ortho_scale spans the LARGER image side
        cam_data.ortho_scale = max(frame.width, frame.height) * frame.mm_per_px / 1000
        cam_data.clip_start, cam_data.clip_end = 0.001, 100.0
        # the image center must see the world point that pixel (w/2, h/2) stands for
        cu, cv = frame.to_world(frame.width / 2, frame.height / 2)
        view = canonical_view(frame.view)
        rot = Euler(_VIEW_ROT[view], "XYZ")
        right = Vector((1, 0, 0)) if view != "end" else Vector((0, 1, 0))
        up = Vector((0, 1, 0)) if view == "front" else Vector((0, 0, 1))
        back = right.cross(up)  # points toward the camera
        cam.location = right * cu + up * cv + back * 10.0
        cam.rotation_euler = rot
        path = Path(bpy.app.tempdir) / "ref_match_sil.png"
        sc.render.filepath = str(path)
        bpy.ops.render.render(write_still=True, scene=sc.name)
        arr = load_image(path)
    finally:
        for o in list(sc.collection.objects):
            sc.collection.objects.unlink(o)
        bpy.data.scenes.remove(sc)
        for blk in (cam, cam_data, mat, world):
            (bpy.data.objects if blk is cam else bpy.data.cameras if blk is cam_data
             else bpy.data.materials if blk is mat else bpy.data.worlds).remove(blk)
        if bpy.context.window:
            bpy.context.window.scene = src
    return arr[..., 0] > thresh


# ------------------------------------------------------------- comparison
# Peak scratch memory for the brute-force edge-distance step (see _nearest_chunk).
NEAREST_BUDGET_BYTES = 128 * 1024 * 1024


def _nearest_chunk(n_b: int, budget: int = NEAREST_BUDGET_BYTES) -> int:
    """Rows of `a` per step so the diff, its square and the row sums fit `budget`.

    Real peak per (a, b) pair is 40 bytes (two float64 coordinates for diff and square, one for the sum); 48 leaves headroom.
    """
    return max(1, budget // (n_b * 48))


def _nearest(a: np.ndarray, b: np.ndarray, chunk: int | None = None) -> np.ndarray:
    """Distance from each point of a to its nearest point of b (chunked brute force)."""
    chunk = chunk or _nearest_chunk(len(b))
    out = np.empty(len(a))
    for i in range(0, len(a), chunk):
        d = a[i : i + chunk, None, :] - b[None, :, :]
        out[i : i + chunk] = np.sqrt((d ** 2).sum(-1).min(axis=1))
    return out


def _bbox(mask: Mask) -> tuple[float, float, float, float]:
    """Bounding box (x0, y0, x1, y1) in pixels of a boolean mask's True region."""
    rr, cc = np.nonzero(mask)
    return float(cc.min()), float(rr.min()), float(cc.max() + 1), float(rr.max() + 1)


def compare_masks(ref: Mask, mdl: Mask, mm_per_px: float) -> dict[str, float]:
    """Numbers that say how far the model silhouette is from the reference.

    iou            intersection over union (1.0 = identical)
    hausdorff_mm   worst edge-to-edge distance, either direction
    hd95_mm        95th percentile of the same (robust to one stray pixel)
    mean_edge_mm   mean edge distance
    bbox_*_mm      model minus reference: width, height, and each side (min/max
                   x/y in photo axes; positive x = model extends further right,
                   positive y = further DOWN the photo)
    """
    if ref.shape != mdl.shape:
        raise ValueError(f"mask shapes differ: {ref.shape} vs {mdl.shape}")
    if not ref.any() or not mdl.any():
        which = "reference" if not ref.any() else "model"
        cause = ("threshold/crop removed everything: check silhouette_mask thresh, --keep/--erase boxes"
                 if which == "reference" else
                 "object hidden or not linked, wrong view (a standing Z-up object needs view='side'; "
                 "'front' is a top-down plan), or the object lies outside the frame (check origin_px)")
        raise ValueError(f"{which} mask is empty. Likely cause: {cause}")
    inter, union = (ref & mdl).sum(), (ref | mdl).sum()
    er, em = edge_pixels(ref), edge_pixels(mdl)
    d = np.concatenate([_nearest(er, em), _nearest(em, er)]) * mm_per_px
    rb, mb = _bbox(ref), _bbox(mdl)
    k = mm_per_px
    return {
        "iou": float(inter / union) if union else 1.0,
        "hausdorff_mm": float(d.max()),
        "hd95_mm": float(np.percentile(d, 95)),
        "mean_edge_mm": float(d.mean()),
        "bbox_width_mm": (mb[2] - mb[0]) * k - (rb[2] - rb[0]) * k,
        "bbox_height_mm": (mb[3] - mb[1]) * k - (rb[3] - rb[1]) * k,
        "bbox_left_mm": (mb[0] - rb[0]) * k,
        "bbox_right_mm": (mb[2] - rb[2]) * k,
        "bbox_top_mm": (mb[1] - rb[1]) * k,
        "bbox_bottom_mm": (mb[3] - rb[3]) * k,
        "ref_width_mm": (rb[2] - rb[0]) * k,
        "ref_height_mm": (rb[3] - rb[1]) * k,
    }


def write_diff_png(path: str | Path, ref: Mask, mdl: Mask, photo: np.ndarray | None = None) -> None:
    """Side-by-side PNG: [photo or reference mask | model render with the reference edge in red].

    Right panel colors: gray = model inside reference, blue = model sticks OUT
    of the reference, orange = model is MISSING part of the reference, red
    line = the reference edge.
    """
    h, w = ref.shape
    left = np.ones((h, w, 3), np.float32) * 0.15
    left[ref] = 0.8
    if photo is not None:
        left = photo[..., :3].astype(np.float32)
    right = np.full((h, w, 3), 0.08, np.float32)
    right[ref & mdl] = 0.75
    right[mdl & ~ref] = (0.2, 0.4, 1.0)
    right[ref & ~mdl] = (1.0, 0.65, 0.1)
    e = edge_pixels(ref).astype(int)
    right[e[:, 1], e[:, 0]] = (1, 0, 0)
    left[e[:, 1], e[:, 0]] = (1, 0, 0)
    save_image(path, np.concatenate([left, right], axis=1))


# ------------------------------------------------------------- outline
def trace_boundary(mask: Mask) -> np.ndarray:
    """Outer boundary of the (single, hole-free) mask as an ordered loop of pixel CORNERS.

    Crack following with the object on the right-hand side; returns (N, 2)
    (col, row) float points, so the polygon area equals the mask area exactly.
    """
    p = np.pad(mask, 1)  # padded[r + 1, c + 1] = mask[r, c]

    def fg(c: int, r: int) -> bool:
        return bool(p[r + 1, c + 1])

    rr, cc = np.nonzero(mask)
    r0 = int(rr.min())
    c0 = int(cc[rr == r0].min())
    # start on the top edge of pixel (c0, r0), heading +x (object below = right-hand side in image coords)
    x, y, d = c0, r0, 0  # d: 0=+x 1=+y 2=-x 3=-y
    dx, dy = (1, 0, -1, 0), (0, 1, 0, -1)
    pts = []
    start = (x, y, d)
    while True:
        pts.append((x, y))
        x, y = x + dx[d], y + dy[d]
        # pixels ahead-left and ahead-right of the heading, from the new corner
        if d == 0:
            left, right = fg(x, y - 1), fg(x, y)
        elif d == 1:
            left, right = fg(x, y), fg(x - 1, y)
        elif d == 2:
            left, right = fg(x - 1, y), fg(x - 1, y - 1)
        else:
            left, right = fg(x - 1, y - 1), fg(x, y - 1)
        if left:
            d = (d - 1) % 4  # turn toward the object's far side
        elif not right:
            d = (d + 1) % 4
        if (x, y, d) == start:
            break
    return np.asarray(pts, float)


def _resample_closed(pts: np.ndarray, n: int) -> np.ndarray:
    """n points evenly spaced by arc length along a closed polyline."""
    a = np.vstack([pts, pts[:1]])
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(a, axis=0).T))])
    u = np.linspace(0, s[-1], n, endpoint=False)
    return np.stack([np.interp(u, s, a[:, 0]), np.interp(u, s, a[:, 1])], axis=1)


def _smooth_closed(pts: np.ndarray, sigma: float) -> np.ndarray:
    """Circular gaussian smoothing of an evenly sampled closed loop (sigma in samples)."""
    r = max(1, int(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    out = np.empty_like(pts)
    for i in (0, 1):
        ext = np.concatenate([pts[-r:, i], pts[:, i], pts[:r, i]])
        out[:, i] = np.convolve(ext, k, mode="valid")
    return out


def douglas_peucker_closed(pts: np.ndarray, tol: float) -> np.ndarray:
    """Douglas-Peucker for a closed loop: split at the point farthest from pts[0], simplify both halves."""
    far = int(np.argmax(np.hypot(*(pts - pts[0]).T)))

    def dp(a: np.ndarray) -> list[int]:
        keep = {0, len(a) - 1}
        stack = [(0, len(a) - 1)]
        while stack:
            i, j = stack.pop()
            if j <= i + 1:
                continue
            seg = a[j] - a[i]
            L = np.hypot(*seg) or 1e-12
            dist = np.abs(seg[0] * (a[i + 1 : j, 1] - a[i, 1]) - seg[1] * (a[i + 1 : j, 0] - a[i, 0])) / L
            k = int(np.argmax(dist))
            if dist[k] > tol:
                m = i + 1 + k
                keep.add(m)
                stack += [(i, m), (m, j)]
        return sorted(keep)

    h1 = pts[: far + 1]
    h2 = np.vstack([pts[far:], pts[:1]])
    i1 = dp(h1)
    i2 = dp(h2)
    return np.vstack([h1[i1][:-1], h2[i2][:-1]])


def _catmull_closed(c: np.ndarray, n: int) -> np.ndarray:
    """Closed Catmull-Rom spline through c, resampled evenly to n points."""
    k = len(c)
    t = np.linspace(0, 1, 24, endpoint=False)[:, None]
    dense = []
    for i in range(k):
        p0, p1, p2, p3 = (c[(i + j) % k] for j in (-1, 0, 1, 2))
        dense.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return _resample_closed(np.vstack(dense), n)


def outline_from_mask(
    mask: Mask,
    mm_per_px: float,
    simplify_tol_mm: float = 1.0,
    origin_px: Pt | None = None,
    n: int = 256,
    smooth_mm: float = 3.0,
    return_ctrl: bool = False,
) -> np.ndarray | tuple[np.ndarray, np.ndarray]:
    """Smooth closed outline of the mask in METERS, counter-clockwise, v up.

    Pipeline: crack-follow the mask edge, resample every ~1 px, gaussian-smooth
    (`smooth_mm` sigma kills the pixel staircase), Douglas-Peucker to the
    control polygon (`simplify_tol_mm`, big tol = fewer, rounder control
    points), then a closed Catmull-Rom through those points sampled to `n`
    points. `origin_px` (col, row) is the pixel that becomes (0, 0); default is
    the image center. With `return_ctrl` also returns the control points.
    The mask must be one blob; run `silhouette_mask` first.
    """
    raw = trace_boundary(mask)
    h, w = mask.shape
    oc, orow = origin_px if origin_px is not None else (w / 2, h / 2)
    m = max(int(len(raw)), 16)
    dense = _resample_closed(raw, m)  # about one sample per pixel of boundary
    spacing = np.hypot(*np.diff(np.vstack([dense, dense[:1]]), axis=0).T).mean()
    dense = _smooth_closed(dense, max(0.5, smooth_mm / mm_per_px / spacing))
    ctrl = douglas_peucker_closed(dense, max(0.3, simplify_tol_mm / mm_per_px))
    loop = _catmull_closed(ctrl, n) if len(ctrl) >= 4 else _resample_closed(ctrl, n)

    def to_m(a: np.ndarray) -> np.ndarray:
        out = np.stack([(a[:, 0] - oc), (orow - a[:, 1])], axis=1) * mm_per_px / 1000.0
        area = 0.5 * np.sum(out[:, 0] * np.roll(out[:, 1], -1) - np.roll(out[:, 0], -1) * out[:, 1])
        return out if area > 0 else out[::-1]  # counter-clockwise

    loop_m = to_m(loop)
    return (loop_m, to_m(ctrl)) if return_ctrl else loop_m


def rasterize_outline(loop_m: np.ndarray, frame: Frame) -> Mask:
    """Even-odd polygon fill of an outline (meters) into a mask at `frame`'s scale (no Blender needed)."""
    h, w = frame.height, frame.width
    cols = loop_m[:, 0] * 1000 / frame.mm_per_px + frame.origin_px[0]
    rows = frame.origin_px[1] - loop_m[:, 1] * 1000 / frame.mm_per_px
    mask = np.zeros((h, w), bool)
    ys = np.arange(h) + 0.5
    x0, y0 = cols, rows
    x1, y1 = np.roll(cols, -1), np.roll(rows, -1)
    for r, y in enumerate(ys):
        hit = (y0 <= y) != (y1 <= y)
        if not hit.any():
            continue
        xs = np.sort(x0[hit] + (y - y0[hit]) * (x1[hit] - x0[hit]) / (y1[hit] - y0[hit]))
        for a, b in zip(xs[0::2], xs[1::2]):
            mask[r, max(0, int(math.ceil(a - 0.5))) : max(0, int(math.floor(b - 0.5)) + 1)] = True
    return mask
