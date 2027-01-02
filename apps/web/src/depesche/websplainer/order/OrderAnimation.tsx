import type { Storefront } from "@t3tools/contracts/websplainer";
import type { StorefrontLook } from "@t3tools/shared/websplainer";
import { useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef } from "react";

import { useStillMotion } from "../useStillMotion";
import "./order.css";
import { type OrderScene, playOrder } from "./playOrder";
import type { OrderSound } from "./orderSound";

export interface RunningOrder {
  readonly storefront: Storefront;
  readonly look: StorefrontLook;
  readonly origin: OrderScene["origin"];
  readonly placed: OrderScene["placed"];
  readonly sound: OrderSound;
}

/** Plays over the page while the order is placed. A click or Escape goes on to what follows. */
export function OrderAnimation({
  order,
  onPlaced,
  onDone,
}: {
  readonly order: RunningOrder;
  readonly onPlaced: () => void;
  readonly onDone: () => void;
}) {
  const gt = useGT();
  const root = useRef<HTMLDivElement>(null);
  const still = useStillMotion();
  const skip = useRef<AbortController>(null);
  const play = useEffectEvent((stage: HTMLElement, signal: AbortSignal) =>
    playOrder({
      ...order,
      root: stage,
      still,
      signal,
      onPlaced,
      labels: {
        packing: gt`Packing ${{ name: order.storefront.name }}`,
        placed: gt`Ordered. ${{ name: order.storefront.name }} is being built.`,
      },
    }),
  );
  const done = useEffectEvent(onDone);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- plays the Web Animations of the overlay when it mounts
  useEffect(() => {
    const controller = new AbortController();
    const stage = document.createElement("div");
    stage.className = "absolute inset-0 overflow-hidden";
    let left = false;
    skip.current = controller;
    root.current?.append(stage);
    root.current?.focus();
    void play(stage, controller.signal).then(() => {
      if (!left) done();
    });
    return () => {
      left = true;
      controller.abort();
      stage.remove();
    };
  }, []);
  return (
    <div
      ref={root}
      role="presentation"
      tabIndex={-1}
      data-ws="order"
      className="absolute inset-0 z-30 overflow-hidden outline-none"
      onClick={() => skip.current?.abort()}
      onKeyDown={(event) => {
        if (event.key === "Escape") skip.current?.abort();
      }}
    />
  );
}
