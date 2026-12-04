"""Diagnosis render: import the raw and the optimized skinned GLB at rest pose, same face view (Blender 5.3).

Usage: blender -b --factory-startup --python art/benchmark/cat/diag.py -- <glb> <prefix> <out dir> [nonormal|smooth]
Finds out whether shard artifacts come from the decimate/bake path (raw GLB) or from gltf-transform (optimized).
"""

from __future__ import annotations

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import kitbash  # noqa: E402

glb, prefix, out = sys.argv[sys.argv.index("--") + 1 :][:3]
kitbash.clean_scene()
bpy.ops.import_scene.gltf(filepath=glb)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.data.pose_position = "REST"
if len(sys.argv) > sys.argv.index("--") + 4 and sys.argv[sys.argv.index("--") + 4] == "nonormal":  # isolate the normal map
    for mat in bpy.data.materials:
        if mat.node_tree:
            for n in list(mat.node_tree.nodes):
                if n.type == "NORMAL_MAP":
                    for lk in list(n.outputs["Normal"].links):
                        mat.node_tree.links.remove(lk)
ms = [m for m in common.meshes_of() if m.vertex_groups]
if len(sys.argv) > sys.argv.index("--") + 4 and sys.argv[sys.argv.index("--") + 4] == "smooth":  # shade every face smooth, dropping split normals
    for m in ms:
        with bpy.context.temp_override(object=m, active_object=m, selected_objects=[m]):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
            bpy.ops.object.shade_smooth(keep_sharp_edges=False)
common.render_views(ms, prefix, Path(out), views={"face": common.VIEWS["face"]})
