import type { Storefront } from "@t3tools/contracts/websplainer";

import { emblem } from "./art.ts";
import { animate, h } from "./dom.ts";
import { SCREENS, type ScreenView } from "./screens.ts";

/** The product itself, drawn as it would run on a device. */
export function createDevice(
  storefront: Storefront,
  options: {
    readonly kind: Storefront["device"];
    readonly screens: ReadonlyArray<string>;
    readonly screen?: string | undefined;
    readonly badges?: ReadonlyArray<string>;
  },
) {
  const views = new Map<string, ScreenView>();
  const navigation = h("nav", { class: "navigation" });
  const title = h("h3");
  const action = h("button", {
    class: "action",
    type: "button",
    on: { click: () => view().act() },
  });
  const body = h("div", { class: "content" });
  const badges = h("div", { class: "badges" });
  const address = h("span", { class: "address" });
  const product = h(
    "div",
    { class: "product" },
    h(
      "aside",
      { class: "side" },
      h("div", { class: "brand" }, emblem(storefront), h("b", { text: storefront.name })),
      navigation,
      badges,
    ),
    h("main", { class: "main" }, h("header", { class: "bar" }, title, action), body),
  );
  const element = h(
    "div",
    { class: "device", role: "group", "aria-label": storefront.name },
    h("div", { class: "chrome", "aria-hidden": "true" }, h("i"), h("i"), h("i"), address),
    product,
  );

  let kind = options.kind;
  let available = options.screens;
  let current = "";

  const view = () => {
    const screen = storefront.screens.find(({ id }) => id === current)!;
    let found = views.get(current);
    if (!found) {
      found = SCREENS[screen.layout](screen, storefront.language);
      views.set(current, found);
    }
    return found;
  };

  const show = (id: string) => {
    if (id === current) return;
    const first = current === "";
    current = id;
    const screen = storefront.screens.find((entry) => entry.id === id)!;
    title.textContent = screen.title;
    action.textContent = screen.action;
    action.hidden = screen.action === "";
    address.textContent = `${storefront.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}/${id}`;
    product.dataset.layout = screen.layout;
    body.replaceChildren(view().element);
    for (const button of navigation.children) {
      button.toggleAttribute("data-on", (button as HTMLElement).dataset.screen === id);
    }
    if (!first) {
      animate(
        body,
        [
          { opacity: 0, transform: "translateY(1em)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 420,
        },
      );
    }
  };

  const update = (next: {
    readonly kind: Storefront["device"];
    readonly screens: ReadonlyArray<string>;
    readonly badges: ReadonlyArray<string>;
    readonly screen?: string | null;
  }) => {
    kind = next.kind;
    element.dataset.kind = kind;
    const before = new Set(available);
    available = next.screens;
    navigation.replaceChildren(
      ...available.map((id) => {
        const screen = storefront.screens.find((entry) => entry.id === id)!;
        const button = h(
          "button",
          {
            type: "button",
            "data-screen": id,
            "data-on": id === current,
            on: { click: () => show(id) },
          },
          h("span", { text: screen.label }),
        );
        if (current !== "" && !before.has(id)) {
          animate(
            button,
            [
              { opacity: 0, transform: "scale(.7)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 480 },
          );
        }
        return button;
      }),
    );
    const known = new Set([...badges.children].map((badge) => badge.textContent));
    badges.replaceChildren(
      ...next.badges.slice(0, 6).map((text) => {
        const badge = h("span", { text });
        if (!known.has(text)) {
          animate(
            badge,
            [
              { opacity: 0, transform: "scale(.6)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 420 },
          );
        }
        return badge;
      }),
    );
    const wanted = next.screen && available.includes(next.screen) ? next.screen : null;
    show(wanted ?? (available.includes(current) ? current : available[0]!));
  };
  update({
    kind,
    screens: available,
    badges: options.badges ?? [],
    screen: options.screen ?? null,
  });

  return { element, show, update, focus: (index: number) => view().focus(index) };
}
