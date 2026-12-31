import type { CSSProperties, ReactNode } from "react";

// Light, body and shade of each seal, dark enough in the body for white initials.
const AVATAR_GRADIENTS = [
  ["#ff9d7a", "#e8505f", "#b8325f"],
  ["#ffc765", "#d9772b", "#a94a1f"],
  ["#a4adff", "#6350e0", "#4531ab"],
  ["#8edc86", "#2f9458", "#16694a"],
  ["#5fded4", "#148499", "#0d5b7a"],
  ["#7cc8ff", "#1f78cc", "#1a4f9c"],
  ["#eba6f2", "#a947c4", "#742b96"],
  ["#ff9fc0", "#d1437f", "#96286a"],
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
export function avatarGradient(key: string): readonly [string, string, string] {
  return AVATAR_GRADIENTS[hashOf(key) % AVATAR_GRADIENTS.length]!;
}

const rosettes = new Map<number, string>();

/** The engraved rosette of a postage stamp. Its petals and depth come from the key. */
export function avatarRosette(key: string): string {
  const seed = Math.floor(hashOf(key) / AVATAR_GRADIENTS.length) % 60;
  const known = rosettes.get(seed);
  if (known) return known;
  const petals = 5 + (seed % 6);
  const depth = 0.16 + (Math.floor(seed / 6) % 5) * 0.045;
  const turn = Math.floor(seed / 30) * (Math.PI / petals);
  const rings = [47, 39, 31].map((radius, ring) => {
    const steps = petals * 10;
    const points = Array.from({ length: steps }, (_, step) => {
      const angle = (step / steps) * Math.PI * 2;
      const wave = Math.cos(petals * angle + turn + (ring * Math.PI) / 2);
      const distance = radius * (1 - depth / 2 + (depth / 2) * wave);
      return `${(50 + distance * Math.cos(angle)).toFixed(1)} ${(50 + distance * Math.sin(angle)).toFixed(1)}`;
    });
    return `M${points.join("L")}Z`;
  });
  const path = rings.join("");
  rosettes.set(seed, path);
  return path;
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
  /** Draws a ring that travels around the seal; it opens and fades once the work is done. */
  working?: boolean;
  /** A small badge on the lower edge, where a messenger shows who is online. */
  children?: ReactNode;
}) {
  const [light, body, shade] = avatarGradient(colorKey);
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
          "--dp-avatar-light": light,
          "--dp-avatar-body": body,
          "--dp-avatar-shade": shade,
        } as CSSProperties
      }
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" fill="none">
        <path
          d={avatarRosette(colorKey)}
          stroke="currentColor"
          strokeOpacity={0.26}
          strokeWidth={1.4}
        />
      </svg>
      <span className="relative">{avatarLetters(name) || "·"}</span>
      {children}
    </span>
  );
}
