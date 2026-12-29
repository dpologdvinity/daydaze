// A small card when a new version of the game is installed and waiting: the
// player picks when to reload into it, so nothing restarts mid-game.

import { useEffect, useState } from "react";
import { Card, Button } from "../kit/index.ts";
import { applyUpdate, update } from "../../serviceWorker.ts";

// `waiting` is the installed-but-not-active service worker from the
// `update` store (`../../serviceWorker.ts`); the card shows while one exists.
// Dismissing hides the card until `waiting` clears and a later update re-arms it.
// "Reload" calls `applyUpdate`, which activates the waiting worker.
export function UpdatePrompt() {
  const { waiting } = update.use();
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!waiting) setDismissed(false);
  }, [waiting]);
  if (!waiting || dismissed) return null;
  return (
    <Card
      title="Update available"
      className="update-prompt"
      role="status"
      onClose={() => setDismissed(true)}
      closeLabel="Close update prompt"
    >
      <span>A new version of Daydaze is ready.</span>
      <Button variant="primary" onClick={applyUpdate}>
        Reload
      </Button>
    </Card>
  );
}
