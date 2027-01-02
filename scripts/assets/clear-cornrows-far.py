"""Move only the distant masculine cornrow tail behind bulky clothing.

Run on the uncompressed, simplified Blender model (world-space meters),
before meshopt encoding. The complete near sculpt and its maps are untouched.
"""

import json
import math
import struct
import sys
from pathlib import Path


def smooth(value):
    """Smoothstep and its derivative with respect to the unclamped input."""
    t = min(1.0, max(0.0, value))
    return t * t * (3 - 2 * t), 6 * t * (1 - t)


def address(doc, index, vertex):
    """An uncompressed float VEC3 accessor and its byte offset."""
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    assert acc["componentType"] == 5126 and acc["type"] == "VEC3"
    assert view["buffer"] == 0 and "extensions" not in view
    return view.get("byteOffset", 0) + acc.get("byteOffset", 0) + vertex * view.get("byteStride", 12)


def clear_vertex(doc, data, position, normal, vertex, x, y, z):
    """Smoothly ease one rear vertex and transform its surface normal."""
    down, slope_down = smooth((1.60 - y) / 0.10)
    rear, slope_rear = smooth(-z / 0.025)
    shift = 0.075 * down * rear
    if shift <= 0:
        return 0
    # Inverse-transpose Jacobian keeps the far normal map shading aligned
    # as the rearward clearance fades into the hairline.
    dzdy = 0.075 * slope_down * rear / 0.10
    dzdz = 1 + 0.075 * down * slope_rear / 0.025
    n_at = address(doc, normal, vertex)
    nx, ny, nz = struct.unpack_from("<3f", data, n_at)
    nz /= dzdz
    ny -= dzdy * nz
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    if length > 0:
        struct.pack_into("<3f", data, n_at, nx / length, ny / length, nz / length)
    at = address(doc, position, vertex)
    struct.pack_into("<3f", data, at, x, y, z - shift)
    return 1


def deform(path):
    raw = path.read_bytes()
    magic, version, _length, size, chunk = struct.unpack_from("<5I", raw)
    assert (magic, version, chunk) == (0x46546C67, 2, 0x4E4F534A)
    doc = json.loads(raw[20:20 + size])
    binary_size, binary_tag = struct.unpack_from("<2I", raw, 20 + size)
    assert binary_tag == 0x004E4942
    data = bytearray(raw[28 + size:28 + size + binary_size])
    assert len(doc["meshes"]) == 1
    positions = set()
    moved = 0
    for primitive in doc["meshes"][0]["primitives"]:
        position = primitive["attributes"]["POSITION"]
        normal = primitive["attributes"]["NORMAL"]
        assert position not in positions, "unexpected shared position accessor"
        positions.add(position)
        acc = doc["accessors"][position]
        extrema = [[], [], []]
        for vertex in range(acc["count"]):
            at = address(doc, position, vertex)
            x, y, z = struct.unpack_from("<3f", data, at)
            moved += clear_vertex(doc, data, position, normal, vertex, x, y, z)
            for values, value in zip(extrema, struct.unpack_from("<3f", data, at), strict=True):
                values.append(value)
        acc["min"] = [min(values) for values in extrema]
        acc["max"] = [max(values) for values in extrema]
    assert moved, "no rear tail to clear"
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    data += b"\0" * (-len(data) % 4)
    total = 28 + len(text) + len(data)
    path.write_bytes(
        struct.pack("<5I", magic, version, total, len(text), chunk)
        + text
        + struct.pack("<2I", len(data), binary_tag)
        + data
    )
    print(f"Cleared {moved} distant masculine cornrow vertices")


if __name__ == "__main__":
    deform(Path(sys.argv[1]))
