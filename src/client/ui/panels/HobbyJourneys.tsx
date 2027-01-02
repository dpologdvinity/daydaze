// The Collections journey page: choose a hobby route, see real activity
// evidence and the next venue, pause/finish without changing any underlying
// reward or activity progress.
import {
  JOURNEYS,
  JOURNEY_IDS,
  journeySteps,
  type JourneyId,
  type JourneyJournal,
  type JourneyEvidence,
} from "../../../game/hobbies/journeys.ts";

export type HobbyJourneyProps = {
  save: JourneyEvidence & { hobbyJourneys?: JourneyJournal };
  onSelect: (id: JourneyId | null) => void;
  onFinish: (framedPlaces: readonly string[]) => void;
};

export function HobbyJourneys({
  save,
  onSelect,
  onFinish,
  framedPlaces,
  onMap,
}: HobbyJourneyProps & {
  framedPlaces: readonly string[];
  onMap: () => void;
}) {
  const journal = save.hobbyJourneys;
  const active = journal?.active;
  const steps = active ? journeySteps(save, active, framedPlaces) : [];
  const next = steps.find((step) => !step.done);
  return (
    <section
      className="collections-page hobby-journeys"
      aria-label="Hobby journeys"
    >
      <p>
        Follow a route at your own pace. Your harvests, photos, catches and
        other records count even if you take a break. Each activity has its own
        rewards.
      </p>
      {active && (
        <section aria-label="Current journey">
          <h3>{JOURNEYS[active].title}</h3>
          <p role="status">
            {next
              ? `Next: ${next.title}`
              : "All steps complete. Mark this journey finished."}
          </p>
          <ol className="closet-sets" aria-label="Journey steps">
            {steps.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <small>{step.instruction}</small>
                {step.done && <span className="set-done">Done</span>}
              </li>
            ))}
          </ol>
          <div className="game-row">
            <button type="button" onClick={onMap}>
              Open city map
            </button>
            <button type="button" onClick={() => onSelect(null)}>
              Pause journey
            </button>
            <button
              type="button"
              disabled={next !== undefined}
              onClick={() => onFinish(framedPlaces)}
            >
              Finish journey
            </button>
          </div>
        </section>
      )}
      <h3>Choose a journey</h3>
      <ul className="closet-sets" aria-label="Journeys">
        {JOURNEY_IDS.map((id) => {
          const complete = journal?.completed.includes(id) ?? false;
          const progress = journeySteps(save, id, framedPlaces);
          const count = progress.filter((step) => step.done).length;
          const resume = count > 0 || journal?.started.includes(id);
          return (
            <li key={id}>
              <strong>{JOURNEYS[id].title}</strong>
              <small>
                {count}/{progress.length} steps · {JOURNEYS[id].reward}
              </small>
              {complete ? (
                <span className="set-done">Completed</span>
              ) : active === id ? (
                <span className="set-done">Following</span>
              ) : (
                <button
                  type="button"
                  aria-label={`${resume ? "Resume" : "Start"} ${JOURNEYS[id].title}`}
                  onClick={() => onSelect(id)}
                >
                  {resume ? "Resume" : "Start"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
