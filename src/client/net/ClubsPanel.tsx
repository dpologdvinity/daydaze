// Interest clubs in the ordinary Friends panel. All membership actions wait
// for the account API's validated response; room changes need no club state.
import { useRef, useState } from "react";
import { isOneOf } from "../../game/core/typed.ts";
import {
  CLUB_BADGES,
  CLUB_INTERESTS,
  CLUB_MAX_MEMBERS,
  parseClubAction,
  type ClubAction,
  type ClubListing,
  type Clubs,
  type ClubReport,
} from "../../net/clubs.ts";
import type { ApiResult } from "../../net/client/api.ts";
import { account } from "./account.ts";
import { onlineSession } from "./session.ts";

const INTEREST_NAMES = {
  motors: "Cars and motorcycles",
  dance: "Dance",
  fashion: "Fashion",
  music: "Music",
  photography: "Photography",
  gardening: "Gardening",
  sports: "Sports and racing",
  detective: "Detective",
  cooking: "Cooking",
  gaming: "Gaming",
  collecting: "Collecting",
  roleplay: "Roleplay",
};
const BADGE_NAMES = {
  star: "Star",
  moon: "Moon",
  leaf: "Leaf",
  heart: "Heart",
  diamond: "Diamond",
};

type ClubApi = {
  clubs(): Promise<ApiResult<Clubs>>;
  clubAction(action: ClubAction): Promise<ApiResult<Clubs>>;
};

function clubNote(error: string): string {
  if (error === "club-refused")
    return "That change is unavailable. Check the current listing.";
  if (error === "account-required") return "Sign in to manage clubs.";
  return "Could not reach clubs. Try again.";
}

/** UI receives the account-bound API; switching accounts remounts the
 * component, discarding any old directory or late response.
 */
export function ClubDirectory({ api }: { api: ClubApi }) {
  const [open, setOpen] = useState(false);
  const [clubs, setClubs] = useState<Clubs | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const revision = useRef(0);
  const [name, setName] = useState("");
  const [interest, setInterest] =
    useState<(typeof CLUB_INTERESTS)[number]>("motors");
  const [badge, setBadge] = useState<(typeof CLUB_BADGES)[number]>("star");
  const [color, setColor] = useState("#b56ecf");
  const [listed, setListed] = useState(false);

  const run = (action?: ClubAction) => {
    const current = ++revision.current;
    setBusy(true);
    setNote("");
    const result = action ? api.clubAction(action) : api.clubs();
    void result.then(async (reply) => {
      if (current !== revision.current) return;
      if (reply.ok) {
        setClubs(reply.value);
        if (action?.type === "create") setName("");
        if (action?.type === "report") setNote("Club report sent.");
      } else {
        setNote(clubNote(reply.error));
        // A lost response or decision from another device may have changed
        // membership. Read again but keep the operation's status visible.
        if (action) {
          const fresh = await api.clubs();
          if (current !== revision.current) return;
          if (fresh.ok) setClubs(fresh.value);
        }
      }
      setBusy(false);
    });
  };

  const create = parseClubAction({
    type: "create",
    name: name.trim(),
    interest,
    badge,
    color,
    listed,
  });
  return (
    <section aria-label="Interest clubs">
      <h3>Interest clubs</h3>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (open) {
            revision.current++;
            setBusy(false);
          } else run();
        }}
      >
        {open ? "Close club directory" : "Open club directory"}
      </button>
      {open && (
        <>
          <p>
            Meet players who share your interests. Listed clubs require an
            owner's approval. Private clubs stay out of the directory.
          </p>
          <button type="button" disabled={busy} onClick={() => run()}>
            Refresh clubs
          </button>
          {note && <p role="status">{note}</p>}
          {busy && <p>Loading clubs…</p>}
          {clubs && clubs.clubs.length === 0 && <p>No clubs listed yet.</p>}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (create && !busy) run(create);
            }}
          >
            <h4>Create a club</h4>
            <label>
              Club name
              <input
                value={name}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Interest
              <select
                value={interest}
                onChange={(e) => {
                  if (isOneOf(CLUB_INTERESTS, e.target.value))
                    setInterest(e.target.value);
                }}
              >
                {CLUB_INTERESTS.map((id) => (
                  <option key={id} value={id}>
                    {INTEREST_NAMES[id]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Badge
              <select
                value={badge}
                onChange={(e) => {
                  if (isOneOf(CLUB_BADGES, e.target.value))
                    setBadge(e.target.value);
                }}
              >
                {CLUB_BADGES.map((id) => (
                  <option key={id} value={id}>
                    {BADGE_NAMES[id]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Club color
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={listed}
                onChange={(e) => setListed(e.target.checked)}
              />{" "}
              List publicly
            </label>
            <button type="submit" disabled={!create || busy}>
              Create club
            </button>
          </form>
          {clubs?.clubs.map((club) => (
            <ClubCard key={club.id} club={club} busy={busy} act={run} />
          ))}
        </>
      )}
    </section>
  );
}

/** Only the server-provided role decides what controls are offered. Every
 * resulting action still receives the server's own authorization check.
 */
function ClubCard({
  club,
  busy,
  act,
}: {
  club: ClubListing;
  busy: boolean;
  act: (action: ClubAction) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const owner = club.membership === "owner";
  const member = club.membership === "member";
  const pending = club.membership === "pending";
  const button = (label: string, action: ClubAction) => (
    <button
      key={label}
      type="button"
      disabled={busy}
      onClick={() => act(action)}
    >
      {label}
    </button>
  );
  return (
    <section className="club-card" aria-label={club.name}>
      <h4>
        <span
          aria-hidden="true"
          className="club-color"
          style={{ backgroundColor: club.color }}
        />
        {club.name}
      </h4>
      <p>
        {INTEREST_NAMES[club.interest]} · {BADGE_NAMES[club.badge]} ·{" "}
        {club.count}/{CLUB_MAX_MEMBERS} members
      </p>
      <p>
        {club.listed
          ? club.active
            ? "Listed"
            : "Listing paused due to inactivity"
          : "Private"}{" "}
        ·{" "}
        {club.membership === "none"
          ? club.count < CLUB_MAX_MEMBERS
            ? "Open to requests"
            : "Full"
          : club.membership}
      </p>
      {club.membership === "none" &&
        club.count < CLUB_MAX_MEMBERS &&
        button("Request to join", { type: "request", clubId: club.id })}
      {pending &&
        button("Withdraw request", { type: "leave", clubId: club.id })}
      {member && button("Leave club", { type: "leave", clubId: club.id })}
      {!owner && button("Report club", { type: "report", clubId: club.id })}
      {owner && (
        <>
          {button(
            club.listed && club.active ? "Make private" : "List publicly",
            {
              type: "visibility",
              clubId: club.id,
              listed: !club.listed || !club.active,
            },
          )}
          {club.listed &&
            club.active &&
            button("Renew listing", {
              type: "visibility",
              clubId: club.id,
              listed: true,
            })}
          {club.count === 1 ? (
            confirm ? (
              <>
                {button("Confirm disband", { type: "leave", clubId: club.id })}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirm(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm(true)}
              >
                Disband club
              </button>
            )
          ) : (
            <p>Transfer ownership to another member before leaving.</p>
          )}
          {club.requests.length > 0 && (
            <ul aria-label="Join requests">
              {club.requests.map((request) => (
                <li key={request.id}>
                  {request.name}
                  {button(`Approve ${request.name}`, {
                    type: "approve",
                    clubId: club.id,
                    targetId: request.id,
                  })}
                  {button(`Decline ${request.name}`, {
                    type: "decline",
                    clubId: club.id,
                    targetId: request.id,
                  })}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {club.members.length > 0 && (
        <ul aria-label="Club members">
          {club.members.map((person) => (
            <li key={person.id}>
              {person.name} · {person.role}
              {owner && person.role === "member" && (
                <>
                  {button(`Transfer ownership to ${person.name}`, {
                    type: "transfer",
                    clubId: club.id,
                    targetId: person.id,
                  })}
                  {button(`Remove ${person.name}`, {
                    type: "remove",
                    clubId: club.id,
                    targetId: person.id,
                  })}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Admins opt in to viewing the saved report queue. */
export function ClubReportQueue({
  load,
}: {
  load: () => Promise<ApiResult<ClubReport[]>>;
}) {
  const [reports, setReports] = useState<ClubReport[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section aria-label="Club reports">
      <h3>Club reports</h3>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setNote("");
          void load().then((reply) => {
            setBusy(false);
            if (reply.ok) setReports(reply.value);
            else setNote("Could not load club reports.");
          });
        }}
      >
        Load club reports
      </button>
      {note && <p role="status">{note}</p>}
      {reports?.length === 0 && <p>No club reports.</p>}
      {reports && (
        <ul>
          {reports.map((report) => (
            <li key={report.id}>
              {report.name} · Owner {report.ownerId} · Reported by{" "}
              {report.reporterId} · Club {report.clubId} ·{" "}
              {new Date(report.at).toISOString()}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Friends panel entry: guests are invited to sign in, and changing identity
 * remounts the directory and admin queue so no old account data persists.
 */
export function ClubsPanel() {
  const { me, busy } = account.use();
  const session = onlineSession();
  if (!me || me.isGuest || !session || busy)
    return <p>Sign in to create or join interest clubs.</p>;
  return (
    <div key={me.id}>
      <ClubDirectory api={session} />
      {me.isAdmin && <ClubReportQueue load={() => session.clubReports()} />}
    </div>
  );
}
