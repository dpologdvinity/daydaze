// Exercise club directory controls and asynchronous account API failures in DOM.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { createElement } from "react";
import { installDom } from "../test-dom.ts";
import type {
  ClubAction,
  ClubListing,
  Clubs,
  ClubReport,
} from "../../net/clubs.ts";
import type { ApiResult } from "../../net/client/api.ts";

const owner: ClubListing = {
  id: "a",
  name: "City Garden",
  interest: "gardening",
  badge: "leaf",
  color: "#abcdef",
  listed: true,
  active: true,
  count: 2,
  membership: "owner",
  members: [
    { id: "owner", name: "Mango", role: "owner" },
    { id: "peer", name: "Plum", role: "member" },
  ],
  requests: [{ id: "applicant", name: "Apple" }],
};
const listing = (patch: Partial<ClubListing>): ClubListing => ({
  ...owner,
  members: [],
  requests: [],
  ...patch,
});
const ok = <T>(value: T): ApiResult<T> => ({ ok: true, value });
const failure = (error: string): ApiResult<never> => ({
  ok: false,
  error,
  status: 409,
});

describe("ClubDirectory", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let ClubDirectory: typeof import("./ClubsPanel.tsx").ClubDirectory;
  let ClubReportQueue: typeof import("./ClubsPanel.tsx").ClubReportQueue;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    ({ ClubDirectory, ClubReportQueue } = await import("./ClubsPanel.tsx"));
  });
  afterEach(() => rtl.cleanup());
  after(() => restore());

  test("all roles expose only their corresponding actions and save the chosen design", async () => {
    const data = {
      clubs: [
        owner,
        listing({
          id: "b",
          name: "Private",
          listed: false,
          count: 1,
          membership: "owner",
        }),
        listing({
          id: "c",
          name: "Dormant",
          active: false,
          count: 1,
          membership: "owner",
        }),
        listing({ id: "d", name: "Public", membership: "none" }),
        listing({ id: "e", name: "Pending", membership: "pending" }),
        listing({ id: "f", name: "Joined", membership: "member" }),
        listing({ id: "g", name: "Full club", count: 16, membership: "none" }),
      ],
    };
    const actions: ClubAction[] = [];
    const view = rtl.render(
      createElement(ClubDirectory, {
        api: {
          clubs: async () => ok(data),
          clubAction: async (action) => {
            actions.push(action);
            return ok(data);
          },
        },
      }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Open club directory" }),
    );
    await view.findByRole("region", { name: "City Garden" });
    const click = async (club: string, name: string) => {
      const button = rtl
        .within(view.getByRole("region", { name: club }))
        .getByRole("button", { name });
      rtl.fireEvent.click(button);
      await rtl.waitFor(() =>
        assert.equal(button.hasAttribute("disabled"), false),
      );
    };
    await click("City Garden", "Approve Apple");
    await click("City Garden", "Decline Apple");
    await click("City Garden", "Transfer ownership to Plum");
    await click("City Garden", "Remove Plum");
    await click("City Garden", "Make private");
    await click("City Garden", "Renew listing");
    await click("Private", "List publicly");
    await click("Dormant", "List publicly");
    await click("Private", "Disband club");
    await click("Private", "Cancel");
    await click("Private", "Disband club");
    await click("Private", "Confirm disband");
    await click("Public", "Request to join");
    await click("Pending", "Withdraw request");
    await click("Joined", "Leave club");
    await click("Joined", "Report club");
    await view.findByText("Club report sent.");
    assert.equal(
      rtl
        .within(view.getByRole("region", { name: "Full club" }))
        .queryByRole("button", { name: "Request to join" }),
      null,
    );
    assert.deepEqual(
      actions.map((a) => a.type),
      [
        "approve",
        "decline",
        "transfer",
        "remove",
        "visibility",
        "visibility",
        "visibility",
        "visibility",
        "leave",
        "request",
        "leave",
        "leave",
        "report",
      ],
    );
    const createButton = view.getByRole("button", {
      name: "Create club",
    });
    assert.ok(createButton.hasAttribute("disabled"));
    rtl.fireEvent.change(view.getByLabelText("Club name"), {
      target: { value: "Weekend Music" },
    });
    rtl.fireEvent.change(view.getByLabelText("Interest"), {
      target: { value: "music" },
    });
    rtl.fireEvent.change(view.getByLabelText("Badge"), {
      target: { value: "moon" },
    });
    rtl.fireEvent.change(view.getByLabelText("Club color"), {
      target: { value: "#252525" },
    });
    rtl.fireEvent.click(view.getByLabelText("List publicly"));
    rtl.fireEvent.click(createButton);
    await rtl.waitFor(() => assert.ok(createButton.hasAttribute("disabled")));
    assert.deepEqual(actions.at(-1), {
      type: "create",
      name: "Weekend Music",
      interest: "music",
      badge: "moon",
      color: "#252525",
      listed: true,
    });
  });

  test("late replies cannot reopen the directory and failed changes refresh membership", async () => {
    let resolveFirst: ((reply: ApiResult<Clubs>) => void) | undefined;
    let calls = 0;
    let actionCalls = 0;
    const view = rtl.render(
      createElement(ClubDirectory, {
        api: {
          clubs: (): Promise<ApiResult<Clubs>> => {
            calls++;
            if (calls === 1)
              return new Promise<ApiResult<Clubs>>((resolve) => {
                resolveFirst = resolve;
              });
            if (calls === 2)
              return Promise.resolve(failure("account-required"));
            return Promise.resolve(ok({ clubs: [] }));
          },
          clubAction: async () =>
            failure(++actionCalls === 1 ? "club-refused" : "offline"),
        },
      }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Open club directory" }),
    );
    assert.ok(view.getByText("Loading clubs…"));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Close club directory" }),
    );
    await rtl.act(async () => resolveFirst?.(ok({ clubs: [owner] })));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Open club directory" }),
    );
    await view.findByText("Sign in to manage clubs.");
    rtl.fireEvent.click(view.getByRole("button", { name: "Refresh clubs" }));
    await view.findByText("No clubs listed yet.");
    assert.equal(view.queryByText("City Garden"), null);
    rtl.fireEvent.change(view.getByLabelText("Club name"), {
      target: { value: "New club" },
    });
    rtl.fireEvent.click(view.getByRole("button", { name: "Create club" }));
    await view.findByText(
      "That change is unavailable. Check the current listing.",
    );
    await rtl.waitFor(() =>
      assert.equal(
        view
          .getByRole("button", { name: "Create club" })
          .hasAttribute("disabled"),
        false,
      ),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Create club" }));
    await view.findByText("Could not reach clubs. Try again.");
  });

  test("moderation queue shows empty, report and error states", async () => {
    let calls = 0;
    const report: ClubReport = {
      id: 1,
      clubId: "a",
      name: "City Garden",
      ownerId: "owner",
      reporterId: "peer",
      at: 10,
    };
    const view = rtl.render(
      createElement(ClubReportQueue, {
        load: async () => {
          calls++;
          return calls === 1
            ? ok([])
            : calls === 2
              ? ok([report])
              : failure("offline");
        },
      }),
    );
    const button = view.getByRole("button", { name: "Load club reports" });
    rtl.fireEvent.click(button);
    await view.findByText("No club reports.");
    rtl.fireEvent.click(button);
    await view.findByText(/City Garden · Owner owner/);
    rtl.fireEvent.click(button);
    await view.findByText("Could not load club reports.");
  });
});
