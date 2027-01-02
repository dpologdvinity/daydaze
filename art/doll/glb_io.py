"""Validated GLB I/O for the source texture and geometry companion tools."""

import json
import os
import struct
import tempfile


def read_glb(path):
    """Read a complete v2 GLB with one JSON and one embedded binary chunk."""
    raw = path.read_bytes()
    if len(raw) < 28:
        raise ValueError(f"Truncated GLB: {path}")
    magic, version, total, length, kind = struct.unpack_from("<4sIII4s", raw)
    if (magic, version, total, kind) != (b"glTF", 2, len(raw), b"JSON"):
        raise ValueError(f"Unexpected GLB header: {path}")
    if length % 4 or 28 + length > len(raw):
        raise ValueError(f"Invalid GLB JSON chunk: {path}")
    doc = json.loads(raw[20:20 + length])
    bin_length, bin_kind = struct.unpack_from("<I4s", raw, 20 + length)
    if bin_kind != b"BIN\0" or bin_length % 4 or 28 + length + bin_length != len(raw):
        raise ValueError(f"Invalid GLB binary chunk: {path}")
    binary = raw[28 + length:]
    buffer = doc["buffers"][0]
    if buffer.get("uri") or not 0 <= bin_length - buffer["byteLength"] <= 3:
        raise ValueError(f"Unexpected embedded buffer: {path}")
    return doc, binary


def atomic_write(path, payload):
    """Publish a complete file without truncating the previous version."""
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temporary = stream.name
        try:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
            stream.close()
            os.replace(temporary, path)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
