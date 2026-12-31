// The photo booth sheet: isolated portrait preview, consent, posing and prints.
// Flow: pick solo or invite a friend (consent: the friend must accept) ->
// choose a pose and press Ready -> a synced countdown -> the shutter captures
// the preview canvas and files the print to the album. The session state and
// networking are in `../../net/photoBooth.ts` and `photoBoothStore.ts`; the
// portrait is its own small R3F canvas, separate from the main game canvas.
// Styles: `../styles/photoBooth.css`. Mounted by `App.tsx`.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState, type RefObject } from "react";
import { playSoundFile, preloadSounds } from "../../../audio/soundFiles.ts";
import type { BodyShape } from "../../../game/avatar/body.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { gaitOf } from "../../../game/avatar/gaits.ts";
import {
  BOOTH_PLACE,
  BOOTH_POSES,
  shutterDue,
  type BoothPose,
} from "../../../game/avatar/photoBooth.ts";
import { readFlags } from "../../flags.ts";
import { useReducedMotion } from "../../motion.ts";
import { HumanDoll } from "../../avatar/human/HumanDoll.tsx";
import {
  answerBooth,
  boothPartners,
  chooseBoothPose,
  closeBooth,
  finishBooth,
  inviteBooth,
  listenForBooth,
  readyBooth,
  startSoloBooth,
} from "../../net/photoBooth.ts";
import { booth } from "../../net/photoBoothStore.ts";
import { BoothBackdrop } from "../../rooms/water/amusementpark/PhotoBooth.tsx";
import {
  downloadPhoto,
  filePhoto,
  type PhotoPrint,
} from "../../world/Photo.tsx";
import { Button, Sheet } from "../kit/index.ts";
import "../styles/photoBooth.css";

/** The live booth session (non-null once started or invited). */
type Session = NonNullable<ReturnType<typeof booth.get>["session"]>;
/** What the preview needs: your look and body (or the ones the session fixed) and the session. */
type PortraitProps = { look: Look; body: BodyShape; session: Session };

/**
 * Inside the canvas: each frame, flags in `ready` whether the local doll (and
 * the partner's, when paired) has finished loading its meshes, using the
 * `captureReady` flag the dolls set on their root objects. Cleared on unmount.
 */
function Readiness({
  paired,
  ready,
}: {
  paired: boolean;
  ready: RefObject<boolean>;
}) {
  const scene = useThree((s) => s.scene);
  useFrame(() => {
    ready.current =
      scene.getObjectByName("booth-local")?.userData.captureReady === true &&
      (!paired ||
        scene.getObjectByName("booth-partner")?.userData.captureReady === true);
  });
  useEffect(
    () => () => {
      ready.current = false;
    },
    [ready],
  );
  return null;
}

/**
 * The little studio: lights, backdrop, floor, and one doll (two when paired).
 * Paired dolls stand side by side, swapped by role so both players see the
 * host on the same side.
 */
function PortraitScene({
  look,
  body,
  session,
  ready,
}: PortraitProps & { ready: RefObject<boolean> }) {
  const x = session.partner ? (session.role === "guest" ? 0.46 : -0.46) : 0;
  return (
    <>
      <color attach="background" args={["#682641"]} />
      <hemisphereLight args={["#fff4e5", "#594653", 1.7]} />
      <directionalLight position={[2, 4, 5]} color="#fff5ed" intensity={2.2} />
      <directionalLight position={[-3, 2, 2]} color="#f2d9ff" intensity={1.2} />
      <BoothBackdrop />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
        <planeGeometry args={[4, 4]} />
        <meshStandardMaterial color="#563648" roughness={0.8} />
      </mesh>
      <Suspense fallback={null}>
        <HumanDoll
          name="booth-local"
          position={[x, 0, 0]}
          look={look}
          body={body}
          mood="pose"
          hold={session.pose}
          own
          still
          joins={false}
          capture
        />
        {session.partner && (
          <HumanDoll
            name="booth-partner"
            position={[-x, 0, 0]}
            look={session.partner.look}
            body={session.partner.body}
            mood="pose"
            hold={session.otherPose}
            own
            still
            capture
          />
        )}
        <Readiness paired={session.partner !== null} ready={ready} />
      </Suspense>
    </>
  );
}

/**
 * The preview canvas plus its controls for one session (re-mounted per
 * session id). A 100 ms poll drives the countdown from the session's shared
 * timestamp and captures the canvas once when the shutter is due; the result
 * becomes a print, or `failed`.
 */
function Portrait({ look, body, session }: PortraitProps) {
  const reducedMotion = useReducedMotion();
  // The preview's canvas element, read when the shutter fires.
  const canvas = useRef<HTMLCanvasElement | null>(null);
  // Set by <Readiness> from inside the canvas: the dolls are drawn and capturable.
  const ready = useRef(false);
  // The shutter fires once per session.
  const captured = useRef(false);
  // The last countdown second that played its tick sound.
  const lastTick = useRef(0);
  // `ready` mirrored into state so the Ready button re-renders.
  const [loaded, setLoaded] = useState(false);
  // A pose change is rate-limited by the session (`nextPoseAt`).
  const [poseCooling, setPoseCooling] = useState(false);
  // Render at 2x pixel density unless the page was opened with ?quality=low.
  const [highQuality, setHighQuality] = useState(
    () => readFlags(location.search).quality !== "low",
  );
  // Seconds left in the countdown (starts at 3).
  const [remaining, setRemaining] = useState(3);
  // The captured photo, once taken; `failed` when capture was not possible.
  const [print, setPrint] = useState<PhotoPrint | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const poll = () => {
      setLoaded(ready.current);
      const current = booth.get().session;
      setPoseCooling(
        current?.id === session.id && Date.now() < current.nextPoseAt,
      );
      if (
        !current ||
        current.id !== session.id ||
        current.phase !== "countdown" ||
        current.at === null
      )
        return;
      const now = Date.now();
      const seconds = Math.max(0, Math.ceil((current.at - now) / 1000));
      setRemaining(seconds);
      if (seconds > 0 && seconds !== lastTick.current) {
        lastTick.current = seconds;
        void playSoundFile("booth-countdown", 0.7);
      }
      if (!shutterDue(current.at, now) || captured.current) return;
      captured.current = true;
      try {
        const result =
          ready.current && canvas.current
            ? filePhoto(
                canvas.current,
                BOOTH_PLACE,
                new Date(current.at),
                current.id,
              )
            : null;
        if (result) {
          setPrint(result);
          void playSoundFile("booth-shutter");
        } else setFailed(true);
      } catch {
        setFailed(true);
      }
      finishBooth(current.id);
    };
    const timer = window.setInterval(poll, 100);
    return () => window.clearInterval(timer);
  }, [session.id]);
  // Picks a pose if the session allows it, then waits for the new pose to load before Ready.
  const select = (pose: BoothPose) => {
    if (!chooseBoothPose(pose)) return;
    setPoseCooling(true);
    ready.current = false;
    setLoaded(false);
  };
  if (print)
    return (
      <>
        <img className="booth-print" src={print.src} alt="Your instant print" />
        <p role="status">
          {print.saved
            ? "Saved to your album and apartment gallery."
            : "Storage is unavailable. Download your print to keep it."}
        </p>
        <Button variant="primary" onClick={() => downloadPhoto(print)}>
          Download photo
        </Button>
        <Button onClick={() => closeBooth()}>Done</Button>
      </>
    );
  if (failed)
    return (
      <>
        <p role="status">The photo could not be captured. Try again.</p>
        <Button onClick={() => closeBooth()}>Close</Button>
      </>
    );
  return (
    <>
      <div className="booth-preview">
        <Canvas
          dpr={highQuality ? 2 : 1}
          camera={{
            position: [0, 0.95, 3.45],
            rotation: [0, 0, 0],
            fov: 37,
            near: 0.05,
            far: 20,
          }}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
          onCreated={({ gl }) => {
            canvas.current = gl.domElement;
          }}
        >
          <PortraitScene
            look={look}
            body={body}
            session={session}
            ready={ready}
          />
        </Canvas>
        {session.phase === "countdown" && (
          <output className="booth-countdown" aria-live="polite">
            {reducedMotion ? "Smile!" : remaining > 0 ? remaining : "Smile!"}
          </output>
        )}
      </div>
      {session.phase === "posing" && (
        <>
          <label>
            <input
              type="checkbox"
              checked={highQuality}
              onChange={(event) => setHighQuality(event.target.checked)}
            />
            High-quality portrait
          </label>
          {gaitOf(look.gait).seated ? (
            <p>Seated portrait</p>
          ) : (
            <fieldset
              className="booth-poses"
              disabled={session.ready || poseCooling}
            >
              <legend>Choose a pose</legend>
              {BOOTH_POSES.map((pose) => (
                <Button
                  key={pose.id}
                  aria-pressed={session.pose === pose.id}
                  onClick={() => select(pose.id)}
                >
                  {pose.label}
                </Button>
              ))}
            </fieldset>
          )}
          <Button
            variant="primary"
            disabled={!loaded || session.ready}
            onClick={readyBooth}
          >
            {session.ready
              ? "Waiting for friend…"
              : loaded
                ? "Ready for photo"
                : "Preparing your portrait…"}
          </Button>
          {session.partner && (
            <p role="status">
              {session.partner.name}{" "}
              {session.otherReady ? "is ready" : "is choosing a pose"}.
            </p>
          )}
        </>
      )}
    </>
  );
}

/**
 * The booth sheet. `look` and `body` are your appearance; `inPark` says
 * whether the player is in the amusement park, which is where the booth
 * listens for invitations. Renders nothing while the booth store is closed.
 */
export function PhotoBoothPanel({
  look,
  body,
  inPark,
}: {
  look: Look;
  body: BodyShape;
  inPark: boolean;
}) {
  // The latest appearance, readable by the invite listener without re-subscribing.
  const appearance = useRef({ look, body });
  useEffect(() => {
    appearance.current = { look, body };
  }, [look, body]);
  useEffect(
    () => (inPark ? listenForBooth(() => appearance.current) : undefined),
    [inPark],
  );
  const { open, session, note } = booth.use();
  // Friends close enough to invite, refreshed twice a second while choosing.
  const [partners, setPartners] = useState(boothPartners);
  useEffect(() => {
    if (!open || session) return;
    const timer = window.setInterval(() => setPartners(boothPartners()), 500);
    return () => window.clearInterval(timer);
  }, [open, session]);
  useEffect(() => {
    if (!open) return;
    preloadSounds(["booth-countdown", "booth-shutter"]);
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeBooth();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  if (!open) return null;
  return (
    <Sheet
      title="Photo booth"
      className="photo-booth-panel"
      role="dialog"
      aria-label="Photo booth"
      onClose={() => closeBooth()}
      closeLabel="Close photo booth"
    >
      {note && <p role="status">{note}</p>}
      {!session && (
        <>
          <Button variant="primary" onClick={() => startSoloBooth(look, body)}>
            Take a solo photo
          </Button>
          <h3>Invite a friend</h3>
          {partners.length ? (
            partners.map((partner) => (
              <Button
                key={partner.id}
                onClick={() => inviteBooth(partner.id, look, body)}
              >
                Invite {partner.name}
              </Button>
            ))
          ) : (
            <p>Ask a friend to meet you by the booth.</p>
          )}
        </>
      )}
      {session?.phase === "invite" && (
        <>
          <p>{session.partner?.name} wants to take a photo with you.</p>
          <Button
            variant="primary"
            onClick={() => answerBooth(true, look, body)}
          >
            Accept photo invitation
          </Button>
          <Button onClick={() => answerBooth(false, look, body)}>
            Decline
          </Button>
        </>
      )}
      {session?.phase === "inviting" && (
        <p role="status">Waiting for {session.partner?.name} to accept…</p>
      )}
      {session &&
        (session.phase === "posing" ||
          session.phase === "countdown" ||
          session.phase === "done") && (
          <Portrait
            key={session.id}
            look={session.self?.look ?? look}
            body={session.self?.body ?? body}
            session={session}
          />
        )}
    </Sheet>
  );
}
