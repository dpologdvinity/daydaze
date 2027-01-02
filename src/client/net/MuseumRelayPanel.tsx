// Online Museum Relay, using the room's authoritative activity snapshots and
// normal peer discovery. The lobby never simulates a completion or score.
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type JSX,
} from "react";
import {
  ACTIVITY_ROLES,
  isActivityRole,
  type ActivityState,
  type ActivityCommand,
} from "../../net/activityProtocol.ts";
import {
  relayView,
  relayCommand,
  relayPeers,
  relaySoundCue,
  type RelayIntent,
  type RelayView,
  type RelayRole,
} from "../../net/museumRelay.ts";
import { wallSeconds } from "../../game/core/clock.ts";
import type { RoomId } from "../../game/core/roomTypes.ts";
import type {
  SessionEvents,
  SessionStatus,
} from "../../net/client/OnlineSession.ts";
import { Panel, Button } from "../ui/kit/index.ts";
import { onlineSession } from "./session.ts";
import { peerCard } from "./peerCard.ts";
import { museumRelay, closeMuseumRelay, relayScene } from "./museumRelay.ts";
import {
  playMuseumCue,
  preloadMuseumSounds,
} from "../rooms/activities/museum/museumAudio.ts";

const LABELS: Record<RelayRole, string> = {
  "west-gallery": "West gallery",
  "east-gallery": "East gallery",
};
const REPLY_MS = 5000;

/** Only the session surfaces required by this lobby. Room transport still
 * owns all sockets, snapshot validation and identity. */
export type RelayEvents = Pick<
  SessionEvents,
  "activity" | "status" | "snapshot"
>;
export type RelayConnection = {
  status(): SessionStatus;
  room(): { roomId: RoomId; copy: number } | null;
  identity(): { id: string } | null;
  activity(): ActivityState | null;
  sendActivity(command: ActivityCommand): boolean;
  on<K extends keyof RelayEvents>(
    event: K,
    listener: (payload: RelayEvents[K]) => void,
  ): () => void;
  remotePlayers: ReadonlyMap<
    string,
    { id: string; name: string | null; next: { x: number; z: number } | null }
  >;
};

/** The lazy panel can also receive an existing session from a room adapter.
 * A server invite opens it even if the museum's exhibit panel is not open. */
export function MuseumRelayPanel({
  venue,
  session = onlineSession(),
}: {
  venue: RoomId;
  session?: RelayConnection | null;
}): JSX.Element | null {
  const request = museumRelay.use();
  const walk = useSyncExternalStore(
    relayScene.subscribe,
    () => relayScene.get().walk,
    () => null,
  );
  const { mutes } = peerCard.use();
  const [state, setState] = useState<ActivityState | null>(
    () => session?.activity() ?? null,
  );
  const [connected, setConnected] = useState(
    () => session?.status() === "open",
  );
  const [now, setNow] = useState(() => wallSeconds() * 1000);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const awaited = useRef<{
    intent: RelayIntent;
    before: ActivityState | null;
  } | null>(null);
  const prior = useRef<RelayView>({ kind: "unavailable", reason: "location" });
  const title = useRef<HTMLHeadingElement>(null);
  const self = session?.identity()?.id ?? null;
  const view = relayView(
    { transport: session?.room()?.roomId ?? null, venue, connected, self, now },
    state,
  );
  const peers = relayPeers(session?.remotePlayers.values() ?? [], self, mutes);
  const eligibleIds = peers.map((p) => p.id);
  const show =
    request.open || (view.kind !== "idle" && view.kind !== "unavailable");

  useEffect(() => {
    if (!session) return;
    const receive = (next: ActivityState) => {
      setNow(wallSeconds() * 1000);
      const was = awaited.current;
      awaited.current = null;
      setPending(false);
      if (next.invite && peerCard.get().mutes.includes(next.invite.from)) {
        session.sendActivity({
          action: "decline",
          epoch: next.epoch,
          id: next.invite.id,
          round: next.invite.round,
        });
        setState(null);
        return;
      }
      const active = next.session || next.invite;
      if (active) museumRelay.set({ open: true });
      setState(active ? next : null);
      if (was?.intent.action === "invite")
        setNote(
          "Invite request sent. Wait for acceptance, or retry if the visitor is unavailable.",
        );
      else if (
        was &&
        was.intent.action !== "sync" &&
        JSON.stringify(was.before) === JSON.stringify(active ? next : null)
      )
        setNote("The request was not accepted. Check the lobby and try again.");
      else if (
        !active &&
        (was?.before ||
          prior.current.kind === "running" ||
          prior.current.kind === "lobby" ||
          prior.current.kind === "invite" ||
          prior.current.kind === "finished")
      )
        setNote(
          "The relay or invitation ended. You can start a new invitation.",
        );
      else setNote("");
    };
    const status = () => {
      const open = session.status() === "open";
      setConnected(open);
      if (!open) {
        setState(null);
        awaited.current = null;
        setPending(false);
        setNote(
          "Connection changed. Return to the museum and start a new relay.",
        );
      }
    };
    const offActivity = session.on("activity", receive);
    const offStatus = session.on("status", status);
    const offSnapshot = session.on("snapshot", () => {
      setState(session.activity());
      setConnected(session.status() === "open");
    });
    const initial = session.activity();
    if (initial) receive(initial);
    return () => {
      offActivity();
      offStatus();
      offSnapshot();
    };
  }, [session]);
  useEffect(() => {
    if (!show) return;
    const update = () => setNow(wallSeconds() * 1000);
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [show]);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      awaited.current = null;
      setPending(false);
      setNote("No reply yet. Refresh the lobby and retry.");
    }, REPLY_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);
  useEffect(() => {
    if (!show) return;
    title.current?.focus();
    preloadMuseumSounds();
  }, [show]);
  useEffect(() => {
    if (venue !== "museum") {
      setState(null);
      awaited.current = null;
      setPending(false);
      closeMuseumRelay();
    }
  }, [venue]);
  useEffect(() => {
    if (view.kind !== "invite" || !mutes.includes(view.invite.from)) return;
    session?.sendActivity({
      action: "decline",
      epoch: view.epoch,
      id: view.invite.id,
      round: view.invite.round,
    });
    setState(null);
    closeMuseumRelay();
  }, [view, session, mutes]);
  useEffect(() => {
    const cue = relaySoundCue(prior.current, view);
    if (cue) playMuseumCue(cue);
    prior.current = view;
    const role =
      view.kind === "running" && isActivityRole(view.member.role)
        ? view.member.role
        : null;
    const completed = view.kind === "running" && view.member.completed;
    const scene = relayScene.get();
    if (scene.role !== role || scene.completed !== completed)
      relayScene.set({ role, completed });
  }, [view]);
  useEffect(() => () => relayScene.set({ role: null, completed: false }), []);

  if (!show || venue !== "museum") return null;
  const send = (intent: RelayIntent) => {
    const command = relayCommand(view, intent, eligibleIds);
    if (!command || !session) return;
    awaited.current = { intent, before: state };
    setPending(true);
    setNote("");
    if (!session.sendActivity(command)) {
      awaited.current = null;
      setPending(false);
      setNote("Connection unavailable. Reconnect and retry.");
    }
  };
  const enabled = (intent: RelayIntent) =>
    !pending && relayCommand(view, intent, eligibleIds) !== null;
  const close = () => {
    if (view.kind === "invite") send({ action: "decline" });
    else if (
      view.kind === "lobby" ||
      view.kind === "running" ||
      view.kind === "finished"
    )
      send({ action: "cancel" });
    else {
      closeMuseumRelay();
      setNote("");
    }
  };
  const name = (id: string) =>
    id === self ? "You" : (session?.remotePlayers.get(id)?.name ?? "Visitor");
  return (
    <Panel
      title="Museum Relay"
      titleRef={title}
      role="dialog"
      aria-label="Museum Relay"
      aria-modal={false}
      className="home-panel museum-relay-panel"
      onClose={close}
      closeLabel={
        view.kind === "invite"
          ? "Decline relay invitation"
          : view.kind === "idle" || view.kind === "unavailable"
            ? "Close Museum Relay"
            : "Cancel relay"
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      {view.kind === "unavailable" && (
        <p role="status">
          {view.reason === "location"
            ? "Enter the museum from Little Manila to play together."
            : "Connect online in the museum to start a relay."}
        </p>
      )}
      {view.kind === "idle" && (
        <>
          <p>
            Two visitors, two gallery checkpoints. Choose opposite roles and
            reach them before the shared 30-second clock runs out.
          </p>
          <Button
            onClick={() => send({ action: "open" })}
            disabled={!enabled({ action: "open" })}
          >
            Open lobby
          </Button>
          <p className="relay-hint">
            Explore the exhibits while waiting for a partner.
          </p>
        </>
      )}
      {view.kind === "invite" && (
        <>
          <p>
            <strong>{name(view.invite.from)}</strong> invited you to the Museum
            Relay.
          </p>
          <p role="status">
            {view.seconds > 0
              ? `Invitation expires in ${view.seconds}s.`
              : "Invitation expired."}
          </p>
          <div className="game-row">
            <Button
              disabled={!enabled({ action: "join" })}
              onClick={() => send({ action: "join" })}
            >
              Accept invite
            </Button>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => send({ action: "decline" })}
            >
              Decline
            </Button>
          </div>
        </>
      )}
      {(view.kind === "lobby" ||
        view.kind === "running" ||
        view.kind === "finished") && (
        <>
          <p className="relay-round">
            Round {view.session.round} ·{" "}
            {view.kind === "lobby"
              ? "Lobby"
              : view.kind === "running"
                ? "In progress"
                : "Results"}
          </p>
          <ul className="relay-members" aria-label="Relay participants">
            {view.session.members.map((m) => (
              <li key={m.id}>
                <strong>{name(m.id)}</strong>
                <span>
                  {isActivityRole(m.role) ? LABELS[m.role] : "No role"} ·{" "}
                  {view.kind === "lobby"
                    ? m.ready
                      ? "Ready"
                      : "Not ready"
                    : m.completed
                      ? "Checkpoint reached"
                      : "Checkpoint pending"}
                </span>
              </li>
            ))}
          </ul>
          {view.kind === "lobby" && (
            <>
              <p role="status">
                {view.seconds > 0
                  ? `Lobby closes in ${view.seconds}s.`
                  : "Lobby expired; waiting for server."}
              </p>
              {view.session.host === self &&
                view.session.members.length < ACTIVITY_ROLES.length && (
                  <div className="relay-peers">
                    <h3>Nearby museum visitors</h3>
                    {peers.length === 0 ? (
                      <p>
                        No eligible visitors nearby. Ask a friend to meet you
                        here.
                      </p>
                    ) : (
                      peers
                        .filter(
                          (p) =>
                            !view.session.members.some((m) => m.id === p.id),
                        )
                        .sort(
                          (a, b) =>
                            Number(b.id === request.target) -
                            Number(a.id === request.target),
                        )
                        .map((p) => (
                          <Button
                            key={p.id}
                            variant="secondary"
                            disabled={!enabled({ action: "invite", to: p.id })}
                            onClick={() => send({ action: "invite", to: p.id })}
                          >
                            Invite {p.name}
                          </Button>
                        ))
                    )}
                  </div>
                )}
              {view.session.members.length === ACTIVITY_ROLES.length && (
                <p>Lobby full · 2 of 2 visitors</p>
              )}
              <fieldset>
                <legend>Choose your gallery</legend>
                <div className="game-row">
                  {ACTIVITY_ROLES.map((role) => (
                    <Button
                      key={role}
                      variant={
                        view.member.role === role ? "primary" : "secondary"
                      }
                      aria-pressed={view.member.role === role}
                      disabled={!enabled({ action: "role", role })}
                      onClick={() => send({ action: "role", role })}
                    >
                      {LABELS[role]}
                    </Button>
                  ))}
                </div>
              </fieldset>
              <div className="game-row">
                <Button
                  variant="secondary"
                  disabled={
                    !enabled({ action: "ready", ready: !view.member.ready })
                  }
                  onClick={() =>
                    send({ action: "ready", ready: !view.member.ready })
                  }
                >
                  {view.member.ready ? "Not ready" : "Ready"}
                </Button>
                {view.session.host === self && (
                  <Button
                    disabled={!enabled({ action: "start" })}
                    onClick={() => send({ action: "start" })}
                  >
                    Start round
                  </Button>
                )}
              </div>
            </>
          )}
          {view.kind === "running" && (
            <>
              <p
                className="relay-clock"
                role="timer"
                aria-label="Round time remaining"
              >
                {view.seconds}s
              </p>
              <p role="status">
                {view.seconds === 0
                  ? "Time is up. Waiting for server result."
                  : view.member.completed
                    ? "Checkpoint reached. Wait for your partner."
                    : `Reach the ${view.member.role === "west-gallery" ? "west" : "east"} gallery marker.`}
              </p>
              {!view.member.completed && view.seconds > 0 && (
                <Button disabled={!walk} onClick={() => walk?.()}>
                  Walk to checkpoint
                </Button>
              )}
            </>
          )}
          {view.kind === "finished" && (
            <>
              <p role="status">
                {view.session.result === "completed"
                  ? "Relay completed! Both checkpoints reached."
                  : "Time expired. Try a new round."}
              </p>
              {view.session.host === self ? (
                <Button
                  disabled={!enabled({ action: "rematch" })}
                  onClick={() => send({ action: "rematch" })}
                >
                  Rematch
                </Button>
              ) : (
                <p>Waiting for the host to offer another round.</p>
              )}
            </>
          )}
          <div className="game-row">
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => send({ action: "sync" })}
            >
              Refresh lobby
            </Button>
            <Button
              variant="secondary"
              onClick={() => send({ action: "cancel" })}
            >
              Leave relay
            </Button>
          </div>
        </>
      )}
      {pending && <p role="status">Waiting for server…</p>}
      {note && (
        <p className="notice" role="status">
          {note}
        </p>
      )}
    </Panel>
  );
}
