// Shared GLB geometry stripping for offline doll measurements in Node.
/** A GLB without its images, textures and materials: the geometry is all
 * this needs, and Node has no image decoder for the WebP maps. */
export function geometryOnly(
  glb: Uint8Array,
  companion?: (uri: string) => Buffer,
): ArrayBuffer {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json: unknown = JSON.parse(
    new TextDecoder().decode(glb.subarray(20, 20 + jsonLength)),
  );
  if (typeof json !== "object" || json === null) throw new Error("bad GLB");
  const doc = new Map(Object.entries(json));
  // Large source hair may keep a compressed buffer in a neighboring binary
  // to stay below the deployment limit. Embed it in this temporary,
  // geometry-only parse so the Node loader needs no HTTP server.
  const buffers: unknown = doc.get("buffers");
  if (companion && Array.isArray(buffers))
    doc.set(
      "buffers",
      buffers.map((buffer: unknown) => {
        if (
          typeof buffer !== "object" ||
          buffer === null ||
          !("uri" in buffer) ||
          typeof buffer.uri !== "string" ||
          !/^[a-z0-9-]+-geometry\.bin$/.test(buffer.uri)
        )
          return buffer;
        const payload = companion(buffer.uri);
        return {
          ...buffer,
          uri: `data:application/octet-stream;base64,${payload.toString("base64")}`,
        };
      }),
    );
  for (const key of ["images", "textures", "samplers"]) doc.delete(key);
  const materials: unknown = doc.get("materials");
  if (Array.isArray(materials))
    doc.set(
      "materials",
      materials.map(() => ({})),
    );
  for (const key of ["extensionsUsed", "extensionsRequired"]) {
    const list: unknown = doc.get(key);
    if (Array.isArray(list))
      doc.set(
        key,
        list.filter((e) => !String(e).startsWith("EXT_texture")),
      );
  }
  const text = new TextEncoder().encode(
    JSON.stringify(Object.fromEntries(doc)),
  );
  const padded = Math.ceil(text.length / 4) * 4;
  const rest = glb.subarray(20 + jsonLength);
  const out = new Uint8Array(20 + padded + rest.length);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, 0x46546c67, true);
  ov.setUint32(4, 2, true);
  ov.setUint32(8, out.length, true);
  ov.setUint32(12, padded, true);
  ov.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + padded);
  out.set(text, 20);
  out.set(rest, 20 + padded);
  return out.buffer;
}
