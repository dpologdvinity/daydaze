"""Helper: import a downloaded cat glTF, print its objects and normalized size (Blender 5.3, headless).

Usage: blender -b --factory-startup --python art/benchmark/cat/inspect_src.py -- <dir with scene.gltf>
Reads an untrusted download as data only; it is imported, never executed.
"""

from __future__ import annotations

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "art" / "lib" / "blender"))
import kitbash  # noqa: E402

kitbash.clean_scene()
objs = kitbash.import_asset(Path(sys.argv[sys.argv.index("--") + 1]) / "scene.gltf")
for o in bpy.data.objects:
    extra = ""
    if o.type == "MESH":
        extra = f"tris={sum(len(p.vertices) - 2 for p in o.data.polygons)} verts={len(o.data.vertices)} vg={len(o.vertex_groups)} mods={[m.type for m in o.modifiers]} mats={[s.material.name for s in o.material_slots if s.material]} dim={tuple(round(d, 3) for d in o.dimensions)}"
    if o.type == "ARMATURE":
        extra = f"bones={len(o.data.bones)} scale={tuple(o.scale)}"
    print("OBJ", o.type, o.name, "parent=", o.parent.name if o.parent else None, extra)
print("ANIMS", [(a.name, tuple(round(x) for x in a.frame_range)) for a in bpy.data.actions])
lo, hi = kitbash.world_bbox([o for o in bpy.data.objects if o.type == "MESH"])
print("BBOX", tuple(round(v, 3) for v in (hi - lo)))
