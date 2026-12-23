// The game menu: a dialog of icon tiles for every control you reach for now
// and then (sound, photo, map, phone, collections, friends, skates, graphics,
// credits), with the occasional pickers beneath. Settings is a tile that opens
// a second pane inside the same dialog. The Menu button lives in the top-right
// cluster (`MenuButton`). The dialog closes on Escape, on Close, on the scrim,
// and after a tile that opens something else; focus returns to the Menu button.

import { lazy, type JSX, type ReactNode } from "react";
import type { Graphics } from "../../game/graphics.ts";
import { createStore } from "../rooms/shared/store.ts";
import { MenuIcon } from "./icons.tsx";
import { Button } from "./kit/index.ts";
import { LazyPanel } from "./ReloadBoundary.tsx";

const GameMenuPanel = lazy(() =>
  import("./GameMenuPanel.tsx").then((m) => ({ default: m.GameMenuPanel })),
);

export const gameMenu = createStore({ open: false, opened: false });

/** Opens the menu: for shortcuts such as a prize card's weekly board link. */
export const openMenu = () => gameMenu.set({ open: true, opened: true });

/** Closes the menu: for items that open a panel of their own. */
export const closeMenu = () => gameMenu.set({ open: false });

/** The Menu button for the top-right cluster: icon and label, icon only on a phone. */
export function MenuButton(): JSX.Element {
  const { open } = gameMenu.use();
  return (
    <Button
      variant="icon"
      className="hud-btn menu-open"
      aria-label="Menu"
      aria-expanded={open}
      aria-controls="game-menu"
      onClick={() => (open ? closeMenu() : openMenu())}
    >
      <MenuIcon />
      <span className="hud-btn-label" aria-hidden="true">
        Menu
      </span>
    </Button>
  );
}

export interface GameMenuProps {
  children: ReactNode;
  settings: ReactNode;
  graphics: Graphics;
  setGraphics: (graphics: Graphics) => void;
}

/** Only load the dialog once it is requested. Keep it mounted for its settings sheets. */
export function GameMenu(props: GameMenuProps): JSX.Element | null {
  const { opened } = gameMenu.use();
  return opened ? (
    <LazyPanel>
      <GameMenuPanel {...props} />
    </LazyPanel>
  ) : null;
}
