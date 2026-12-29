"""Scanned PBR sets (Poly Haven / ambientCG, CC0) as triplanar shader inputs.

Downloaded with ``acquire.py fetch polyhaven:<id> /tmp/acquire/<id> 2k`` (the
files are untrusted data; they are only ever opened as images). ``scan_available``
tells whether a set exists, so generators fall back to procedural color when it
does not (tests and CI never need the network). ``scan_inputs`` returns color,
roughness and height sockets sampled with BOX projection (triplanar: no UV
stretch on rocks) from Object coordinates, with two offset/rotated samples
blended by a noise mask so no tile repeat is visible. Height drives a Bump node
(a tangent-space normal map is wrong under box projection).
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bpy
from organic_nodes import Sock, map_range, node, noise_tex

# Where acquire.py puts downloaded scans (override with ORGANIC_SCAN_DIR); never inside the repo.
SCAN_ROOT = Path(os.environ.get("ORGANIC_SCAN_DIR", "/tmp/acquire"))
# Map slot -> image colorspace: only the diffuse map is sRGB, data maps must stay Non-Color.
_SLOTS = {"diff": "sRGB", "rough": "Non-Color", "disp": "Non-Color"}


def scan_files(sid: str) -> dict[str, Path] | None:
    """Map slot -> image path for scan ``sid`` (any resolution), or None if incomplete."""
    d = SCAN_ROOT / sid
    out: dict[str, Path] = {}
    for slot in _SLOTS:
        hits = sorted(d.glob(f"{sid}_{slot}_*.*")) if d.is_dir() else []
        hits = [h for h in hits if h.suffix.lower() in {".jpg", ".png", ".jpeg"}]
        if not hits:
            return None
        out[slot] = hits[-1]  # highest-resolution name sorts last (1k < 2k < 4k)
    return out


def scan_available(sid: str | None) -> bool:
    """True when ``sid`` is downloaded."""
    return bool(sid) and scan_files(sid) is not None


def _tex(nt: bpy.types.NodeTree, path: Path, slot: str, vec: Sock) -> Sock:
    """Image texture node with box (triplanar) projection of a PBR map; returns its color output."""
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = _SLOTS[slot]
    n = node(nt, "ShaderNodeTexImage", image=img, projection="BOX", projection_blend=0.3, interpolation="Smart")
    nt.links.new(vec, n.inputs["Vector"])
    return n.outputs["Color"]


def _mapped(nt: bpy.types.NodeTree, obj: Sock, scale: float, loc: tuple[float, float, float], rot_z: float) -> Sock:
    """Mapping node scaling, offsetting and rotating the object coordinates."""
    m = node(nt, "ShaderNodeMapping")
    nt.links.new(obj, m.inputs["Vector"])
    m.inputs["Scale"].default_value = (scale, scale, scale)
    m.inputs["Location"].default_value = loc
    m.inputs["Rotation"].default_value = (0.0, 0.0, rot_z)
    return m.outputs["Vector"]


def scan_inputs(nt: bpy.types.NodeTree, sid: str, obj: Sock, scale: float) -> tuple[Sock, Sock, Sock]:
    """(color, roughness, height) sockets; ``scale`` = tiles per meter in Object space."""
    files = scan_files(sid)
    if files is None:
        raise FileNotFoundError(f"scan {sid!r} not found under {SCAN_ROOT}; run acquire.py fetch polyhaven:{sid}")
    va = _mapped(nt, obj, scale, (0.0, 0.0, 0.0), 0.0)
    vb = _mapped(nt, obj, scale * 0.71, (0.37, 0.61, 0.23), 0.9)  # second sample: different scale and angle
    blend = map_range(nt, noise_tex(nt, obj, 0.9, 2.0), 0.35, 0.65)
    outs = []
    for slot in ("diff", "rough", "disp"):
        a, b = _tex(nt, files[slot], slot, va), _tex(nt, files[slot], slot, vb)
        mx = node(nt, "ShaderNodeMix", data_type="RGBA")
        nt.links.new(blend, mx.inputs[0])
        nt.links.new(a, mx.inputs[6])
        nt.links.new(b, mx.inputs[7])
        outs.append(mx.outputs[2])
    return outs[0], outs[1], outs[2]


def grade(nt: bpy.types.NodeTree, color: Sock, hue: float = 0.5, sat: float = 1.0, val: float = 1.0, jitter: float = 0.0) -> Sock:
    """Hue/Saturation/Value grade; ``jitter`` adds per-object random hue/value (instance variation)."""
    n = node(nt, "ShaderNodeHueSaturation")
    n.inputs["Hue"].default_value = hue
    n.inputs["Saturation"].default_value = sat
    n.inputs["Value"].default_value = val
    nt.links.new(color, n.inputs["Color"])
    if jitter:
        oi = node(nt, "ShaderNodeObjectInfo")
        r = map_range(nt, oi.outputs["Random"], 0.0, 1.0, -jitter, jitter)
        hs = node(nt, "ShaderNodeMath", operation="ADD")
        hs.inputs[1].default_value = hue
        nt.links.new(r, hs.inputs[0])
        nt.links.new(hs.outputs[0], n.inputs["Hue"])
    return n.outputs["Color"]
