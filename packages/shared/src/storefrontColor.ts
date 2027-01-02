// Colour arithmetic for product pages. It has no imports, because the page renderer bundles it.

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export function parseHex(value: string): Rgb | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const digits = match[1]!;
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits;
  const number = Number.parseInt(full, 16);
  return { r: number >> 16, g: (number >> 8) & 255, b: number & 255 };
}

export const toHex = ({ r, g, b }: Rgb): string =>
  `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;

const rgb = (hex: string): Rgb => parseHex(hex) ?? { r: 0, g: 0, b: 0 };

/** `amount` 0 keeps `from`, 1 gives `to`. */
export function mixHex(from: string, to: string, amount: number): string {
  const a = rgb(from);
  const b = rgb(to);
  const part = (x: number, y: number) => x + (y - x) * amount;
  return toHex({ r: part(a.r, b.r), g: part(a.g, b.g), b: part(a.b, b.b) });
}

/** WCAG relative luminance, 0 for black and 1 for white. */
export function luminance(hex: string): number {
  const { r, g, b } = rgb(hex);
  const channel = (value: number) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Moves `color` towards black or white until it is readable on `background`. */
export function readableOn(color: string, background: string, ratio = 4.5): string {
  const target =
    contrast("#ffffff", background) > contrast("#000000", background) ? "#ffffff" : "#000000";
  for (let amount = 0; amount < 1; amount += 0.08) {
    const candidate = mixHex(color, target, amount);
    if (contrast(candidate, background) >= ratio) return candidate;
  }
  return target;
}

export const isDark = (hex: string) => luminance(hex) < 0.2;
