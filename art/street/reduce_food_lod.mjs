// Simplify textured vendor LODs across source UV seams. Use the same package
// versions as the installed glTF Transform CLI (4.5.1).
// npm exec --package=@gltf-transform/cli@4.5.1 -- sh -c 'node art/street/reduce_food_lod.mjs "$(command -v gltf-transform)" input.glb output.glb'
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";

const [cli, input, output] = process.argv.slice(2);
const require = createRequire(realpathSync(cli));
const { NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS } = require("@gltf-transform/extensions");
const { simplify, prune } = require("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = require("meshoptimizer");

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });
const document = await io.read(input);
const triangles = () =>
  document.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives())
    .reduce((sum, primitive) => sum + primitive.getIndices().getCount() / 3, 0);
const sourceTriangles = triangles();
const permissive = {
  ...MeshoptSimplifier,
  simplify(indices, positions, stride, target, error, flags) {
    return MeshoptSimplifier.simplify(
      indices, positions, stride, target, error, [...flags, "Permissive", "Prune"],
    );
  },
};
for (const error of [0.1, 0.3, 0.6]) {
  const count = triangles();
  if (count <= 1600) break;
  await document.transform(
    simplify({simplifier: permissive, ratio: 1300 / count, error}),
    prune(),
  );
}
await io.write(output, document);
console.log(`${sourceTriangles} -> ${triangles()} triangles: ${output}`);
