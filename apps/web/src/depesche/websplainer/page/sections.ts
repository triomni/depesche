import type { Storefront, StorefrontSection } from "@t3tools/contracts/websplainer";

import { emblem } from "./art.ts";
import { createDevice } from "./device.ts";
import { animate, h, onSeen, reducedMotion, s, tween } from "./dom.ts";
import type { PageState } from "./protocol.ts";

type Device = ReturnType<typeof createDevice>;

export interface PageContext {
  readonly state: PageState;
  /** Every device on the page follows the configuration. */
  readonly addDevice: (screen?: string) => Device;
}

const heading = (section: StorefrontSection) =>
  h(
    "div",
    { class: "heading" },
    h("h2", { text: section.title }),
    section.text ? h("p", { text: section.text }) : null,
  );

/** Buttons where one is current. The first one turns on by itself once the section is seen. */
function choices(
  section: StorefrontSection,
  root: HTMLElement,
  className: string,
  show: (index: number) => void,
) {
  const buttons = section.points.map((point, index) =>
    h(
      "button",
      { type: "button", on: { click: () => select(index) } },
      h("b", { text: point.title }),
      point.detail ? h("span", {}, h("span", { text: point.detail })) : null,
    ),
  );
  const select = (index: number) => {
    for (const [at, button] of buttons.entries()) {
      button.toggleAttribute("data-on", at === index);
      button.setAttribute("aria-pressed", String(at === index));
    }
    show(index);
  };
  if (buttons.length > 0) onSeen(root, () => select(0));
  return { element: h("div", { class: className }, ...buttons), select, buttons };
}

function feature(section: StorefrontSection, context: PageContext, index: number) {
  const device = context.addDevice(section.screen);
  const root = h("section", { class: "section feature", "data-turn": index % 3 });
  const points = choices(section, root, "points", (point) => device.focus(point));
  root.append(
    h(
      "div",
      { class: "side-by-side" },
      h("div", {}, heading(section), points.element),
      h("div", { class: "stage" }, device.element),
    ),
  );
  return root;
}

function diagram(section: StorefrontSection, context: PageContext) {
  const root = h("section", { class: "section diagram" });
  const count = section.points.length;
  const places = section.points.map((_, index) => ({
    x: ((index + 0.5) / count) * 1000,
    y: 90 + (index % 2 === 0 ? 50 : -50) * (count > 3 ? 1 : 0.6),
  }));
  const path = places.reduce((line, place, index) => {
    const previous = places[index - 1];
    if (!previous) return `M0 90C${place.x / 2} 90 ${place.x / 2} ${place.y} ${place.x} ${place.y}`;
    const middle = (previous.x + place.x) / 2;
    return `${line}C${middle} ${previous.y} ${middle} ${place.y} ${place.x} ${place.y}`;
  }, "");
  const last = places.at(-1)!;
  const line = s("path", {
    d: `${path}C${(last.x + 1000) / 2} ${last.y} ${(last.x + 1000) / 2} 90 1000 90`,
    class: "flow",
  });
  const runner = h("div", { class: "runner" }, emblem(context.state.storefront));
  const stations = places.map(({ x, y }) =>
    h("i", { class: "station", style: { left: `${x / 10}%`, top: `${(y / 180) * 100}%` } }),
  );
  const track = h(
    "div",
    { class: "track-line" },
    s("svg", { viewBox: "0 0 1000 180", preserveAspectRatio: "none", "aria-hidden": "true" }, line),
    ...stations,
    runner,
  );
  let at = 0;
  let stop = () => {};
  const travel = (to: number) => {
    stop();
    const total = line.getTotalLength();
    const from = at;
    const target = places[to]!.x / 1000;
    stop = tween(900, (progress) => {
      const eased = 1 - (1 - progress) ** 3;
      at = from + (target - from) * eased;
      // The curve runs from left to right, so the length at a place is found by halving.
      let low = 0;
      let high = total;
      for (let step = 0; step < 14; step += 1) {
        const middle = (low + high) / 2;
        if (line.getPointAtLength(middle).x < at * 1000) low = middle;
        else high = middle;
      }
      const point = line.getPointAtLength(low);
      runner.style.left = `${point.x / 10}%`;
      runner.style.top = `${(point.y / 180) * 100}%`;
      for (const [index, station] of stations.entries()) {
        station.toggleAttribute("data-on", places[index]!.x <= at * 1000 + 4);
      }
    });
  };
  const points = choices(section, root, "stops", travel);
  points.element.style.setProperty("--count", String(count));
  root.append(
    heading(section),
    h("div", { class: "flowchart", style: { "--count": count } }, track, points.element),
  );
  onSeen(root, () =>
    animate(
      line.parentElement!,
      [{ clipPath: "inset(-10% 100% -10% 0)" }, { clipPath: "inset(-10% 0 -10% 0)" }],
      { duration: 1_400 },
    ),
  );
  return root;
}

function layers(section: StorefrontSection, context: PageContext) {
  const root = h("section", { class: "section layers" });
  const count = section.points.length;
  const slabs = section.points.map((_, index) =>
    h(
      "button",
      {
        class: "slab",
        type: "button",
        tabindex: -1,
        "aria-hidden": "true",
        "data-pattern": index % 4,
        style: { "--level": count - 1 - index },
        on: { click: () => points.select(index) },
      },
      index === 0 ? emblem(context.state.storefront) : null,
    ),
  );
  const points = choices(section, root, "points", (index) => {
    for (const [at, slab] of slabs.entries()) slab.toggleAttribute("data-on", at === index);
  });
  const stack = h("div", { class: "stack", style: { "--count": count } }, ...slabs.toReversed());
  onSeen(root, () => root.setAttribute("data-open", ""));
  root.append(
    h(
      "div",
      { class: "side-by-side" },
      h("div", {}, heading(section), points.element),
      h("div", { class: "scene" }, stack),
    ),
  );
  return root;
}

function steps(section: StorefrontSection, context: PageContext) {
  const { storefront, look, labels } = context.state;
  const device = context.addDevice(section.screen);
  const screens = look.screens.length > 0 ? look.screens : storefront.screens.map(({ id }) => id);
  const first = Math.max(0, screens.indexOf(section.screen));
  const number = h("span", { class: "number" });
  const title = h("h3");
  const detail = h("p");
  const text = h("div", { class: "step", "aria-live": "polite" }, number, title, detail);
  const bar = h("div", { class: "progress" }, ...section.points.map(() => h("i")));
  let current = 0;
  const go = (index: number) => {
    const back = index < current;
    current = index;
    const point = section.points[index]!;
    number.textContent = String(index + 1);
    title.textContent = point.title;
    detail.textContent = point.detail;
    device.show(screens[(first + index) % screens.length]!);
    for (const [at, part] of [...bar.children].entries())
      part.toggleAttribute("data-on", at <= index);
    previous.disabled = index === 0;
    next.disabled = index === section.points.length - 1;
    animate(
      text,
      [
        { opacity: 0, transform: `translateX(${back ? -2 : 2}rem)` },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: 460,
      },
    );
  };
  const arrow = (label: string, d: string, move: number) => {
    const button = h("button", {
      type: "button",
      "aria-label": label,
      on: { click: () => go(current + move) },
    });
    button.append(s("svg", { viewBox: "0 0 24 24" }, s("path", { d })));
    return button;
  };
  const previous = arrow(labels.previous, "M14.5 5.5L8 12l6.5 6.5", -1);
  const next = arrow(labels.next, "M9.5 5.5L16 12l-6.5 6.5", 1);
  go(0);
  return h(
    "section",
    { class: "section steps" },
    heading(section),
    h(
      "div",
      { class: "walk" },
      h("div", { class: "told" }, text, h("div", { class: "pager" }, previous, next, bar)),
      h("div", { class: "stage" }, device.element),
    ),
  );
}

const facts = (section: StorefrontSection) =>
  h(
    "section",
    { class: "section facts" },
    heading(section),
    h(
      "dl",
      {},
      ...section.points.map(({ title, detail }) =>
        h("div", {}, h("dt", { text: title }), h("dd", { text: detail })),
      ),
    ),
  );

const statement = (section: StorefrontSection) =>
  h(
    "section",
    { class: "section statement" },
    h(
      "h2",
      { "aria-label": section.title },
      ...section.title
        .split(" ")
        .flatMap((word, index, all) => [
          h("span", { text: word, "aria-hidden": "true", style: { "--at": index / all.length } }),
          " ",
        ]),
    ),
    section.text ? h("p", { text: section.text }) : null,
  );

export function renderSection(section: StorefrontSection, context: PageContext, index: number) {
  if (section.kind === "feature") return feature(section, context, index);
  if (section.kind === "diagram") return diagram(section, context);
  if (section.kind === "layers") return layers(section, context);
  if (section.kind === "steps") return steps(section, context);
  if (section.kind === "facts") return facts(section);
  return statement(section);
}

/** Leans the device towards the pointer. It rests as soon as the pointer does. */
function lean(hero: HTMLElement, element: HTMLElement) {
  hero.addEventListener("pointermove", (event) => {
    if (reducedMotion() || event.pointerType === "touch") return;
    const x = event.clientX / innerWidth - 0.5;
    const y = event.clientY / innerHeight - 0.5;
    element.style.setProperty("--lean-x", x.toFixed(3));
    element.style.setProperty("--lean-y", y.toFixed(3));
  });
  hero.addEventListener("pointerleave", () => {
    element.style.setProperty("--lean-x", "0");
    element.style.setProperty("--lean-y", "0");
  });
}

export function renderHero(context: PageContext, configure: () => void) {
  const { storefront, labels } = context.state;
  const device = context.addDevice();
  const stage = h("div", { class: "hero-device" }, device.element);
  const name = h("h1", {}, h("span", { text: storefront.name }));
  const hero = h(
    "section",
    {
      class: "hero",
      "data-layout": storefront.direction.layout,
      "data-motif": storefront.direction.motif,
    },
    h("div", { class: "hero-mark" }, emblem(storefront)),
    h(
      "div",
      { class: "hero-text" },
      name,
      h("p", { class: "tagline", text: storefront.tagline }),
      h("p", { class: "pitch", text: storefront.pitch }),
      h("button", {
        class: "cta",
        type: "button",
        text: labels.configure,
        on: { click: configure },
      }),
    ),
    stage,
  );
  lean(hero, stage);
  return { hero, name };
}

export const renderClosing = (storefront: Storefront, label: string, configure: () => void) =>
  h(
    "section",
    { class: "closing" },
    emblem(storefront),
    h("h2", { text: storefront.tagline }),
    h("button", { class: "cta", type: "button", text: label, on: { click: configure } }),
  );
