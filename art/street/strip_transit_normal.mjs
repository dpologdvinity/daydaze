// The fare kiosk's 256px normal map is nearly flat. Drop its reference from
// the far twin before optimization prunes the unused texture.
import { readFileSync, writeFileSync } from "node:fs";
import { readGlb, writeGlb } from "../../scripts/pruneMorphs.ts";

const [source, output] = process.argv.slice(2);
const { json, bin } = readGlb(readFileSync(source));
for (const material of json.materials) delete material.normalTexture;
writeFileSync(output, writeGlb(json, bin));
