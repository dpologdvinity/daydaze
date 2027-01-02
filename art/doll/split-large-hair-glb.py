"""Keep a dense near hair below the Workers per-file limit by moving complete
meshopt-compressed buffer-view ranges to a companion binary. Every byte of
the source texture payload and compressed geometry survives this operation.
The GLB's URI is unchanged and glTF loaders fetch the relative binary.
Generate texture-only variants first, then split each large file.
"""
import hashlib
import json
import struct
import sys
from pathlib import Path

from glb_io import atomic_write, read_glb

LIMIT = 25 * 1024 * 1024


def split(path):
    doc, binary = read_glb(path)
    original_size = path.stat().st_size
    if original_size < LIMIT:
        return
    views = [
        v["extensions"]["EXT_meshopt_compression"]
        for v in doc["bufferViews"]
        if "EXT_meshopt_compression" in v.get("extensions", {})
    ]
    # Move the largest independently decodable views first. Their offsets
    # are aligned, so the view ranges can be repacked without changing data.
    candidates = sorted(
        (v for v in views if v["buffer"] == 0),
        key=lambda v: v["byteLength"],
        reverse=True,
    )
    selected = []
    moved = 0
    for view in candidates:
        selected.append(view)
        moved += (view["byteLength"] + 3) & ~3
        if original_size - moved < LIMIT - 65536:
            break
    if not selected or moved >= LIMIT:
        raise ValueError("Cannot split into two Workers-sized files")
    ranges = sorted((v["byteOffset"], v["byteOffset"] + v["byteLength"], v) for v in selected)
    external = bytearray()
    output = bytearray()
    cursor = 0
    external_index = len(doc["buffers"])
    for start, end, view in ranges:
        if start < cursor:
            raise ValueError("Overlapping compressed buffer ranges")
        output.extend(binary[cursor:start])
        target = len(external)
        external.extend(binary[start:end])
        external.extend(b"\0" * (-len(external) % 4))
        view["buffer"] = external_index
        view["byteOffset"] = target
        cursor = (end + 3) & ~3
    output.extend(binary[cursor:])
    # Offset all remaining embedded views by the removed aligned ranges.
    def relocate(view):
        if view["buffer"] != 0:
            return
        offset = view.get("byteOffset", 0)
        for start, end, _ in ranges:
            if start <= offset < (end + 3) & ~3:
                raise ValueError("Remaining buffer view overlaps moved range")
        view["byteOffset"] = offset - sum(((end + 3) & ~3) - start for start, end, _ in ranges if end <= offset)
    for view in doc["bufferViews"]:
        relocate(view)
    for view in views:
        relocate(view)
    filename = path.stem + "-" + hashlib.sha256(external).hexdigest() + "-geometry.bin"
    doc["buffers"][0]["byteLength"] = len(output)
    doc["buffers"].append({"byteLength": len(external), "uri": filename})
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    output.extend(b"\0" * (-len(output) % 4))
    total = 28 + len(encoded) + len(output)
    if total >= LIMIT or len(external) >= LIMIT:
        raise ValueError("Split files exceed deployment limit")
    final = struct.pack("<4sII", b"glTF", 2, total)
    final += struct.pack("<I4s", len(encoded), b"JSON") + encoded
    final += struct.pack("<I4s", len(output), b"BIN\0") + output
    # Publish the immutable companion first; the old GLB still points at its
    # original companion until the replacement is complete.
    atomic_write(path.with_name(filename), external)
    atomic_write(path, final)
    print(f"{path.name}: {len(final)} bytes + {filename}: {len(external)} bytes")


if __name__ == "__main__":
    for filename in sys.argv[1:]:
        split(Path(filename))
