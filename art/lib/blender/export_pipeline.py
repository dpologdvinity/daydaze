"""LOD, linked-duplicate instancing and glTF export for Blender 5.3.

``make_lod_and_instances`` builds ``<name>_LOD0/1/2`` (decimated copies) and
linked-duplicate instances (shared mesh data, so the exporter can emit
EXT_mesh_gpu_instancing). ``export_glb`` writes a GLB with the verified 5.3
exporter parameters, then runs gltf-transform ``optimize`` (meshopt + WebP) and
returns the file sizes. No JSON patching: alphaMode comes from the material
setup (see ``bake_pipeline.build_low_material``).
"""

from __future__ import annotations

import os
import subprocess
from collections.abc import Sequence
from typing import Any

import bpy

GLTF_TRANSFORM = "@gltf-transform/cli@4.5.1"


def make_lod_and_instances(
    obj: Any,
    ratios: Sequence[float] = (1.0, 0.5, 0.2),
    instances: Sequence[tuple[tuple[float, float, float], float]] = (),
) -> dict[str, list[Any]]:
    """Return ``{"lods": [...], "instances": [...], "root": [empty]}``.

    LOD i is a decimated copy (collapse, ratio ``ratios[i]``) of ``obj``'s
    evaluated mesh, named ``<obj.name>_LOD<i>``. ``instances`` are
    ``(location, z_rotation_radians)`` pairs; each becomes a linked duplicate
    (same mesh data) of LOD0, named ``<obj.name>_inst<i>``, parented to an Empty
    ``<obj.name>_instances`` (returned under "root"; export it with them for
    ``gpu_instances=True``). The original
    ``obj`` is left untouched.
    """
    col = obj.users_collection[0]
    depsgraph = bpy.context.evaluated_depsgraph_get()
    lods: list[Any] = []
    for i, ratio in enumerate(ratios):
        dup = obj.copy()
        dup.name = f"{obj.name}_LOD{i}"
        dup.data = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
        dup.data.name = dup.name
        dup.modifiers.clear()
        col.objects.link(dup)
        if ratio < 1.0:
            mod = dup.modifiers.new("Decimate", "DECIMATE")
            mod.ratio = ratio
            dup.data = bpy.data.meshes.new_from_object(dup.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            dup.data.name = dup.name
            dup.modifiers.clear()
        lods.append(dup)
    made: list[Any] = []
    # EXT_mesh_gpu_instancing is only emitted for linked duplicates that are children of one Empty.
    root = bpy.data.objects.new(f"{obj.name}_instances", None)
    col.objects.link(root)
    for i, (loc, rot_z) in enumerate(instances):
        inst = bpy.data.objects.new(f"{obj.name}_inst{i}", lods[0].data)  # shared mesh = linked duplicate
        inst.location = loc
        inst.rotation_euler[2] = rot_z
        inst.parent = root
        col.objects.link(inst)
        made.append(inst)
    return {"lods": lods, "instances": made, "root": [root]}


def opt_path(path: str) -> str:
    """``<stem>.opt.glb`` for any input suffix (``a.glb`` and ``a.gltf`` -> ``a.opt.glb``)."""
    return os.path.splitext(path)[0] + ".opt.glb"


def export_glb(
    objs: Sequence[Any],
    path: str,
    *,
    gpu_instances: bool = False,
    optimize: bool = True,
    keep_nodes: bool = False,
) -> dict[str, Any]:
    """Export ``objs`` to ``path`` (.glb) and optimize it to ``<stem>.opt.glb``.

    ``keep_nodes=True`` is for articulated props: gltf-transform runs with ``--compress false --simplify false`` because its meshopt/quantize
    step rewrites the translation and scale of leaf nodes (their pivots would no longer sit at the joint). The file is larger
    (positions stay float32); textures are still compressed to webp. Names, parents and local transforms survive; verify with
    ``qa_glb.mjs --expect-nodes``.

    Returns ``{"raw": path, "optimized": path|None, "raw_kb": float,
    "opt_kb": float|None}``. Raises ``RuntimeError`` if gltf-transform fails.
    """
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    with bpy.context.temp_override(selected_objects=list(objs), active_object=objs[0]):
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=True,
            export_apply=True,  # bake modifiers
            export_yup=True,  # Blender Z-up to glTF Y-up
            export_image_format="AUTO",
            export_gpu_instances=gpu_instances,
            export_cameras=False,
            export_lights=False,
        )
    result: dict[str, Any] = {
        "raw": path, "optimized": None, "raw_kb": os.path.getsize(path) / 1024, "opt_kb": None,
    }
    if optimize:
        out = opt_path(path)
        cmd = [
            "npx", "-y", GLTF_TRANSFORM, "optimize", path, out,
            "--compress", "false" if keep_nodes else "meshopt", "--texture-compress", "webp",
            "--flatten", "false", "--palette", "false", "--prune-attributes", "false",
            *(["--simplify", "false"] if keep_nodes else []),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0:
            raise RuntimeError(f"gltf-transform optimize failed:\n{proc.stderr[-800:]}")
        result["optimized"] = out
        result["opt_kb"] = os.path.getsize(out) / 1024
    return result
