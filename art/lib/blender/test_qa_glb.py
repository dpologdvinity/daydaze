"""Tests for qa_glb.mjs error handling (plain Python, needs node). Run:

    python3 -I art/lib/blender/test_qa_glb.py
"""

from __future__ import annotations

import json
import struct
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
SCRIPT = HERE / "qa_glb.mjs"


def run(*args: str) -> subprocess.CompletedProcess[str]:
    """Run qa_glb.mjs from the repo root with the given arguments; returns the finished process (60 s cap)."""
    return subprocess.run(["node", str(SCRIPT), *args], capture_output=True, text=True, cwd=REPO, timeout=60)


def glb(json_text: str) -> bytes:
    """Wrap JSON text in a minimal GLB container (no BIN chunk) so only the JSON checks run."""
    j = json_text.encode()
    j += b" " * (-len(j) % 4)
    return struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j)) + struct.pack("<II", len(j), 0x4E4F534A) + j


def box_glb(sx: float, sy: float, sz: float) -> bytes:
    """A GLB with one triangle spanning a box of the given size (positions only), lying on y=0."""
    pos = struct.pack("<9f", 0, 0, 0, sx, 0, 0, sx / 2, sy, sz)
    j = json.dumps({
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3",
                       "min": [0, 0, 0], "max": [sx, sy, sz]}],
        "bufferViews": [{"buffer": 0, "byteLength": len(pos)}], "buffers": [{"byteLength": len(pos)}],
    }).encode()
    j += b" " * (-len(j) % 4)
    total = 12 + 8 + len(j) + 8 + len(pos)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(j), 0x4E4F534A) + j
            + struct.pack("<II", len(pos), 0x004E4942) + pos)


def rigged_glb(weights: list[tuple[float, float, float, float]], joint_index: int = 1, animations: int = 1) -> bytes:
    """A one-triangle GLB skinned to 2 joints (3 vertices, given WEIGHTS_0 rows) with ``animations`` translation clips."""
    pos = struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0.5, 1, 0.5)
    jnt = bytes([0, joint_index, 0, 0] * 3)
    wts = b"".join(struct.pack("<4f", *w) for w in weights)
    ibm = struct.pack("<32f", *([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] * 2))
    times = struct.pack("<2f", 0, 1)
    tr = struct.pack("<6f", 0, 0, 0, 0, 1, 0)
    parts = [pos, jnt, wts, ibm, times, tr]
    views, offset, blob = [], 0, b""
    for part in parts:
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(part)})
        blob += part
        offset += len(part)
    acc = [
        {"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3", "min": [0, 0, 0], "max": [1, 1, 0.5]},
        {"bufferView": 1, "componentType": 5121, "count": 3, "type": "VEC4"},
        {"bufferView": 2, "componentType": 5126, "count": 3, "type": "VEC4"},
        {"bufferView": 3, "componentType": 5126, "count": 2, "type": "MAT4"},
        {"bufferView": 4, "componentType": 5126, "count": 2, "type": "SCALAR", "min": [0], "max": [1]},
        {"bufferView": 5, "componentType": 5126, "count": 2, "type": "VEC3"},
    ]
    anims = [{"name": f"clip{i}", "samplers": [{"input": 4, "output": 5}], "channels": [{"sampler": 0, "target": {"node": 1, "path": "translation"}}]}
             for i in range(animations)]
    j = {
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0, 1]}],
        "nodes": [{"mesh": 0, "skin": 0}, {"name": "root", "children": [2]}, {"name": "tip"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "JOINTS_0": 1, "WEIGHTS_0": 2}}]}],
        "skins": [{"joints": [1, 2], "inverseBindMatrices": 3}], "accessors": acc, "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    if animations:
        j["animations"] = anims
    jb = json.dumps(j).encode()
    jb += b" " * (-len(jb) % 4)
    total = 12 + 8 + len(jb) + 8 + len(blob)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(jb), 0x4E4F534A) + jb
            + struct.pack("<II", len(blob), 0x004E4942) + blob)


def big_rigged_glb(n: int) -> bytes:
    """A skinned GLB with ``n`` vertices (n/3 triangles), every vertex weight 0.7/0.3 on joints 0/1, built with array ops."""
    import array
    pos = array.array("f", [0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.5, 1.0, 0.5] * (n // 3))
    jnt = bytes([0, 1, 0, 0]) * n
    wts = array.array("f", [0.7, 0.3, 0.0, 0.0]) * n
    ibm = struct.pack("<32f", *([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] * 2))
    parts = [pos.tobytes(), jnt, wts.tobytes(), ibm]
    views, offset = [], 0
    for part in parts:
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(part)})
        offset += len(part)
    acc = [{"bufferView": 0, "componentType": 5126, "count": n, "type": "VEC3", "min": [0, 0, 0], "max": [1, 1, 0.5]},
           {"bufferView": 1, "componentType": 5121, "count": n, "type": "VEC4"},
           {"bufferView": 2, "componentType": 5126, "count": n, "type": "VEC4"},
           {"bufferView": 3, "componentType": 5126, "count": 2, "type": "MAT4"}]
    j = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0, 1]}],
         "nodes": [{"mesh": 0, "skin": 0}, {"name": "root", "children": [2]}, {"name": "tip"}],
         "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "JOINTS_0": 1, "WEIGHTS_0": 2}}]}],
         "skins": [{"joints": [1, 2], "inverseBindMatrices": 3}], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": offset}]}
    jb = json.dumps(j).encode()
    jb += b" " * (-len(jb) % 4)
    blob = b"".join(parts)
    return (struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(blob)) + struct.pack("<II", len(jb), 0x4E4F534A) + jb
            + struct.pack("<II", len(blob), 0x004E4942) + blob)


class QaGlb(unittest.TestCase):
    def setUp(self) -> None:
        """Per-test temp dir that holds the generated GLBs."""
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def file(self, data: bytes) -> str:
        """Write bytes to a temp .glb and return its path."""
        p = Path(self.tmp.name) / "x.glb"
        p.write_bytes(data)
        return str(p)

    def assert_cannot_parse(self, r: subprocess.CompletedProcess[str]) -> None:
        """Expect exit 2 with the one-line "QA FAIL: cannot parse" message and no stack trace."""
        self.assertEqual(r.returncode, 2, r.stderr)
        self.assertIn("QA FAIL: cannot parse", r.stderr)
        self.assertNotIn("    at ", r.stderr)  # no stack trace

    def test_empty_and_garbage(self) -> None:
        """Empty and non-GLB input are refused cleanly."""
        self.assert_cannot_parse(run(self.file(b"")))
        self.assert_cannot_parse(run(self.file(b"this is not a glb at all, not even close")))

    def test_bad_json_chunk(self) -> None:
        """A GLB whose JSON chunk does not parse is refused."""
        self.assert_cannot_parse(run(self.file(glb("{not json"))))

    def test_accessor_cap(self) -> None:
        """More than 20000 accessors is refused before any decoding (decode-bomb guard)."""
        r = run(self.file(glb('{"asset":{"version":"2.0"},"accessors":[' + ",".join(["{}"] * 20001) + "]}")))
        self.assert_cannot_parse(r)
        self.assertIn("accessors", r.stderr)

    def test_meshopt_cap(self) -> None:
        """A meshopt buffer view that would decode past the cap is refused."""
        j = '{"asset":{"version":"2.0"},"bufferViews":[{"extensions":{"EXT_meshopt_compression":{"count":4000000000,"byteStride":4}}}]}'
        r = run(self.file(glb(j)))
        self.assert_cannot_parse(r)
        self.assertIn("meshopt", r.stderr)

    def test_file_size_cap(self) -> None:
        """--max-file-mb rejects an oversized file."""
        r = run(self.file(glb('{"asset":{"version":"2.0"}}') + b"\0" * 2_000_000), "--max-file-mb", "1")
        self.assert_cannot_parse(r)
        self.assertIn("--max-file-mb", r.stderr)

    def test_control_chars_stripped_from_output(self) -> None:
        """Escape characters in a file name never reach the terminal."""
        p = Path(self.tmp.name) / "bad\x1b[31mname.glb"
        p.write_bytes(b"junk")
        r = run(str(p))
        self.assertEqual(r.returncode, 2)
        self.assertNotIn("\x1b", r.stderr)
        self.assertIn("bad?[31mname", r.stderr)

    def test_internal_error_exits_2(self) -> None:
        """An analysis crash is exit 2 (tool bug), not exit 1 (asset failed QA)."""
        # a primitive without POSITION parses but throws inside the analysis; that is not a QA FAIL (exit 1)
        j = '{"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[{"attributes":{}}]}]}'
        r = run(self.file(glb(j)))
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn("QA FAIL: internal error:", r.stderr)

    def test_long_axis(self) -> None:
        """--long-axis only warns, never fails; bad values are usage errors."""
        f = self.file(box_glb(1.8, 1.5, 4.0))  # a car: long on Z
        base = ["--no-ground", "--json"]
        for extra in ([], ["--long-axis", "any"], ["--long-axis", "Z"]):
            r = run(f, *base, *extra)
            self.assertEqual(json.loads(r.stdout.splitlines()[0])["warnings"], [], (extra, r.stdout))
        r = run(f, *base, "--long-axis", "Y")
        rep = json.loads(r.stdout.splitlines()[0])
        self.assertTrue(any("longest axis is Z, expected Y" in w for w in rep["warnings"]), r.stdout)
        self.assertEqual(r.returncode, 0, r.stdout)  # a warning never changes the exit code
        self.assertEqual(run(f, "--long-axis", "W").returncode, 2)
        self.assertEqual(run(f, "--long-axis").returncode, 2)

    def test_rig_report_and_checks(self) -> None:
        """Rig report fields and --max-bones."""
        good = [(0.7, 0.3, 0, 0)] * 3
        r = run(self.file(rigged_glb(good)), "--no-ground", "--json")
        rep = json.loads(r.stdout.splitlines()[0])
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertEqual({k: rep["rig"][k] for k in ("skinnedMeshes", "joints", "animations", "maxInfluences", "unweightedVertices", "badWeightSums")},
                         {"skinnedMeshes": 1, "joints": 2, "animations": 1, "maxInfluences": 2, "unweightedVertices": 0, "badWeightSums": 0})
        # a static model reports an empty rig
        self.assertEqual(json.loads(run(self.file(box_glb(1, 1, 1)), "--json", "--no-ground").stdout.splitlines()[0])["rig"]["joints"], 0)
        # --max-bones
        r = run(self.file(rigged_glb(good)), "--no-ground", "--json", "--max-bones", "1")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("2 joints > 1", r.stdout)
        self.assertEqual(run(self.file(rigged_glb(good)), "--no-ground", "--max-bones", "2").returncode, 0)
        self.assertEqual(run(self.file(rigged_glb(good)), "--max-bones", "0").returncode, 2)

    def test_rig_failures(self) -> None:
        """Bad weight sums, unweighted vertices, NaN weights and bad joint indices each fail QA."""
        for weights, joint, needle in (
            ([(0.5, 0.2, 0, 0)] * 3, 1, "do not sum to 1"),
            ([(0, 0, 0, 0)] * 3, 1, "have no weights"),
            ([(float("nan"), 1, 0, 0)] * 3, 1, "NaN skin weights"),
            ([(0.5, 0.5, 0, 0)] * 3, 7, "joint indices out of range"),
        ):
            r = run(self.file(rigged_glb(weights, joint_index=joint)), "--no-ground", "--json")
            self.assertEqual(r.returncode, 1, (needle, r.stdout))
            self.assertIn(needle, r.stdout)

    def test_rig_stats_stream_large_accessors(self) -> None:
        """3 million skinned vertices under a 160 MB Node heap: the raw weight check must not build a per-vertex array."""
        f = self.file(big_rigged_glb(3_000_000))
        r = subprocess.run(["node", "--max-old-space-size=160", str(SCRIPT), f, "--json", "--no-ground", "--max-tris", "2000000", "--max-file-mb", "200"],
                           capture_output=True, text=True, cwd=REPO, timeout=300)
        self.assertEqual(r.returncode, 0, r.stdout[:300] + r.stderr[-300:])
        rig = json.loads(r.stdout.splitlines()[0])["rig"]
        self.assertEqual((rig["joints"], rig["maxInfluences"], rig["badWeightSums"], rig["unweightedVertices"]), (2, 2, 0, 0))

    def test_out_of_range_accessor_is_not_read(self) -> None:
        """An accessor claiming more rows than its view holds is skipped, not read past the buffer (no crash)."""
        data = bytearray(big_rigged_glb(30))
        jl = struct.unpack_from("<I", data, 12)[0]
        j = json.loads(bytes(data[20 : 20 + jl]))
        j["accessors"][2]["count"] = 10_000_000  # lies about its size
        jb = json.dumps(j).encode()
        jb += b" " * (-len(jb) % 4)
        blob = bytes(data[20 + jl + 8 :])
        out = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(blob)) + struct.pack("<II", len(jb), 0x4E4F534A) + jb + struct.pack("<II", len(blob), 0x004E4942) + blob
        r = run(self.file(out), "--no-ground", "--json")
        self.assertIn(r.returncode, (1, 2), r.stdout + r.stderr)  # refused by the loader or reported, never a crash by signal
        self.assertNotIn("RangeError", r.stdout)

    def test_bad_args(self) -> None:
        """Malformed options print the usage line and exit 2."""
        f = self.file(glb('{"asset":{"version":"2.0"}}'))
        for bad in (["--max-tris", "abc"], ["--max-tris"], ["--max-tris", "-5"], ["--bogus"], ["--max-file-mb", "0"]):
            r = run(f, *bad)
            self.assertEqual(r.returncode, 2, (bad, r.stderr))
            self.assertIn("usage:", r.stderr)
        self.assertEqual(run().returncode, 2)


def arm_glb(parent_of_elbow: str = "shoulder", elbow_x: float = 0.5) -> bytes:
    """A 3-node articulated model: base (mesh) > shoulder > elbow (mesh leaf), each mesh a triangle, two materials."""
    pos = struct.pack("<9f", 0, 0, 0, 0.1, 0, 0, 0.05, 0.1, 0.05)
    nodes = [
        {"name": "base", "mesh": 0, "children": [1]},
        {"name": "shoulder", "translation": [0, 0.2, 0], "children": [2] if parent_of_elbow == "shoulder" else []},
        {"name": "elbow", "mesh": 1, "translation": [elbow_x, 0.3, 0]},
    ]
    scene_nodes = [0] if parent_of_elbow == "shoulder" else [0, 2]
    j = json.dumps({
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": scene_nodes}], "nodes": nodes,
        "materials": [{"name": "steel"}, {"name": "paint"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "material": 0}]}, {"primitives": [{"attributes": {"POSITION": 0}, "material": 1}]}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3", "min": [0, 0, 0], "max": [0.1, 0.1, 0.05]}],
        "bufferViews": [{"buffer": 0, "byteLength": len(pos)}], "buffers": [{"byteLength": len(pos)}],
    }).encode()
    j += b" " * (-len(j) % 4)
    total = 12 + 8 + len(j) + 8 + len(pos)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(j), 0x4E4F534A) + j
            + struct.pack("<II", len(pos), 0x004E4942) + pos)


def glb_from(json_text: str, tail: bytes) -> bytes:
    """Re-wrap edited JSON with the original BIN chunk(s) ``tail``."""
    j = json_text.encode()
    j += b" " * (-len(j) % 4)
    return struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + len(tail)) + struct.pack("<II", len(j), 0x4E4F534A) + j + tail


class NodeTreeAndSceneTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def file(self, data: bytes, name: str = "a.glb") -> str:
        p = Path(self.tmp.name) / name
        p.write_bytes(data)
        return str(p)

    def test_tree_reported_and_expected_nodes_pass(self) -> None:
        r = run(self.file(arm_glb()), "--no-ground", "--json", "--max-materials", "4", "--expect-nodes", "base,shoulder:base,elbow:shoulder")
        self.assertEqual(r.returncode, 0, r.stdout)
        nodes = {n["name"]: n for n in json.loads(r.stdout.splitlines()[0])["nodes"]}
        self.assertEqual((nodes["elbow"]["parent"], nodes["shoulder"]["parent"], nodes["base"]["parent"]), ("shoulder", "base", None))
        self.assertEqual(nodes["elbow"]["translation"], [0.5, 0.3, 0])

    def test_lost_part_or_parent_fails(self) -> None:
        f = self.file(arm_glb(parent_of_elbow="root"))  # elbow detached from shoulder
        r = run(f, "--no-ground", "--expect-nodes", "elbow:shoulder")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("has parent (scene root), expected shoulder", r.stdout)
        r = run(self.file(arm_glb()), "--no-ground", "--expect-nodes", "wrist")
        self.assertEqual(r.returncode, 1)
        self.assertIn("expected node wrist is missing", r.stdout)

    def odd_glb(self) -> str:
        """Nodes named "arm.L" > "upper arm" > "Cube.001" and "a,b:c" (names GLTFLoader rewrites or the CSV form cannot carry)."""
        data = arm_glb()
        n = struct.unpack("<I", data[12:16])[0]
        j = data[20:20 + n].decode().rstrip()
        for old, new in (("base", "arm.L"), ("shoulder", "upper arm"), ("elbow", "Cube.001")):
            j = j.replace(f'"{old}"', f'"{new}"')
        return self.file(glb_from(j, data[20 + n:]), "odd.glb")

    def test_names_are_sanitized_like_gltfloader(self) -> None:
        f = self.odd_glb()
        r = run(f, "--no-ground", "--expect-nodes", "arm.L,upper arm:arm.L,Cube.001:upper arm")
        self.assertEqual(r.returncode, 0, r.stdout)
        tree = Path(self.tmp.name) / "odd.json"
        tree.write_text(json.dumps({"Cube.001": {"parent": "upper arm", "translation": [0.5, 0.3, 0]}}))
        self.assertEqual(run(f, "--no-ground", "--expect-tree", str(tree)).returncode, 0)
        r = run(f, "--no-ground", "--expect-nodes", "Cube.001:arm.L")
        self.assertEqual(r.returncode, 1)
        self.assertIn("has parent upper_arm, expected armL", r.stdout)

    def test_expect_nodes_json_forms(self) -> None:
        f = self.odd_glb()
        self.assertEqual(run(f, "--no-ground", "--expect-nodes", '["arm.L", "upper arm"]').returncode, 0)
        self.assertEqual(run(f, "--no-ground", "--expect-nodes", '{"Cube.001": "upper arm", "arm.L": null}').returncode, 0)
        self.assertEqual(run(f, "--no-ground", "--expect-nodes", '{"Cube.001": "arm.L"}').returncode, 1)
        self.assertEqual(run(f, "--no-ground", "--expect-nodes", "[1]").returncode, 2)

    def test_expect_tree_bad_shapes_are_usage_errors(self) -> None:
        f = self.file(arm_glb())
        for bad in ({"elbow": None}, {"elbow": {"translation": "x"}}, {"elbow": {"rotation": [1]}}, [1]):
            tree = Path(self.tmp.name) / "bad.json"
            tree.write_text(json.dumps(bad))
            r = run(f, "--no-ground", "--expect-tree", str(tree))
            self.assertEqual(r.returncode, 2, (bad, r.stdout, r.stderr))

    def test_node_cap_does_not_report_real_nodes_missing(self) -> None:
        nodes = [{"name": f"n{i}"} for i in range(2100)]
        j = json.dumps({"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": list(range(2100))}], "nodes": nodes})
        r = run(self.file(glb(j), "many.glb"), "--no-ground", "--expect-nodes", "n2050")
        self.assertNotIn("is missing", r.stdout)
        self.assertIn("node cap hit", r.stdout)

    def test_expect_tree_compares_translation(self) -> None:
        tree = Path(self.tmp.name) / "tree.json"
        tree.write_text(json.dumps({"elbow": {"parent": "shoulder", "translation": [0.5, 0.3, 0]}}))
        self.assertEqual(run(self.file(arm_glb()), "--no-ground", "--expect-tree", str(tree)).returncode, 0)
        r = run(self.file(arm_glb(elbow_x=0.6), "moved.glb"), "--no-ground", "--expect-tree", str(tree))
        self.assertEqual(r.returncode, 1)
        self.assertIn("translation", r.stdout)

    def test_scene_defaults_and_names_in_failures(self) -> None:
        f = self.file(arm_glb())
        r = run(f, "--no-ground", "--scene", "--json")
        self.assertEqual(r.returncode, 0, r.stdout)
        rep = json.loads(r.stdout.splitlines()[0])
        self.assertTrue(rep["scene"])
        self.assertEqual(rep["distinctDrawPairs"], 2)
        r = run(f, "--no-ground", "--scene", "--max-materials", "1")  # explicit flags beat the scene preset
        self.assertEqual(r.returncode, 1)
        self.assertIn("steel", r.stdout)
        self.assertIn("paint", r.stdout)
        self.assertEqual(run(f, "--no-ground", "--max-materials", "1").returncode, 1)
        self.assertEqual(run(f, "--no-ground", "--expect-nodes").returncode, 2)  # option without a value


if __name__ == "__main__":
    unittest.main(verbosity=2)
