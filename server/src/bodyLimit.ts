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
  // Keep one growing buffer so tiny chunks cannot add per-chunk memory.
  let buffer = new Uint8Array(0);
  let size = 0;
  try {
    for (;;) {
      const result: ReadableStreamReadResult<unknown> = await reader.read();
      if (result.done) break;
      const value = result.value;
      if (!(value instanceof Uint8Array) || size + value.byteLength > limit) {
        // Stop the upload as soon as the cap is passed.
        await reader.cancel();
        return null;
      }
      const nextSize = size + value.byteLength;
      if (nextSize > buffer.byteLength) {
        const grown = new Uint8Array(
          Math.min(limit, Math.max(nextSize, 1024, buffer.byteLength * 2)),
        );
        grown.set(buffer);
        buffer = grown;
      }
      buffer.set(value, size);
      size = nextSize;
    }
  } finally {
    reader.releaseLock();
  }
  return new TextDecoder().decode(buffer.subarray(0, size));
}
