"""Sky, sun, bounded haze and canopy light shafts for Blender 5.3 Cycles.

``sky_and_light(scene, hour, haze)`` sets a Multiple Scattering Sky Texture
whose sun elevation follows ``hour``, a matched Sun lamp (warm and soft when
low), AgX with exposure tied to the hour (so golden hour and noon both stay out
of the clipped range), a haze volume on a BOUNDED box (a world volume would
extinguish the sky and render the frame black), and an optional canopy
object, invisible to the camera, whose gap casts a soft sunbeam through the
haze. ``configure_preview`` sets Cycles for small previews.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bmesh
import bpy
from mathutils import Vector
from organic_nodes import map_range, math_node, mix, node, noise_tex


def sun_elevation_deg(hour: float) -> float:
    """Mid-latitude summer day: peak 62 deg at 12:00, 0 at 06:00 and 18:00, dips below after."""
    return 62.0 * math.sin(math.pi * (hour - 6.0) / 12.0) if 5.0 < hour < 19.0 else -6.0


def sun_color(elev_deg: float) -> tuple[float, float, float]:
    """Approximate sunlight tint: white at high sun, amber near the horizon."""
    warm = 1.0 - min(max(elev_deg, 0.0) / 40.0, 1.0)
    return (1.0, 0.95 - 0.27 * warm, 0.9 - 0.5 * warm)


def exposure_for(elev_deg: float) -> float:
    """Filmic exposure in stops: brighter at golden hour, lower at noon (no clipped sky)."""
    s = math.sin(math.radians(max(elev_deg, 0.0))) ** 0.5
    return 0.7 - 1.0 * s


def sky_and_light(
    scene: bpy.types.Scene,
    hour: float = 17.5,
    haze: float = 0.002,
    azimuth_deg: float = -32.0,
    focus: Vector = Vector((0.0, 0.0, 0.0)),
    box_center: Vector = Vector((0.0, 6.0, 6.0)),
    box_size: Vector = Vector((18.0, 22.0, 9.0)),
    canopy_gap: float = 2.5,
    sky_clamp: float = 1.4,
) -> dict[str, bpy.types.Object]:
    """Light the scene for ``hour`` (0-24). ``canopy_gap`` is the sunbeam radius in m (0 = none).

    Example: ``sky_and_light(bpy.context.scene, 17.3, 0.0025, focus=Vector((0, 2, 0)))``.
    The beam lands on ``focus``. ``sky_clamp`` caps the sky seen by the camera (not the lighting). Returns the created objects by name.
    """
    elev = sun_elevation_deg(hour)
    az = math.radians(azimuth_deg)
    w = bpy.data.worlds.new("sky")
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    sky = node(
        nt, "ShaderNodeTexSky", sky_type="MULTIPLE_SCATTERING", sun_elevation=math.radians(elev), sun_rotation=az, altitude=0.0, air_density=1.0, aerosol_density=1.0 + haze * 300.0, sun_disc=False
    )
    bg = node(nt, "ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.55  # sky is fill; the sun lamp is the key (a bright sky washes colors blue-grey)
    out = node(nt, "ShaderNodeOutputWorld")
    # Camera rays see the sky clamped (no blown-white gaps between trees); light still uses the full HDR sky.
    clampv = node(nt, "ShaderNodeVectorMath", operation="MINIMUM")
    nt.links.new(sky.outputs["Color"], clampv.inputs[0])
    clampv.inputs[1].default_value = (sky_clamp, sky_clamp, sky_clamp)
    lp = node(nt, "ShaderNodeLightPath")
    seen = mix(nt, lp.outputs["Is Camera Ray"], sky.outputs["Color"], clampv.outputs["Vector"])
    # Neutral-warm ambient: a blue sky alone leaves the shade cold grey-blue; warm it more when the sun is low.
    w_ = 1.0 - min(max(elev, 0.0) / 40.0, 1.0)
    warm = mix(nt, 1.0, seen, (1.0, 1.0 - 0.1 * w_ - 0.04, 1.0 - 0.28 * w_ - 0.06), "MULTIPLY")
    nt.links.new(warm, bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    scene.world = w
    sc = scene.view_settings
    sc.view_transform = "AgX"
    try:
        sc.look = "AgX - Base Contrast"
    except TypeError:
        pass
    sc.exposure = exposure_for(elev)
    scene.display_settings.display_device = "sRGB"
    # Sky Texture puts the sun at azimuth ``rotation`` measured from +Y toward +X [B53, probed with a panorama].
    e = math.radians(max(elev, 0.5))
    sv = Vector((math.sin(az) * math.cos(e), math.cos(az) * math.cos(e), math.sin(e)))
    ld = bpy.data.lights.new("sun", "SUN")
    ld.energy = 0.8 + 2.6 * math.sin(e) ** 0.6
    ld.color = sun_color(elev)
    ld.angle = math.radians(1.6)
    sun = bpy.data.objects.new("sun", ld)
    sun.rotation_euler = sv.to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(sun)
    objs = {"sun": sun}
    # Bounded haze box (skipped when haze is 0: volumes double render time).
    if haze > 0.0:
        m = bpy.data.materials.new("haze")
        m.use_nodes = True
        mnt = m.node_tree
        for n in list(mnt.nodes):
            mnt.nodes.remove(n)
        vol = node(mnt, "ShaderNodeVolumeScatter")
        vol.inputs["Density"].default_value = haze
        vol.inputs["Anisotropy"].default_value = 0.6
        vol.inputs["Color"].default_value = (1.0, 0.95, 0.85, 1.0)
        mo = node(mnt, "ShaderNodeOutputMaterial")
        mnt.links.new(vol.outputs["Volume"], mo.inputs["Volume"])
        me = bpy.data.meshes.new("haze")
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2.0)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        box = bpy.data.objects.new("haze_box", me)
        box.location = box_center
        box.scale = box_size
        box.visible_shadow = False
        scene.collection.objects.link(box)
        objs["haze_box"] = box
    if canopy_gap > 0.0 and elev > 2.0:
        h = 14.0
        pos = focus + sv * ((h - focus.z) / sv.z)
        cm = bpy.data.materials.new("canopy")
        cm.use_nodes = True
        cnt = cm.node_tree
        for n in list(cnt.nodes):
            cnt.nodes.remove(n)
        tc = node(cnt, "ShaderNodeTexCoord")
        dist = node(cnt, "ShaderNodeVectorMath", operation="LENGTH")
        cnt.links.new(tc.outputs["Object"], dist.inputs[0])
        wob = math_node(cnt, "MULTIPLY", math_node(cnt, "SUBTRACT", noise_tex(cnt, tc.outputs["Object"], 0.35, 3.0), 0.5), canopy_gap * 1.3)
        d2 = math_node(cnt, "ADD", dist.outputs["Value"], wob)
        # Solid canopy beyond the gap, with scattered dapple holes (noise threshold).
        dapple = map_range(cnt, noise_tex(cnt, tc.outputs["Object"], 0.22, 4.0), 0.5, 0.57, 1.0, 0.0)
        solid = math_node(cnt, "MAXIMUM", dapple, map_range(cnt, d2, canopy_gap * 0.7, canopy_gap * 1.5))
        solid = math_node(cnt, "MINIMUM", solid, 1.0)
        tr = node(cnt, "ShaderNodeBsdfTransparent")
        bk = node(cnt, "ShaderNodeBsdfDiffuse")
        bk.inputs["Color"].default_value = (0.01, 0.02, 0.005, 1.0)
        ms = node(cnt, "ShaderNodeMixShader")
        cnt.links.new(solid, ms.inputs[0])
        cnt.links.new(tr.outputs["BSDF"], ms.inputs[1])
        cnt.links.new(bk.outputs["BSDF"], ms.inputs[2])
        co = node(cnt, "ShaderNodeOutputMaterial")
        cnt.links.new(ms.outputs["Shader"], co.inputs["Surface"])
        cme = bpy.data.meshes.new("canopy")
        cbm = bmesh.new()
        bmesh.ops.create_grid(cbm, x_segments=1, y_segments=1, size=60.0)
        cbm.to_mesh(cme)
        cbm.free()
        cme.materials.append(cm)
        can = bpy.data.objects.new("canopy", cme)
        can.location = pos
        can.visible_camera = False
        scene.collection.objects.link(can)
        objs["canopy"] = can
    return objs


def configure_preview(scene: bpy.types.Scene, out: Path, res: tuple[int, int] = (640, 360), samples: int = 32, threads: int = 3) -> None:
    """Cycles CPU preview: OIDN denoise, bounded bounces, capped threads."""
    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.device = "CPU"
    cy.samples = samples
    cy.use_denoising = True
    cy.denoiser = "OPENIMAGEDENOISE"
    cy.max_bounces = 4
    cy.transparent_max_bounces = 8
    cy.volume_bounces = 1
    cy.volume_step_rate = 3.0
    cy.sample_clamp_indirect = 6.0
    scene.render.threads_mode = "FIXED"
    scene.render.threads = threads
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(out)
    scene.render.image_settings.file_format = "PNG"
