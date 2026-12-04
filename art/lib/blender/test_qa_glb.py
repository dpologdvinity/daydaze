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
    return subprocess.run(["node", str(SCRIPT), *args], capture_output=True, text=True, cwd=REPO, timeout=60)


def glb(json_text: str) -> bytes:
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


class QaGlb(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def file(self, data: bytes) -> str:
        p = Path(self.tmp.name) / "x.glb"
        p.write_bytes(data)
        return str(p)

    def assert_cannot_parse(self, r: subprocess.CompletedProcess[str]) -> None:
        self.assertEqual(r.returncode, 2, r.stderr)
        self.assertIn("QA FAIL: cannot parse", r.stderr)
        self.assertNotIn("    at ", r.stderr)  # no stack trace

    def test_empty_and_garbage(self) -> None:
        self.assert_cannot_parse(run(self.file(b"")))
        self.assert_cannot_parse(run(self.file(b"this is not a glb at all, not even close")))

    def test_bad_json_chunk(self) -> None:
        self.assert_cannot_parse(run(self.file(glb("{not json"))))

    def test_accessor_cap(self) -> None:
        r = run(self.file(glb('{"asset":{"version":"2.0"},"accessors":[' + ",".join(["{}"] * 20001) + "]}")))
        self.assert_cannot_parse(r)
        self.assertIn("accessors", r.stderr)

    def test_meshopt_cap(self) -> None:
        j = '{"asset":{"version":"2.0"},"bufferViews":[{"extensions":{"EXT_meshopt_compression":{"count":4000000000,"byteStride":4}}}]}'
        r = run(self.file(glb(j)))
        self.assert_cannot_parse(r)
        self.assertIn("meshopt", r.stderr)

    def test_file_size_cap(self) -> None:
        r = run(self.file(glb('{"asset":{"version":"2.0"}}') + b"\0" * 2_000_000), "--max-file-mb", "1")
        self.assert_cannot_parse(r)
        self.assertIn("--max-file-mb", r.stderr)

    def test_control_chars_stripped_from_output(self) -> None:
        p = Path(self.tmp.name) / "bad\x1b[31mname.glb"
        p.write_bytes(b"junk")
        r = run(str(p))
        self.assertEqual(r.returncode, 2)
        self.assertNotIn("\x1b", r.stderr)
        self.assertIn("bad?[31mname", r.stderr)

    def test_internal_error_exits_2(self) -> None:
        # a primitive without POSITION parses but throws inside the analysis; that is not a QA FAIL (exit 1)
        j = '{"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[{"attributes":{}}]}]}'
        r = run(self.file(glb(j)))
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn("QA FAIL: internal error:", r.stderr)

    def test_long_axis(self) -> None:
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

    def test_bad_args(self) -> None:
        f = self.file(glb('{"asset":{"version":"2.0"}}'))
        for bad in (["--max-tris", "abc"], ["--max-tris"], ["--max-tris", "-5"], ["--bogus"], ["--max-file-mb", "0"]):
            r = run(f, *bad)
            self.assertEqual(r.returncode, 2, (bad, r.stderr))
            self.assertIn("usage:", r.stderr)
        self.assertEqual(run().returncode, 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
