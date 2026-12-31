/** Hand-drawn wallpaper tiles. Each is one static SVG, so a chat costs nothing extra to repaint. */

export interface WallpaperPattern {
  readonly light: string;
  readonly dark: string;
  readonly width: number;
  readonly height: number;
}

const MORSE: Readonly<Record<string, string>> = {
  a: ".-",
  b: "-...",
  c: "-.-.",
  d: "-..",
  e: ".",
  f: "..-.",
  g: "--.",
  h: "....",
  i: "..",
  j: ".---",
  k: "-.-",
  l: ".-..",
  m: "--",
  n: "-.",
  o: "---",
  p: ".--.",
  q: "--.-",
  r: ".-.",
  s: "...",
  t: "-",
  u: "..-",
  v: "...-",
  w: ".--",
  x: "-..-",
  y: "-.--",
  z: "--..",
  ä: ".-.-",
  ö: "---.",
  ü: "..--",
  ß: "...--..",
  0: "-----",
  1: ".----",
  2: "..---",
  3: "...--",
  4: "....-",
  5: ".....",
  6: "-....",
  7: "--...",
  8: "---..",
  9: "----.",
  ".": ".-.-.-",
  ",": "--..--",
  "?": "..--..",
  "/": "-..-.",
  "-": "-....-",
  "@": ".--.-.",
};

/** Letters become groups of "." and "-"; characters without a code are skipped. */
export function toMorse(text: string): string[][] {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((word) => [...word].flatMap((letter) => MORSE[letter] ?? []))
    .filter((word) => word.length > 0);
}

// Correspondence and code, drawn on a 48-unit grid: envelopes, stamps, quills and braces.
const DOODLES: ReadonlyArray<string> = [
  // Envelope
  "M6 14h36v22H6zM6 15l18 13 18-13",
  // Braces
  "M18 10c-6 0-6 3-6 7s0 7-5 7c5 0 5 3 5 7s0 7 6 7M30 10c6 0 6 3 6 7s0 7 5 7c-5 0-5 3-5 7s0 7-6 7",
  // Stamp
  "M10 10h4a3 3 0 0 0 6 0h8a3 3 0 0 0 6 0h4v28h-4a3 3 0 0 0-6 0h-8a3 3 0 0 0-6 0h-4zM18 29l5-7 4 5 3-3 3 5z",
  // Branch
  "M15 14a3 3 0 1 0 0-.1M15 17v17M15 40a3 3 0 1 0 0-.1M33 14a3 3 0 1 0 0-.1M33 17c0 9-18 6-18 15",
  // Terminal
  "M7 11h34v26H7zM13 19l5 5-5 5M22 30h10",
  // Quill
  "M38 8C22 10 13 22 12 38M12 38c14 0 24-10 26-30M12 38l-3 4M18 28h11M22 21h11",
  // Coffee cup
  "M11 20h22v10a8 8 0 0 1-8 8h-6a8 8 0 0 1-8-8zM33 23h3a4 4 0 0 1 0 8h-3M18 8c-2 3 2 4 0 7M26 8c-2 3 2 4 0 7",
  // Telegraph key
  "M6 37h36M12 37v-6h24v6M14 26l24-6M20 31v-6M38 20a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  // Bug
  "M17 20a7 7 0 0 1 14 0v10a7 7 0 0 1-14 0zM24 15v22M17 20l-7-4M17 26H9M17 32l-7 4M31 20l7-4M31 26h8M31 32l7 4M20 13l-3-4M28 13l3-4",
  // Speech bubble
  "M8 10h32v20H22l-8 8v-8H8zM15 18h18M15 23h11",
  // Key
  "M20 20a7 7 0 1 0-7 7 7 7 0 0 0 7-7zM18 25l17 14M30 35l4-4M26 31l4-4",
  // Wax seal
  "M24 9l4 3 5-1 2 5 4 3-2 5 2 5-4 3-2 5-5-1-4 3-4-3-5 1-2-5-4-3 2-5-2-5 4-3 2-5 5 1zM19 24l4 4 7-8",
];

const dataUri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

function paint(width: number, height: number, body: string): WallpaperPattern {
  const tile = (color: string) =>
    dataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`,
    );
  return { light: tile("#1b3a24"), dark: tile("#ffffff"), width, height };
}

function stationery(): WallpaperPattern {
  // Both counts share no factor with the drawings' step, so equal ones never line up.
  const columns = 9;
  const rows = 8;
  const cell = 54;
  const width = columns * cell;
  let body = "";
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const mix = column * 47 + row * 83;
      const doodle = DOODLES[(column * 5 + row * 7) % DOODLES.length];
      const angle = (mix % 64) - 32;
      const scale = 0.56 + (mix % 5) * 0.055;
      const x = column * cell + (row % 2) * (cell / 2) + ((mix * 7) % 11);
      const y = row * cell + ((mix * 5) % 13);
      const turn = `rotate(${angle} 24 24) scale(${scale.toFixed(2)})`;
      // Drawn again on the other side where it crosses the tile's edge.
      for (const wrapped of x + cell > width ? [x, x - width] : [x])
        body += `<path transform="translate(${wrapped} ${y}) ${turn}" d="${doodle}"/>`;
    }
  }
  return paint(width, rows * cell + 12, body);
}

function morse(text: string): WallpaperPattern | null {
  const words = toMorse(text);
  if (words.length === 0) return null;
  const unit = 5;
  let x = unit * 2;
  let row = "";
  for (const word of words) {
    for (const letter of word) {
      for (const mark of letter) {
        const length = mark === "-" ? unit * 3 : 0;
        row += `M${x} 0h${length || 0.01}`;
        x += length + unit * 2;
      }
      x += unit * 2;
    }
    x += unit * 4;
  }
  const width = Math.max(x, 60);
  const lineHeight = 26;
  const rows = 6;
  let body = "";
  for (let index = 0; index < rows; index++) {
    const shift = Math.round((width / rows) * index);
    const y = lineHeight * index + lineHeight / 2;
    // Drawn twice so a shifted line wraps around the tile's edge.
    body += `<path stroke-width="3.4" d="${row}" transform="translate(${shift} ${y})"/>`;
    if (shift > 0)
      body += `<path stroke-width="3.4" d="${row}" transform="translate(${shift - width} ${y})"/>`;
  }
  return paint(width, lineHeight * rows, body);
}

function blueprint(): WallpaperPattern {
  const size = 96;
  let body = "";
  for (let offset = 0; offset < size; offset += 24) {
    body += `<path stroke-width="${offset === 0 ? 1 : 0.4}" d="M${offset + 0.5} 0V${size}M0 ${offset + 0.5}H${size}"/>`;
  }
  return paint(size, size, `${body}<path d="M44.5 48.5h8M48.5 44.5v8"/>`);
}

export function wallpaperPattern(
  kind: "stationery" | "morse" | "blueprint" | "plain",
  morseText: string,
): WallpaperPattern | null {
  switch (kind) {
    case "stationery":
      return stationery();
    case "morse":
      return morse(morseText);
    case "blueprint":
      return blueprint();
    case "plain":
      return null;
  }
}
