import type { Storefront } from "@t3tools/contracts/websplainer";
import type { StorefrontLook } from "@t3tools/shared/websplainer";
import { useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef } from "react";
import script from "virtual:websplainer-page";

import { randomUUID } from "~/lib/utils";

import styles from "./page/page.css?raw";
import { type PageState, readPageMessage } from "./page/protocol";
import { useStillMotion } from "./useStillMotion";

const nonce = randomUUID();

/**
 * The page has no origin, so it cannot reach the app, its storage or its server, and the policy
 * lets it load nothing at all. What a model wrote arrives as a message and is only ever text.
 */
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width"><style>${styles}</style></head><body><script nonce="${nonce}">${script.replaceAll("</script", "<\\/script")}</script></body></html>`;

export function useDeviceLabels(): PageState["labels"]["devices"] {
  const gt = useGT();
  return {
    desktop: gt`Desktop`,
    browser: gt`Browser`,
    phone: gt`Phone`,
    tablet: gt`Tablet`,
    terminal: gt`Terminal`,
  };
}

export function ProductPageFrame({
  storefront,
  look,
  mode,
  screen,
  onConfigure,
}: {
  readonly storefront: Storefront;
  readonly look: StorefrontLook;
  readonly mode: PageState["mode"];
  readonly screen: string | null;
  readonly onConfigure: () => void;
}) {
  const gt = useGT();
  const frame = useRef<HTMLIFrameElement>(null);
  const reducedMotion = useStillMotion();
  const devices = useDeviceLabels();
  const send = useEffectEvent(() => {
    const state: PageState = {
      type: "websplainer:state",
      storefront,
      look,
      mode,
      screen,
      reducedMotion,
      labels: {
        configure: gt`Configure`,
        next: gt`Next`,
        previous: gt`Previous`,
        preview: gt`Preview`,
        devices,
      },
    };
    // The page has an opaque origin, which no target origin can name.
    frame.current?.contentWindow?.postMessage(state, "*");
  });
  const receive = useEffectEvent((event: MessageEvent) => {
    if (event.source === null || event.source !== frame.current?.contentWindow) return;
    const message = readPageMessage(event.data);
    if (message?.type === "websplainer:ready") send();
    else if (message?.type === "websplainer:configure") onConfigure();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens to the window messages of the sandboxed page
  useEffect(() => {
    const listener = (event: MessageEvent) => receive(event);
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- posts the configuration to the sandboxed page's window
  useEffect(send);
  return (
    <iframe
      ref={frame}
      title={gt`Product page of ${{ name: storefront.name }}`}
      srcDoc={PAGE}
      sandbox="allow-scripts"
      className="size-full border-0"
      style={{ backgroundColor: look.paper }}
    />
  );
}
