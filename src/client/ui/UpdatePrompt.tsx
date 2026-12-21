// A small card when a new version of the game is installed and waiting: the
// player picks when to reload into it, so nothing restarts mid-game.

import { Card, Button } from "./kit/index.ts";
import { applyUpdate, update } from "../serviceWorker.ts";

export function UpdatePrompt() {
  const { waiting } = update.use();
  if (!waiting) return null;
  return (
    <Card title="Update available" className="update-prompt" role="status">
      <span>A new version of Daydaze is ready.</span>
      <Button variant="primary" onClick={applyUpdate}>
        Reload
      </Button>
    </Card>
  );
}
