type Child = Node | string | null | undefined | false;

interface Props {
  readonly class?: string;
  readonly text?: string;
  readonly style?: Readonly<Record<string, string | number>>;
  readonly on?: {
    readonly [Type in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[Type]) => void;
  };
  readonly [attribute: string]: unknown;
}

function apply(element: Element & ElementCSSInlineStyle, props: Props, children: readonly Child[]) {
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") element.setAttribute("class", String(value));
    else if (key === "text") element.textContent = String(value);
    else if (key === "style") {
      for (const [name, part] of Object.entries(value as Record<string, string | number>)) {
        element.style.setProperty(name, String(part));
      }
    } else if (key === "on") {
      for (const [type, listener] of Object.entries(value as Record<string, EventListener>)) {
        element.addEventListener(type, listener);
      }
    } else element.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child) element.append(child);
}

/** Everything a model wrote goes in as text. No part of the page ever parses it as markup. */
export function h<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  props: Props = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  apply(element, props, children);
  return element;
}

export function s<Tag extends keyof SVGElementTagNameMap>(
  tag: Tag,
  props: Props = {},
  ...children: readonly Child[]
): SVGElementTagNameMap[Tag] {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  apply(element, props, children);
  return element;
}

export type Random = () => number;

/** The same seed always draws the same thing. */
export function random(seed: number): Random {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function hash(text: string): number {
  let value = 2_166_136_261;
  for (let index = 0; index < text.length; index += 1) {
    value = Math.imul(value ^ text.charCodeAt(index), 16_777_619);
  }
  return value >>> 0;
}

let calm = false;
export const setReducedMotion = (value: boolean) => {
  calm = value;
};
export const reducedMotion = () => calm;

export const EASE = "cubic-bezier(.2,.8,.2,1)";

export function animate(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
  return calm ? null : element.animate(frames, { easing: EASE, fill: "backwards", ...options });
}

/** Moves children from where they were to where a change put them. */
export function flip(parent: Element, change: () => void) {
  const before = new Map(
    [...parent.querySelectorAll("[data-flip]")].map((child) => [
      child,
      child.getBoundingClientRect(),
    ]),
  );
  change();
  for (const [child, from] of before) {
    const to = child.getBoundingClientRect();
    const x = from.left - to.left;
    const y = from.top - to.top;
    if (x === 0 && y === 0) continue;
    animate(child, [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], {
      duration: 420,
    });
  }
}

/** Calls `step` with 0 to 1 over `duration`, then stops. Ends at once without motion. */
export function tween(duration: number, step: (progress: number) => void, done?: () => void) {
  if (calm) {
    step(1);
    done?.();
    return () => {};
  }
  let frame = 0;
  const start = performance.now();
  const tick = (now: number) => {
    const progress = Math.min(1, (now - start) / duration);
    step(progress);
    if (progress < 1) frame = requestAnimationFrame(tick);
    else done?.();
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

/** Runs once when `element` is first seen. */
export function onSeen(element: Element, run: () => void, threshold = 0.35) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      run();
    },
    { threshold },
  );
  observer.observe(element);
}
