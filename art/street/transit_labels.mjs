// Replace the downloaded card machine's real transit branding with Daydaze's
// own ticket information, preserving the brushed metal and control details.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const dir = process.argv[2];
if (!dir) throw new Error("Pass the extracted Metro Card Machine texture folder.");
// The source atlas uses an upside-down screen island.
const screen = `
  <g transform="translate(111 890) scale(1 -1)">
    <rect width="103" height="89" rx="4" fill="#132632"/>
    <rect x="4" y="4" width="95" height="16" fill="#264b5f"/>
    <text x="51" y="15" text-anchor="middle" font-size="9" fill="#fff">DAYDAZE</text>
    <text x="51" y="33" text-anchor="middle" font-size="12" font-weight="bold" fill="#c7f5f6">LINE 1</text>
    <text x="51" y="47" text-anchor="middle" font-size="8" fill="#fff">CITY TRANSIT</text>
    <rect x="12" y="58" width="79" height="17" rx="3" fill="#e1b35c"/>
    <text x="51" y="69" text-anchor="middle" font-size="8" font-weight="bold" fill="#102632">CITY PASS</text>
  </g>
  <g transform="translate(100 624) scale(1 -1)">
    <rect width="252" height="21" rx="10" fill="#181d20"/>
    <text x="126" y="14" text-anchor="middle" font-size="11" fill="#b8d97e">DAYDAZE TRANSIT · LINE 1</text>
  </g>`;
const slots = `
  <g transform="translate(919 87) scale(1 -1)">
    <rect width="35" height="22" fill="#292522"/>
    <text x="17.5" y="9" text-anchor="middle" font-size="7" fill="#fff">CITY</text>
    <text x="17.5" y="17" text-anchor="middle" font-size="7" fill="#fff">PASS</text>
  </g>`;
const overlay = (contents) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" font-family="sans-serif">${contents}</svg>`,
);
for (const [name, contents] of [
  ["card_machine_baseColor.png", screen + slots],
  ["card_machine_emissive.png", screen],
]) {
  const file = join(dir, name);
  const png = await sharp(file).composite([{ input: overlay(contents) }]).png().toBuffer();
  writeFileSync(file, png);
}
