// Size-capped request body reading for the Worker gateway. The Content-Length
// header can be absent (chunked uploads) or wrong, so the cap is enforced on
// the bytes actually read, and reading stops as soon as the cap is passed.

/**
 * Reads a body as UTF-8 text up to `limit` bytes; null when it is larger. A
 * declared Content-Length over the limit is refused without reading anything.
 */
export async function readCappedText(
  request: Request,
  limit: number,
): Promise<string | null> {
  if (Number(request.headers.get("Content-Length") ?? 0) > limit) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const result: ReadableStreamReadResult<unknown> = await reader.read();
    if (result.done) break;
    const value = result.value;
    // a request body only ever yields bytes; anything else is refused
    if (!(value instanceof Uint8Array)) return null;
    size += value.byteLength;
    if (size > limit) {
      // stop the upload instead of buffering the rest
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
