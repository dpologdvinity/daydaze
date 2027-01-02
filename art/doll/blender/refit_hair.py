"""Hair styles refitted from downloaded glTF hair (Sketchfab CC-BY, Quaternius
CC0; credits in docs/assets.md): models made for some other head, scaled and
placed onto ours.

For every style in STYLES this module

  * imports the model (DOWNLOADS/<folder>/extracted/scene.gltf, fetched by
    fetch_hair.sh) and keeps the meshes whose names match `keep` (all but the
    `head` ones by default),
  * fits it to our head: when the model comes with the head it was made on,
    that head's crown (the top 7 cm: width, depth and top) is mapped onto
    ours; otherwise the hair's own crown is, a little larger than our skull,
    so it sits like a wig. `scale`, `offset`, `turn` and `tilt` nudge the fit,
  * pushes any vertex that ended up inside the skin back out,
  * grays each texture so the client can tint it with look.hairColor (and
    floods the color of opaque texels into the transparent ones, so no
    stray fringe rings the strand cards),
  * keeps the full sculpt by default; explicit budgets can make a separate
    distant model (optimize-doll.sh normally makes the -lo twin),
  * or, for a style that opts in with `textures`, keeps the source as it is:
    every triangle, its own texture set (grayed base color, its alpha only
    where it has any, its normal map) and no strand shading over its baked
    light (doll_hair._finish),
  * rides every vertex on its nearest head-skin vertex for bones and shape
    keys, with a ponytail's tail on the pony bone so it swings.

Each style is one object named Hair_<id> (ids match HAIR_STYLES in
src/game/avatar/look.ts). `build(ctx, ids)` returns the objects.
"""

import math
import os

import bpy
import numpy as np
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import proxies
import ribbons
import split_vp08

HERE = os.path.dirname(os.path.abspath(__file__))
# the downloads (git-ignored), one folder per model; fetch_hair.sh fills it
DOWNLOADS = os.environ.get("HAIR_DOWNLOADS", os.path.join(HERE, "..", "..", "..", "local-assets", "downloads"))

# Style id -> options:
#   src:    the download folder under DOWNLOADS (its extracted/scene.gltf)
#   head:   name fragment of the model's own head mesh, to fit by (and drop)
#   row:    select the mannequin under the hair from a collection of heads
#   shift:  source-scene units added to the reference head points before fitting
#   ref:    name fragments of kept meshes to fit by instead (a scalp cap
#           that hugs the skull it was made on)
#   keep:   name fragments of the meshes to keep (default: every other mesh)
#   lift:   meters of clearance every vertex keeps above the skin, measured
#           along the skin's normal and eased into the vertices around it,
#           for fringes sculpted to lie on another forehead (clear_of_skin's
#           radial push misses a brow the hair hangs in front of)
#   rear_clear: shift loose hair lengths back smoothly without shortening them
#   affine_fit: (x, depth, height scales; x, back, up offsets in meters)
#           applies one per-axis adjustment to the entire source sculpt
#   rigid_head: bind a sculpt to the head bone and fade skin morphs away
#           from the scalp so loose locks keep their shape when the head turns
#   rear_drape: smoothly blends long rear locks into the upper spine so they
#           fall across the back as the head pitches, keeping the crown rigid
#   raise_fringe: (meters up, expected island count) lifts separate short
#           forehead locks together, preserving their triangles and UVs
#   boxes:  ((min x, y, z), (max x, y, z)) corners in the imported scene: keep
#           only the loose islands whose middle lies in one of them, to cut
#           one head of hair out of a mesh that merged several
#   skull:  vertex count: loose islands with more vertices than this are the
#           model's own head (and eyes) sculpted into the hair's mesh, fitted
#           by and dropped like a `head` mesh
#   file:   the model's path inside its folder (default extracted/scene.gltf;
#           a .fbx is imported as FBX)
#   drop:   name fragments of meshes or materials to leave out (a mannequin's
#           eyes, a stray backdrop card)
#   cap:    name fragments of scalp-cap meshes: a matte, opaque material
#   probe_cap: probe scalp faces for intersections after fitting (default true);
#              skip for authored shells that only need vertex clearance
#   underlay_cap: draw the original transparent scalp before covering strands
#   scale:  multiplies the fitted size; offset: meters (x right, y back, z up)
#   turn:   degrees about the vertical before fitting (a model facing +y: 180)
#   tilt:   degrees about the left-right axis (positive tips the crown back)
#   tris:   explicit triangle budget, e.g. for a separate distant build
#   thin:   share of strand cards (loose mesh islands) to drop before decimating
#   ribbons: (tolerance meters, widen, sides) for FiberMesh strand ribbons
#           and tubes: each strand keeps only the rows its curl needs
#           (ribbons.py), its kept rows `widen` times as wide, a tube every
#           `sides`-th column; runs before `thin`, which then drops whole strands
#   swing:  offset from the head joint where a tail starts to sway (pony bone)
#   bend:   (meters below the crown, degrees): hair hanging below that height
#           swings back about it by up to that angle, so tails cut for a
#           slimmer body fall behind our shoulders instead of through them
#   grow:   for a model without a head or ref, how much wider than our crown
#           the hair's own crown is (its thickness)
#   drape:  bind every vertex to the nearest skin anywhere, not just the
#           head's, for cloth that rests on the shoulders
#   flat:   drop the textures: cloth the hair color tints evenly, its folds
#           shaded by the geometry alone
#   strands: an untextured sculpt gets the strand image combed from the crown
#           (strands.comb_cap), so it reads as hair rather than plastic
#   cards:  untextured strand cards (their atlas didn't ship) get the strand
#           image with its soft alpha laid along each card (card_uvs), so
#           their edges and tips feather instead of cutting off hard
#   authored_normals: preserve the source's split corner normals after fitting
#   crown_ease: local expansion of the crown before smoothed skin clearance
#   fringe: height above the eyes where front locks start to shorten
#   eyes: sweep locks past the outer eyes using doll_hair.clear_eyes
#   textures: keep the source's look: its base color grayed for the tint
#           (grey_atlas; a second color or a mask can be painted over the
#           same gray later), its alpha only if it has any (opaque otherwise:
#           no cut-out, no strand shine), its normal map, every triangle
#           (`tris` still caps it if set), and no root-to-tip shading
#   original_maps: with `textures`, keep the source's own images and
#           materials at full resolution and encoding (no graying, no 1024 px
#           shrink); its base color is recorded as hair_source_color/_luminance
#           for the client's runtime dye
#   source_blend_layers: keep each original transparent object separately
#           drawable so the renderer can sort overlapping locks as authored
#   body_clearance: lower hair clearance from the body (meters, default 0.004)
#   smooth_body: skip clear_of_body (hair that may rest in the shoulders)
MICCALL = "hair-sketchfab-miccall-female-hairs-0a391"
VP21 = "hair-sketchfab-vincentfreelance-free-21-realtime-man-hairstyle-6a876"
# No automatic near-model triangle cap.
# HAIR_FULL=2000 (build into another DOLL_OUT, then copy each hair-<id>[-m].glb
# over as hair-<id>[-m]-lo.glb) makes a hand-built far twin for the two densest
# sculpts, whose automatic fifth would cost 6.4k and 3.1k triangles per doll
FULL = int(os.environ["HAIR_FULL"]) if "HAIR_FULL" in os.environ else math.inf
V09 = "hair-sketchfab-vincentfreelance-12-real-time-woman-hairstyles--a2464"
VP08 = "hair-sketchfab-vincentfreelance-male-fashion-hair-collection-0-a6007"


def v09(x, back=False):
    """Collection 09's heads stand in two rows of six, 0.3 m apart along x
    (front row at y 0, its hair below z 1.69; back row at y 0.3). Seven of
    its twelve cuts share one merged mesh, hair13; these boxes pick the
    islands of the head at `x`."""
    if back:
        return [((x - 0.15, 0.2, 0.0), (x + 0.15, 1.0, 3.0)), ((x - 0.15, -1.0, 1.69), (x + 0.15, 1.0, 3.0))]
    return [((x - 0.15, -1.0, 0.0), (x + 0.15, 0.2, 1.69))]

VPM = "hair-free-male-fashion-hair-collection-01-lowpoly"
FBX01 = os.path.join("source", "male Fashion Hair 01_sketchfab.fbx")


def vpm(col, row):
    """Male Fashion Hair collection 01 is one mesh of fourteen heads with
    their hair, in two rows of seven 0.2 m apart along x (front row at
    y -0.554, back row at y -0.054): the box around the head at `col`, `row`."""
    x, y = -0.2 * col, -0.554 + 0.5 * row
    return [((x - 0.1, y - 0.25, 0.0), (x + 0.1, y + 0.25, 3.0))]


VPM2 = "hair-sketchfab-vincentfreelance-free-male-fashion-hair-collect-bd74c"


def vpm2(mesh, x, y):
    """A cut of the male collection 02 standing at (x, y) in its scene,
    fitted by hair12's scalp cap (at x 0, y -1) moved there."""
    return {
        "src": VPM2,
        "keep": [mesh],
        "head": "hair12cap",
        "shift": (x, y + 1.0, 0.0),
        "strands": True,
        "tris": FULL,
        "lift": 0.003,
    }


STYLES: dict[str, dict] = {
    # summer66, CC-BY: high twin tails, swung back to fall behind the shoulders
    "twin-tails": {
        "src": "hair-sketchfab-summer66-twintail-19984",
        "head": "retopo",
        "keep": ["hair_l", "hair_tail"],
        "bend": (0.1, 30),
        "strands": True,
    },
    # GreedyEngine, CC-BY: two buns with loose face-framing strands
    "buns": {"src": "hair-sketchfab-greedyengine-hair-double-buns-f77fc", "head": "Mesh_Mannequin", "keep": ["Hair"]},
    # marvibun, CC-BY
    "bantu-knots": {"src": "hair-sketchfab-marvibun-bantu-knot-hairstyle-game-read-cb069", "grow": 1.1},
    # witmerad, CC-BY: the photographed cloth and its separate face opening
    "hijab": {
        "src": "hair-sketchfab-witmerad-hijab-1-6e176", "grow": 1.14,
        "textures": True, "original_maps": True, "authored_normals": True,
        "tris": FULL, "drape": True, "crown_ease": 0.20,
        "front_ease": 0.012, "hijab_opening": 0.045, "smooth_body": True,
    },
    # harsh4756, CC-BY
    "turban": {"src": "hair-sketchfab-harsh4756-sikh-turban-30cdd", "grow": 1.32, "flat": True, "offset": (0.0, 0.012, 0.01)},
    # DLM96, CC-BY: an untextured sculpt, combed with the strand image
    "pixie": {"src": "hair-sketchfab-dlm96-stylised-pixie-haircut-24737", "strands": True},
    # AlexM777, CC-BY: slicked back to a low tail that swings
    "low-pony": {
        "src": "hair-sketchfab-alexm777-female-hair-ponytail-bb4d9",
        "head": "Head_",
        "strands": True,
        "swing": (0.0, 0.07, -0.05),
    },
    # continuumreed, CC-BY: shoulder-length spiral curls, fitted by their cap
    # Continuumreed's two authored card layers include a textured scalp shell.
    # Keep the shell beneath the curls, and preserve both materials and normals.
    "mid-curly": {
        "src": "hair-sketchfab-continuumreed-curly-hair-1-beatrice-characte-89ed2",
        "ref": ["HairCap"], "cap": ["HairCap"], "underlay_cap": True,
        "probe_cap": False, "textures": True, "original_maps": True,
        "authored_normals": True, "tris": FULL, "lift": 0.003,
    },
    "curly-bob": {
        "src": "hair-sketchfab-continuumreed-curly-hair-2-angel-character-h-a0f33",
        "ref": ["HAIRcap"], "cap": ["HAIRcap"], "underlay_cap": True,
        "probe_cap": False, "textures": True, "original_maps": True,
        "authored_normals": True, "tris": FULL, "lift": 0.003,
    },
    # pocolov, CC-BY: hair cards on a mannequin head (fitted by it, dropped)
    # over an opaque scalp, with their own base color, alpha and normal map;
    # Hair 17, long waves with a fringe, and Hair 16, long wispy layers
    "mermaid": {"src": "hair-sketchfab-pocolov-pocolov-hair-17-605ea", "head": "Head_", "cap": ["Hair_Base"], "textures": True, "original_maps": True, "lift": 0.003, "crown_ease": 0.12},
    # Keep the painted hair and fit by the bundled mannequin, then drop the mannequin.
    "braided-pigtails": {"src": "hair-joan8ied-pigtails", "head": "Object_6", "keep": ["Object_4"], "textures": True, "original_maps": True, "lift": 0.006},
    # tijerin_art: keep every curl and the original untextured material.
    "ringlet-afro": {
        "src": "hair-sketchfab-tijerin-art-victorian-afro-hairstyle-witho-c24fe",
        "head": "Object_11",
        "keep": [f"Object_{n}" for n in range(2, 11)],
        "textures": True,
        "original_maps": True,
        "authored_normals": True,
        "tris": FULL,
        # Keep the source's buried roots inside the skull instead of
        # projecting their broad interior faces onto the visible forehead.
        "smooth_body": True,
        "crown_ease": 0.08,
    },
    # teacherap123: the bow and normal-mapped hair are separate source meshes.
    "bow-braids": {"src": "hair-sketchfab-teacherap123-braids-5f4e4", "keep": ["Object_34", "Object_37"], "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "wispy-layers": {"src": "hair-sketchfab-pocolov-pocolov-hair-16-9d4f1", "head": "Head_", "cap": ["Hair_Base"], "textures": True, "original_maps": True, "lift": 0.003, "crown_ease": 0.12, "smooth_body": True},
    # Vincent Page (VincentFreelance), CC-BY: three cuts from two of his
    # untextured collections (one scene of many heads of hair each), combed
    # with the strand image. A short shaggy wolf cut and a low bun (women's
    # collection, "FREE 21 Realtime man Hairstyles"), and a man bun gathered
    # at the crown (Male Fashion Hair collection 02)
    "wolf-cut": {
        "src": VP21,
        "keep": ["hair04_Hair18"],
        "strands": True,
    },
    "low-bun": {
        "src": VP21,
        "keep": ["Hair08_Hair18"],
        "strands": True,
    },
    "man-bun": {
        "src": "hair-sketchfab-vincentfreelance-free-male-fashion-hair-collect-bd74c",
        "keep": ["hair12_hair12"],
        "strands": True,
    },
    # Vincent Page again: the other fourteen cuts of "FREE 21 Realtime man
    # Hairstyles collection" (women's cuts despite its title; Hair04 and
    # Hair08 are the wolf cut and low bun above). Same recipe, but the near
    # model keeps every triangle of the sculpt (`FULL`: no decimation; the
    # -lo twin optimize-doll.sh makes stays cheap). Each keeps one mesh by
    # its glTF object name; ff7_ZBrushPolyMesh3D (a base-head mesh) and the
    # basemesh heads are left out
    "tousled-pony": {"src": VP21, "keep": ["hair01_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003, "swing": (0.0, 0.07, -0.05)},
    "choppy-half-bun": {"src": VP21, "keep": ["Hair02_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003, "crown_ease": 0.12, "smooth_body": True},
    "pony-bangs": {"src": VP21, "keep": ["Hair03_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003, "swing": (0.0, 0.07, 0.0)},
    "bangs-bob": {"src": VP21, "keep": ["Hair05_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    "braid-tail": {"src": VP21, "keep": ["Hair06_Hair18"], "head": "Model_Basemesh21", "row": True, "strands": True, "tris": FULL, "lift": 0.003, "swing": (0.0, 0.07, -0.05)},
    "layered-bangs": {"src": VP21, "keep": ["Hair07_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    "rolled-updo": {"src": VP21, "keep": ["Hair09_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    "wavy-bob": {"src": VP21, "keep": ["Hair10_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    "bangs-top-knot": {"src": VP21, "keep": ["Hair11_Hair18"], "head": "Model_Basemesh21", "row": True, "strands": True, "tris": FULL, "lift": 0.003},
    "choppy-crop": {"src": VP21, "keep": ["Hair12_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    "swept-curls": {"src": VP21, "keep": ["Hair13_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003, "crown_ease": 0.12, "smooth_body": True},
    "side-tail": {"src": VP21, "keep": ["Hair14_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    "center-waves": {"src": VP21, "keep": ["Hair15_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    "curled-ends": {"src": VP21, "keep": ["hair20_Hair18"], "head": "Model_Basemesh21", "row": True, "textures": True, "original_maps": True, "tris": math.inf, "lift": 0.003},
    # Vincent Page, CC-BY: five of the dense sculpts in "12 Real-time woman
    # Hairstyles collection 09", same recipe (whole sculpt, strand image),
    # its fringes lifted 3 mm off our brow (`lift`).
    # Its other seven are skipped: five are untextured cards whose jagged
    # edges show without their alpha maps, two repeat bobs we have
    "temple-braids": {"src": V09, "keep": ["hair13"], "boxes": v09(-1.2), "strands": True, "tris": FULL, "lift": 0.003},
    "curl-locks": {"src": V09, "keep": ["hair13"], "boxes": v09(-0.9), "strands": True, "tris": FULL, "lift": 0.003},
    "crown-braid-curls": {"src": V09, "keep": ["hair13"], "boxes": v09(-0.6), "strands": True, "tris": FULL, "lift": 0.003},
    "ringlets": {"src": V09, "keep": ["hair13"], "boxes": v09(-0.3), "strands": True, "tris": FULL, "lift": 0.003},
    "bubble-pigtails": {"src": V09, "keep": ["hair13"], "boxes": v09(0.0, back=True), "strands": True, "tris": FULL, "lift": 0.003},
    # createaccess, CC-BY: braids sculpted back from the hairline into two
    # short plaited tails at the nape. No head, no UVs and no texture (a black
    # base color), so it is combed with the strand image; the whole sculpt
    "braided-tieback": {
        "src": "hair-sketchfab-createaccess-braided-tied-back-short-hair-c63a7",
        "strands": True,
        "tris": FULL,
        "lift": 0.003,
    },
    # Vincent Page, CC-BY: "Male Fashion Hair collection 08 lowpoly
    # haircard", twelve cuts on twelve mannequins, split apart by
    # split_vp08.py (hair_<n> and the head it was made on, head_<n>). Its
    # card atlas did not ship, so each card wears the strand image (`cards`).
    # Source defaultMat is double-sided, metallic 0, roughness 0.6; no maps.
    # Seven are left out as near repeats of styles we have: 02 (Long straight
    # layers), 04 (Shoulder waves), 07 (Messy shag), 09 (Ivy League), 10
    # (Messy fringe), 05 (collection 01's undercut swoop) and 08 (its
    # curly top)
    **{
        sid: {"src": VP08, "file": split_vp08.CUTS_FILE, "keep": [f"hair_{n}"], "head": f"head_{n}", "cards": True, "tris": FULL, "lift": 0.003}
        for sid, n in (
            ("long-half-up", "01"),
            ("viking-undercut", "03"),
            ("slicked-flow", "11"),
        )
    },
    # Keep the authored opaque braid and expose the shaved sides of figure 00.
    "braided-mohawk": {
        "src": VP08,
        "file": split_vp08.CUTS_FILE,
        "keep": ["hair_00"],
        "head": "head_00",
        "textures": True,
        "original_maps": True,
        "authored_normals": True,
        "tris": FULL,
        "lift": 0.003,
    },
    # Keep the source taper's opaque scalp layer and curl cards together.
    "curly-taper": {
        "src": VP08,
        "file": split_vp08.CUTS_FILE,
        "keep": ["hair_06"],
        "head": "head_06",
        "textures": True,
        "original_maps": True,
        "authored_normals": True,
        "tris": FULL,
        "lift": 0.003,
    },
    # MotionStudioArts, CC-BY: the source Sclup mesh fits the curls and stays
    # under them. Keep both original materials and every FiberMesh strand.
    "spiral-curls": {
        "src": "hair-sketchfab-motionstudioarts-small-brown-curly-hairs-05-5d92e",
        "crown_ease": 0.12,
        # The archive names the object Object_4 and its material Sclup.
        "ref": ["Object_4"],
        "cap": ["Sclup"],
        # The nape and temples wrap closely around the source skull. Large
        # radial pushes near the ears can pull the authored shell past the curls.
        "probe_cap": False,
        "underlay_cap": True,
        "tris": FULL,
        "lift": 0.003,
        "textures": True,
        "original_maps": True,
        "authored_normals": True,
    },
    # Replace the generated Coils style with MotionStudioArts' short
    # fuzzy coily hair, including its authored scalp and original textures.
    "coils": {
        "src": "hair-sketchfab-motionstudioarts-black-short-hairs-fuzzy-v2-b9519",
        "ref": ["Object_6"], "cap": ["Sclup"], "underlay_cap": True,
        "probe_cap": False, "textures": True, "original_maps": True,
        "authored_normals": True, "tris": FULL, "lift": 0.003,
        "crown_ease": 0.12,
    },
    # Brown Kink Hairs 08: three authored FiberMesh layers over a scalp shell.
    "kinky-puff": {
        "src": "hair-sketchfab-motionstudioarts-brown-kink-hairs-08-0a77b",
        "ref": ["Object_5"], "cap": ["Sclup"], "underlay_cap": True,
        "probe_cap": False, "textures": True, "original_maps": True,
        "authored_normals": True, "tris": FULL, "lift": 0.003,
        "crown_ease": 0.12,
    },
    # Vincent Page, CC-BY: all fourteen cuts of "FREE Male Fashion Hair
    # collection 01 lowpoly", from its FBX (the glTF copy splits the mesh in
    # 64k-vertex chunks across islands). Its untextured source material is retained; each head of hair cut out with `boxes`, its sculpted head and
    # eyes (8,845- and 2,946-vertex islands) fitted by and dropped (`skull`),
    # and the whole sculpt kept (5k to 39k triangles)
    "faux-hawk": {"src": VPM, "file": FBX01, "boxes": vpm(0, 0), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "mop-fringe": {"src": VPM, "file": FBX01, "boxes": vpm(1, 0), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "wavy-side-part": {"src": VPM, "file": FBX01, "boxes": vpm(2, 0), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "middle-part-flow": {"src": VPM, "file": FBX01, "boxes": vpm(3, 0), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "bowl-cut": {"src": VPM, "file": FBX01, "boxes": vpm(4, 0), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "center-curtains": {"src": VPM, "file": FBX01, "boxes": vpm(5, 0), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "slick-half-tail": {"src": VPM, "file": FBX01, "boxes": vpm(6, 0), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "swept-side-part": {"src": VPM, "file": FBX01, "boxes": vpm(0, 1), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "fade-crop": {"src": VPM, "file": FBX01, "boxes": vpm(1, 1), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "undercut-swoop": {"src": VPM, "file": FBX01, "boxes": vpm(2, 1), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "fade-quiff": {"src": VPM, "file": FBX01, "boxes": vpm(3, 1), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "textured-fade": {"src": VPM, "file": FBX01, "boxes": vpm(4, 1), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "tousled-fringe": {"src": VPM, "file": FBX01, "boxes": vpm(5, 1), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    "curly-top": {"src": VPM, "file": FBX01, "boxes": vpm(6, 1), "skull": 2000, "textures": True, "original_maps": True, "tris": FULL, "lift": 0.003},
    # Tousled flow preserves its untextured source material. Render its closet tile
    # with HAIR_TILE_TINT_ORIGINAL=1 to show the default chooser color.
    "tousled-flow": vpm2("hair01_", -1.2, 0.0) | {"strands": False, "textures": True, "original_maps": True, "fringe": 0.045},
    # Remaining four VP02 sculpts: use the authors' untextured materials.
    "shag-mullet": vpm2("hair02_", -0.8, 0.0) | {"strands": False, "textures": True, "original_maps": True, "authored_normals": True, "smooth_body": True, "crown_ease": 0.06},
    "messy-quiff": vpm2("hair05_", -1.2, -0.5) | {"strands": False, "textures": True, "original_maps": True, "authored_normals": True, "smooth_body": True, "crown_ease": 0.06},
    # The mannequin caps include neck skin: use as fit references only.
    "slick-undercut": {"src": VPM2, "keep": ["hair09_"], "head": "hair9cap", "textures": True, "original_maps": True, "authored_normals": True, "tris": FULL, "lift": 0.003},
    "french-crop-fade": {"src": VPM2, "keep": ["hair10_"], "head": "hair10cap", "textures": True, "original_maps": True, "authored_normals": True, "tris": FULL, "lift": 0.003},
    "textured-crop": vpm2("hair03_", -0.4, 0.0),
    # Preserve this untextured source material; the scalp cap is fit reference only.
    "slick-side-part": vpm2("hair06_", -0.8, -0.5) | {"strands": False, "textures": True, "original_maps": True},
    "swoop-fringe": vpm2("hair07_", -0.4, -0.5),
    "messy-crop": vpm2("hair08_", 0.0, -0.5),
    "long-slick": vpm2("hair11_", -0.4, -1.0),
    # Brushed-up crop from Vincent Page's Male Fashion Hair collection 02.
    # Its reference cap is one grid row behind this sculpt.
    "brushed-up": {"src": "hair-sketchfab-vincentfreelance-free-male-fashion-hair-collect-bd74c", "keep": ["hair4_"], "head": "hair12cap", "shift": (0.0, 1.0, 0.0), "strands": True, "tris": FULL, "lift": 0.003},
    # miccall, CC-BY: "Female hairs", nine sculpted heads of hair in one
    # scene (cm, y up, no head), each with its own baked color texture (no
    # alpha, no normal map). Each style keeps one mesh by its glTF object
    # name; Object_16 is a bare 64-vertex stub, left out. The hime cut and
    # straight bangs keep the whole sculpt and its texture (`textures`),
    # lifted off our brow (`lift`)
    # The source styles share a head frame, with row translations along X.
    # Zero crown ease and the affine skull fit preserve the source triangles.
    "wavy-fringe": {"src": MICCALL, "head": "Object_8", "shift": (100.0, 0.0, 0.0), "textures": True, "original_maps": True, "authored_normals": True, "grow": 1.12, "crown_ease": 0.0, "smooth_body": True, "rear_clear": 0.030, "rigid_head": True, "affine_fit": (1.04, 1.18, 1.0, 0.0, -0.003, 0.004), "offset": (0.0, 0.0, 0.012), "keep": ["Object_10"]},
    "swept-waves": {"src": MICCALL, "textures": True, "original_maps": True, "lift": 0.003, "keep": ["Object_12"], "grow": 1.0, "crown_ease": 0.12, "fringe": 0.045},
    # The source styles share a head frame, with row translations along X.
    # Zero crown ease and the affine skull fit preserve the source triangles.
    "face-frame": {"src": MICCALL, "head": "Object_8", "shift": (200.0, 0.0, 0.0), "textures": True, "original_maps": True, "authored_normals": True, "grow": 1.12, "crown_ease": 0.0, "smooth_body": True, "rear_clear": 0.04, "rigid_head": True, "rear_drape": True, "raise_fringe": (0.035, 11), "affine_fit": (1.0, 1.12, 1.0, 0.0, -0.012, -0.005), "offset": (0.0, 0.0, 0.012), "keep": ["Object_14"]},
    "curl-updo": {"src": MICCALL, "textures": True, "original_maps": True, "lift": 0.003, "keep": ["Object_18"], "grow": 1.0, "crown_ease": 0.12, "offset": (0.0, 0.0, 0.015), "eyes": 0.06},
    "side-pony": {"src": MICCALL, "textures": True, "original_maps": True, "grow": 1.0, "crown_ease": 0.12, "lift": 0.003, "keep": ["Object_20"]},
    "hime-cut": {"src": MICCALL, "keep": ["Object_4"], "textures": True, "original_maps": True, "lift": 0.003},
    # The source high pony's crown includes its high rear locks. Fit by the
    # shared Straight bangs head frame (the source row is spaced along X).
    # Zero crown ease keeps the original triangles in their authored shape.
    "high-bun-pony": {"src": MICCALL, "head": "Object_8", "shift": (-50.0, 0.0, 0.0), "textures": True, "original_maps": True, "authored_normals": True, "grow": 1.12, "crown_ease": 0.0, "smooth_body": True, "rigid_head": True, "offset": (0.0, 0.0, 0.012), "keep": ["Object_6"], "swing": (0.0, 0.07, 0.07)},
    "straight-bangs": {"src": MICCALL, "keep": ["Object_8"], "textures": True, "original_maps": True, "lift": 0.003},
    # This model uses the original rotated diffuse atlas and face-framing strands.
    "choppy-layers": {"src": "hair-sketchfab-slimysupz-realistic-brown-3d-hair-game-r-c0084", "textures": True, "original_maps": True, "lift": 0.003, "fringe": 0.06, "front_ease": 0.023},
    # ComfDespL's short coily shell uses an unlit alpha-cut source map.
    "coily-crop": {"src": "hair-sketchfab-comfdespl-low-poly-hair-88abf", "textures": True, "original_maps": True, "lift": 0.003},
    # _polybit_ (formerly Digital 3D Vision): fit to its mannequin, then discard it.
    # Keep every source hair triangle, authored normals, and original material maps.
    "polybit-waves": {"src": "hair-sketchfab-polybit-long-wavy-hair-e4be2", "head": "headMesh", "tris": math.inf, "textures": True, "original_maps": True, "authored_normals": True, "source_blend_layers": True, "lift": 0.003, "crown_ease": 0.12, "body_clearance": 0.016},
    "polybit-pony": {"src": "hair-sketchfab-polybit-elegant-ponytail-b2d82", "head": "headMesh", "tris": math.inf, "textures": True, "original_maps": True, "authored_normals": True, "source_blend_layers": True, "lift": 0.003, "crown_ease": 0.12, "smooth_body": True, "swing": (0.0, 0.07, -0.05)},
}

# Optional triangle cap for near models (HAIR_TRIS=n); unset means full detail.
TRI_BUDGET = int(os.environ["HAIR_TRIS"]) if "HAIR_TRIS" in os.environ else math.inf
ALPHA_LEVELS = 15  # alpha steps kept per atlas (see grey_atlas)
# the band of the crown that fits a model to our head, meters from the top
CROWN = 0.07


def head_points(ctx, weight=0.98):
    """Our head's skin vertices (Blender space), the head bone's alone."""
    head = np.unique(np.array([i for f in ctx.FACES["body"] for i in f if ctx.HEADW[i] > weight]))
    return ctx.PB[head]


def crown(pts, depth):
    """Center (x, y), half-width, half-depth and top of the points within
    `depth` of the highest one: the dome of a skull, or of a head of hair."""
    top = pts[:, 2].max()
    band = pts[pts[:, 2] > top - depth]
    lo, hi = band.min(axis=0), band.max(axis=0)
    return (lo + hi) / 2, (hi - lo) / 2, top


def head_box(ctx):
    """Min and max corners of our head from the brow up (Blender space)."""
    pts = head_points(ctx)
    pts = pts[pts[:, 2] > ctx.JB["lEye"][2] - 0.02]
    return pts.min(axis=0), pts.max(axis=0)


def grey_atlas(px, name, solid_mask=None):
    """A strand atlas the client can tint: luminance only, brightened to a
    steady mean, with the color of the transparent texels flooded in from
    the opaque ones. Filtering mixes a texel with its neighbors, so a
    transparent neighbor's stray color (white, usually) would otherwise
    ring every card and glitter against dark hair."""
    rgb, a = px[..., :3], px[..., 3]
    # 16 alpha levels: webp stores alpha losslessly, and fine strand edges at
    # full depth are most of a hair file's download (alpha-to-coverage shows no difference)
    if solid_mask is not None:
        a = np.where(solid_mask, 1.0, a)
    a = np.round(a * ALPHA_LEVELS) / ALPHA_LEVELS
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    solid = a > 0.5
    if solid.any():
        lum = np.clip(lum * (0.8 / max(float(lum[solid].mean()), 0.05)), 0, 1)
    # flood: repeatedly spread the color of opaque texels into empty ones
    # (np.roll wraps at the borders, which is fine for an atlas with a margin)
    filled = solid.copy()
    col = np.where(solid, lum, 0.0)
    for _ in range(24):
        if filled.all():
            break
        total = np.zeros_like(col)
        count = np.zeros_like(col)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            f = np.roll(filled, (dy, dx), (0, 1))
            total += np.where(f, np.roll(col, (dy, dx), (0, 1)), 0.0)
            count += f
        grow = ~filled & (count > 0)
        col = np.where(grow, total / np.maximum(count, 1), col)
        filled |= grow
    col = np.where(filled, col, 0.8)
    out = np.empty_like(px)
    out[..., 0] = out[..., 1] = out[..., 2] = col
    out[..., 3] = a
    h, w = a.shape
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.pixels.foreach_set(out.ravel())
    im.pack()
    return im


def with_normal_map(material, px, name):
    """Adds a source's tangent-space normal map (texels as loaded) to a
    material, so the glTF export carries it as the normal texture."""
    h, w = px.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(px.ravel())
    im.pack()
    nt = material.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = im
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])


def clear_of_skin(ctx, co, clearance=0.002, reach=0.03):
    """Pushes hair vertices that ended up inside the head back out. A cap cut
    for another skull sinks into ours here and there, and the skin shows
    through as bald patches. Each vertex within `reach` of the head's skin
    keeps at least `clearance` meters of radial distance from the head's
    center above the nearest skin vertex."""
    lo, hi = head_box(ctx)
    centre = (lo + hi) / 2
    pts = head_points(ctx, 0.5)
    tree = KDTree(len(pts))
    for i, q in enumerate(pts):
        tree.insert(q, i)
    tree.balance()
    out = co.copy()
    pushed = 0
    for n, v in enumerate(co):
        _, i, d = tree.find(v)
        if d > reach:
            continue
        rv = np.linalg.norm(v - centre)
        rs = np.linalg.norm(pts[i] - centre)
        if rv < rs + clearance:
            out[n] = centre + (v - centre) * ((rs + clearance) / max(rv, 1e-6))
            pushed += 1
    print(f"  {pushed} of {len(co)} hair vertices were inside the skin")
    return out


def clear_of_body(ctx, co, clearance=0.004):
    """Moves hair that hangs inside the neck, shoulders or back out to just
    above the skin, along the skin's normal: long hair cut for a slimmer
    body would otherwise poke through it."""
    body = [tuple(int(i) for i in f) for f in ctx.FACES["body"]]
    bvh = BVHTree.FromPolygons([tuple(p) for p in ctx.PB], body)
    eye_z = ctx.JB["lEye"][2]
    out = co.copy()
    moved = 0
    for n, v in enumerate(co):
        # the head is clear_of_skin's: its radial push keeps a cap's shape
        if v[2] > eye_z:
            continue
        hit = bvh.find_nearest(Vector(v), 0.05)
        if hit[0] is None:
            continue
        gap = (Vector(v) - hit[0]).dot(hit[1])
        if gap < clearance:
            out[n] = np.array(hit[0] + hit[1] * clearance)
            moved += 1
    print(f"  {moved} hair vertices were inside the body")
    return out


def lift_off_skin(ctx, co, faces, clearance, rounds=10):
    """Moves hair that sits closer than `clearance` to the skin (or under it)
    out along the skin's normal, and eases the move into the vertices
    around it over `rounds` rings, so a fringe lifts off the brow as one
    piece instead of crumpling where only its inner side was pushed."""
    body = [tuple(int(i) for i in f) for f in ctx.FACES["body"]]
    bvh = BVHTree.FromPolygons([tuple(p) for p in ctx.PB], body)
    need = np.zeros_like(co)
    for n, v in enumerate(co):
        hit = bvh.find_nearest(Vector(v), 0.03)
        if hit[0] is None:
            continue
        gap = (Vector(v) - hit[0]).dot(hit[1])
        if gap < clearance:
            need[n] = np.array(hit[1]) * (clearance - gap)
    # neighbors along the mesh's edges
    src, dst = [], []
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            src += [a, b]
            dst += [b, a]
    src, dst = np.array(src), np.array(dst)
    degree = np.maximum(np.bincount(src, minlength=len(co)), 1)[:, None]
    need_len = np.linalg.norm(need, axis=1)
    normal = need / np.maximum(need_len, 1e-12)[:, None]
    move = need.copy()
    for _ in range(rounds):
        avg = np.zeros_like(co)
        np.add.at(avg, src, move[dst])
        avg /= degree
        # each vertex follows its neighbors where they move more, topped up
        # along its own skin normal wherever that leaves it short of its need
        move = np.where((np.linalg.norm(avg, axis=1) > need_len)[:, None], avg, need)
        short = np.maximum(need_len - np.einsum("ij,ij->i", move, normal), 0.0)
        move += normal * short[:, None]
    print(f"  lift: {int((need_len > 0).sum())} vertices within {clearance * 1000:.0f} mm of skin")
    return co + move


# where a cap triangle is probed for skin poking through (barycentric): its
# middle, the middle of each edge, and a point near each corner
PROBES = np.array(
    [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]]
)


def lift_cap(ctx, ob, clearance=0.003, rounds=30, index=1):
    """Lifts the scalp cap's vertices until its surface clears the skin.

    A decimated cap is a few hundred big triangles, and a flat triangle
    spanning a curved skull cuts a chord through it: the skin shows through
    the middle of the triangle though every vertex sits outside the head.
    Probes each triangle of material `index` and pushes its vertices
    radially out from the head's center by what the worst probe lacks,
    until none does."""
    me = ob.data
    me.calc_loop_triangles()
    tris = np.array(
        [t.vertices[:] for t in me.loop_triangles if me.polygons[t.polygon_index].material_index == index]
    )
    if not len(tris):
        return
    head = {i for i in np.nonzero(ctx.HEADW > 0.5)[0]}
    faces = [tuple(int(i) for i in f) for f in ctx.FACES["body"] if all(i in head for i in f)]
    bvh = BVHTree.FromPolygons([tuple(p) for p in ctx.PB], faces)
    lo, hi = head_box(ctx)
    centre = (lo + hi) / 2
    co = np.array([v.co[:] for v in me.vertices])
    first = last = 0
    for rnd in range(rounds):
        push = np.zeros(len(co))
        for tri in tris:
            for p in PROBES @ co[tri]:
                hit = bvh.find_nearest(Vector(p), 0.05)
                if hit[0] is None:
                    continue
                gap = (Vector(p) - hit[0]).dot(hit[1])
                # at most 2 cm a round: a crease (ear, eye socket) can flip the sign
                need = min(clearance - gap, 0.02)
                if need > 0:
                    push[tri] = np.maximum(push[tri], need)
        last = int((push > 0).sum())
        first = first or last
        if not last:
            break
        out = co - centre
        co = co + out / np.linalg.norm(out, axis=1, keepdims=True) * push[:, None]
    me.vertices.foreach_set("co", co.ravel())
    me.update()
    print(f"  cap lift: {first} cap vertices touched skin, {last} after {rnd + 1} rounds")


def _upstream_image(socket):
    """The first image texture feeding `socket`, through any nodes between."""
    for link in socket.links:
        node = link.from_node
        if node.type == "TEX_IMAGE" and node.image:
            return node.image
        for inp in node.inputs:
            img = _upstream_image(inp)
            if img:
                return img
    return None


def _maps(material):
    """The base-color and normal-map images of an imported glTF material
    (either may be None), and whether its alpha is used (its alphaMode isn't
    OPAQUE). The base color is whatever image feeds the shader's Base Color:
    the importer links every base color there (a spec-gloss diffuse too), and
    any other image may be the occlusion map in its glTF Material Output."""
    if not material or not material.node_tree:
        return None, None, True
    nodes = material.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        return next((n.image for n in nodes if n.type == "TEX_IMAGE" and n.image), None), None, True
    return _upstream_image(bsdf.inputs["Base Color"]), _upstream_image(bsdf.inputs["Normal"]), bsdf.inputs["Alpha"].is_linked


def _pixels(img, size=1024):
    """An image's RGBA texels, top row last, shrunk to at most `size` square
    (the client loads hair at 1024 px, and graying a 4K atlas takes minutes)."""
    if size is not None and max(img.size) > size:
        w, h = img.size
        img.scale(max(1, w * size // max(w, h)), max(1, h * size // max(w, h)))
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def set_source_luminance(material, pixels):
    """Mean of visible diffuse texels in linear RGB, used by the runtime dye."""
    sample = pixels[::4, ::4]
    rgb = sample[..., :3]
    linear = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    alpha = sample[..., 3]
    mean = (linear * alpha[..., None]).sum(axis=(0, 1)) / max(alpha.sum(), 1)
    material["hair_source_luminance"] = max(float(mean @ np.array([0.2126, 0.7152, 0.0722])), 0.001)
    srgb = np.where(mean <= 0.0031308, 12.92 * mean, 1.055 * mean ** (1 / 2.4) - 0.055)
    material["hair_source_color"] = "#" + "".join(f"{v:02x}" for v in np.rint(255 * np.clip(srgb, 0, 1)).astype(int))



def _matches(name, fragments):
    """True when any fragment occurs in `name`, ignoring case."""
    low = name.lower()
    return any(f.lower() in low for f in fragments)


def prepare_sources():
    """Prepare the VP08 split before the doll scene is built."""
    requested = set(os.environ.get("HAIR_ONLY", "").split(",")) - {""}
    vp08 = {sid for sid, opts in STYLES.items() if opts["src"] == VP08}
    if requested and not requested & vp08:
        return
    folder = os.path.join(DOWNLOADS, VP08)
    if not os.path.isfile(os.path.join(folder, split_vp08.CUTS_FILE)):
        split_vp08.split(folder)


def load(src, opts):
    """The model's kept meshes as world-space pieces, and its head's points.

    Each piece is (verts, faces, per-loop uvs or None, base-color texels or
    None, is_cap, is_ref, normal-map texels or None, original material or None,
    authored per-loop normals or None); the import is removed again afterwards."""
    path = os.path.join(DOWNLOADS, src, opts.get("file", os.path.join("extracted", "scene.gltf")))
    if not os.path.isfile(path):
        raise FileNotFoundError(f"Hair source missing: {path}; run fetch_hair.sh and build_doll.py")
    before = set(bpy.data.objects)
    if path.lower().endswith(".fbx"):
        bpy.ops.import_scene.fbx(filepath=path)
    else:
        bpy.ops.import_scene.gltf(filepath=path)
    added = [o for o in bpy.data.objects if o not in before]
    rot = Euler((math.radians(opts.get("tilt", 0.0)), 0, math.radians(opts.get("turn", 0.0)))).to_matrix()
    head_frag = opts.get("head")
    keep = opts.get("keep")
    pieces, head, ref = [], [], []
    # ids of base-color images whose material is OPAQUE (see _maps)
    opaque = set()
    deps = bpy.context.evaluated_depsgraph_get()
    for ob in added:
        if ob.type != "MESH":
            continue
        me = ob.data
        mw = ob.matrix_world
        normal_matrix = (rot @ mw.to_3x3()).inverted().transposed()
        # a skinned model's vertices where its armature holds them
        posed = ob.evaluated_get(deps).to_mesh()
        co = np.array([(rot @ (mw @ v.co))[:] for v in posed.vertices])
        ob.evaluated_get(deps).to_mesh_clear()
        if head_frag and _matches(ob.name, [head_frag]):
            head.append(co + np.array(opts.get("shift", (0.0, 0.0, 0.0))))
            continue
        if keep is not None and not _matches(ob.name, keep):
            continue
        if _matches(ob.name, opts.get("drop", ())):
            continue
        if _matches(ob.name, opts.get("ref", ())):
            ref.append(co)
        uvs = np.array([lp.uv[:] for lp in me.uv_layers.active.data]) if me.uv_layers.active else None
        normals = (
            np.array([(normal_matrix @ corner.vector).normalized()[:] for corner in me.corner_normals])
            if opts.get("cards") or opts.get("authored_normals")
            else None
        )
        # one piece per material, so a mesh's cards and cap stay apart
        for mi, mat in enumerate(me.materials or [None]):
            polys = [p for p in me.polygons if p.material_index == mi]
            if not polys or (mat is not None and _matches(mat.name, opts.get("drop", ()))):
                continue
            faces = [list(p.vertices) for p in polys]
            piece_co = co
            if "boxes" in opts:
                polys = [polys[n] for n in in_boxes(co, faces, opts["boxes"])]
                if not polys:
                    continue
                # only this head's vertices, or the other heads would set the fit
                faces, piece_co = subset(co, polys)
            if "skull" in opts:
                kept, skull = big_islands(faces, opts["skull"])
                head.append(piece_co[skull])
                polys = [polys[n] for n in kept]
                if not polys:
                    continue
                faces, piece_co = subset(co, polys)
            loops = None if uvs is None else np.concatenate([uvs[p.loop_start : p.loop_start + p.loop_total] for p in polys])
            loop_normals = (
                None
                if normals is None
                else np.concatenate([normals[p.loop_start : p.loop_start + p.loop_total] for p in polys])
            )
            is_ref = _matches(ob.name, opts.get("ref", ()))
            img, nrm, cut = (None, None, True) if opts.get("flat") or opts.get("strands") or opts.get("cards") else _maps(mat)
            if not opts.get("textures"):
                nrm = None
            elif img is not None and not cut:
                # an OPAQUE source: its texels' alpha is left over, not a cut-out
                opaque.add(id(img))
            cap = _matches(ob.name, opts.get("cap", ())) or (mat is not None and _matches(mat.name, opts.get("cap", ())))
            # a ref shell (the scalp it was made on) is kept whole, never thinned
            pieces.append((piece_co, faces, loops, img, cap, is_ref, nrm, mat if opts.get("original_maps") else None, loop_normals))
    images = {id(i): _pixels(i, None if opts.get("original_maps") else 1024) for p in pieces for i in (p[3], p[6]) if i is not None}
    for i in opaque:
        images[i][..., 3] = 1.0
    pieces = [
        (co, f, uv, images.get(id(img)), cap, whole, images.get(id(nrm)), material, normal)
        for co, f, uv, img, cap, whole, nrm, material, normal in pieces
    ]
    # a normal map without a color map gets a plain white one to carry it
    # (one per normal map, so pieces sharing it share a material)
    white = {}
    pieces = [
        (co, f, uv, white.setdefault(id(nrm), np.ones_like(nrm)) if px is None and nrm is not None else px, cap, whole, nrm, material, normal)
        for co, f, uv, px, cap, whole, nrm, material, normal in pieces
    ]
    for ob in added:
        bpy.data.objects.remove(ob)
    fit_by = head or ref
    if head and opts.get("row") and pieces:
        fit_by = [under(np.concatenate(head), np.concatenate([p[0] for p in pieces]))]
    return pieces, (np.concatenate(fit_by) if fit_by else None)


def under(head, hair, reach=0.15, depth=0.1):
    """Select the mannequin under this hair from a scene of several heads."""
    top = hair[hair[:, 2] > hair[:, 2].max() - depth]
    middle = (top[:, :2].min(axis=0) + top[:, :2].max(axis=0)) / 2
    return head[np.linalg.norm(head[:, :2] - middle, axis=1) < reach]


def fit(ctx, co, ref, opts):
    """Maps the crown of `ref` (the model's head, or the hair itself) onto
    our crown: the same width, depth and top, the same middle, one scale."""
    ours = head_points(ctx)
    c0, h0, top0 = crown(ours, CROWN)
    # a first guess from overall width sets how deep a band to compare
    k = np.ptp(ours[:, 0]) / max(np.ptp(ref[:, 0]), 1e-9)
    c1, h1, top1 = crown(ref, CROWN / k)
    grow = opts.get("grow", 1.0 if opts.get("head") or opts.get("ref") or opts.get("skull") else 1.12)
    k = float(np.mean(h0[:2] / h1[:2])) * grow * opts.get("scale", 1.0)
    out = (co - np.array([c1[0], c1[1], top1])) * k + np.array([c0[0], c0[1], top0])
    if grow != 1.0:
        # the hair's own crown sits its thickness above the skull's
        out[:, 2] += (grow - 1) * h0[0]
    return out + np.array(opts.get("offset", (0.0, 0.0, 0.0)))


def ease_crown(ctx, co, ease):
    """Give a crown clearance without scaling the curls or tail below it.

    Fade the expansion in from the jaw to the eye line, so the upper hair
    keeps its sculpted thickness and lower locks retain their source spread.
    """
    lo, hi = head_box(ctx)
    center = (lo + hi) / 2
    eye_z = ctx.JB["lEye"][2]
    weight = np.clip((co[:, 2] - (eye_z - 0.07)) / 0.07, 0, 1)
    weight = weight * weight * (3 - 2 * weight)
    return center + (co - center) * (1 + ease * weight[:, None])


def shorten_fringe(ctx, co, top, clear=0.016, reach=0.05):
    """Shortens a fringe that hangs over the eyes: hair in front of the eyes
    from `top` meters over their middle down to `reach` under it is squeezed
    up into `top` .. `clear` over their middle, so the bangs stop above the
    eyes and keep their shape. It fades out past the outer eye corners (side
    locks keep their length) and below the squeezed band everything in front
    of the face moves up with its lower edge."""
    eye = ctx.JB["lEye"]
    eye_z, half = eye[2], abs(eye[0])
    hi, lo, new_lo = eye_z + top, eye_z - reach, eye_z + clear
    # in front of the eyes, fading over 1.5 cm past their outer corners
    across = np.clip((half + 0.05 - np.abs(co[:, 0])) / 0.015, 0, 1)
    ahead = np.clip((eye[1] + 0.01 - co[:, 1]) / 0.01, 0, 1)
    z = co[:, 2]
    squeezed = np.where(z >= lo, hi - (hi - z) * (hi - new_lo) / (hi - lo), z + (new_lo - lo))
    out = co.copy()
    out[:, 2] = np.where(z < hi, z + (squeezed - z) * across * ahead, z)
    print(f"  fringe: {int(((out[:, 2] - z) > 0.001).sum())} vertices shortened")
    return out


def ease_front_locks(ctx, co, amount):
    """Spread the low front locks around the eyes without stretching the crown."""
    eye = ctx.JB["lEye"]
    # Apply the sideways offset to the front lengths and fade into the crown
    # over four centimeters above the eyes. Rear pieces keep their placement.
    ahead = np.clip((eye[1] + 0.02 - co[:, 1]) / 0.03, 0, 1)
    below = np.clip((eye[2] + 0.04 - co[:, 2]) / 0.04, 0, 1)
    influence = ahead * ahead * (3 - 2 * ahead) * below * below * (3 - 2 * below)
    side = np.clip(co[:, 0] / max(abs(eye[0]), 0.001), -1, 1)
    out = co.copy()
    out[:, 0] += amount * side * influence
    return out


def ease_hijab_opening(ctx, co, drop):
    """Lower the cloth immediately under the jaw, leaving the crown and drape.

    The effect fades across the cheeks and down into the chest, so the face
    opening follows the doll's own eye and jaw proportions instead of scaling
    the entire cloth up around the chin.
    """
    eye = ctx.JB["lEye"]
    ahead = np.clip((eye[1] + 0.035 - co[:, 1]) / 0.045, 0, 1)
    across = np.clip((0.085 - np.abs(co[:, 0])) / 0.04, 0, 1)
    below = np.clip((eye[2] - 0.02 - co[:, 2]) / 0.035, 0, 1)
    above_chest = np.clip((co[:, 2] - (eye[2] - 0.15)) / 0.04, 0, 1)
    influence = ahead * across * below * above_chest
    out = co.copy()
    out[:, 2] -= drop * influence * influence * (3 - 2 * influence)
    # The scanned crown is shallow at the back, and its drape ends close
    # to the shoulders. Expand the actual cloth as coherent bands, keeping
    # the photographed inner lining inside instead of projecting it outward.
    head_height = ctx.to_blender(ctx.ENDS[ctx.HEAD][0])[0][2]
    high = np.clip((out[:, 2] - head_height + 0.08) / 0.08, 0, 1)
    back = np.clip((out[:, 1] + 0.01) / 0.06, 0, 1)
    # The masculine body's broader upper torso needs the lower front cloth
    # to tuck under its collar instead of floating out from the jacket.
    masculine = ctx.SEX == "male"
    low = np.clip((head_height + (0.05 if masculine else 0.015) - out[:, 2]) / (0.12 if masculine else 0.095), 0, 1)
    front = np.clip((-out[:, 1] - 0.035) / 0.09, 0, 1)
    hem = np.clip((head_height - 0.035 - out[:, 2]) / 0.065, 0, 1)
    high = high * high * (3 - 2 * high)
    back = back * back * (3 - 2 * back)
    low = low * low * (3 - 2 * low)
    front = front * front * (3 - 2 * front)
    hem = hem * hem * (3 - 2 * hem)
    front_clearance = 0.012 * front * hem if masculine else -0.045 * front * low
    out[:, 1] += 0.045 * back * high + 0.020 * back * low + front_clearance
    out[:, 0] *= 1 + (0.04 if masculine else 0.16) * low
    out[:, 2] -= (0.008 if masculine else 0.028) * low
    return out


def bend(ctx, co, below, degrees):
    """Swings hair hanging more than `below` meters under the crown back
    about that height, easing in over 6 cm so the fall stays smooth."""
    top = head_points(ctx)[:, 2].max()
    pivot_z = top - below
    pivot_y = float(np.median(co[co[:, 2] > pivot_z - 0.02][:, 1])) if (co[:, 2] > pivot_z).any() else 0.0
    out = co.copy()
    depth = np.clip((pivot_z - co[:, 2]) / 0.06, 0, 1)
    angle = np.radians(degrees) * depth * depth * (3 - 2 * depth)
    dz = co[:, 2] - pivot_z
    dy = co[:, 1] - pivot_y
    # positive angles carry the hanging hair toward +y, behind the doll
    out[:, 1] = pivot_y + dy * np.cos(angle) - dz * np.sin(angle)
    out[:, 2] = pivot_z + dy * np.sin(angle) + dz * np.cos(angle)
    return out


def ease_rear_fall(ctx, co, amount):
    """Move long locks behind the shoulders without rotating or shortening them."""
    jaw = ctx.JB["lEye"][2] - 0.055
    depth = np.clip((jaw - co[:, 2]) / 0.07, 0, 1)
    out = co.copy()
    out[:, 1] += amount * depth * depth * (3 - 2 * depth)
    return out



def raise_forehead_islands(ctx, co, faces, amount, expected):
    """Lift separate short bangs as whole source locks, not compressed triangles.

    Weld coincident positions for island detection only, preserving every
    authored vertex and UV in the exported geometry.
    """
    _, welded = np.unique(np.round(co, 6), axis=0, return_inverse=True)
    welded = welded.ravel()
    groups = {}
    for face, group in zip(faces, ribbons.islands([[int(welded[i]) for i in f] for f in faces])):
        groups.setdefault(group, set()).update(face)
    points = head_points(ctx, weight=0.9)
    skull_lo, skull_hi = points.min(axis=0), points.max(axis=0)
    forehead = (skull_lo[1] + skull_hi[1]) / 2 - 0.025
    selected = []
    for group in groups.values():
        indices = sorted(group)
        lo, hi = co[indices].min(axis=0), co[indices].max(axis=0)
        if (
            lo[2] > skull_hi[2] - 0.16
            and hi[2] < skull_hi[2] - 0.02
            and hi[2] - lo[2] < 0.075
            and max(abs(lo[0]), abs(hi[0])) < 0.09
            and hi[1] < forehead
        ):
            selected.append(indices)
    if len(selected) != expected:
        raise ValueError(f"Expected {expected} forehead islands; found {len(selected)}")
    out = co.copy()
    for indices in selected:
        out[indices, 2] += amount
    print(f"  fringe islands: raised {len(selected)} original locks by {amount * 1000:.0f} mm")
    return out


def thin(faces, keep_share, seed):
    """Drops a share of the loose islands (strand cards), evenly at random,
    so a dense card head keeps its outline on fewer triangles."""
    roots = ribbons.islands(faces)
    rng = np.random.default_rng(seed)
    kept = {i for i in sorted(set(roots)) if rng.random() < keep_share}
    return [n for n, r in enumerate(roots) if r in kept]


def subset(co, polys):
    """The faces of `polys` renumbered onto their own vertices, and those
    vertices' positions out of `co`."""
    used = np.unique(np.concatenate([p.vertices[:] for p in polys]))
    index = {int(v): n for n, v in enumerate(used)}
    return [[index[v] for v in p.vertices] for p in polys], co[used]


def big_islands(faces, size):
    """Splits faces by loose island: the indices of the faces on islands of
    at most `size` vertices (strands), and the vertices of the bigger ones
    (a head and eyes sculpted into the same mesh as the hair)."""
    roots = ribbons.islands(faces)
    owner = {v: r for f, r in zip(faces, roots) for v in f}
    count = {}
    for r in owner.values():
        count[r] = count.get(r, 0) + 1
    kept = [n for n, r in enumerate(roots) if count[r] <= size]
    return kept, np.array(sorted(v for v, r in owner.items() if count[r] > size), np.int64)


def in_boxes(co, faces, boxes):
    """Indices of the faces whose island's middle (the mean of its face
    corners) lies inside any of `boxes`, each a (min, max) corner pair."""
    roots = ribbons.islands(faces)
    total, count = {}, {}
    for f, r in zip(faces, roots):
        total[r] = total.get(r, 0) + co[f].sum(axis=0)
        count[r] = count.get(r, 0) + len(f)
    inside = {
        r for r in total if any(np.all(total[r] / count[r] >= lo) and np.all(total[r] / count[r] <= hi) for lo, hi in boxes)
    }
    return [n for n, r in enumerate(roots) if r in inside]


def card_uvs(co, faces, uv, centre):
    """UVs that lay the strand image once along each strand card: each loose
    island's own UV rectangle stretched to the whole image, with the roots
    (the end nearer `centre`, the head's middle) at the top, as
    strands.build lays its cards. For hair cards whose atlas didn't ship:
    the image's soft edges and tips then feather every card."""
    loops = np.concatenate([[(n, i) for i in f] for n, f in enumerate(faces)])
    roots = np.array(ribbons.islands(faces))[loops[:, 0]]
    dist = np.linalg.norm(co[loops[:, 1]] - centre, axis=1)
    out = np.empty_like(uv)
    for r in np.unique(roots):
        sel = roots == r
        part = uv[sel]
        lo, span = part.min(axis=0), np.ptp(part, axis=0)
        norm = (part - lo) / np.maximum(span, 1e-9)
        d = dist[sel]
        # the UV axis that runs from root to tip is the one the distance
        # from the head follows; its sign says which end is the root
        corr = [np.corrcoef(norm[:, k], d)[0, 1] if span[k] > 1e-9 and np.ptp(d) > 0 else 0.0 for k in (0, 1)]
        corr = np.nan_to_num(corr)
        along = int(abs(corr[1]) >= abs(corr[0]))
        t = norm[:, along] if corr[along] >= 0 else 1 - norm[:, along]
        out[sel] = np.stack([norm[:, 1 - along], 1 - t], axis=1)
    return out


def decimation_ratio(tris, opts):
    """Keep all near triangles unless a build explicitly requests a budget."""
    budget = opts.get("tris", FULL if opts.get("textures") else TRI_BUDGET)
    return min(1.0, budget / tris)


def build_style(ctx, sid, opts):
    """One STYLES entry as an object Hair_<sid>: load the model, fit it to our
    head, make its materials, clear it of skin and body, decimate if a budget
    asks, and bind every vertex to the nearest skin (see the module docstring
    and the option list above STYLES)."""
    pieces, head = load(opts["src"], opts)
    hair = np.concatenate([p[0] for p in pieces])
    co_all = fit(ctx, hair, head if head is not None else hair, opts)
    materials, mat_of = [], {}
    verts, faces, uvs, normals, mat_idx, base = [], [], [], [], [], 0
    offset = 0
    for n, (co, fs, uv, px, cap, whole, nrm, original_material, authored_normals) in enumerate(pieces):
        count = len(co)
        fitted = co_all[offset : offset + count]
        offset += count
        key = (id(px) if px is not None else None, cap, id(nrm) if nrm is not None else None, id(original_material))
        if opts.get("source_blend_layers"):
            key += (n,)
        if key not in mat_of:
            mname = f"hair_{sid}_cap" if cap else f"hair_{sid}" + (f"_{len(materials)}" if materials else "")
            if original_material is not None:
                m = original_material.copy()
                m.name = f"hair_original_{sid}_{len(materials)}" + ("_cap" if cap else "")
                if opts.get("source_blend_layers"):
                    # Preserve distinct transparent draw groups through GLB deduplication.
                    m["hair_source_layer"] = n
                if cap and opts.get("underlay_cap"):
                    m["hair_source_underlay"] = True
                if px is not None:
                    set_source_luminance(m, px)
                elif m.node_tree:
                    bsdf = m.node_tree.nodes.get("Principled BSDF")
                    if bsdf is not None:
                        rgb = np.array(bsdf.inputs["Base Color"].default_value[:3])
                        srgb = np.where(rgb <= 0.0031308, 12.92 * rgb, 1.055 * rgb ** (1 / 2.4) - 0.055)
                        m["hair_source_color"] = "#" + "".join(f"{v:02x}" for v in np.rint(255 * np.clip(srgb, 0, 1)).astype(int))
                if m.node_tree:
                    for node in m.node_tree.nodes:
                        if node.type == "TEX_IMAGE" and node.image and not node.image.packed_file:
                            node.image.pack()
                # Keep a source bow identifiable for independent accessory tinting.
                # Polybit's black bow uses the untextured Material.004 slot.
                if ((sid == "bow-braids" and original_material.name.split(".", 1)[0] == "NoColor")
                        or (sid == "polybit-pony" and original_material.name.startswith("Material.004"))):
                    m.name += "_tie"
            elif px is not None:
                if opts.get("original_maps"):
                    height, width = px.shape[:2]
                    img = bpy.data.images.new(mname, width, height, alpha=True)
                    img.pixels.foreach_set(px.ravel())
                    img.pack()
                else:
                    img = grey_atlas(px, mname)
                # a kept texture cuts out only where its source has alpha: an
                # opaque sculpt stays opaque (no cut-out edge, no strand shine)
                alpha = not cap and (not opts.get("textures") or bool((px[..., 3] < 0.99).any()))
                m = proxies.textured(mname, img, alpha=alpha)
                if nrm is not None:
                    with_normal_map(m, nrm, f"{mname}_normal")
            else:
                m = bpy.data.materials.new(mname)
            if cap and original_material is None:
                # fully rough: optimize-doll.sh's dedup would otherwise merge
                # it with the cards' and lose the cap's name
                m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
            mat_of[key] = len(materials)
            materials.append(m)
        if "ribbons" in opts and uv is not None and not cap and not whole:
            fitted, fs, uv = ribbons.simplify(fitted, fs, uv, *opts["ribbons"])
        if opts.get("thin") and not cap and not whole:
            idx = thin(fs, 1 - opts["thin"], n)
            loop_starts = np.cumsum([0] + [len(f) for f in fs])
            if uv is not None:
                uv = np.concatenate([uv[loop_starts[i] : loop_starts[i + 1]] for i in idx]) if idx else uv[:0]
            fs = [fs[i] for i in idx]
        verts.append(fitted)
        faces += [[i + base for i in f] for f in fs]
        mat_idx += [mat_of[key]] * len(fs)
        uvs.append(uv if uv is not None else np.zeros((sum(len(f) for f in fs), 2)))
        if authored_normals is not None:
            normals.append(authored_normals)
        base += count
    co = np.concatenate(verts)
    if "bend" in opts:
        co = bend(ctx, co, *opts["bend"])
    if "rear_clear" in opts:
        co = ease_rear_fall(ctx, co, opts["rear_clear"])
    if "affine_fit" in opts:
        # Adapt the source head's proportions to our skull, preserving a single
        # affine transform across the whole sculpt rather than pushing corners
        # independently through the brow or the back of the head.
        axis_scale = np.array(opts["affine_fit"][:3])
        offset = np.array(opts["affine_fit"][3:])
        points = head_points(ctx, weight=0.9)
        lo, hi = points.min(axis=0), points.max(axis=0)
        center = (lo + hi) / 2
        center[2] = hi[2] - 0.32 * (hi[2] - lo[2])
        co = center + (co - center) * axis_scale + offset
        for i, n in enumerate(normals):
            transformed = n / axis_scale
            normals[i] = transformed / np.maximum(np.linalg.norm(transformed, axis=1, keepdims=True), 1e-12)
    if "raise_fringe" in opts:
        co = raise_forehead_islands(ctx, co, faces, *opts["raise_fringe"])
    if "crown_ease" in opts:
        co = ease_crown(ctx, co, opts["crown_ease"])
    if "fringe" in opts:
        co = shorten_fringe(ctx, co, opts["fringe"])
    if "front_ease" in opts:
        co = ease_front_locks(ctx, co, opts["front_ease"])
    if "hijab_opening" in opts:
        co = ease_hijab_opening(ctx, co, opts["hijab_opening"])
    # Crown ease supplies room for the scalp before the smoothed local lift.
    # Avoid projecting separate crown vertices onto the skull, which folds
    # and flattens the sculpted locks, but still run body clearance so lower
    # lengths don't clip the neck, shoulders, or back.
    if "crown_ease" not in opts:
        co = clear_of_skin(ctx, co)
    if not opts.get("smooth_body"):
        co = clear_of_body(ctx, co, opts.get("body_clearance", 0.004))
    if "lift" in opts:
        co = lift_off_skin(ctx, co, faces, opts["lift"])
    ob = ctx.new_object(f"Hair_{sid}", co, faces)
    for m in materials:
        ob.data.materials.append(m)
    ob.data.polygons.foreach_set("material_index", np.array(mat_idx, np.int32))
    if opts.get("cards"):
        import strands

        ob.data.materials.clear()
        ob.data.materials.append(strands.material(f"hair_{sid}"))
        ob.data.polygons.foreach_set("material_index", np.zeros(len(ob.data.polygons), np.int32))
        lo, hi = head_box(ctx)
        uv_layer = ob.data.uv_layers.new(name="UVMap")
        uv_layer.data.foreach_set("uv", card_uvs(co, faces, np.concatenate(uvs), (lo + hi) / 2).ravel())
    elif opts.get("strands"):
        import strands

        ob.data.materials.clear()
        ob.data.materials.append(strands.cap_material(f"hair_{sid}"))
        ob.data.polygons.foreach_set("material_index", np.zeros(len(ob.data.polygons), np.int32))
        strands.comb_cap(ctx, ob)
    else:
        uv_layer = ob.data.uv_layers.new(name="UVMap")
        uv_layer.data.foreach_set("uv", np.concatenate(uvs).ravel())
    for p in ob.data.polygons:
        p.use_smooth = True
    # unused vertices (thinned cards) go
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.delete_loose(use_verts=True, use_edges=True, use_faces=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    if normals and len(np.concatenate(normals)) == len(ob.data.loops):
        ob.data.normals_split_custom_set(np.concatenate(normals))
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if not tris:
        raise ValueError(f"hair {sid}: thinning left no faces")
    ratio = decimation_ratio(tris, opts)
    print(f"hair {sid}: {tris} tris, ratio {ratio:.2f}")
    if ratio < 1.0:
        mod = ob.modifiers.new("decimate", "DECIMATE")
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
    caps = [i for i, m in enumerate(materials) if m.name.endswith("_cap")]
    if caps and opts.get("probe_cap", True):
        lift_cap(ctx, ob, index=caps[0])
    co = np.array([v.co[:] for v in ob.data.vertices])
    # hair rides the head; cloth draped over the shoulders rides the skin
    # under it, or the shoulders push through it as the doll moves
    rigid = opts.get("rigid_head", False)
    reach = 0.98 if rigid else (0.0 if opts.get("drape") else 0.5)
    skin = np.unique(np.array([i for f in ctx.FACES["body"] for i in f if ctx.HEADW[i] > reach - 1e-9]))
    tree = KDTree(len(skin))
    for i, p in enumerate(ctx.PB[skin]):
        tree.insert(p, i)
    tree.balance()
    hits = [tree.find(p) for p in co]
    near = skin[[hit[1] for hit in hits]]
    weights = ctx.W[near]
    keys = {k: d[near] for k, d in ctx.KEYS.items()}
    if sid == "hijab":
        # Use nearby skin for smooth local body-shape adaptation, while
        # a continuous rig gradient lets the cloth follow the shoulders.
        hits = [tree.find_n(p, 3) for p in co]
        ids = skin[np.array([[hit[1] for hit in row] for row in hits])]
        mix = 1 / np.maximum(np.array([[hit[2] for hit in row] for row in hits]), 0.001)
        mix /= mix.sum(axis=1, keepdims=True)
        # Keep the photographed inner lining inside the crown, and let the
        # lower drape gradually follow the upper torso as the head tilts.
        head_height = ctx.to_blender(ctx.ENDS[ctx.HEAD][0])[0][2]
        drape = np.clip((head_height - 0.035 - co[:, 2]) / 0.14, 0, 1)
        drape = drape * drape * (3 - 2 * drape)
        weights = np.zeros_like(ctx.W[near])
        weights[:, ctx.BONES.index(ctx.HEAD)] = 1 - drape
        weights[:, ctx.BONES.index("mixamorig:Spine2")] = drape
        keys = {k: np.einsum("ij,ijk->ik", mix, d[ids]) for k, d in ctx.KEYS.items()}
        # Cloth must not follow the face's blinking or mouth expressions.
        for k in ("blink", "smile", "gurn"):
            if k in keys:
                keys[k] = np.zeros_like(keys[k])
    elif rigid:
        # A long sculpt is one articulated head piece. Skinning the lengths
        # to neighboring neck points buckles the layers whenever the head
        # turns; keep only local shape adaptation around the scalp.
        weights = np.zeros_like(weights)
        head_index = ctx.BONES.index(ctx.HEAD)
        weights[:, head_index] = 1.0
        if opts.get("rear_drape"):
            # Blend the long rear fall to one upper-spine bone through a
            # continuous height/depth gradient. This lets the lower locks
            # follow the shoulders while preserving the source bind shape,
            # the front fringe and the crown's rigid fit.
            head_height = ctx.to_blender(ctx.ENDS[ctx.HEAD][0])[0][2]
            down = np.clip((head_height - 0.005 - co[:, 2]) / 0.20, 0, 1)
            behind = np.clip((co[:, 1] - 0.040) / 0.09, 0, 1)
            drape = 0.90 * down * down * (3 - 2 * down) * behind * behind * (3 - 2 * behind)
            weights[:, head_index] = 1.0 - drape
            weights[:, ctx.BONES.index("mixamorig:Spine2")] = drape
        distance = np.array([hit[2] for hit in hits])
        adapt = np.clip((0.05 - distance) / 0.04, 0, 1)
        adapt = adapt * adapt * (3 - 2 * adapt)
        keys = {key: delta * adapt[:, None] for key, delta in keys.items()}
    proxies.attach(ctx, ob, weights, keys)
    if "swing" in opts:
        import doll_hair

        doll_hair.swing(ctx, ob, ctx.JB["head"] + np.array(opts["swing"]))
    if "eyes" in opts:
        import doll_hair

        doll_hair.clear_eyes(ctx, ob, opts["eyes"])
    return ob


def build(ctx, ids=None):
    """The styles named in `ids` (every STYLES entry when None)."""
    return [build_style(ctx, sid, opts) for sid, opts in STYLES.items() if ids is None or sid in ids]
