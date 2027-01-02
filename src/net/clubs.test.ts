// The club API's request/response validation rejects unknown roles, ids and data.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseClubAction,
  parseClubs,
  parseClubReports,
  CLUB_INTERESTS,
} from "./clubs.ts";

const creation = {
  type: "create",
  name: "City Garden",
  interest: "gardening",
  badge: "leaf",
  color: "#2e8b57",
  listed: true,
};
const club = {
  id: "club_a",
  name: "City Garden",
  interest: "gardening",
  badge: "leaf",
  color: "#2e8b57",
  listed: true,
  active: true,
  count: 2,
  membership: "owner",
  members: [{ id: "u_a", name: "Mango", role: "owner" }],
  requests: [{ id: "u_b", name: "Plum" }],
};

test("club creation accepts only bounded names, interests, badges and colors", () => {
  assert.deepEqual(parseClubAction(creation), creation);
  assert.equal(CLUB_INTERESTS.length, 12);
  for (const invalid of [
    null,
    [],
    {},
    { ...creation, name: "  X  " },
    { ...creation, name: "X".repeat(25) },
    { ...creation, name: "<script>" },
    { ...creation, interest: "unknown" },
    { ...creation, badge: "script" },
    { ...creation, color: "red" },
    { ...creation, listed: 1 },
  ])
    assert.equal(parseClubAction(invalid), null);
});

test("membership actions require safe ids and only owners can be selected by server roles", () => {
  for (const type of ["request", "leave", "report"])
    assert.deepEqual(parseClubAction({ type, clubId: "club_a" }), {
      type,
      clubId: "club_a",
    });
  for (const type of ["approve", "decline", "remove", "transfer"]) {
    const action = { type, clubId: "club_a", targetId: "u_b" };
    assert.deepEqual(parseClubAction(action), action);
    assert.equal(parseClubAction({ ...action, targetId: "bad id" }), null);
  }
  assert.deepEqual(
    parseClubAction({ type: "visibility", clubId: "club_a", listed: false }),
    { type: "visibility", clubId: "club_a", listed: false },
  );
  assert.equal(
    parseClubAction({ type: "visibility", clubId: "club_a", listed: "yes" }),
    null,
  );
  assert.equal(parseClubAction({ type: "owner", clubId: "club_a" }), null);
  assert.equal(parseClubAction({ type: "leave", clubId: "bad id" }), null);
});

test("directory responses validate bounded arrays and every member", () => {
  assert.deepEqual(parseClubs({ clubs: [club] }), { clubs: [club] });
  for (const invalid of [
    null,
    { clubs: "bad" },
    { clubs: Array.from({ length: 51 }, () => club) },
    { clubs: [null] },
    { clubs: [{ ...club, membership: "admin" }] },
    { clubs: [{ ...club, id: "bad id" }] },
    { clubs: [{ ...club, active: 1 }] },
    { clubs: [{ ...club, count: -1 }] },
    { clubs: [{ ...club, count: 17 }] },
    {
      clubs: [
        { ...club, members: [{ id: "u_a", name: "Mango", role: "admin" }] },
      ],
    },
    { clubs: [{ ...club, requests: [{ id: "bad id", name: "Plum" }] }] },
    { clubs: [{ ...club, members: [], requests: null }] },
    { clubs: [{ ...club, membership: "none" }] },
  ])
    assert.equal(parseClubs(invalid), null);
  const publicClub = { ...club, membership: "none", members: [], requests: [] };
  assert.deepEqual(parseClubs({ clubs: [publicClub] }), {
    clubs: [publicClub],
  });
});

test("club reports are validated before appearing in the admin queue", () => {
  const report = {
    id: 1,
    clubId: "club_a",
    name: "City Garden",
    ownerId: "u_a",
    reporterId: "u_b",
    at: 100,
  };
  assert.deepEqual(parseClubReports({ reports: [report] }), [report]);
  assert.equal(
    parseClubReports({ reports: [{ ...report, ownerId: "bad id" }] }),
    null,
  );
  assert.equal(parseClubReports({ reports: [{ ...report, at: -1 }] }), null);
  assert.equal(
    parseClubReports({ reports: [{ ...report, at: Number.MAX_SAFE_INTEGER }] }),
    null,
  );
  assert.equal(parseClubReports({ reports: null }), null);
  assert.equal(parseClubReports(null), null);
});

test("hidden and inactive listings cannot appear to public viewers", () => {
  const publicClub = { ...club, membership: "none", members: [], requests: [] };
  assert.equal(parseClubs({ clubs: [{ ...publicClub, listed: false }] }), null);
  assert.equal(parseClubs({ clubs: [{ ...publicClub, active: false }] }), null);
  assert.equal(
    parseClubs({
      clubs: [{ ...publicClub, membership: "member", requests: club.requests }],
    }),
    null,
  );
  assert.equal(parseClubs({ clubs: [{ ...publicClub, count: 1.5 }] }), null);
  assert.equal(parseClubReports({ reports: [null] }), null);
});
