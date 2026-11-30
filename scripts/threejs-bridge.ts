// Opens the threejs-devtools MCP bridge page in a full Chromium, for agents on
// a machine with no desktop browser. The headless shell Playwright uses by
// default segfaults here (exit 139); the full `chromium` channel works.
//
//   npm run dev -- --port 5631 --strictPort
//   (MCP) set_dev_port 5631, bridge_status   -> prints the proxy URL
//   PROXY_URL=http://localhost:53305 node --experimental-strip-types scripts/threejs-bridge.ts
//   (MCP) bridge_status -> "connected", then scene_tree and friends
//
// PROXY_URL is the proxy bridge_status prints; QUERY (optional) is the URL
// flags to append, e.g. "room=city&quality=low&still=1" (docs/dev-tools.md).
// Use still=1 on the city: a live software-rendered city starves the page and
// MCP calls time out. The page stays open until the process is stopped (Ctrl+C or kill the PID you started).
import { chromium } from "@playwright/test";

const proxy = process.env["PROXY_URL"];
if (!proxy) throw new Error("set PROXY_URL to the proxy bridge_status prints");
const query = process.env["QUERY"] ?? "";

const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (e) => console.error("page error:", e.message));
page.on("console", (m) => {
  if (m.type() === "error" || m.text().includes("devtools-mcp"))
    console.log("page:", m.text().slice(0, 200));
});
// the first Vite load is slow on SwiftShader: return at once, then wait for
// the scene (the canvas counts rendered frames in data-frames)
await page.goto(query ? `${proxy}/?${query}` : proxy, {
  waitUntil: "commit",
});
await page.waitForFunction(
  () => Number(document.querySelector("canvas")?.dataset["frames"]) >= 1,
  undefined,
  { timeout: 600_000, polling: 2000 },
);
console.log(`scene rendering at ${page.url()}; stop this process to close it`);
browser.on("disconnected", () => process.exit(0));
