"""Restore the three original Barbarian texture image files after a trial
optimizer encoding. Keep the fitted rig, material factors, and every
meshopt-compressed geometry byte untouched. Run before splitting the GLB.
"""
import json
import struct
import sys
from pathlib import Path


def restore(path, textures):
    original = path.read_bytes()
    length = struct.unpack_from("<I", original, 12)[0]
    doc = json.loads(original[20:20 + length])
    binary = original[28 + length:]
    replacements = []
    restored = set()
    for i, image in enumerate(doc["images"]):
        if not image.get("name", "").startswith("Material.001_"):
            continue
        extension = ".jpeg" if "specularGlossiness" in image["name"] else ".png"
        source = (textures / (image["name"] + extension)).read_bytes()
        view = doc["bufferViews"][image["bufferView"]]
        if view["buffer"] != 0:
            raise ValueError("Expected embedded texture")
        offset = view.get("byteOffset", 0)
        end = (offset + view["byteLength"] + 3) & ~3
        replacements.append((offset, end, view, source))
        image["mimeType"] = "image/jpeg" if extension == ".jpeg" else "image/png"
        restored.add(i)
    if len(restored) != 3:
        raise ValueError("Expected all three original image maps")
    replacements.sort(key=lambda row: row[0])
    out = bytearray()
    cursor = 0
    changes = []
    for start, end, view, source in replacements:
        out.extend(binary[cursor:start])
        view["byteOffset"] = len(out)
        view["byteLength"] = len(source)
        out.extend(source)
        out.extend(b"\0" * (-len(out) % 4))
        changes.append((end, len(out) - end))
        cursor = end
    out.extend(binary[cursor:])
    def relocate(view):
        if view["buffer"] != 0 or any(view is row[2] for row in replacements):
            return
        offset = view.get("byteOffset", 0)
        for end, delta in reversed(changes):
            if offset >= end:
                view["byteOffset"] = offset + delta
                break
    for view in doc["bufferViews"]:
        relocate(view)
        compressed = view.get("extensions", {}).get("EXT_meshopt_compression")
        if compressed:
            relocate(compressed)
    for texture in doc["textures"]:
        extensions = texture.get("extensions", {})
        webp = extensions.get("EXT_texture_webp")
        if webp and webp["source"] in restored:
            texture["source"] = webp["source"]
            del extensions["EXT_texture_webp"]
            if not extensions:
                texture.pop("extensions")
    # The source base map's opaque texels are white; its authored gold
    # pitch comes from baseColorFactor. Root-cap color must include that
    # factor while dye normalization continues to use the raw map luminance.
    def srgb(value):
        encoded = 12.92 * value if value <= 0.0031308 else 1.055 * value ** (1 / 2.4) - 0.055
        return max(0, min(255, round(255 * encoded)))
    material = next(m for m in doc["materials"] if m["name"] == "hair_original_barbarian-long_0")
    factor = material["pbrMetallicRoughness"]["baseColorFactor"][:3]
    material["extras"]["hair_source_color"] = "#" + "".join(f"{srgb(c):02x}" for c in factor)
    doc["buffers"][0]["byteLength"] = len(out)
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    total = 28 + len(encoded) + len(out)
    payload = struct.pack("<4sII", b"glTF", 2, total)
    payload += struct.pack("<I4s", len(encoded), b"JSON") + encoded
    payload += struct.pack("<I4s", len(out), b"BIN\0") + out
    path.write_bytes(payload)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    for filename in sys.argv[2:]:
        restore(Path(filename), folder)
