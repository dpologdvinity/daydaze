// Vite-only appearance source endpoint; builds and preview have no writer.
// Registered in vite.config.ts. In dev it serves the character lab at
// `/?lab=character` and exposes `/__character-lab/appearance`: GET returns
// src/client/avatar/appearance.json, POST saves it through appearance-writer.ts.
// POST is limited to same-origin loopback JSON bodies under 1 MB.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Plugin } from "vite";
import {
  APPEARANCE_PATH,
  createAppearanceWriter,
} from "./appearance-writer.ts";

/** Vite plugin (`apply: "serve"`): lab page rewrite plus the appearance source endpoint. */
export function appearanceLabPlugin(): Plugin {
  return {
    name: "daydaze-appearance-lab",
    apply: "serve",
    configureServer(server) {
      const write = createAppearanceWriter(server.config.root);
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (
          url.pathname === "/" &&
          url.searchParams.get("lab") === "character"
        ) {
          req.url = `/src/client/avatar/lab/index.html${url.search}`;
          next();
          return;
        }
        if (req.url !== "/__character-lab/appearance") return next();
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        const respond = (status: number, body: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify(body));
        };
        const handle = async () => {
          if (req.method === "GET") {
            respond(200, {
              source: await readFile(
                join(server.config.root, APPEARANCE_PATH),
                "utf8",
              ),
            });
            return;
          }
          if (req.method !== "POST") {
            respond(405, { error: "Use GET or POST." });
            return;
          }
          // Source edits are only for a browser on the development machine.
          const address = req.socket.remoteAddress;
          const loopback =
            address === "::1" ||
            address === "127.0.0.1" ||
            address === "::ffff:127.0.0.1";
          // Same-origin JSON keeps other browser tabs from sending writes.

          const origin = req.headers.origin;
          if (
            !loopback ||
            !origin ||
            new URL(origin).host !== req.headers.host ||
            !req.headers["content-type"]?.startsWith("application/json")
          ) {
            respond(403, {
              error: "Open Character Lab on localhost to save source.",
            });
            return;
          }
          let body = "";
          for await (const chunk of req) {
            if (!(chunk instanceof Buffer)) {
              respond(400, { error: "Invalid request body." });
              return;
            }
            body += chunk.toString("utf8");
            if (Buffer.byteLength(body) > 1024 * 1024) {
              respond(413, { error: "Appearance settings exceed 1 MB." });
              return;
            }
          }
          let input: unknown;
          try {
            input = JSON.parse(body);
          } catch {
            respond(400, { error: "Invalid JSON." });
            return;
          }
          const result = await write(input);
          respond(result.status, result.body);
        };
        void handle().catch(() =>
          respond(500, {
            error:
              "Source save failed. Check file permissions and try again; your preview is still available.",
          }),
        );
      });
    },
  };
}
