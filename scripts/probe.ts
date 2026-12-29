// Scene cost probe (dev only): opens a URL query in full Chromium, waits for
// the scene to settle, measures fps via requestAnimationFrame, reads
// __dd.gl.info, and ranks the heaviest InstancedMesh entries and scene groups
// in __dd.scene. Starts no dev server itself; see docs/guides/dev-tools.md.
//
// Usage:
//   npm run probe -- "<query>" [--port 5195] [--compare <port>] [--seconds 20]
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "@playwright/test";

/** Parsed CLI flags. `comparePort` is a second server to diff against. */
export interface ProbeOptions {
  query: string;
  port: number;
  comparePort: number | null;
  seconds: number;
}

/** One InstancedMesh: `count` instances of `triangles` each (`total` = product). */
export interface InstancedEntry {
  name: string;
  count: number;
  triangles: number;
  total: number;
}

/** A top-level scene child with its triangle, mesh, skinned-mesh and textured-mesh counts. */
export interface GroupEntry {
  name: string;
  triangles: number;
  meshes: number;
  skinned: number;
  textured: number;
}

/** Everything measured from one server: fps, renderer info and the top-20 rankings. */
export interface ProbeResult {
  port: number;
  query: string;
  fps: number;
  calls: number;
  triangles: number;
  programs: number;
  geometries: number;
  textures: number;
  instanced: InstancedEntry[];
  groups: GroupEntry[];
}

/** Defaults for --port and --seconds; the load timeout covers a cold, slow software-GL city. */
const DEFAULT_PORT = 5195;
const DEFAULT_SECONDS = 20;
const LOAD_TIMEOUT_MS = 300_000;

/** Strips a leading `/?` or `?` so a pasted URL tail works as a query. */
export function normalizeQuery(raw: string): string {
  return raw.replace(/^\/?\?/, "").trim();
}

/** Parses a flag value as a positive integer or throws naming the flag. */
function parsePositiveInt(raw: string, flag: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`${flag} must be a positive integer, got "${raw}"`);
  }
  return n;
}

/** Like parsePositiveInt but capped at the TCP port limit. */
function parsePort(raw: string, flag: string): number {
  const port = parsePositiveInt(raw, flag);
  if (port > 65535) {
    throw new Error(`${flag} must be <= 65535, got "${raw}"`);
  }
  return port;
}

/** Parses argv (after the script name); throws the usage text on `--help`, bad flags or a missing query. */
export function parseProbeArgs(argv: readonly string[]): ProbeOptions {
  let query: string | null = null;
  let port = DEFAULT_PORT;
  let comparePort: number | null = null;
  let seconds = DEFAULT_SECONDS;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "--help" || arg === "-h") {
      throw new Error(usage());
    }
    if (arg === "--port") {
      const next = argv[++i];
      if (!next) throw new Error("--port requires a value");
      port = parsePort(next, "--port");
      continue;
    }
    if (arg === "--compare") {
      const next = argv[++i];
      if (!next) throw new Error("--compare requires a port");
      comparePort = parsePort(next, "--compare");
      continue;
    }
    if (arg === "--seconds") {
      const next = argv[++i];
      if (!next) throw new Error("--seconds requires a value");
      seconds = parsePositiveInt(next, "--seconds");
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown flag "${arg}"\n${usage()}`);
    }
    if (query !== null) {
      throw new Error(`Unexpected extra argument "${arg}"\n${usage()}`);
    }
    query = normalizeQuery(arg);
  }

  if (query === null) {
    throw new Error(`Missing <query> argument\n${usage()}`);
  }

  return { query, port, comparePort, seconds };
}

/** One-line usage string, also what `--help` throws. */
export function usage(): string {
  return 'Usage: npm run probe -- "<query>" [--port 5195] [--compare <port>] [--seconds 20]';
}

/** True for `room=city`, where the probe must also wait for the street to stream in. */
export function isCityQuery(query: string): boolean {
  const room = new URLSearchParams(query).get("room");
  return room === "city";
}

/** Pads on the right to `width` (table labels). */
function padRight(text: string, width: number): string {
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

/** Pads on the left to `width` (right-aligned numbers). */
function padLeft(text: string, width: number): string {
  return text.length >= width ? text : " ".repeat(width - text.length) + text;
}

/** The two ranked lists shared by the single and compare reports. */
function formatInstancedAndGroups(r: ProbeResult): string[] {
  const lines: string[] = [];
  lines.push(`Top ${r.instanced.length} InstancedMesh (port ${r.port}):`);
  if (r.instanced.length === 0) {
    lines.push("  (none)");
  } else {
    for (const item of r.instanced) {
      lines.push(
        `  ${item.name}: ${item.count} x ${item.triangles} = ${item.total}`,
      );
    }
  }

  lines.push(`Top scene groups by triangles (port ${r.port}):`);
  if (r.groups.length === 0) {
    lines.push("  (none)");
  } else {
    for (const g of r.groups) {
      lines.push(
        `  ${g.name}: ${g.triangles} tris (${g.meshes} meshes, ${g.skinned} skinned, ${g.textured} textured)`,
      );
    }
  }
  return lines;
}

/** Text report for one server. */
export function formatReport(r: ProbeResult): string {
  const url = r.query
    ? `http://localhost:${r.port}/?${r.query}`
    : `http://localhost:${r.port}/`;
  const lines = [
    `Scene probe: ${url}`,
    `  fps:        ${r.fps.toFixed(2)}`,
    `  calls:      ${r.calls}`,
    `  triangles:  ${r.triangles}`,
    `  programs:   ${r.programs}`,
    `  geometries: ${r.geometries}`,
    `  textures:   ${r.textures}`,
    "",
    ...formatInstancedAndGroups(r),
  ];
  return lines.join("\n");
}

/** `a - b` with an explicit `+` for positive values. */
function formatSignedDelta(a: number, b: number, decimals = 0): string {
  const diff = a - b;
  const sign = diff > 0 ? "+" : "";
  return `${sign}${diff.toFixed(decimals)}`;
}

/** Side-by-side metric table (primary vs baseline), then both servers' rankings. */
export function formatComparison(
  primary: ProbeResult,
  baseline: ProbeResult,
): string {
  const rows: Array<[string, string, string, string]> = [
    ["Metric", `:${primary.port}`, `:${baseline.port}`, "Delta"],
    [
      "fps",
      primary.fps.toFixed(2),
      baseline.fps.toFixed(2),
      formatSignedDelta(primary.fps, baseline.fps, 2),
    ],
    [
      "calls",
      String(primary.calls),
      String(baseline.calls),
      formatSignedDelta(primary.calls, baseline.calls),
    ],
    [
      "triangles",
      String(primary.triangles),
      String(baseline.triangles),
      formatSignedDelta(primary.triangles, baseline.triangles),
    ],
    [
      "programs",
      String(primary.programs),
      String(baseline.programs),
      formatSignedDelta(primary.programs, baseline.programs),
    ],
    [
      "geometries",
      String(primary.geometries),
      String(baseline.geometries),
      formatSignedDelta(primary.geometries, baseline.geometries),
    ],
    [
      "textures",
      String(primary.textures),
      String(baseline.textures),
      formatSignedDelta(primary.textures, baseline.textures),
    ],
  ];

  const col0 = Math.max(...rows.map((r) => r[0].length));
  const col1 = Math.max(...rows.map((r) => r[1].length));
  const col2 = Math.max(...rows.map((r) => r[2].length));
  const col3 = Math.max(...rows.map((r) => r[3].length));

  const table = rows.map(
    ([m, v1, v2, d]) =>
      `  ${padRight(m, col0)}  ${padLeft(v1, col1)}  ${padLeft(v2, col2)}  ${padLeft(d, col3)}`,
  );

  const lines = [
    `Scene probe compare: /?${primary.query}`,
    ...table,
    "",
    ...formatInstancedAndGroups(primary),
    "",
    ...formatInstancedAndGroups(baseline),
  ];
  return lines.join("\n");
}

/** Opens the query on one server (onboarding pre-skipped via localStorage), waits for
 * frames (and the street in the city), measures fps, and walks the scene graph
 * for the heaviest visible InstancedMesh entries and top-level groups. */
async function probeServer(
  browser: Browser,
  port: number,
  query: string,
  seconds: number,
): Promise<ProbeResult> {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await ctx.newPage();
  page.on("pageerror", (err) => {
    console.error(`[port ${port}] page error: ${err.message}`);
  });

  try {
    await page.addInitScript(() => {
      localStorage.setItem(
        "daydaze-save-v1",
        JSON.stringify({ onboarded: true }),
      );
    });

    const url = query
      ? `http://localhost:${port}/?${query}`
      : `http://localhost:${port}/`;
    await page.goto(url, { waitUntil: "commit" });

    const waitCity = isCityQuery(query);
    await page.waitForFunction(
      (requireStreet) => {
        const canvas = document.querySelector("canvas");
        if (!canvas) return false;
        if (Number(canvas.dataset.frames) < 10) return false;
        if (requireStreet && canvas.dataset.street !== "ready") return false;
        const dd: unknown = Reflect.get(window, "__dd");
        return (
          typeof dd === "object" && dd !== null && "gl" in dd && "scene" in dd
        );
      },
      waitCity,
      { timeout: LOAD_TIMEOUT_MS, polling: 500 },
    );

    const data = await page.evaluate(async (measureSeconds: number) => {
      const dd: unknown = Reflect.get(window, "__dd");
      if (typeof dd !== "object" || dd === null) {
        throw new Error(
          "window.__dd not found — run probe against a dev server (npm run dev)",
        );
      }

      const fps = await new Promise<number>((resolve) => {
        let frames = 0;
        const start = performance.now();
        const tick = (now: number) => {
          frames++;
          if (now - start >= measureSeconds * 1000) {
            resolve((frames * 1000) / (now - start));
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      // Structural views of three.js objects; the page code cannot import its types.
      interface RawGL {
        info?: {
          render?: { calls?: number; triangles?: number };
          programs?: unknown[] | null;
          memory?: { geometries?: number; textures?: number };
        };
      }
      interface RawObj {
        name?: string;
        type?: string;
        visible?: boolean;
        parent?: RawObj | null;
        children?: RawObj[];
        isMesh?: boolean;
        isInstancedMesh?: boolean;
        isSkinnedMesh?: boolean;
        count?: number;
        geometry?: {
          index?: { count?: number } | null;
          attributes?: { position?: { count?: number } };
        };
        material?: Record<string, unknown> | Array<Record<string, unknown>>;
        traverse?: (fn: (o: RawObj) => void) => void;
      }

      const isRawGL = (v: unknown): v is RawGL =>
        typeof v === "object" && v !== null && "info" in v;
      const isRawObj = (v: unknown): v is RawObj =>
        typeof v === "object" && v !== null && "traverse" in v;

      const glVal: unknown = Reflect.get(dd, "gl");
      const sceneVal: unknown = Reflect.get(dd, "scene");
      const gl = isRawGL(glVal) ? glVal : undefined;
      const scene = isRawObj(sceneVal) ? sceneVal : undefined;
      if (!gl?.info || !scene?.traverse) {
        throw new Error("__dd.gl.info or __dd.scene is missing");
      }

      const isVisibleChain = (obj: RawObj): boolean => {
        let cur: RawObj | null | undefined = obj;
        while (cur) {
          if (cur.visible === false) return false;
          cur = cur.parent;
        }
        return true;
      };

      const objectLabel = (obj: RawObj): string => {
        if (obj.name) return obj.name;
        const parts: string[] = [];
        let cur: RawObj | null | undefined = obj;
        while (cur && cur !== scene) {
          parts.unshift(cur.name || cur.type || "Object3D");
          cur = cur.parent;
        }
        return parts.join(" > ") || "(unnamed)";
      };

      // Triangles of one instance: indexed geometry counts indices, else vertices.
      const baseTriangles = (obj: RawObj): number => {
        const geom = obj.geometry;
        if (!geom) return 0;
        if (geom.index && typeof geom.index.count === "number") {
          return Math.floor(geom.index.count / 3);
        }
        const pos = geom.attributes?.position;
        if (pos && typeof pos.count === "number") {
          return Math.floor(pos.count / 3);
        }
        return 0;
      };

      const hasTexture = (obj: RawObj): boolean => {
        const mats = Array.isArray(obj.material)
          ? obj.material
          : obj.material
            ? [obj.material]
            : [];
        for (const m of mats) {
          if (!m || typeof m !== "object") continue;
          for (const val of Object.values(m)) {
            if (
              typeof val === "object" &&
              val !== null &&
              Reflect.get(val, "isTexture") === true
            ) {
              return true;
            }
          }
        }
        return false;
      };

      // The scene child that contains `obj`, used to bucket meshes into groups.
      const topGroupOf = (obj: RawObj): RawObj => {
        let cur = obj;
        while (cur.parent && cur.parent !== scene) {
          cur = cur.parent;
        }
        return cur;
      };

      const instanced: InstancedEntry[] = [];
      const groupMap = new Map<RawObj, GroupEntry>();

      scene.traverse((obj) => {
        if (!obj.isMesh || !isVisibleChain(obj)) return;
        const baseTris = baseTriangles(obj);
        const isInst = Boolean(obj.isInstancedMesh);
        const count = isInst ? (obj.count ?? 0) : 1;
        const totalTris = baseTris * count;

        if (isInst && count > 0) {
          instanced.push({
            name: objectLabel(obj),
            count,
            triangles: baseTris,
            total: totalTris,
          });
        }

        const root = topGroupOf(obj);
        let group = groupMap.get(root);
        if (!group) {
          group = {
            name: root.name || root.type || "(unnamed)",
            triangles: 0,
            meshes: 0,
            skinned: 0,
            textured: 0,
          };
          groupMap.set(root, group);
        }
        group.triangles += totalTris;
        group.meshes += 1;
        if (obj.isSkinnedMesh) group.skinned += 1;
        if (hasTexture(obj)) group.textured += 1;
      });

      instanced.sort((a, b) => b.total - a.total);
      const groups = [...groupMap.values()].sort(
        (a, b) => b.triangles - a.triangles,
      );

      return {
        fps,
        calls: gl.info.render?.calls ?? 0,
        triangles: gl.info.render?.triangles ?? 0,
        programs: gl.info.programs?.length ?? 0,
        geometries: gl.info.memory?.geometries ?? 0,
        textures: gl.info.memory?.textures ?? 0,
        instanced: instanced.slice(0, 20),
        groups: groups.slice(0, 20),
      };
    }, seconds);

    return { port, query, ...data };
  } finally {
    await ctx.close();
  }
}

/** CLI entry: probe the primary (and compare) server and print the report. */
async function main(): Promise<void> {
  let opts: ProbeOptions;
  try {
    opts = parseProbeArgs(process.argv.slice(2));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(msg);
    // `--help` throws the usage text: exit 0 for it, 1 for a real argument error.
    process.exit(msg.startsWith("Usage:") ? 0 : 1);
  }

  const browser = await chromium.launch({
    channel: "chromium",
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });

  try {
    const primary = await probeServer(
      browser,
      opts.port,
      opts.query,
      opts.seconds,
    );
    if (opts.comparePort !== null) {
      const baseline = await probeServer(
        browser,
        opts.comparePort,
        opts.query,
        opts.seconds,
      );
      console.log(formatComparison(primary, baseline));
    } else {
      console.log(formatReport(primary));
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
