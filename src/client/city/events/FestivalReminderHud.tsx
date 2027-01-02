// Quiet optional festival-start announcements from the local reminder journal.
import { useEffect, useState } from "react";
import { playPhoneCue } from "../../../audio/phoneSounds.ts";
import { useFestivalDiscovery } from "./festivalDiscovery.ts";
import {
  consumeFestivalReminders,
  useFestivalReminders,
} from "./festivalReminders.ts";

export function FestivalReminderHud() {
  return <FestivalReminderNotice {...useFestivalDiscovery()} />;
}

/** A live-only consumer of the same schedule shown in the calendar. */
export function FestivalReminderNotice({
  rows,
  source,
}: Pick<ReturnType<typeof useFestivalDiscovery>, "rows" | "source">) {
  const preferences = useFestivalReminders();
  const [noticed, setNoticed] = useState<string[]>([]);
  useEffect(() => {
    if (source !== "live") {
      setNoticed([]);
      return;
    }
    const due = consumeFestivalReminders(rows);
    setNoticed((previous) => [
      ...previous.filter((id) =>
        rows.some((row) => row.on && row.occurrence.id === id),
      ),
      ...due.map((row) => row.occurrence.id),
    ]);
    if (due.length) playPhoneCue("notification");
  }, [rows, source, preferences]);
  const active =
    source === "live"
      ? rows.filter((row) => row.on && noticed.includes(row.occurrence.id))
      : [];
  if (!active.length) return null;
  return (
    <aside className="festival-reminder" aria-label="Festival reminders">
      <p role="status">
        {active.map((row) => row.label).join(", ")}{" "}
        {active.length === 1 ? "is" : "are"} on now. Find the celebration on the
        city map.
      </p>
      <button type="button" onClick={() => setNoticed([])}>
        Dismiss
      </button>
    </aside>
  );
}
