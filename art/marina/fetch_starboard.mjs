// Restores and verifies the four Starboard Marina Meshy GLBs in
// public/models/meshy/starboard-marina/ from the pinned archive commit
// (or a local ARCHIVE_DIR checkout of dpologdvinity/daydaze-archive).
//   node art/marina/fetch_starboard.mjs [--verify]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ARCHIVE_COMMIT = "1da0adec8adb5aa5bacb4fdd17b047a0c62d237b";
const ARCHIVE_SUBPATH = "assets/meshy/2026-12-15/variants/creative";
const RAW_BASE = `https://raw.githubusercontent.com/dpologdvinity/daydaze-archive/${ARCHIVE_COMMIT}/${ARCHIVE_SUBPATH}`;

const ROOT = join(import.meta.dirname, "..", "..");
const OUT = join(ROOT, "public", "models", "meshy", "starboard-marina");

const MODELS = [
  {
    name: "starboard-boardwalk-gateway.glb",
    archivePath: "shore/starboard-boardwalk-gateway.glb",
    sha256: "55449f527722295fdc42587f91ebd9412fab46d27f851dddd8fc8d2ff83caa47",
  },
  {
    name: "starboard-sail-monument.glb",
    archivePath: "shore/starboard-sail-monument.glb",
    sha256: "123cac88d4bb5211f68cb6edda8aae9607615500715d4936f7c57bad7b8d60a0",
  },
  {
    name: "starboard-tide-gauge.glb",
    archivePath: "shore/starboard-tide-gauge.glb",
    sha256: "5e5640853be9fbaa78873927901363ef40904102e6f45b698de4768171cae6ab",
  },
  {
    name: "daydaze-inshore-catch.glb",
    archivePath: "trophies/daydaze-inshore-catch.glb",
    sha256: "b8d6407ac9b524b91adafac9e55b4e35d0d0de9eec0305ee8b9fca239ca593ae",
  },
];

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

const verifyOnly = process.argv.includes("--verify");
const archiveDir = process.env.ARCHIVE_DIR;
mkdirSync(OUT, { recursive: true });

for (const m of MODELS) {
  const dest = join(OUT, m.name);
  if (existsSync(dest) && sha256(readFileSync(dest)) === m.sha256) {
    console.log(`ok ${m.name}`);
    continue;
  }
  if (verifyOnly) {
    throw new Error(`missing or checksum mismatch: ${dest}`);
  }
  let buf;
  if (archiveDir) {
    const src = join(archiveDir, ARCHIVE_SUBPATH, m.archivePath);
    buf = readFileSync(src);
  } else {
    const url = `${RAW_BASE}/${m.archivePath}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`failed to fetch ${url}: ${res.status} ${res.statusText}`);
    }
    buf = Buffer.from(await res.arrayBuffer());
  }
  const actual = sha256(buf);
  if (actual !== m.sha256) {
    throw new Error(
      `checksum mismatch for ${m.name}: expected ${m.sha256}, got ${actual}`,
    );
  }
  writeFileSync(dest, buf);
  console.log(`restored ${m.name}`);
}
