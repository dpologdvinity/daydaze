"""Restore the source-textured nape underlay to the Shoulder curls distance-only GLB.

The Blender far mesh keeps the authored scalp but collapses its curl cards.
Extend the existing source cap behind the nape within the street hair budget.
The shell samples the original cap texture and copies fitted cap skin weights.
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


def restore(near, near_data, far, far_data):
    """Extend the source cap behind the nape within the existing curl silhouette."""
    source = near["meshes"][0]["primitives"][0]
    cap = far["meshes"][0]["primitives"][1]
    if not far["materials"][cap["material"]]["name"].endswith("_cap"):
        raise ValueError("expected the original Shoulder curls cap material")
    src_pos = accessor(near, near_data, source["attributes"]["POSITION"])
    bounds = list(zip(map(min, zip(*src_pos)), map(max, zip(*src_pos))))
    (x0, x1), (y0, y1), (z0, z1) = bounds
    x_span, y_span, z_span = x1 - x0, y1 - y0, z1 - z0
    center_x = (x0 + x1) / 2
    base = accessor(far, far_data, cap["attributes"]["POSITION"])
    existing = faces(far, far_data, cap)
    start = len(base)
    positions, normals, uvs, skin_vertices = [], [], [], []
    rows, cols = 8, 6
    for row in range(rows):
        t = row / (rows - 1)
        width = x_span * (0.09 + 0.025 * t)
        y = y0 + y_span * (0.085 + 0.35 * t)
        for col in range(cols):
            q = col / (cols - 1)
            u = q * 2 - 1
            # A shallow, curved shell follows the rear curl envelope. Sample
            # the original cap atlas's opaque, painted curl region underneath
            # the visible source strands to fill the missing rear coverage.
            point = (center_x + u * width, y, z0 + z_span * (0.065 + 0.10 * u * u + 0.04 * t))
            positions.append(point)
            normals.append((u * 0.22, 0, -math.sqrt(1 - (u * 0.22) ** 2)))
            uvs.append((0.15 + q * 0.70, 0.91 + 0.055 * t))
            # Match the existing fitted cap's nearest skin weights so the
            # additional rear layer follows the same rig as the crown.
            skin_vertices.append(min(range(start), key=lambda i: math.dist(base[i], point)))
    triangles = []
    for row in range(rows - 1):
        for col in range(cols - 1):
            a = start + row * cols + col
            b, d = a + 1, a + cols
            e = d + 1
            triangles.extend([(a, d, b), (b, d, e)])
    total = sum(len(faces(far, far_data, prim)) for prim in far["meshes"][0]["primitives"]) + len(triangles)
    if total > FAR_TRIANGLES:
        raise ValueError(f"Shoulder curls far twin would exceed the crowd budget: {total}")
    for name, index in cap["attributes"].items():
        base_rows = accessor(far, far_data, index)
        selected = {"POSITION": positions, "NORMAL": normals, "TEXCOORD_0": uvs}.get(name)
        if selected is None:
            selected = [base_rows[i] for i in skin_vertices]
        cap["attributes"][name] = append_accessor(far, far_data, far["accessors"][index], base_rows + selected)
    indices = [(v,) for face in existing + triangles for v in face]
    cap["indices"] = append_accessor(far, far_data, far["accessors"][cap["indices"]], indices)
    print(f"Restored rear coverage with {len(triangles)} source-textured triangles; far now {total}")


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
