import type { Storefront } from "@t3tools/contracts/websplainer";
import { mixHex, readableOn } from "@t3tools/shared/storefrontColor";
import type { StorefrontLook } from "@t3tools/shared/websplainer";

import { emblem } from "../page/art";
import { h, tween } from "../page/dom";
import type { OrderSound } from "./orderSound";

const SETTLE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const FOLD = "cubic-bezier(0.5, 0, 0.2, 1.18)";
const DROP = "cubic-bezier(0.7, 0, 0.9, 0.6)";

export interface OrderScene {
  readonly root: HTMLElement;
  readonly storefront: Storefront;
  readonly look: StorefrontLook;
  /** Where the order button is, for the colour to spread from. */
  readonly origin: { readonly x: number; readonly y: number };
  /** The order number once the server has it, or null when the order failed. */
  readonly placed: Promise<string | null>;
  /** The order is placed and the page is covered, so what follows can take its place unseen. */
  readonly onPlaced: () => void;
  readonly labels: { readonly packing: string; readonly placed: string };
  readonly still: boolean;
  readonly sound: OrderSound;
  readonly signal: AbortSignal;
}

/** Bits of the parcel's own paper, thrown up by the stamp. They fall, fade and are gone. */
function burst(canvas: HTMLCanvasElement, from: DOMRect, colors: ReadonlyArray<string>) {
  const scale = devicePixelRatio;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  if (!context) return;
  const box = canvas.getBoundingClientRect();
  const pieces = Array.from({ length: 64 }, (_, index) => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 160 + Math.random() * 520;
    return {
      x: from.left - box.left + from.width / 2 + Math.cos(angle) * from.width * 0.22,
      y: from.top - box.top + from.height * 0.34 + Math.sin(angle) * from.height * 0.14,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.55 - 260 - Math.random() * 260,
      size: 3 + Math.random() * 7,
      turn: Math.random() * 6,
      spin: (Math.random() - 0.5) * 14,
      shape: index % 3,
      color: colors[index % colors.length]!,
    };
  });
  let last = 0;
  const length = 1.7;
  tween(length * 1000, (progress) => {
    const now = progress * length;
    const step = now - last;
    last = now;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    if (progress >= 1) return;
    context.globalAlpha = Math.min(1, (1 - progress) * 2.4);
    for (const piece of pieces) {
      const drag = Math.exp(-1.9 * step);
      piece.vx *= drag;
      piece.vy = piece.vy * drag + 1_050 * step;
      piece.x += piece.vx * step;
      piece.y += piece.vy * step;
      piece.turn += piece.spin * step;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.turn);
      // Turning paper shows its edge.
      context.scale(1, Math.abs(Math.cos(piece.turn * 1.3)));
      context.fillStyle = piece.color;
      context.beginPath();
      if (piece.shape === 0) context.rect(-piece.size / 2, -piece.size, piece.size, piece.size * 2);
      else if (piece.shape === 1) context.arc(0, 0, piece.size * 0.6, 0, Math.PI * 2);
      else {
        context.moveTo(-piece.size, piece.size * 0.7);
        context.lineTo(0, -piece.size);
        context.lineTo(piece.size, piece.size * 0.7);
      }
      context.fill();
      context.restore();
    }
  });
}

/**
 * Packs the product into a parcel, stamps it with the order number and hands over to the page
 * underneath. The stamp waits for the server: nothing looks ordered before it is.
 * Resolves with false when the order failed.
 */
export async function playOrder(scene: OrderScene): Promise<boolean> {
  const { root, storefront, look, origin, sound, labels, still, signal } = scene;
  const { paper, ink, accent, second } = look;
  const ground = accent;
  const onGround = readableOn(ink, ground, 4.5);

  const face = (name: string, shade: number, ...children: ReadonlyArray<Node>) =>
    h(
      "div",
      { class: `ws-face ws-${name}`, style: { background: mixHex(paper, ink, shade) } },
      ...children,
    );
  const product = h(
    "div",
    { class: "ws-product", style: { background: paper } },
    emblem(storefront),
  );
  const number = h("b");
  const label = h(
    "div",
    { class: "ws-label", style: { background: paper, color: ink } },
    emblem(storefront),
    h("span", {}, h("span", { text: storefront.name }), number),
  );
  const tape = h("i", { class: "ws-tape", style: { background: mixHex(accent, paper, 0.4) } });
  const lid = face(
    "lid",
    0.02,
    h("div", { class: "ws-top", style: { background: paper } }, tape, label),
  );
  const back = face("back", 0.2, lid);
  const walls = [
    { element: back, axis: "X", to: -90 },
    { element: face("left", 0.16), axis: "Y", to: 90 },
    { element: face("right", 0.1), axis: "Y", to: -90 },
    { element: face("front", 0.2), axis: "X", to: 90 },
  ];
  const shadow = h("i", { class: "ws-shadow" });
  const box = h(
    "div",
    { class: "ws-box" },
    shadow,
    face("floor", 0.26),
    ...walls.map(({ element }) => element),
    product,
  );
  const camera = h("div", { class: "ws-camera" }, box);
  const words = h("p", { class: "ws-words", role: "status", text: labels.packing });
  const pieces = h("canvas", { class: "ws-pieces" });
  root.style.background = ground;
  root.style.color = onGround;
  for (const [name, value] of Object.entries({ paper, ink, accent, second })) {
    root.style.setProperty(`--${name}`, value);
  }
  root.replaceChildren(h("div", { class: "ws-view" }, camera), words, pieces);

  const running = new Set<Animation>();
  let skipped = false;
  const run = (
    element: Element,
    keyframes: ReadonlyArray<Keyframe>,
    duration: number,
    easing = SETTLE,
    delay = 0,
  ) => {
    const animation = element.animate([...keyframes], {
      duration: still ? 1 : duration,
      delay: still ? 0 : delay,
      easing,
      fill: "both",
    });
    if (skipped) animation.finish();
    running.add(animation);
    return animation.finished.then(
      () => running.delete(animation),
      () => false,
    );
  };
  const wait = (duration: number) =>
    run(pieces, [{ visibility: "visible" }, { visibility: "visible" }], duration);
  const skip = () => {
    skipped = true;
    for (const animation of running) animation.finish();
  };
  signal.addEventListener("abort", skip);
  if (signal.aborted) skip();

  sound.sweep();
  const { width, height } = root.getBoundingClientRect();
  const reach = Math.hypot(
    Math.max(origin.x, width - origin.x),
    Math.max(origin.y, height - origin.y),
  );
  const at = `at ${origin.x}px ${origin.y}px`;
  const flat = "rotateX(0deg) rotateZ(0deg)";
  const tilted = "rotateX(57deg) rotateZ(-38deg)";
  const closedWall = (axis: string, to: number) => `rotate${axis}(${to}deg)`;

  if (still) {
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: "backwards" });
  } else {
    void run(
      root,
      [{ clipPath: `circle(0px ${at})` }, { clipPath: `circle(${reach}px ${at})` }],
      760,
      "cubic-bezier(0.6, 0, 0.2, 1)",
    );
  }
  const sheets = [...camera.querySelectorAll<HTMLElement>(".ws-face")];
  // Not by opacity: that would flatten the lid into the wall it hangs on.
  const clear = { backgroundColor: "transparent" };
  for (const sheet of sheets) void run(sheet, [clear, clear], 1);
  for (const part of [shadow, label]) void run(part, [{ opacity: 0 }, { opacity: 0 }], 1);
  void run(tape, [{ transform: "scaleY(0)" }, { transform: "scaleY(0)" }], 1);
  void run(camera, [{ transform: flat }, { transform: flat }], 1);
  void run(
    product,
    [
      { transform: "scale(0.2)", opacity: 0 },
      { transform: "scale(1)", opacity: 1 },
    ],
    620,
    SETTLE,
    160,
  );
  // The sign of the product comes together from its parts.
  await Promise.all(
    [...product.querySelectorAll(".emblem-part")].map((part, index, all) => {
      const angle = (index / all.length) * Math.PI * 2 + 0.6;
      const away = `translate(${(Math.cos(angle) * 46).toFixed(1)}px, ${(Math.sin(angle) * 46).toFixed(1)}px)`;
      return run(
        part,
        [
          { transform: `${away} rotate(${index % 2 === 0 ? -70 : 70}deg) scale(0.3)`, opacity: 0 },
          { transform: "translate(0px, 0px) rotate(0deg) scale(1)", opacity: 1 },
        ],
        820,
        SETTLE,
        280 + index * 70,
      );
    }),
  );

  // The flat carton slides under it while the view tips over.
  void run(
    camera,
    [{ transform: flat }, { transform: tilted }],
    980,
    "cubic-bezier(0.5, 0, 0.1, 1)",
  );
  void run(
    product,
    [{ transform: "translateZ(0px) scale(1)" }, { transform: "translateZ(210px) scale(0.72)" }],
    980,
    "cubic-bezier(0.5, 0, 0.1, 1)",
  );
  void run(shadow, [{ opacity: 0 }, { opacity: 0.22 }], 700, SETTLE, 300);
  await Promise.all(
    sheets.map((sheet, index) =>
      run(
        sheet,
        [clear, { backgroundColor: sheet.style.backgroundColor }],
        260,
        "ease-out",
        200 + index * 60,
      ),
    ),
  );
  await run(
    product,
    [{ transform: "translateZ(210px) scale(0.72)" }, { transform: "translateZ(6px) scale(0.72)" }],
    620,
    "cubic-bezier(0.6, 0, 0.3, 1)",
  );
  await Promise.all(
    walls.map(async ({ element, axis, to }, index) => {
      const folding = run(
        element,
        [{ transform: closedWall(axis, 0) }, { transform: closedWall(axis, to) }],
        560,
        FOLD,
        index * 95,
      );
      await wait(index * 95 + 240);
      if (!still && !skipped) sound.fold();
      await folding;
    }),
  );

  const placedNumber = await scene.placed;
  if (placedNumber === null) {
    await run(root, [{ opacity: 1 }, { opacity: 0 }], 320, "ease-out");
    signal.removeEventListener("abort", skip);
    return false;
  }
  scene.onPlaced();
  number.textContent = placedNumber;
  void run(lid, [{ transform: "rotateX(0deg)" }, { transform: "rotateX(-90deg)" }], 520, FOLD);
  await wait(330);
  if (!still && !skipped) sound.fold();
  void run(product, [{ opacity: 1 }, { opacity: 0 }], 1, "linear", 200);
  await run(tape, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], 380, SETTLE, 160);
  await run(
    label,
    [
      { transform: "translateZ(420px) scale(1.5) rotate(8deg)", opacity: 0 },
      { transform: "translateZ(260px) scale(1.3) rotate(4deg)", opacity: 1, offset: 0.4 },
      { transform: "translateZ(1px) scale(1) rotate(-3deg)", opacity: 1 },
    ],
    300,
    DROP,
  );
  if (!still && !skipped) {
    sound.stamp();
    burst(pieces, box.getBoundingClientRect(), [paper, ink, second, mixHex(accent, paper, 0.45)]);
  }
  words.textContent = labels.placed;
  void run(
    words,
    [
      { opacity: 0, transform: "translateY(0.8rem)" },
      { opacity: 1, transform: "none" },
    ],
    520,
  );
  void run(
    box,
    [
      { transform: "scale3d(1, 1, 1)" },
      { transform: "scale3d(1.05, 1.05, 0.84)", offset: 0.18 },
      { transform: "scale3d(0.985, 0.985, 1.05)", offset: 0.46 },
      { transform: "scale3d(1, 1, 1)" },
    ],
    620,
    "ease-out",
  );
  await wait(260);
  if (!still && !skipped) sound.chime();
  await wait(still ? 900 : 1_350);

  // The parcel leaves, and its colour opens onto the page that follows it.
  void run(words, [{ opacity: 1 }, { opacity: 0 }], 260, "ease-in");
  void run(
    camera,
    [
      { translate: "0 0", scale: "1" },
      { translate: "0 2rem", scale: "0.98", offset: 0.24 },
      { translate: "0 -90vh", scale: "0.7" },
    ],
    820,
    "cubic-bezier(0.6, 0, 0.5, 1)",
  );
  await run(
    root,
    still
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 100% 0)" }],
    still ? 200 : 700,
    "cubic-bezier(0.7, 0, 0.2, 1)",
    still ? 0 : 380,
  );
  signal.removeEventListener("abort", skip);
  return true;
}
