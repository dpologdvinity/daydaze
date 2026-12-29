// The source ledger in a scrollable modal dialog; the native <dialog> owns
// keyboard focus. Lazy-loaded by `GameMenu.tsx` from its Credits tile; the data
// comes from `src/game/core/credits.ts` (kept in step with `docs/assets.md`).
import { useEffect, useRef, type JSX } from "react";
import { activeTier } from "../../../game/core/age.ts";
import { creditsFor } from "../../../game/core/credits.ts";

// Modal credits list. `showModal()` runs on mount and `close()` on unmount;
// Escape (the dialog's cancel event) routes through `close` so the parent
// always learns of it. Entries come from creditsFor(), which filters by age
// tier so 18+ sources appear only where those venues exist.
export function CreditsPanel({
  onClose,
}: {
  onClose: () => void;
}): JSX.Element {
  const panel = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = panel.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const close = () => {
    panel.current?.close();
    onClose();
  };
  return (
    <dialog
      ref={panel}
      className="game-menu credits-panel"
      aria-label="Credits"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="game-menu-head">
        <h2>Credits</h2>
        <button type="button" aria-label="Close credits" onClick={close}>
          Close
        </button>
      </div>
      <div className="credits-list">
        {/* Fixed lines for sources that are not listed assets: generated audio and Mixamo animations. */}
        <p>Made possible by these artists and open-source communities.</p>
        <p>Procedural music and generated sound effects</p>
        <p>Mixamo animations (Adobe), used under Mixamo&apos;s terms</p>
        {creditsFor(activeTier()).map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3>{group.title}</h3>
            <ul>
              {group.entries.map((entry) => (
                <li key={entry.title}>
                  <a href={entry.url} target="_blank" rel="noopener noreferrer">
                    {entry.title}
                  </a>
                  <p className="credits-byline">
                    {entry.author} · {entry.license}
                  </p>
                  <p>{entry.usedFor}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  );
}
