import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

import { observeResize } from "../lib/observeResize";
import { readChatStyle } from "./chatStyle";

/** A spring that settles with one barely visible overshoot. depesche.css has the same curve. */
const SPRING =
  "linear(0, 0.032, 0.109, 0.211, 0.323, 0.435, 0.54, 0.634, 0.716, 0.786, 0.843, 0.889, 0.925, 0.952, 0.973, 0.987, 0.997, 1.004, 1.008, 1.01, 1.011, 1.011, 1.01, 1.009, 1.008, 1.007, 1.005, 1.004, 1.003, 1.003, 1.002, 1.001, 1.001, 1.001, 1, 1, 1)";
/** Rows of the chat list change places with the spring that moves the open chat's highlight. */
export const listMotionTiming = (): KeyframeAnimationOptions =>
  readChatStyle().motion
    ? { duration: 460, easing: SPRING }
    : { duration: 150, easing: "ease-out" };

/** How recent a message must be to count as arriving rather than as history. */
const FRESH_MS = 4_000;
const SEEN_LIMIT = 500;

const seenRows = new Set<string>();

/** True the first time a row that was only just written is shown. */
export function arrivesNow(id: string, createdAt: string | null | undefined, now: number): boolean {
  if (seenRows.has(id)) return false;
  if (seenRows.size >= SEEN_LIMIT) seenRows.clear();
  seenRows.add(id);
  const age = now - Date.parse(createdAt ?? "");
  return age > -FRESH_MS && age < FRESH_MS;
}

function motionAllowed(view: Window | null | undefined): boolean {
  return (
    readChatStyle().motion &&
    view?.matchMedia !== undefined &&
    !view.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/** Feeds the wallpaper on by a quarter of its tile, like paper through a telegraph. */
function feedPaper(root: HTMLElement): void {
  root.dataset.dpPhase = String((Number(root.dataset.dpPhase ?? 0) + 1) % 4);
  root
    .querySelector("[data-slot=sidebar-wrapper]")
    ?.animate?.(
      { translate: ["0 calc(var(--dp-pattern-height, 0px) / 4)", "0 0"] },
      { duration: 900, easing: EASE, pseudoElement: "::after" },
    );
}

/** How far below its place a sent message starts: at the composer it was written in. */
function riseFromComposer(bubble: HTMLElement): number {
  const composer = bubble.ownerDocument
    .querySelector("[data-chat-canvas] [data-slot=composer-host]")
    ?.getBoundingClientRect();
  const distance = composer ? composer.top - bubble.getBoundingClientRect().bottom : 0;
  return Math.min(220, Math.max(28, distance));
}

/** Lets a sent message rise out of the composer, and any other new row settle into place. */
export function useRowArrival(id: string, createdAt: string | null | undefined, sent: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  // Before paint: the row must not show in its place for a frame.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays a Web Animation on the row DOM node when it first mounts
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row || !arrivesNow(id, createdAt, Date.now())) return;
    if (!motionAllowed(row.ownerDocument.defaultView)) return;
    const bubbles = readChatStyle().look === "bubbles";
    const bubble = row.querySelector<HTMLElement>("[data-user-message-bubble], [data-dp-bubble]");
    if (!bubble || (!sent && !bubbles)) {
      row.animate?.(
        { opacity: [0, 1], translate: ["0 6px", "0 0"] },
        { duration: 280, easing: EASE },
      );
      return;
    }
    if (sent) {
      bubble.animate?.(
        {
          transformOrigin: ["100% 100%", "100% 100%"],
          translate: [`0 ${riseFromComposer(bubble)}px`, "0 0"],
          scale: [bubbles ? 0.96 : 1, 1],
        },
        { duration: bubbles ? 560 : 420, easing: bubbles ? SPRING : EASE },
      );
      bubble.animate?.({ opacity: [0, 1] }, { duration: 140, easing: "ease-out" });
      if (bubbles) feedPaper(row.ownerDocument.documentElement);
      return;
    }
    bubble.animate?.(
      { transformOrigin: ["0% 100%", "0% 100%"], scale: [0.92, 1], translate: ["0 10px", "0 0"] },
      { duration: 460, easing: SPRING },
    );
    bubble.animate?.({ opacity: [0, 1] }, { duration: 160, easing: "ease-out" });
  }, [id, createdAt, sent]);
  return ref;
}

/** Slides the conversation in from the side of the list its chat was opened on. */
export function ConversationMotion({ chatKey }: { chatKey: string }) {
  const shown = useRef({ chatKey, top: 0 });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays a Web Animation on the timeline DOM node when another chat opens
  useLayoutEffect(() => {
    const top =
      document.querySelector("[data-app-sidebar] [aria-current=page]")?.getBoundingClientRect()
        .top ?? 0;
    const before = shown.current;
    shown.current = { chatKey, top };
    if (before.chatKey === chatKey || !motionAllowed(window)) return;
    const from = top < before.top ? -14 : 14;
    for (const list of document.querySelectorAll("[data-chat-canvas] .messages-timeline-scroll")) {
      list.animate?.(
        { opacity: [0, 1], translate: [`0 ${from}px`, "0 0"] },
        { duration: 340, easing: EASE },
      );
    }
  }, [chatKey]);
  return null;
}

/**
 * Keeps a container's highlight on its selected item. Measured instead of anchored in CSS: the
 * browser leaves an anchored highlight behind when the items change places.
 */
export function followSelection(container: HTMLElement, selector: string): () => void {
  let shown = "";
  const place = () => {
    const item = container.querySelector<HTMLElement>(selector);
    const box = item && [item.offsetLeft, item.offsetTop, item.offsetWidth, item.offsetHeight];
    const next = box?.join(" ") ?? "";
    if (next === shown) return;
    const appears = shown === "";
    shown = next;
    container.toggleAttribute("data-dp-selected", box !== null);
    if (box === null) return;
    container.toggleAttribute("data-dp-snap", appears);
    for (const [index, name] of ["x", "y", "w", "h"].entries())
      container.style.setProperty(`--dp-sel-${name}`, `${box[index]}px`);
    if (!appears) return;
    // Settles the first place without a transition from the corner.
    void container.offsetWidth;
    container.removeAttribute("data-dp-snap");
  };
  const mutations = new MutationObserver(place);
  mutations.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "aria-pressed"],
  });
  const stopSizes = observeResize(container, place);
  place();
  return () => {
    mutations.disconnect();
    stopSizes();
  };
}

/** The open chat's row; the copies that fade out while the list reorders do not count. */
const OPEN_CHAT = "li:not([inert]):has(> [data-dp-chat-row].bg-sidebar-row-active)";
export const followOpenChat = (list: HTMLElement) => followSelection(list, OPEN_CHAT);

let lastPress = { x: 0, y: 0, at: 0 };
if (typeof window !== "undefined") {
  window.addEventListener?.(
    "pointerdown",
    (event) => {
      lastPress = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    },
    { capture: true, passive: true },
  );
}

/**
 * Applies a change to the whole window's look and uncovers it in a circle that grows from the
 * control that asked for it. Without motion the change simply applies.
 */
export function revealLook(update: () => void): void {
  const root = document.documentElement;
  if (
    typeof document.startViewTransition !== "function" ||
    !motionAllowed(window) ||
    root.dataset.dpReveal !== undefined
  ) {
    update();
    return;
  }
  const focused = document.activeElement?.getBoundingClientRect();
  const pressed = performance.now() - lastPress.at < 1_000;
  const x = pressed ? lastPress.x : focused ? focused.x + focused.width / 2 : 0;
  const y = pressed ? lastPress.y : focused ? focused.y + focused.height / 2 : 0;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  root.dataset.dpReveal = "";
  const transition = document.startViewTransition(() => flushSync(update));
  void transition.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 620,
          easing: "cubic-bezier(0.45, 0, 0.15, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      ),
    )
    // The browser skips the picture when the window is hidden; the change itself still applied.
    .catch(() => undefined);
  void transition.finished.catch(() => undefined).finally(() => delete root.dataset.dpReveal);
}
