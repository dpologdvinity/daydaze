"""Restore the three original Barbarian texture image files after a trial
optimizer encoding. Keep the fitted rig, material factors, and every
meshopt-compressed geometry byte untouched. Run before splitting the GLB.
"""
import json
import struct
import sys
from pathlib import Path

from glb_io import atomic_write, read_glb


def match_source_color(doc):
    # The opaque texels are white, with the authored gold tone carried by
    # baseColorFactor. The root cap uses the combined source color.
    def srgb(value):
        encoded = 12.92 * value if value <= 0.0031308 else 1.055 * value ** (1 / 2.4) - 0.055
        return max(0, min(255, round(255 * encoded)))
    material = next(m for m in doc["materials"] if m["name"] == "hair_original_barbarian-long_0")
    factor = material["pbrMetallicRoughness"]["baseColorFactor"][:3]
    material["extras"]["hair_source_color"] = "#" + "".join(f"{srgb(c):02x}" for c in factor)


def write_glb(path, doc, binary):
    encoded = json.dumps(doc, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    total = 28 + len(encoded) + len(binary)
    payload = struct.pack("<4sII", b"glTF", 2, total)
    payload += struct.pack("<I4s", len(encoded), b"JSON") + encoded
    payload += struct.pack("<I4s", len(binary), b"BIN\0") + binary
    atomic_write(path, payload)


def restore(path, textures):
    doc, binary = read_glb(path)
    match_source_color(doc)
    if textures is None:
        # The distant model is a solid envelope, whereas the source consists
        # of overlapping transparent cards. The source cutouts are retained
        # on near hair but would punch unrelated holes in the envelope.
        material = next(m for m in doc["materials"] if m["name"] == "hair_original_barbarian-long_0")
        material["alphaMode"] = "OPAQUE"
        material["pbrMetallicRoughness"]["baseColorFactor"][3] = 1
        write_glb(path, doc, binary)
        return
    replacements = []
    restored = set()
    for i, image in enumerate(doc["images"]):
        if not image.get("name", "").startswith("Material.001_"):
            continue
        extension = ".jpeg" if "specularGlossiness" in image["name"] else ".png"
        name = image["name"]
        if Path(name).name != name or "\\" in name:
            raise ValueError(f"Unsafe source texture name: {name}")
        source_path = (textures / (name + extension)).resolve()
        if source_path.parent != textures.resolve():
            raise ValueError(f"Texture escapes source directory: {name}")
        source = source_path.read_bytes()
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
        # This is the cumulative offset after all preceding replacements.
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
    doc["buffers"][0]["byteLength"] = len(out)
    write_glb(path, doc, out)


if __name__ == "__main__":
    # Distant models retain their small atlases and use the solid envelope.
    folder = None if sys.argv[1] == "--color-only" else Path(sys.argv[1])
    for filename in sys.argv[2:]:
        restore(Path(filename), folder)
