"""Keep a dense near hair below the Workers per-file limit by moving complete
meshopt-compressed buffer-view ranges to a companion binary. Every byte of
the source texture payload and compressed geometry survives this operation.
The GLB's URI is unchanged and glTF loaders fetch the relative binary.
Generate texture-only variants first, then split each large file.
"""
import json
import struct
import sys
from pathlib import Path

LIMIT = 25 * 1024 * 1024


def split(path):
    original = path.read_bytes()
    if len(original) < LIMIT:
        return
    length, kind = struct.unpack_from("<I4s", original, 12)
    if original[:4] != b"glTF" or kind != b"JSON":
        raise ValueError(f"Unexpected GLB: {path}")
    doc = json.loads(original[20:20 + length])
    bin_length, bin_kind = struct.unpack_from("<I4s", original, 20 + length)
    if bin_kind != b"BIN\0":
        raise ValueError("No embedded binary")
    binary = original[28 + length:28 + length + bin_length]
    if doc["buffers"][0].get("uri") or len(binary) != bin_length:
        raise ValueError("Unexpected embedded buffer")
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
        if len(original) - moved < LIMIT - 65536:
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
    filename = path.stem + "-geometry.bin"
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
    path.with_name(filename).write_bytes(external)
    path.write_bytes(final)
    print(f"{path.name}: {len(final)} bytes + {filename}: {len(external)} bytes")


if __name__ == "__main__":
    for filename in sys.argv[1:]:
        split(Path(filename))
