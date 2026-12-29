// Tests for server/src/bodyLimit.ts: the byte cap holds with and without Content-Length.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readCappedText } from "./bodyLimit.ts";

/** A POST whose body streams `chunks` with no Content-Length (chunked). */
function chunked(chunks: Uint8Array[], onPull?: () => void): Request {
  let i = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      onPull?.();
      const chunk = chunks[i++];
      if (chunk) controller.enqueue(chunk);
      else controller.close();
    },
  });
  // Node's fetch requires `duplex` for stream bodies; the DOM type lacks it
  const init: RequestInit & { duplex: "half" } = {
    method: "POST",
    body,
    duplex: "half",
  };
  return new Request("https://example.test/", init);
}

test("a small body is read whole, multi-byte characters included", async () => {
  const bytes = new TextEncoder().encode('{"n":"é"}');
  const request = chunked([bytes.slice(0, 6), bytes.slice(6)]);
  assert.equal(await readCappedText(request, 64), '{"n":"é"}');
  assert.equal(
    await readCappedText(new Request("https://example.test/"), 64),
    "",
  );
});

test("a chunked body over the limit is refused and the stream stops early", async () => {
  let pulls = 0;
  const chunk = new Uint8Array(100);
  const request = chunked(
    Array.from({ length: 1000 }, () => chunk),
    () => pulls++,
  );
  assert.equal(await readCappedText(request, 250), null);
  // stopped soon after passing the cap, nowhere near all 1000 chunks
  assert.ok(pulls < 20, `${pulls} pulls`);
});

test("a body exactly at the limit passes; a larger Content-Length is refused unread", async () => {
  assert.equal(
    await readCappedText(chunked([new Uint8Array(4).fill(97)]), 4),
    "aaaa",
  );
  const declared = new Request("https://example.test/", {
    method: "POST",
    headers: { "Content-Length": "9999" },
    body: "x",
  });
  assert.equal(await readCappedText(declared, 100), null);
});

test("reads many empty and one-byte chunks without losing bytes at the limit", async () => {
  const empty = new Uint8Array(0);
  const byte = new Uint8Array([97]);
  const chunks = Array.from({ length: 4096 }, () => [
    empty,
    empty,
    byte,
  ]).flat();
  assert.equal(await readCappedText(chunked(chunks), 4096), "a".repeat(4096));
});
