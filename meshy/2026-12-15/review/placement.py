"""Create scaled, mount-point-centered variants of the Meshy source GLBs."""
from pathlib import Path
import hashlib
import json
import math
import struct

review = Path(__file__).parent
batch = review.parent
SCALES = {5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295}

def read_glb(path):
    blob = path.read_bytes()
    magic, version, total, size, chunk_type = struct.unpack_from("<4sIII4s", blob)
    assert magic == b"glTF" and version == 2 and total == len(blob) and chunk_type == b"JSON"
    return json.loads(blob[20:20 + size]), blob[20 + size:]

def write_glb(path, model, binary):
    document = json.dumps(model, separators=(",", ":")).encode()
    document += b" " * (-len(document) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 20 + len(document) + len(binary), len(document), b"JSON")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header + document + binary)

def bounds(model):
    node, = model["nodes"]
    assert set(node) <= {"name", "mesh", "translation", "scale"}
    parents = model["scenes"][model.get("scene", 0)]["nodes"]
    assert parents == [0]
    assert all(value > 0 for value in node.get("scale", [1, 1, 1]))
    low = [math.inf] * 3
    high = [-math.inf] * 3
    for primitive in model["meshes"][node["mesh"]]["primitives"]:
        accessor = model["accessors"][primitive["attributes"]["POSITION"]]
        divisor = SCALES[accessor["componentType"]] if accessor.get("normalized") else 1
        for dimension in range(3):
            offset = node.get("translation", [0, 0, 0])[dimension]
            scale = node.get("scale", [1, 1, 1])[dimension]
            minimum = accessor["min"][dimension] / divisor
            maximum = accessor["max"][dimension] / divisor
            if divisor > 1:
                minimum, maximum = max(-1, minimum), min(1, maximum)
            low[dimension] = min(low[dimension], offset + scale * minimum)
            high[dimension] = max(high[dimension], offset + scale * maximum)
    return low, high

def variant(asset, axis, meters, mount):
    path = batch / asset["quality"]["file"]
    model, binary = read_glb(path)
    low, high = bounds(model)
    center = [(a + b) * 0.5 for a, b in zip(low, high)]
    size = [b - a for a, b in zip(low, high)]
    origin = center[:]
    if mount == "floor":
        origin[1] = low[1]
    elif mount == "ceiling":
        origin[1] = high[1]
    elif mount == "wall":
        origin[2] = low[2]
    else:
        raise ValueError(mount)
    factor = meters / size["xyz".index(axis)]
    node = model["nodes"][0]
    node["scale"] = [factor * value for value in node.get("scale", [1, 1, 1])]
    node["translation"] = [factor * (value - base) for value, base in zip(node.get("translation", [0, 0, 0]), origin)]
    output = batch / "variants" / "placement" / asset["group"] / (asset["name"] + ".glb")
    write_glb(output, model, binary)
    result_model, result_binary = read_glb(output)
    assert binary == result_binary
    final_min, final_max = bounds(result_model)
    assert math.isclose(final_max["xyz".index(axis)] - final_min["xyz".index(axis)], meters)
    if mount == "ceiling":
        assert abs(final_max[1]) < 1e-8
    elif mount == "floor":
        assert abs(final_min[1]) < 1e-8
    else:
        assert abs(final_min[2]) < 1e-8
    return {"name": asset["name"], "source": str(path.relative_to(batch)), "file": str(output.relative_to(batch)),
            "mount": mount, "target_axis": axis, "target_meters": meters,
            "bounds_meters": [[round(n, 4) for n in limit] for limit in (final_min, final_max)],
            "sha256": hashlib.sha256(output.read_bytes()).hexdigest()}

def main():
    settings = {}
    for line in (review / "placement-sizes.tsv").read_text().splitlines():
        name, axis, meters, mount = line.split("\t")
        settings[name] = axis, float(meters), mount
    assets = json.loads((batch / "manifest.json").read_text())["assets"]
    assert set(settings) == {asset["name"] for asset in assets}
    variants = [variant(asset, *settings[asset["name"]]) for asset in assets]
    (review / "placement-manifest.json").write_text(json.dumps(variants, indent=2) + "\n")
    print(f"Saved {len(variants)} placement GLBs.")
if __name__ == "__main__":
    main()
