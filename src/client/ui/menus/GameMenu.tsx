// The game menu: a dialog of icon tiles for every control you reach for now
// and then (sound, photo, map, phone, collections, friends, skates, graphics,
// credits), with the occasional pickers beneath. Settings is a tile that opens
// a second pane inside the same dialog. The Menu button lives in the top-right
// cluster (`MenuButton`). The dialog closes on Escape, on Close, on the scrim,
// and after a tile that opens something else; focus returns to the Menu button
// after Escape and after Graphics or Credits close. `Overlay.tsx` supplies the
// sound, photo, map, phone, collections, streak, friends and skate tiles as
// `children`; this file adds Graphics, Credits and Settings. Styles are in
// `styles/menu.css`.

import { lazy, useEffect, useState, type JSX, type ReactNode } from "react";
import { LazyPanel } from "../hud/ReloadBoundary.tsx";
import { createPortal } from "react-dom";
import type { Graphics } from "../../../game/graphics.ts";
import { createStore } from "../../rooms/shared/store.ts";
import {
  BackIcon,
  CreditsIcon,
  GraphicsIcon,
  MenuIcon,
  SettingsIcon,
} from "../icons.tsx";
import { Button, Sheet } from "../kit/index.ts";

// the graphics sheet and its option tables are only needed once it is opened
const GraphicsPanel = lazy(() =>
  import("./GraphicsPanel.tsx").then((m) => ({ default: m.GraphicsPanel })),
);

// the credits ledger is a long list nobody needs until they open it
const CreditsPanel = lazy(() =>
  import("./CreditsPanel.tsx").then((m) => ({ default: m.CreditsPanel })),
);

/** Whether the menu dialog is open; shared so the Menu button, shortcuts and tiles stay in step. */
export const gameMenu = createStore({ open: false });

/** Opens the menu: for shortcuts such as a prize card's weekly board link. */
export const openMenu = () => gameMenu.set({ open: true });

/** Closes the menu: for items that open a panel of their own. */
export const closeMenu = () => gameMenu.set({ open: false });

/** Puts focus back on the Menu button after a dialog it opened closes. */
const focusMenuButton = () =>
  document.querySelector<HTMLElement>(".menu-open")?.focus();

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
      onClick={() => gameMenu.set({ open: !open })}
    >
      <MenuIcon />
      <span className="hud-btn-label" aria-hidden="true">
        Menu
      </span>
    </Button>
  );
}

/**
 * The menu dialog, portaled into `document.body`, plus the Graphics and
 * Credits dialogs it launches (those stay mounted after the menu closes,
 * until they close themselves). Renders nothing for the menu while closed.
 */
export function GameMenu({
  children,
  settings,
  graphics,
  setGraphics,
}: {
  /** The tile buttons and the sections beneath them. */
  children: ReactNode;
  /** What the Settings tile opens: the pickers that are not needed every day. */
  settings: ReactNode;
  /** Current graphics settings and their setter, passed through to the Graphics panel. */
  graphics: Graphics;
  setGraphics: (graphics: Graphics) => void;
}): JSX.Element {
  const { open } = gameMenu.use();
  // The Credits and Graphics dialogs are open (each closes the menu first).
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  // Which pane of the dialog shows: the tile grid or the Settings pickers.
  const [pane, setPane] = useState<"tiles" | "settings">("tiles");
  useEffect(() => {
    if (!open) return;
    // Escape closes the menu while it is open and hands focus back to the Menu button.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      closeMenu();
      focusMenuButton();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  // the menu always opens on its tiles
  useEffect(() => {
    if (!open) setPane("tiles");
  }, [open]);
  return (
    <>
      {/* drawn into the body: the dock this component sits in has
          pointer-events none and its own stacking context */}
      {open &&
        createPortal(
          <>
            <div
              className="menu-scrim"
              aria-hidden="true"
              onClick={closeMenu}
            />
            <Sheet
              id="game-menu"
              className="menu-dialog"
              role="dialog"
              title="Menu"
              onClose={closeMenu}
              closeLabel="Close menu"
            >
              {pane === "tiles" ? (
                <>
                  {children}
                  <div className="game-menu-items">
                    <button
                      type="button"
                      className="drink"
                      aria-haspopup="dialog"
                      onClick={() => {
                        closeMenu();
                        setGraphicsOpen(true);
                      }}
                    >
                      <GraphicsIcon />
                      Graphics
                    </button>
                    <button
                      type="button"
                      className="drink"
                      aria-haspopup="dialog"
                      onClick={() => {
                        closeMenu();
                        setCreditsOpen(true);
                      }}
                    >
                      <CreditsIcon />
                      Credits
                    </button>
                    <button
                      type="button"
                      className="drink"
                      onClick={() => setPane("settings")}
                    >
                      <SettingsIcon />
                      Settings
                    </button>
                  </div>
                </>
              ) : (
                <section className="menu-settings" aria-label="Settings">
                  <div className="menu-settings-head">
                    <Button
                      variant="ghost"
                      aria-label="Back to menu"
                      onClick={() => setPane("tiles")}
                    >
                      <BackIcon />
                      Back
                    </Button>
                    <h3>Settings</h3>
                  </div>
                  {settings}
                </section>
              )}
            </Sheet>
          </>,
          document.body,
        )}
      {graphicsOpen && (
        <LazyPanel
          onContinue={() => {
            setGraphicsOpen(false);
            focusMenuButton();
          }}
        >
          <GraphicsPanel
            graphics={graphics}
            onChange={setGraphics}
            onClose={() => {
              setGraphicsOpen(false);
              focusMenuButton();
            }}
          />
        </LazyPanel>
      )}
      {creditsOpen && (
        <LazyPanel
          onContinue={() => {
            setCreditsOpen(false);
            focusMenuButton();
          }}
        >
          <CreditsPanel
            onClose={() => {
              setCreditsOpen(false);
              focusMenuButton();
            }}
          />
        </LazyPanel>
      )}
    </>
  );
}
