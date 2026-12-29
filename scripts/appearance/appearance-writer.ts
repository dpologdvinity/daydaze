// Fixed-path development writer: validated JSON and optimistic concurrency.
// Used by appearance-lab-plugin.ts to save the character lab's settings into
// src/client/avatar/appearance.json. A save must quote the source text it
// was based on (`previous`); if the file changed, it is refused (409).
import { open, readFile, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import {
  cleanAppearance,
  isRecord,
} from "../../src/client/avatar/appearanceSettings.ts";
/** Repo-relative path of the saved appearance settings. */
export const APPEARANCE_PATH = "src/client/avatar/appearance.json";

/** HTTP-style outcome: status plus the new source text or an error message. */
export type WriteResult = {
  status: number;
  body: { source?: string; error?: string };
};
/** Serialize requests for a server instance so two saves cannot pass one revision. */
export function createAppearanceWriter(root: string) {
  let queue = Promise.resolve();
  return (input: unknown): Promise<WriteResult> => {
    const run = queue.then(async (): Promise<WriteResult> => {
      if (!isRecord(input) || typeof input.previous !== "string")
        return { status: 400, body: { error: "Missing source revision." } };
      const settings = cleanAppearance(input.settings);
      if (
        !settings ||
        Object.keys(settings.parts).some((key) => key.startsWith("imported:"))
      )
        return {
          status: 400,
          body: {
            error:
              "Invalid appearance settings. Imported files need the asset pipeline before saving to game code.",
          },
        };
      const path = join(root, APPEARANCE_PATH);
      const source = JSON.stringify(settings, null, 2) + "\n";
      const previous = await readFile(path, "utf8");
      if (source === previous) return { status: 200, body: { source } };
      if (previous !== input.previous)
        return {
          status: 409,
          body: {
            error:
              "The source changed. Reload the source before saving; export your work first.",
          },
        };
      const temporary = path + ".lab-tmp";
      const file = await open(temporary, "wx").catch((error: unknown) => {
        if (isRecord(error) && error.code === "EEXIST") return null;
        throw error;
      });
      if (!file)
        return {
          status: 409,
          body: { error: "Another appearance save is active. Try again." },
        };
      try {
        try {
          await file.writeFile(source);
        } finally {
          await file.close();
        }
        // Recheck after writing the temporary file, before replacing the source.
        if ((await readFile(path, "utf8")) !== previous)
          return {
            status: 409,
            body: {
              error:
                "The source changed during save. Your file was not overwritten.",
            },
          };
        await rename(temporary, path);
      } finally {
        await unlink(temporary).catch(() => undefined);
      }
      return { status: 200, body: { source } };
    });
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}
