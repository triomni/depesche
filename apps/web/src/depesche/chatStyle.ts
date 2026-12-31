import { useSyncExternalStore } from "react";

import { wallpaperPattern } from "./wallpaper";

/** How the chat window looks. Stored per device, like the theme. */
export interface ChatStyle {
  /** The mode: bubbles on a wallpaper, or a clean sheet without decoration. */
  readonly look: "bubbles" | "clean";
  /** Rows with a message preview, or the denser project cards. */
  readonly list: "chats" | "cards";
  readonly floatingPanel: boolean;
  readonly folders: boolean;
  readonly wallpaper: "stationery" | "morse" | "blueprint" | "plain";
  readonly tint: "theme" | "meadow" | "lagoon" | "dusk" | "peach" | "graphite";
  readonly patternStrength: number;
  readonly bubbleRadius: number;
  readonly tails: boolean;
  readonly messageScale: number;
  /** Springs and fades. The system's reduced motion setting always wins. */
  readonly motion: boolean;
  /** Null follows the theme. */
  readonly accent: string | null;
  /** What the Morse wallpaper spells. */
  readonly morseText: string;
}

export const DEFAULT_CHAT_STYLE: ChatStyle = {
  look: "bubbles",
  list: "chats",
  floatingPanel: true,
  folders: true,
  wallpaper: "stationery",
  tint: "theme",
  patternStrength: 50,
  bubbleRadius: 20,
  tails: true,
  messageScale: 100,
  motion: true,
  accent: null,
  morseText: "depesche",
};

export const PATTERN_STRENGTH_RANGE = { min: 0, max: 100 } as const;
export const BUBBLE_RADIUS_RANGE = { min: 4, max: 22 } as const;
export const MESSAGE_SCALE_RANGE = { min: 85, max: 140 } as const;
const MORSE_TEXT_MAX_LENGTH = 40;

const STORAGE_KEY = "depesche:chat-style:v2";
/** Kept the old default corners in every saved style, so only the rest carries over. */
const OLD_STORAGE_KEY = "depesche:chat-style:v1";

const oneOf = <T extends string>(value: unknown, options: ReadonlyArray<T>, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;
const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const inRange = (value: unknown, range: { min: number; max: number }, fallback: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(range.max, Math.max(range.min, Math.round(value)))
    : fallback;

/** Reads each setting on its own, so one bad value never resets the others. */
export function parseChatStyle(value: unknown): ChatStyle {
  const stored = (typeof value === "object" && value !== null ? value : {}) as Record<
    string,
    unknown
  >;
  const base = DEFAULT_CHAT_STYLE;
  return {
    // Up to 0.1.20 the look without bubbles was called "minimal".
    look: stored.look === "minimal" ? "clean" : oneOf(stored.look, ["bubbles", "clean"], base.look),
    list: oneOf(stored.list, ["chats", "cards"], base.list),
    floatingPanel: flag(stored.floatingPanel, base.floatingPanel),
    folders: flag(stored.folders, base.folders),
    wallpaper: oneOf(
      stored.wallpaper,
      ["stationery", "morse", "blueprint", "plain"],
      base.wallpaper,
    ),
    tint: oneOf(stored.tint, ["theme", "meadow", "lagoon", "dusk", "peach", "graphite"], base.tint),
    patternStrength: inRange(stored.patternStrength, PATTERN_STRENGTH_RANGE, base.patternStrength),
    bubbleRadius: inRange(stored.bubbleRadius, BUBBLE_RADIUS_RANGE, base.bubbleRadius),
    tails: flag(stored.tails, base.tails),
    messageScale: inRange(stored.messageScale, MESSAGE_SCALE_RANGE, base.messageScale),
    motion: flag(stored.motion, base.motion),
    accent:
      typeof stored.accent === "string" && /^#[0-9a-f]{6}$/i.test(stored.accent)
        ? stored.accent.toLowerCase()
        : base.accent,
    morseText:
      typeof stored.morseText === "string"
        ? stored.morseText.slice(0, MORSE_TEXT_MAX_LENGTH)
        : base.morseText,
  };
}

function readStoredChatStyle(): ChatStyle {
  if (typeof window === "undefined") return DEFAULT_CHAT_STYLE;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null) return parseChatStyle(JSON.parse(stored));
    const old: unknown = JSON.parse(window.localStorage.getItem(OLD_STORAGE_KEY) ?? "null");
    return { ...parseChatStyle(old), bubbleRadius: DEFAULT_CHAT_STYLE.bubbleRadius };
  } catch {
    return DEFAULT_CHAT_STYLE;
  }
}

/** Black or white, whichever is easier to read on the accent (WCAG relative luminance). */
export function readableOn(hex: string): "#ffffff" | "#0b0f14" {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.055 ? "#ffffff" : "#0b0f14";
}

let current = readStoredChatStyle();
const listeners = new Set<() => void>();

function applyChatStyle(style: ChatStyle): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (!root?.style) return;
  root.dataset.chatLook = style.look;
  root.dataset.chatList = style.list;
  root.dataset.chatWallpaper = style.wallpaper;
  root.dataset.chatTint = style.tint;
  root.toggleAttribute("data-chat-tails", style.tails);
  root.toggleAttribute("data-dp-motion", style.motion);
  root.toggleAttribute("data-chat-accent", style.accent !== null);
  const pattern = wallpaperPattern(style.wallpaper, style.morseText);
  const variables: Record<string, string | null> = {
    "--dp-pattern-light": pattern && `url("${pattern.light}")`,
    "--dp-pattern-dark": pattern && `url("${pattern.dark}")`,
    "--dp-pattern-size": pattern && `${pattern.width}px ${pattern.height}px`,
    "--dp-pattern-height": pattern && `${pattern.height}px`,
    "--dp-pattern-opacity": `${style.patternStrength}%`,
    "--dp-bubble-radius": `${style.bubbleRadius}px`,
    "--dp-message-scale": `${style.messageScale / 100}`,
    "--dp-accent": style.accent,
    "--dp-accent-foreground": style.accent && readableOn(style.accent),
  };
  for (const [name, value] of Object.entries(variables)) {
    if (value === null) root.style.removeProperty(name);
    else root.style.setProperty(name, value);
  }
}

function setCurrent(next: ChatStyle): void {
  current = next;
  applyChatStyle(next);
  for (const listener of listeners) listener();
}

export function updateChatStyle(patch: Partial<ChatStyle>): void {
  setCurrent(parseChatStyle({ ...current, ...patch }));
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage can be full or blocked; the style still applies until the app closes.
  }
}

/** The current style, for code that runs outside React. */
export const readChatStyle = (): ChatStyle => current;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useChatStyle(): ChatStyle {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULT_CHAT_STYLE,
  );
}

applyChatStyle(current);
if (typeof window !== "undefined") {
  window.addEventListener?.("storage", (event) => {
    if (event.key === STORAGE_KEY) setCurrent(readStoredChatStyle());
  });
}
