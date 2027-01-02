import type { Storefront } from "@t3tools/contracts/websplainer";
import type { StorefrontLook } from "@t3tools/shared/websplainer";

/** The page is cut off from the app: these messages are all that crosses the border. */
export interface PageState {
  readonly type: "websplainer:state";
  readonly storefront: Storefront;
  readonly look: StorefrontLook;
  readonly mode: "story" | "configure";
  readonly reducedMotion: boolean;
  /** The screen that a choice just changed, to show it. */
  readonly screen: string | null;
  readonly labels: {
    readonly configure: string;
    readonly next: string;
    readonly previous: string;
    readonly preview: string;
    readonly devices: Readonly<Record<Storefront["device"], string>>;
  };
}

/** `configure` only opens the configurator. Nothing on a page can order anything. */
export type PageMessage =
  | { readonly type: "websplainer:ready" }
  | { readonly type: "websplainer:configure" };

export function readPageMessage(data: unknown): PageMessage | null {
  if (typeof data !== "object" || data === null || !("type" in data)) return null;
  return data.type === "websplainer:ready" || data.type === "websplainer:configure"
    ? { type: data.type }
    : null;
}
