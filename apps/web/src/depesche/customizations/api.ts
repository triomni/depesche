import type { CustomizationId } from "@t3tools/contracts/customization";

import { toastManager } from "~/components/ui/toast";
import { isMacPlatform } from "~/lib/utils";
import { addCssLayer } from "~/themeCss";
import { type CustomizationSlotName, useCustomizationUi } from "./store";

const SLOTS: ReadonlySet<string> = new Set<CustomizationSlotName>([
  "sidebar",
  "header",
  "composer",
]);
const TOAST_TYPES = ["success", "error", "info", "warning"] as const;

/** What scripts reach in the app. The app sets each one while it can serve it. */
export const customizationHost: {
  insertText: ((text: string) => boolean) | null;
  navigate: ((path: string) => void) | null;
} = { insertText: null, navigate: null };

let nextKey = 1;

const storagePrefix = (id: CustomizationId) => `depesche:customization:${id}:`;

export function clearCustomizationStorage(id: CustomizationId): void {
  const prefix = storagePrefix(id);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefix)) localStorage.removeItem(key);
  }
}

/** Whether a key press is the shortcut written as `mod+shift+k`. */
export function matchesShortcut(
  shortcut: string,
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">,
  isMac: boolean,
): boolean {
  const parts = shortcut.toLowerCase().split("+");
  const key = parts.pop();
  const wants = (...names: ReadonlyArray<string>) => names.some((name) => parts.includes(name));
  return (
    event.key.toLowerCase() === key &&
    event.metaKey === (wants("cmd", "meta") || (isMac && wants("mod"))) &&
    event.ctrlKey === (wants("ctrl") || (!isMac && wants("mod"))) &&
    event.shiftKey === wants("shift") &&
    event.altKey === wants("alt", "option")
  );
}

interface ObserveRule {
  readonly selector: string;
  readonly onElement: (element: Element) => unknown;
  readonly seen: Map<Element, unknown>;
}

/** Calls back for elements as they come and go. One observer serves every rule of a script. */
function createElementObserver(signal: AbortSignal, onError: (error: unknown) => void) {
  const rules = new Set<ObserveRule>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const leave = (cleanup: unknown) => {
    if (typeof cleanup !== "function") return;
    try {
      cleanup();
    } catch (error) {
      onError(error);
    }
  };
  const scan = (rule: ObserveRule) => {
    for (const [element, cleanup] of rule.seen) {
      if (element.isConnected && element.matches(rule.selector)) continue;
      rule.seen.delete(element);
      leave(cleanup);
    }
    for (const element of document.querySelectorAll(rule.selector)) {
      if (rule.seen.has(element)) continue;
      // Set first, so an element whose callback throws is not tried again on every change.
      rule.seen.set(element, undefined);
      try {
        rule.seen.set(element, rule.onElement(element));
      } catch (error) {
        onError(error);
      }
    }
  };
  // A streaming answer changes the page many times a second.
  const observer = new MutationObserver(() => {
    timer ??= setTimeout(() => {
      timer = null;
      for (const rule of rules) scan(rule);
    }, 50);
  });
  const stopRule = (rule: ObserveRule) => {
    rules.delete(rule);
    for (const cleanup of rule.seen.values()) leave(cleanup);
    rule.seen.clear();
  };
  signal.addEventListener("abort", () => {
    observer.disconnect();
    if (timer !== null) clearTimeout(timer);
    for (const rule of rules) stopRule(rule);
  });

  return (selector: string, onElement: (element: Element) => unknown) => {
    const rule: ObserveRule = { selector, onElement, seen: new Map() };
    scan(rule);
    if (rules.size === 0) observer.observe(document.body, { childList: true, subtree: true });
    rules.add(rule);
    return () => stopRule(rule);
  };
}

/** The `depesche` object of one running script. Aborting `signal` takes back all it added. */
export function createCustomizationApi(
  id: CustomizationId,
  signal: AbortSignal,
  onError: (error: unknown) => void,
) {
  const guard = (run: () => unknown) => {
    try {
      const result = run();
      if (result instanceof Promise) result.catch(onError);
    } catch (error) {
      onError(error);
    }
  };
  const onCleanup = (cleanup: () => unknown) => {
    signal.addEventListener("abort", () => guard(cleanup), { once: true });
  };
  const { setState } = useCustomizationUi;

  return Object.freeze({
    id,
    signal,
    onCleanup,

    addStyle(css: string) {
      const remove = addCssLayer(String(css));
      onCleanup(remove);
      return remove;
    },

    observe: createElementObserver(signal, onError),

    addButton(input: {
      slot: CustomizationSlotName;
      label: string;
      icon?: string;
      onClick: () => unknown;
    }) {
      if (!SLOTS.has(input.slot)) {
        throw new Error(`addButton: slot must be one of ${[...SLOTS].join(", ")}.`);
      }
      if (!input.label) throw new Error("addButton: label is missing.");
      const key = nextKey++;
      setState(({ buttons }) => ({
        buttons: [
          ...buttons,
          {
            key,
            slot: input.slot,
            label: String(input.label),
            icon: String(input.icon ?? ""),
            onClick: () => guard(input.onClick),
          },
        ],
      }));
      const remove = () =>
        setState(({ buttons }) => ({ buttons: buttons.filter((button) => button.key !== key) }));
      onCleanup(remove);
      return {
        remove,
        update: (change: { label?: string; icon?: string }) =>
          setState(({ buttons }) => ({
            buttons: buttons.map((button) =>
              button.key === key
                ? {
                    ...button,
                    label: String(change.label ?? button.label),
                    icon: String(change.icon ?? button.icon),
                  }
                : button,
            ),
          })),
      };
    },

    openWindow(input: { title: string; content: Node | ((container: HTMLElement) => unknown) }) {
      const key = nextKey++;
      const { content } = input;
      setState(({ windows }) => ({
        windows: [
          ...windows,
          {
            key,
            title: String(input.title),
            fill: (container) => {
              if (container === null) return;
              container.replaceChildren();
              guard(() =>
                typeof content === "function" ? content(container) : void container.append(content),
              );
            },
          },
        ],
      }));
      const close = () =>
        setState(({ windows }) => ({ windows: windows.filter((window) => window.key !== key) }));
      onCleanup(close);
      return { close };
    },

    toast(input: { title: string; description?: string; type?: string }) {
      toastManager.add({
        type: TOAST_TYPES.find((type) => type === input.type) ?? "info",
        title: String(input.title),
        ...(input.description === undefined ? {} : { description: String(input.description) }),
      });
    },

    shortcut(shortcut: string, handler: (event: KeyboardEvent) => unknown) {
      window.addEventListener(
        "keydown",
        (event) => {
          if (event.repeat || !matchesShortcut(shortcut, event, isMacPlatform(navigator.platform)))
            return;
          event.preventDefault();
          event.stopPropagation();
          guard(() => handler(event));
        },
        { signal, capture: true },
      );
    },

    /** False when no chat is open. */
    insertText: (text: string) => customizationHost.insertText?.(String(text)) ?? false,

    navigate: (path: string) => customizationHost.navigate?.(String(path)),

    storage: Object.freeze({
      get(key: string, fallback: unknown = null): unknown {
        const value = localStorage.getItem(storagePrefix(id) + key);
        return value === null ? fallback : JSON.parse(value);
      },
      set: (key: string, value: unknown) =>
        localStorage.setItem(storagePrefix(id) + key, JSON.stringify(value)),
      remove: (key: string) => localStorage.removeItem(storagePrefix(id) + key),
    }),
  });
}

export type CustomizationApi = ReturnType<typeof createCustomizationApi>;
