import { useLayoutEffect, useRef } from "react";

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

/** Moves the wallpaper's light on by one step, as each sent message does. */
function shiftWallpaper(root: HTMLElement): void {
  root.dataset.dpPhase = String((Number(root.dataset.dpPhase ?? 0) + 1) % 4);
}

/** Lets a new message grow out of its tail, and any other new row rise into place. */
export function useRowArrival(id: string, createdAt: string | null | undefined, sent: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  // Before paint: the row must not show at full size for a frame.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays a Web Animation on the row DOM node when it first mounts
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row || !arrivesNow(id, createdAt, Date.now())) return;
    if (!motionAllowed(row.ownerDocument.defaultView)) return;
    const bubble = row.querySelector<HTMLElement>("[data-user-message-bubble], [data-dp-bubble]");
    if (!bubble) {
      row.animate?.(
        { opacity: [0, 1], translate: ["0 6px", "0 0"] },
        { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
      return;
    }
    const origin = sent ? "100% 100%" : "0% 100%";
    bubble.animate?.(
      { transformOrigin: [origin, origin], scale: [0.82, 1], translate: ["0 14px", "0 0"] },
      { duration: 520, easing: SPRING },
    );
    bubble.animate?.({ opacity: [0, 1] }, { duration: 160, easing: "ease-out" });
    if (sent) shiftWallpaper(row.ownerDocument.documentElement);
  }, [id, createdAt, sent]);
  return ref;
}

/** Fades the conversation in when another chat opens. */
export function ConversationMotion({ chatKey }: { chatKey: string }) {
  const shown = useRef(chatKey);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays a Web Animation on the timeline DOM node when another chat opens
  useLayoutEffect(() => {
    if (shown.current === chatKey) return;
    shown.current = chatKey;
    for (const list of document.querySelectorAll("[data-chat-canvas] .messages-timeline-scroll")) {
      if (!motionAllowed(window)) return;
      list.animate?.(
        { opacity: [0, 1], translate: ["0 8px", "0 0"] },
        { duration: 300, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
  }, [chatKey]);
  return null;
}
