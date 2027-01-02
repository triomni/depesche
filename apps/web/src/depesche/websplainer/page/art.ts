import type { Storefront, StorefrontDirection } from "@t3tools/contracts/websplainer";

import { hash, h, random, type Random, s, tween } from "./dom.ts";

const TONE = {
  ink: "var(--ink)",
  accent: "var(--accent)",
  second: "var(--second)",
  paper: "var(--paper)",
};

export function emblem(storefront: Storefront, className = "emblem"): SVGSVGElement {
  return s(
    "svg",
    { class: className, viewBox: "0 0 64 64", "aria-hidden": "true" },
    ...storefront.emblem.map(({ d, tone }, index) =>
      s("path", { d, fill: TONE[tone], style: { "--i": index }, class: "emblem-part" }),
    ),
  );
}

/** A picture for content that would have one in the finished product. */
export function artwork(text: string): SVGSVGElement {
  const next = random(hash(text));
  const colors = ["var(--accent)", "var(--second)", "var(--ink)", "var(--tint-3)", "var(--tint-2)"];
  const color = () => colors[Math.floor(next() * colors.length)]!;
  const kind = Math.floor(next() * 4);
  const parts: SVGElement[] = [];
  if (kind === 0) {
    for (let index = 0; index < 5; index += 1) {
      parts.push(s("circle", { cx: 50, cy: 78, r: 74 - index * 14 - next() * 5, fill: color() }));
    }
  } else if (kind === 1) {
    for (let index = 0; index < 6; index += 1) {
      const top = 16 + index * 14;
      const bend = 8 + next() * 16;
      parts.push(
        s("path", {
          d: `M0 ${top}C25 ${top - bend} 45 ${top + bend} 100 ${top - bend / 2}V100H0Z`,
          fill: color(),
        }),
      );
    }
  } else if (kind === 2) {
    for (let index = 0; index < 16; index += 1) {
      const x = (index % 4) * 25;
      const y = Math.floor(index / 4) * 25;
      const shape =
        next() < 0.5
          ? s("path", { d: `M${x} ${y}h25a25 25 0 0 1-25 25Z`, fill: color() })
          : s("circle", { cx: x + 12.5, cy: y + 12.5, r: 5 + next() * 7, fill: color() });
      parts.push(shape);
    }
  } else {
    parts.push(s("circle", { cx: 30 + next() * 40, cy: 34, r: 15 + next() * 8, fill: color() }));
    for (let index = 0; index < 3; index += 1) {
      const peak = 15 + next() * 70;
      const top = 30 + index * 16 + next() * 8;
      parts.push(s("path", { d: `M-10 104L${peak} ${top}L110 104Z`, fill: color() }));
    }
  }
  return s(
    "svg",
    {
      class: "artwork",
      viewBox: "0 0 100 100",
      preserveAspectRatio: "xMidYMid slice",
      "aria-hidden": "true",
    },
    s("rect", { width: 100, height: 100, fill: "var(--tint-1)" }),
    ...parts,
  );
}

interface Motif {
  (
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
    progress: number,
    next: Random,
  ): void;
}

const TAU = Math.PI * 2;
const ease = (value: number) => 1 - (1 - Math.min(1, Math.max(0, value))) ** 3;

const MOTIFS: Record<StorefrontDirection["motif"], Motif> = {
  contours(context, width, height, progress, next) {
    const centers = Array.from(
      { length: 3 },
      () => [next() * width, next() * height, 0.6 + next()] as const,
    );
    for (const [cx, cy, size] of centers) {
      const wobble = Array.from({ length: 5 }, () => [next() * TAU, 0.04 + next() * 0.1] as const);
      for (let ring = 1; ring <= 13; ring += 1) {
        const shown = ease(progress * 1.6 - ring * 0.045);
        if (shown <= 0) continue;
        context.beginPath();
        for (let step = 0; step <= 90 * shown; step += 1) {
          const angle = (step / 90) * TAU;
          const bend = wobble.reduce(
            (sum, [phase, strength], index) =>
              sum + Math.sin(angle * (index + 1) + phase + ring * 0.07) * strength,
            1,
          );
          const radius = ring * width * 0.026 * size * bend;
          const x = cx + Math.cos(angle) * radius * 1.25;
          const y = cy + Math.sin(angle) * radius;
          if (step === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.stroke();
      }
    }
  },
  constellation(context, width, height, progress, next) {
    const points = Array.from(
      { length: 64 },
      () => [next() * width, next() * height, next()] as const,
    );
    const reach = width * 0.13;
    for (const [index, [x, y, size]] of points.entries()) {
      const shown = ease(progress * 1.7 - (x / width) * 0.7);
      if (shown <= 0) continue;
      for (const [x2, y2] of points.slice(index + 1)) {
        if (Math.hypot(x2 - x, y2 - y) > reach) continue;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + (x2 - x) * shown, y + (y2 - y) * shown);
        context.stroke();
      }
      context.beginPath();
      context.arc(x, y, (1.5 + size * 4) * shown, 0, TAU);
      context.fill();
    }
  },
  weave(context, width, height, progress) {
    const size = width / 26;
    context.lineWidth = size * 0.34;
    for (let row = -1; row * size < height + size; row += 1) {
      for (let column = -1; column * size < width + size; column += 1) {
        const shown = ease(
          progress * 1.8 - ((row * size) / height + (column * size) / width) * 0.4,
        );
        if (shown <= 0) continue;
        const over = (row + column) % 2 === 0;
        const x = column * size + size / 2;
        const y = row * size + size / 2;
        const half = (size * 0.46 * shown) / 1;
        context.beginPath();
        if (over) {
          context.moveTo(x - half, y);
          context.lineTo(x + half, y);
        } else {
          context.moveTo(x, y - half);
          context.lineTo(x, y + half);
        }
        context.stroke();
      }
    }
  },
  waves(context, width, height, progress, next) {
    const phase = next() * TAU;
    for (let line = 0; line < 30; line += 1) {
      const base = (line / 29) * height;
      const shown = ease(progress * 1.5 - line * 0.016);
      context.beginPath();
      for (let x = 0; x <= width * shown; x += 8) {
        const t = x / width;
        const swell =
          Math.sin(t * 7 + phase + line * 0.16) * Math.sin(t * Math.PI) * height * 0.055;
        const y = base + swell + Math.sin(t * 19 - line * 0.3) * height * 0.008;
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
  },
  blueprint(context, width, height, progress, next) {
    const unit = width / 40;
    const faint = context.globalAlpha;
    context.globalAlpha = faint * 0.45;
    for (let x = 0; x < width; x += unit) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height * ease(progress * 1.5 - (x / width) * 0.5));
      context.stroke();
    }
    for (let y = 0; y < height; y += unit) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width * ease(progress * 1.5 - (y / height) * 0.5), y);
      context.stroke();
    }
    context.globalAlpha = faint;
    context.lineWidth *= 1.6;
    for (let index = 0; index < 6; index += 1) {
      const x = Math.floor(next() * 36) * unit;
      const y = Math.floor((next() * height) / unit) * unit;
      const size = (3 + Math.floor(next() * 5)) * unit;
      const shown = ease(progress * 2 - 0.5 - index * 0.1);
      if (shown <= 0) continue;
      context.beginPath();
      if (index % 2 === 0) context.arc(x, y, size, -Math.PI / 2, -Math.PI / 2 + TAU * shown);
      else context.rect(x, y, size * 1.6 * shown, size * shown);
      context.stroke();
      context.beginPath();
      context.moveTo(x - unit / 2, y);
      context.lineTo(x + unit / 2, y);
      context.moveTo(x, y - unit / 2);
      context.lineTo(x, y + unit / 2);
      context.stroke();
    }
  },
  orbits(context, width, height, progress, next) {
    const cx = width * (0.3 + next() * 0.4);
    const cy = height * 0.55;
    const tilt = -0.5 + next();
    for (let ring = 1; ring <= 9; ring += 1) {
      const radius = ring * width * 0.075;
      const start = next() * TAU;
      const shown = ease(progress * 1.5 - ring * 0.05);
      context.beginPath();
      context.ellipse(cx, cy, radius, radius * 0.42, tilt, start, start + TAU * shown);
      context.stroke();
      const angle = start + TAU * shown;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.42;
      context.beginPath();
      context.arc(
        cx + x * Math.cos(tilt) - y * Math.sin(tilt),
        cy + x * Math.sin(tilt) + y * Math.cos(tilt),
        (3 + next() * 9) * shown,
        0,
        TAU,
      );
      context.fill();
    }
  },
  petals(context, width, height, progress, next) {
    for (let flower = 0; flower < 7; flower += 1) {
      const x = next() * width;
      const y = next() * height;
      const size = width * (0.06 + next() * 0.1);
      const count = 6 + Math.floor(next() * 6);
      const turn = next() * TAU;
      for (let petal = 0; petal < count; petal += 1) {
        const shown = ease(progress * 1.8 - flower * 0.08 - petal * 0.03);
        if (shown <= 0) continue;
        context.save();
        context.translate(x, y);
        context.rotate(turn + (petal / count) * TAU);
        context.beginPath();
        context.moveTo(0, 0);
        context.bezierCurveTo(
          size * 0.4,
          -size * 0.34 * shown,
          size * 0.9,
          -size * 0.2 * shown,
          size * shown,
          0,
        );
        context.bezierCurveTo(
          size * 0.9,
          size * 0.2 * shown,
          size * 0.4,
          size * 0.34 * shown,
          0,
          0,
        );
        context.stroke();
        context.restore();
      }
    }
  },
  blocks(context, width, height, progress, next) {
    const size = width / 22;
    const strong = context.globalAlpha;
    for (let y = height - size; y > -size; y -= size) {
      for (let x = 0; x < width; x += size) {
        const keep = next();
        const depth = y / height;
        if (keep > 0.12 + depth * 0.75) continue;
        const shown = ease(progress * 2 - (1 - depth) * 0.6 - keep * 0.3);
        if (shown <= 0) continue;
        context.globalAlpha = strong * (0.25 + next() * 0.75) * shown;
        const drop = (1 - shown) * size * 3;
        context.fillRect(x + 1, y - drop + 1, size - 2, size - 2);
      }
    }
    context.globalAlpha = strong;
  },
  halftone(context, width, height, progress, next) {
    const gap = width / 62;
    const fx = width * (0.15 + next() * 0.7);
    const fy = height * (0.1 + next() * 0.5);
    for (let row = 0; row * gap * 0.87 < height + gap; row += 1) {
      for (let column = 0; column * gap < width + gap; column += 1) {
        const x = column * gap + (row % 2) * (gap / 2);
        const y = row * gap * 0.87;
        const distance = Math.hypot(x - fx, y - fy) / width;
        const radius =
          gap * 0.62 * Math.max(0, 0.95 - distance * 1.5) * ease(progress * 1.7 - distance);
        if (radius < 0.4) continue;
        context.beginPath();
        context.arc(x, y, radius, 0, TAU);
        context.fill();
      }
    }
  },
  rays(context, width, height, progress, next) {
    const x = width * (0.2 + next() * 0.6);
    const y = height * 1.05;
    const length = Math.hypot(width, height) * 1.1;
    const count = 30;
    const strong = context.globalAlpha;
    for (let ray = 0; ray < count; ray += 1) {
      const angle = -Math.PI + (ray / count) * Math.PI;
      const spread = (Math.PI / count) * (0.22 + next() * 0.32);
      const shown = ease(progress * 1.7 - Math.abs(ray / count - 0.5) * 0.9);
      if (shown <= 0) continue;
      context.globalAlpha = strong * (0.45 + next() * 0.55);
      context.beginPath();
      context.moveTo(x, y);
      context.arc(x, y, length * shown, angle - spread, angle + spread);
      context.fill();
    }
    context.globalAlpha = strong;
  },
};

/** The drawing behind a page. It draws itself once, then rests and costs nothing. */
export function backdrop(storefront: Storefront) {
  const canvas = h("canvas", { class: "backdrop", "aria-hidden": "true" });
  const seed = hash(storefront.name);
  let progress = 0;
  let frame = 0;
  const draw = () => {
    frame = 0;
    const { clientWidth: width, clientHeight: height } = canvas;
    const context = canvas.getContext("2d");
    if (!context || width === 0 || height === 0) return;
    const scale = Math.min(2, devicePixelRatio);
    if (
      canvas.width !== Math.round(width * scale) ||
      canvas.height !== Math.round(height * scale)
    ) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    const { color } = getComputedStyle(canvas);
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = 1.4;
    context.lineCap = "round";
    MOTIFS[storefront.direction.motif](context, width, height, progress, random(seed));
  };
  /** For a new size or colour. */
  const redraw = () => {
    frame ||= requestAnimationFrame(draw);
  };
  const play = () =>
    tween(1_900, (value) => {
      progress = value;
      draw();
    });
  return { canvas, play, redraw };
}
