// The HUD line that says why the game is offline or reconnecting, driven by
// the online session's status and close code.
import { useEffect, useState, type JSX } from "react";
import { connectionNote } from "../../net/client/connectionNote.ts";
import { CloseIcon } from "../ui/icons.tsx";
import { onlineSession } from "./online.ts";

/** A HUD line while the connection is down, refused or offline; renders
 * nothing when online play is healthy. The player can dismiss a note; the
 * dismissal is remembered per message text and cleared once the connection
 * recovers (note back to null), so the next outage shows again. The close
 * code is kept in a local variable because the session reports it in a
 * separate event from the status change. */
export function ConnectionNote(): JSX.Element | null {
  const session = onlineSession();
  const [note, setNote] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => {
    if (!session) {
      setNote(connectionNote("offline", null));
      return;
    }
    let code: number | null = null;
    const show = () => {
      const next = connectionNote(session.status(), code);
      setNote(next);
      if (next === null) setDismissed(null);
    };
    const offs = [
      session.on("status", show),
      session.on("closeCode", (c) => {
        code = c;
        show();
      }),
    ];
    show();
    return () => offs.forEach((off) => off());
  }, [session]);
  return note && dismissed !== note ? (
    <p className="notice connection-note" role="status" aria-label="Connection">
      <span>{note}</span>
      <button
        type="button"
        className="popup-close"
        aria-label="Close connection note"
        onClick={() => setDismissed(note)}
      >
        <CloseIcon />
      </button>
    </p>
  ) : null;
}
