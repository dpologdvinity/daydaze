// Unit tests for resolveDriveRequest (driveRequest.ts): an armed pink-slip
// stake overrides pending requests except "leave" (#1995).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveDriveRequest } from "./driveRequest.ts";

describe("resolveDriveRequest", () => {
  it("keeps no request as null, armed or not", () => {
    assert.equal(resolveDriveRequest(null, true, false), null);
    assert.equal(resolveDriveRequest(null, false, false), null);
  });
  it("lets leave win over an armed stake", () => {
    assert.equal(resolveDriveRequest("leave", true, false), "leave");
  });
  it("rewrites other requests to the pink-slip race while armed", () => {
    assert.equal(
      resolveDriveRequest("race-oval", true, false),
      "race-pink-slip",
    );
  });
  it("passes requests through once the race started or with no stake", () => {
    assert.equal(resolveDriveRequest("race-oval", true, true), "race-oval");
    assert.equal(resolveDriveRequest("race-oval", false, false), "race-oval");
  });
});
