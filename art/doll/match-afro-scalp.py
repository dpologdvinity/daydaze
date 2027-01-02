"""Retain Long Wavy Afro's source textures and make its gray root layer
match the source brown fibers. The original zero-cutoff mask exported opaque;
the authored alpha now controls its opacity. Geometry and image buffers
are copied verbatim. Called on the optimized near and distant GLBs.
"""
import json
import struct
import sys
from pathlib import Path


def linear(channel):
    """Convert an sRGB metadata color to the glTF linear factor space."""
    value = channel / 255
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def source_rgb(material):
    value = material["extras"]["hair_source_color"].removeprefix("#")
    return [linear(int(value[i:i + 2], 16)) for i in (0, 2, 4)]


def match(path):
    original = path.read_bytes()
    length, kind = struct.unpack_from("<I4s", original, 12)
    if original[:4] != b"glTF" or kind != b"JSON":
        raise ValueError(f"Unexpected GLB: {path}")
    doc = json.loads(original[20:20 + length])
    strand = next(m for m in doc["materials"] if m["name"] == "hair_original_long-wavy-afro_0")
    cap = next(m for m in doc["materials"] if m["name"] == "hair_original_long-wavy-afro_1_cap")
    # The source supplies gray scalp and brown fiber maps. Multiplying the
    # gray map by the fiber's measured color keeps its source root shading.
    cap_rgb = source_rgb(cap)
    strand_rgb = source_rgb(strand)
    factor = [min(1.0, src / max(root, 0.001)) for src, root in zip(strand_rgb, cap_rgb, strict=True)]
    cap["pbrMetallicRoughness"]["baseColorFactor"] = [*factor, 1]
    cap["alphaMode"] = "BLEND"
    cap.pop("alphaCutoff", None)
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    tail = original[20 + length:]
    output = struct.pack("<4sII", b"glTF", 2, 20 + len(encoded) + len(tail))
    output += struct.pack("<I4s", len(encoded), b"JSON") + encoded + tail
    path.write_bytes(output)


if __name__ == "__main__":
    for filename in sys.argv[1:]:
        match(Path(filename))
