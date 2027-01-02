// Inline SVG icons in one thin, rounded line style (1.75 px stroke on a 24 px
// grid). They are decoration (`aria-hidden`); the words beside them name the
// control. Icons default to 18 px; the Game menu tiles use the 28 px ones
// (see `menus/GameMenu.tsx`). Stroke color follows `currentColor`; the `.icon`
// class gets its sizing tweaks in `styles/hud.css` and `styles/dock.css`.
import type { ReactNode } from "react";

/** Shared SVG frame: 24x24 viewBox, scaled to `size` CSS pixels (square). */
function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** A hand mirror with a sparkle: the dressing room. */
export function MirrorIcon() {
  return (
    <Icon>
      <ellipse cx="11" cy="9" rx="6.5" ry="7.5" />
      <path d="M11 16.5v4.5M8 21h6" />
      <path d="M19.5 3v3M18 4.5h3" />
    </Icon>
  );
}

/** A martini glass with an olive: the drink. */
export function CocktailIcon() {
  return (
    <Icon>
      <path d="M4 4h16l-8 9z" />
      <path d="M12 13v7M8 20h8" />
      <circle cx="15" cy="7" r="1.4" />
    </Icon>
  );
}

/** A ferris-wheel gondola ring: the rides. */
export function RideIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17M3.5 12h17" />
      <circle cx="12" cy="12" r="1.6" />
    </Icon>
  );
}

/** An X: dismiss or close. */
export function CloseIcon() {
  return (
    <Icon>
      <path d="M6 6l12 12M18 6L6 18" />
    </Icon>
  );
}

// ---- the top-right cluster and the Menu tiles (24 px grid, drawn at 18 or 28 px)

/** A folded map: the city map (18 px in the top-right bar, 28 px as a tile). */
export function MapIcon({ size = 18 }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </Icon>
  );
}

/** Three bars: the Menu. */
export function MenuIcon() {
  return (
    <Icon>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  );
}

/** A speaker with waves: sound on. */
export function SoundIcon() {
  return (
    <Icon size={28}>
      <path d="M4 9.5v5h3.5l5 4v-13l-5 4z" />
      <path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" />
    </Icon>
  );
}

/** A speaker with a slash: sound off. */
export function SoundOffIcon() {
  return (
    <Icon size={28}>
      <path d="M4 9.5v5h3.5l5 4v-13l-5 4z" />
      <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />
    </Icon>
  );
}

/** A camera body with a lens: take a photo. */
export function PhotoIcon() {
  return (
    <Icon size={28}>
      <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </Icon>
  );
}

/** A plate with a fork and knife: Plate Rush. */
export function PlateIcon() {
  return (
    <Icon size={28}>
      <circle cx="12" cy="12" r="5" />
      <path d="M3.5 4v5.5a1.5 1.5 0 003 0V4M5 4v16M20.5 4c-1.5 1.5-2 4-2 6.5h2V20" />
    </Icon>
  );
}

/** A stack of photos: collections. */
export function CollectionsIcon() {
  return (
    <Icon size={28}>
      <rect x="6" y="3.5" width="14" height="14" rx="2" />
      <path d="M4 7v11.5a2 2 0 002 2h11.5M6 14l4-4 4 4 2-2 4 4" />
    </Icon>
  );
}

/** A calendar with a check: the daily streak. */
export function StreakIcon() {
  return (
    <Icon size={28}>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 15l2 2 4-4" />
    </Icon>
  );
}

/** A pulse wave: Happening now live discovery. */
export function PulseIcon() {
  return (
    <Icon size={28}>
      <path d="M3 12h4l2.5-6 5 12 2.5-6H21" />
    </Icon>
  );
}

/** Two heads: friends. */
export function FriendsIcon() {
  return (
    <Icon size={28}>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5" />
      <path d="M15.5 5.5a3 3 0 010 6M17 14.8c2.4.5 4 2.3 4 5.2" />
    </Icon>
  );
}

/** A roller skate: skates on or off. */
export function SkateIcon() {
  return (
    <Icon size={28}>
      <path d="M5 4h6v8h7a2 2 0 012 2v3H5z" />
      <circle cx="8" cy="19.5" r="1.5" />
      <circle cx="16" cy="19.5" r="1.5" />
    </Icon>
  );
}

/** A monitor with a spark: graphics. */
export function GraphicsIcon() {
  return (
    <Icon size={28}>
      <rect x="3" y="4.5" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16.5V20M12 7.5v6M9 10.5h6" />
    </Icon>
  );
}

/** A ribbon: credits. */
export function CreditsIcon() {
  return (
    <Icon size={28}>
      <circle cx="12" cy="9" r="5" />
      <path d="M8.5 13.5L7 21l5-2.5 5 2.5-1.5-7.5" />
    </Icon>
  );
}

/** Two sliders: settings. */
export function SettingsIcon() {
  return (
    <Icon size={28}>
      <path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
      <circle cx="15" cy="8" r="2" />
      <circle cx="9" cy="16" r="2" />
    </Icon>
  );
}

/** A left chevron: back to the menu from a pane. */
export function BackIcon() {
  return (
    <Icon>
      <path d="M14.5 5.5L8 12l6.5 6.5" />
    </Icon>
  );
}
