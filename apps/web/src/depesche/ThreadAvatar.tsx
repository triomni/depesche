import type { CSSProperties, ReactNode } from "react";

// Flat inks, each dark enough for white initials.
const AVATAR_COLORS = [
  "#c04f45",
  "#a8671a",
  "#5a57b8",
  "#3b7f52",
  "#1d7a88",
  "#2d6fae",
  "#85509b",
  "#b0486f",
] as const;

const hashOf = (key: string) => {
  let hash = 0;
  for (const character of key) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  // Mixed, so keys that differ in one character still look nothing alike.
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return (hash ^ (hash >>> 16)) >>> 0;
};

/** The same key always gets the same color, on every device. */
export function avatarColor(key: string): string {
  return AVATAR_COLORS[hashOf(key) % AVATAR_COLORS.length]!;
}

const segments = (text: string) =>
  Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
    ({ segment }) => segment,
  );

/** The first two letters of a chat's name: "Timer app" becomes "TI". Emoji count as letters. */
export function avatarLetters(name: string): string {
  return segments(name)
    .filter((segment) => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(segment))
    .slice(0, 2)
    .join("")
    .toLocaleUpperCase();
}

export function ThreadAvatar({
  colorKey,
  name,
  size = 52,
  working = false,
  children,
}: {
  colorKey: string;
  name: string;
  size?: number;
  /** Draws a ring that travels around the avatar; it opens and fades once the work is done. */
  working?: boolean;
  /** A small badge on the lower edge, where a messenger shows who is online. */
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden
      data-dp="avatar"
      data-working={working || undefined}
      style={
        {
          width: size,
          height: size,
          fontSize: Math.round(size * 0.38),
          "--dp-avatar-ink": avatarColor(colorKey),
        } as CSSProperties
      }
    >
      <span>{avatarLetters(name) || "?"}</span>
      {children}
    </span>
  );
}
