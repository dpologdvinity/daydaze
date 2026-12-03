"""Fast Cycles preview tiers for headless Blender 5.3 (CPU), so an agent can iterate 5-10x more often.

    import fast_preview as fp
    fp.apply_fast_preview(bpy.context.scene, "draft")            # 640 px wide, a few seconds
    secs = fp.timed_render(bpy.context.scene, "/tmp/x.png", "review")   # 960 px wide

Tiers (width fixed, height follows the scene's current aspect ratio):
  draft   640 px, ~24 spp + adaptive + OpenImageDenoise: layout, color, lighting direction.
  review  960 px, ~64 spp: judge finish, gloss and grain against the photo.
  final   scene resolution untouched, 256 spp + denoise: deliverable renders.

What actually pays on Cycles CPU: few samples + denoise (the big one),
adaptive sampling, low bounce caps (diffuse/glossy/transmission), clamping
indirect light (kills fireflies so fewer samples suffice), a texture size cap,
the light tree (many lights) and a lower subdivision level. Tile size does
not matter on CPU. Threads are pinned (default 2) so shared machines stay usable.
Timings are for an idle machine. A real full scene (floor, many objects) under
load takes 3-4x longer, and portrait frames cost more than landscape: check
`os.getloadavg()[0]` first and pick the tier with `suggest_tier()`.
Measured numbers per tier: see `test_appearance.py --bench` and the skill.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from pathlib import Path

import bpy


@dataclass(frozen=True)
class Tier:
    """One preview quality level."""

    width: int | None  # None keeps the scene resolution
    samples: int
    threshold: float  # adaptive sampling noise threshold
    diffuse: int
    glossy: int
    transmission: int
    volume: int
    clamp_indirect: float
    texture_limit: str  # Cycles enum: 'OFF', '128' ... '8192'
    subdiv_render: int  # render-time subdivision cap (scene.render.simplify)


TIERS: dict[str, Tier] = {
    "draft": Tier(640, 24, 0.08, 2, 3, 4, 0, 4.0, "1024", 1),
    "review": Tier(960, 64, 0.03, 3, 4, 4, 1, 8.0, "2048", 2),
    "final": Tier(None, 256, 0.01, 4, 6, 8, 2, 20.0, "OFF", 6),
}


def suggest_tier(load: float | None = None, cpus: int | None = None) -> str:
    """Cheapest sensible tier for the current machine load: `draft` when busy, else `review`.

    Never returns `final`; ask for that explicitly. Under heavy load even `review`
    of a full scene can take 2-3 minutes per view.
    """
    import os

    load = os.getloadavg()[0] if load is None else load
    cpus = cpus or os.cpu_count() or 1
    return "draft" if load > cpus * 0.5 else "review"


def apply_fast_preview(scene: bpy.types.Scene, quality: str = "draft", threads: int = 2) -> Tier:
    """Configure `scene` for the named tier (Cycles CPU, OIDN denoise). Returns the Tier used."""
    if quality not in TIERS:
        raise ValueError(f"unknown tier {quality!r}; choose from {sorted(TIERS)}")
    t = TIERS[quality]
    r, c = scene.render, scene.cycles
    r.engine = "CYCLES"
    c.device = "CPU"
    r.threads_mode = "FIXED"
    r.threads = threads
    if t.width:
        aspect = r.resolution_y / r.resolution_x
        r.resolution_x, r.resolution_y = t.width, max(2, round(t.width * aspect))
    r.resolution_percentage = 100
    c.samples = t.samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = t.threshold
    c.adaptive_min_samples = 8
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_quality = "BALANCED" if quality != "final" else "HIGH"
    c.use_light_tree = True
    c.diffuse_bounces, c.glossy_bounces = t.diffuse, t.glossy
    c.transmission_bounces, c.volume_bounces = t.transmission, t.volume
    c.max_bounces = max(t.diffuse, t.glossy, t.transmission, t.volume) + 1
    c.transparent_max_bounces = 4 if quality != "final" else 8
    c.sample_clamp_indirect = t.clamp_indirect
    c.caustics_reflective = c.caustics_refractive = quality == "final"  # caustics only add fireflies in a preview
    c.texture_limit_render = t.texture_limit
    c.pixel_filter_type = "BLACKMAN_HARRIS"
    c.filter_width = 1.5
    r.use_simplify = True
    r.simplify_subdivision_render = t.subdiv_render
    r.simplify_child_particles_render = 0.3 if quality != "final" else 1.0
    r.use_persistent_data = True  # re-renders of the same scene skip BVH rebuilds
    return t


def timed_render_stats(scene: bpy.types.Scene, out_png: str | Path, quality: str = "draft") -> tuple[float, float]:
    """Like `timed_render` but returns (wall seconds, process CPU seconds).

    CPU seconds (all threads, incl. denoise) barely move with other jobs on the
    machine, so compare tiers with them; wall time is what you wait.
    """
    apply_fast_preview(scene, quality)
    scene.render.filepath = str(out_png)
    scene.render.image_settings.file_format = "PNG"
    t0, c0 = time.perf_counter(), time.process_time()
    bpy.ops.render.render(write_still=True)
    return time.perf_counter() - t0, time.process_time() - c0


def timed_render(scene: bpy.types.Scene, out_png: str | Path, quality: str = "draft") -> float:
    """Apply the tier, render a still to `out_png` and return wall-clock seconds (includes denoise, excludes scene build)."""
    return timed_render_stats(scene, out_png, quality)[0]
