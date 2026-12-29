// The admin-only moderation list: recent player reports with the chat lines
// that came before each one.
import { useEffect, useState, type JSX } from "react";
import { ROOMS } from "../../game/rooms.ts";
import type { Report } from "../../net/client/api.ts";
import { account } from "./account.ts";
import { onlineSession } from "./online.ts";

/** Admins only: the latest reports, each with the chat that came before. */
export function ReportsPanel(): JSX.Element | null {
  const session = onlineSession();
  const { me } = account.use();
  const admin = (me ?? session?.identity())?.isAdmin === true;
  const [reports, setReports] = useState<Report[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!admin || !session) return;
    let live = true;
    setFailed(false);
    setReports(null);
    session
      .reports()
      .then((list) => {
        if (!live) return;
        if (!list) {
          setFailed(true);
          return;
        }
        setReports(list);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [admin, session, attempt]);
  if (!admin) return null;
  return (
    <section className="reports" aria-label="Reports">
      <h3>Reports</h3>
      {failed ? (
        <div>
          <p role="alert">Couldn&apos;t load reports.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Retry
          </button>
        </div>
      ) : !reports ? (
        <p>Loading reports…</p>
      ) : reports.length === 0 ? (
        <p>No reports.</p>
      ) : (
        <ul>
          {reports.map((r) => (
            <li key={r.id}>
              <details>
                <summary>
                  {r.reason}: {r.targetId} in {ROOMS[r.roomId].name} #{r.copy},{" "}
                  {new Date(r.at).toLocaleString()}
                </summary>
                <p>Reported by {r.reporterId}</p>
                <ul aria-label="Chat before the report">
                  {r.chat.map((line, i) => (
                    <li key={i}>
                      <b>{line.name}:</b> {line.text}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
