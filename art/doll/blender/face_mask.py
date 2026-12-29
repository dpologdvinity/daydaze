"""Builds the wearable CC0 medical face mask for both Daydaze doll rigs.

Source: joepal_medical_mouth_protection by Joel Palmius (CC0 1.0),
MakeHuman community masks01 pack (https://static.makehumancommunity.org/assets/assetpacks/masks01.html).

Usage (after a build_doll.py run and a JEWELRY_ONLY run for each doll, which
leave .cache/rig[-m].blend and .cache/jewelry-body[-m].npz):
    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/face_mask.py

Fits the mask proxy to the saved shaped body (the same landmarks the jewelry
uses), binds it rigidly to the head bone and writes
public/models/doll/face-mask[-m].glb. The source folder is the downloaded
masks01 pack (MASK_DIR); DAYDAZE_MAIN points at the main checkout when this
runs in a worktree, where the git-ignored caches live. Credit: docs/assets.md.
"""

import os
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import proxies  # noqa: E402

REPO_ROOT = HERE.parents[2]
MAIN_ROOT = Path(os.environ.get("DAYDAZE_MAIN", str(REPO_ROOT)))
CACHE = MAIN_ROOT / "art" / "doll" / "blender" / ".cache"
MASK_DIR = Path(
    os.environ.get(
        "MASK_DIR",
        str(
            MAIN_ROOT
            / "local-assets"
            / "downloads"
            / "masks"
            / "hair-makehuman-masks01"
            / "extracted"
            / "clothes"
            / "joepal_medical_mouth_protection"
        ),
    )
)
OUT_DIR = REPO_ROOT / "public" / "models" / "doll"


def make_material(name: str) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.85

    tex_path = MASK_DIR / "munskydd.png"
    if tex_path.exists():
        img = bpy.data.images.load(str(tex_path))
        img.scale(512, 512)
        img.pack()
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    norm_path = MASK_DIR / "munskydd-normal.png"
    if norm_path.exists():
        nimg = bpy.data.images.load(str(norm_path))
        nimg.colorspace_settings.name = "Non-Color"
        nimg.scale(512, 512)
        nimg.pack()
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = nimg
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.7
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def build_one(suffix: str) -> None:
    """Builds and exports one doll's mask (suffix "" or "-m")."""
    rig_path = CACHE / f"rig{suffix}.blend"
    npz_path = CACHE / f"jewelry-body{suffix}.npz"
    out_path = OUT_DIR / f"face-mask{suffix}.glb"

    bpy.ops.wm.open_mainfile(filepath=str(rig_path))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    head_bone = next(
        (b.name for b in arm.data.bones if "head" in b.name.lower()),
        None,
    )
    if head_bone is None:
        raise RuntimeError(f"No head bone found in {rig_path}")

    d = np.load(str(npz_path), allow_pickle=True)
    pb = d["PB"]
    ground = float(d["GROUND"])
    scale = float(d["SCALE"])

    # Invert jewelry.to_blender: (x, -z, y - ground) * scale -> (x, y, z)
    mh_p = np.stack([pb[:, 0] / scale, pb[:, 2] / scale + ground, -pb[:, 1] / scale], 1)

    clo = proxies.read_mhclo(str(MASK_DIR / "joepal_medical_mouth_protection.mhclo"))
    uvs, faces = proxies.read_obj(str(MASK_DIR / clo["obj"]))
    fitted_mh = proxies.fit(clo, mh_p)
    verts = np.stack(
        [fitted_mh[:, 0], -fitted_mh[:, 2], fitted_mh[:, 1] - ground],
        1,
    ) * scale

    me = bpy.data.meshes.new(f"FaceMask{suffix}")
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f[0]) for f in faces])
    ob = bpy.data.objects.new(f"FaceMask{suffix}", me)
    bpy.context.scene.collection.objects.link(ob)

    # UVs
    uv_layer = me.uv_layers.new(name="UVMap").data
    li = 0
    for _vs, ts in faces:
        for t in ts:
            uv_layer[li].uv = uvs[t] if uvs else (0.0, 0.0)
            li += 1

    # Slight outward push (2 mm) along normals so the thin sheet never z-fights skin
    for p in me.polygons:
        p.use_smooth = True
    me.update()
    for v in me.vertices:
        v.co += v.normal * 0.002

    # Material
    ob.data.materials.append(make_material("face-mask"))

    # Rigidly bind to head bone on the existing doll armature
    vg = ob.vertex_groups.new(name=head_bone)
    vg.add(list(range(len(me.vertices))), 1.0, "REPLACE")
    ob.parent = arm
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm

    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = arm

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_skins=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"Exported {out_path} ({len(me.vertices)} verts, {len(me.polygons)} faces, bone={head_bone})", flush=True)


def main() -> None:
    """Exports the woman's mask, then the man's."""
    for suffix in ("", "-m"):
        build_one(suffix)


if __name__ == "__main__":
    main()
