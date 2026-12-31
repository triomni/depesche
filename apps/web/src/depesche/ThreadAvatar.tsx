import type { CSSProperties, ReactNode } from "react";

// Top and bottom of each circle, deep enough at the bottom for white initials.
const AVATAR_GRADIENTS = [
  ["#ff8f6b", "#e5485a"],
  ["#f7b955", "#d9772b"],
  ["#8f9bff", "#6350e0"],
  ["#7fd07a", "#2f9e57"],
  ["#4fd3cf", "#1691a3"],
  ["#66bdfa", "#1f7fd6"],
  ["#e095ee", "#b14bc9"],
] as const;

/** The same key always gets the same color, on every device. */
export function avatarGradient(key: string): readonly [string, string] {
  let hash = 0;
  for (const character of key) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]!;
}

const segments = (text: string) =>
  Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
    ({ segment }) => segment,
  );

/** Up to two letters: the first of the first two words, as in "wetter-app" → "WA". */
export function avatarInitials(name: string): string {
  const words = name
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .split(/[^\p{L}\p{N}\p{Extended_Pictographic}]+/u)
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => segments(word)[0] ?? "")
    .join("")
    .toLocaleUpperCase();
}

export function ThreadAvatar({
  colorKey,
  name,
  size = 50,
  children,
}: {
  colorKey: string;
  name: string;
  size?: number;
  /** A small badge on the lower edge, where a messenger shows who is online. */
  children?: ReactNode;
}) {
  const [from, to] = avatarGradient(colorKey);
  return (
    <span
      aria-hidden
      data-dp="avatar"
      style={
        {
          width: size,
          height: size,
          fontSize: Math.round(size * 0.38),
          "--dp-avatar-from": from,
          "--dp-avatar-to": to,
        } as CSSProperties
      }
    >
      {avatarInitials(name) || "·"}
      {children}
    </span>
  );
}
