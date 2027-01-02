"""Restore whole source nape cards to the Shoulder curls distance-only GLB.

The Blender far mesh keeps the authored scalp but collapses its curl cards.
Retain the small intact source cards at the rear nape within the street hair
budget. They use the same material, exact UVs, normals and skin weights.
Called from optimize-doll.sh before compression of the hand-made far twin.
"""

import copy
import json
import math
from pathlib import Path
import struct
import sys


FAR_TRIANGLES = 2844  # src/game/city/budget.ts
COMPONENT = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def load(path):
    """Read Blender's uncompressed GLB JSON and binary chunks."""
    raw = Path(path).read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    if raw[:4] != b"glTF" or raw[16:20] != b"JSON" or raw[size + 24:size + 28] != b"BIN\x00":
        raise ValueError("expected an uncompressed binary glTF")
    return json.loads(raw[20:20 + size]), bytearray(raw[size + 28:])


def accessor(doc, data, index):
    """Read a tightly packed Blender accessor as rows of numeric components."""
    meta = doc["accessors"][index]
    view = doc["bufferViews"][meta["bufferView"]]
    fmt = "<" + COMPONENT[meta["componentType"]] * WIDTH[meta["type"]]
    offset = view.get("byteOffset", 0) + meta.get("byteOffset", 0)
    stride = struct.calcsize(fmt)
    if view.get("byteStride", stride) != stride:
        raise ValueError("expected a packed accessor")
    return list(struct.iter_unpack(fmt, data[offset:offset + meta["count"] * stride]))


def append_accessor(doc, data, template, rows):
    """Append selected original attributes and update accessor bounds."""
    meta = copy.deepcopy(template)
    meta["count"] = len(rows)
    meta.pop("byteOffset", None)
    if "min" in meta:
        meta["min"] = list(map(min, zip(*rows)))
    if "max" in meta:
        meta["max"] = list(map(max, zip(*rows)))
    data.extend(b"\x00" * (-len(data) % 4))
    offset = len(data)
    fmt = "<" + COMPONENT[meta["componentType"]] * WIDTH[meta["type"]]
    for row in rows:
        data.extend(struct.pack(fmt, *row))
    meta["bufferView"] = len(doc["bufferViews"])
    doc["bufferViews"].append({"buffer": 0, "byteOffset": offset, "byteLength": len(data) - offset})
    doc["accessors"].append(meta)
    return len(doc["accessors"]) - 1


def faces(doc, data, primitive):
    """The raw Blender hair meshes are indexed triangles."""
    indices = [row[0] for row in accessor(doc, data, primitive["indices"])]
    return list(zip(indices[::3], indices[1::3], indices[2::3]))


def components(positions, triangles):
    """Group source triangles by shared positions, including UV seam splits."""
    keys = [tuple(round(x, 5) for x in point) for point in positions]
    parent = {key: key for key in keys}

    def root(key):
        while parent[key] != key:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key

    for a, b, c in triangles:
        a, b, c = root(keys[a]), root(keys[b]), root(keys[c])
        parent[b] = parent[c] = a
    islands = {}
    for triangle in triangles:
        islands.setdefault(root(keys[triangle[0]]), []).append(triangle)
    return [islands[key] for key in sorted(islands)]


def nape_candidates(positions, triangles):
    """Rank small original cards around the central rear nape on either body."""
    bounds = list(zip(map(min, zip(*positions)), map(max, zip(*positions))))
    normalized = [tuple((value - (lo + hi) / 2) / (hi - lo) for value, (lo, hi) in zip(position, bounds)) for position in positions]
    candidates = []
    for card in components(positions, triangles):
        # The source's long spirals have 240 faces. The secondary nape cards
        # already have 18 or 24, so all their folds fit in the remaining budget.
        if len(card) not in (18, 24):
            continue
        vertices = [normalized[v] for v in sorted({v for face in card for v in face})]
        x, y, z = (math.fsum(axis) / len(vertices) for axis in zip(*vertices))
        if z < -0.20 and abs(x) < 0.19 and min(point[1] for point in vertices) < -0.12:
            score = abs(x) + 0.3 * abs(y + 0.25) + 0.4 * z
            candidates.append((round(score, 7), x, card))
    return [card for _, _, card in sorted(candidates, key=lambda item: item[:2])]


def triangle_key(positions, uvs, triangle):
    """Avoid doubling already-intact source triangles in the far mesh."""
    return tuple(sorted(tuple(round(x, 5) for x in (*positions[v], *uvs[v])) for v in triangle))


def restore(near, near_data, far, far_data):
    """Add intact rear cards, keeping the pre-existing silhouette and material."""
    source, target = (doc["meshes"][0]["primitives"][0] for doc in (near, far))
    src_faces = faces(near, near_data, source)
    dst_faces = faces(far, far_data, target)
    src_pos, src_uv = (accessor(near, near_data, source["attributes"][key]) for key in ("POSITION", "TEXCOORD_0"))
    dst_pos, dst_uv = (accessor(far, far_data, target["attributes"][key]) for key in ("POSITION", "TEXCOORD_0"))
    budget = FAR_TRIANGLES - sum(len(faces(far, far_data, prim)) for prim in far["meshes"][0]["primitives"])
    # The near and far rigs use the same original joint indices.
    joints = lambda doc: [doc["nodes"][index]["name"] for index in doc["skins"][0]["joints"]]
    if joints(near) != joints(far):
        raise ValueError("source and far joint indices differ")
    existing = {triangle_key(dst_pos, dst_uv, face) for face in dst_faces}
    selected = []
    for card in nape_candidates(src_pos, src_faces):
        missing = [face for face in card if triangle_key(src_pos, src_uv, face) not in existing]
        if len(missing) <= budget:
            selected.extend(missing)
            budget -= len(missing)
    if not selected:
        raise ValueError("no source nape cards fitted the remaining far budget")
    keep = sorted({index for face in selected for index in face})
    remap = {index: len(dst_pos) + i for i, index in enumerate(keep)}
    for name, index in target["attributes"].items():
        src_rows = accessor(near, near_data, source["attributes"][name])
        dst_rows = accessor(far, far_data, index)
        target["attributes"][name] = append_accessor(far, far_data, far["accessors"][index], dst_rows + [src_rows[i] for i in keep])
    indices = [(v,) for face in dst_faces for v in face] + [(remap[v],) for face in selected for v in face]
    target["indices"] = append_accessor(far, far_data, far["accessors"][target["indices"]], indices)
    print(f"Restored {len(selected)} source nape triangles; far now {FAR_TRIANGLES - budget}")


def save(path, doc, data):
    data.extend(b"\x00" * (-len(data) % 4))
    doc["buffers"][0]["byteLength"] = len(data)
    payload = json.dumps(doc, separators=(",", ":")).encode()
    payload += b" " * (-len(payload) % 4)
    header = struct.pack("<4sII", b"glTF", 2, 28 + len(payload) + len(data))
    Path(path).write_bytes(header + struct.pack("<I4s", len(payload), b"JSON") + payload + struct.pack("<I4s", len(data), b"BIN\x00") + data)


if __name__ == "__main__":
    near, near_data = load(sys.argv[1])
    far, far_data = load(sys.argv[2])
    restore(near, near_data, far, far_data)
    save(sys.argv[3], far, far_data)
