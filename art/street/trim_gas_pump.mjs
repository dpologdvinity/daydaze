// Trims the downloaded "Lowpoly Gas Pump" (AspectStudios, CC-BY 4.0) to its
// cabinet: the model is a pump under a red roof on two posts, which looks like
// a toy under a real station's canopy, so every triangle reaching above the
// cabinet's top is dropped and GasStations.tsx adds its own colored hat. Run in a temp
// dir with the glTF-Transform core installed (`npm i @gltf-transform/core`),
// then optimize like the other street props:
//   node trim_gas_pump.mjs <core module path> in.glb out.glb [cutY]
//   npx -y @gltf-transform/cli@4.5.1 optimize out.glb gas-pump.glb \
//     --compress meshopt --texture-compress webp --flatten false
// `cutY` is in the mesh's own units (centimeters): the cabinet's top face sits
// at about y = 68, the posts and roof above it.
import { pathToFileURL } from "node:url";

const [corePath, input, output, cut = "69"] = process.argv.slice(2);
if (!corePath || !input || !output)
  throw new Error("usage: trim_gas_pump.mjs <core> in.glb out.glb [cutY]");
const { NodeIO } = await import(pathToFileURL(corePath).href);
const doc = await new NodeIO().read(input);
const cutY = Number(cut);
for (const mesh of doc.getRoot().listMeshes())
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION")?.getArray();
    const indices = prim.getIndices();
    if (!pos || !indices) throw new Error("expected an indexed mesh");
    const src = indices.getArray();
    const kept = [];
    for (let t = 0; t < src.length; t += 3) {
      // a long post triangle has its centroid low but its tip high: judge by the highest vertex
      const y = Math.max(
        pos[(src[t] ?? 0) * 3 + 1] ?? 0,
        pos[(src[t + 1] ?? 0) * 3 + 1] ?? 0,
        pos[(src[t + 2] ?? 0) * 3 + 1] ?? 0,
      );
      if (y <= cutY) kept.push(src[t] ?? 0, src[t + 1] ?? 0, src[t + 2] ?? 0);
    }
    indices.setArray(new Uint32Array(kept));
    console.log(`kept ${kept.length / 3} of ${src.length / 3} triangles`);
  }
await new NodeIO().write(output, doc);
