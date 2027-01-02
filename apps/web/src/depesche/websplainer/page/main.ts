import type { Storefront } from "@t3tools/contracts/websplainer";
import { contrast, isDark, mixHex, readableOn } from "@t3tools/shared/storefrontColor";

import { backdrop } from "./art.ts";
import { createDevice } from "./device.ts";
import { animate, h, setReducedMotion } from "./dom.ts";
import type { PageMessage, PageState } from "./protocol.ts";
import { type PageContext, renderClosing, renderHero, renderSection } from "./sections.ts";

const send = (message: PageMessage) => parent.postMessage(message, "*");
const configure = () => send({ type: "websplainer:configure" });

const root = document.documentElement;
const story = h("main", { id: "story" });
const preview = h("main", { id: "preview" });
document.body.append(story, preview);

let shown: Storefront | null = null;
let state: PageState;
let devices: Array<{ readonly device: ReturnType<typeof createDevice>; readonly screen?: string }> =
  [];
let drawings: Array<ReturnType<typeof backdrop>> = [];
let previewKind: Storefront["device"];
let previewDevice: ReturnType<typeof createDevice>;
let switcher: HTMLElement;
let fit = () => {};

function paint() {
  const { look, storefront } = state;
  const { paper, ink, accent, second } = look;
  const colors = {
    paper,
    ink,
    accent,
    second,
    "accent-text": readableOn(accent, paper, 3.2),
    // The page's own two colours first, so text on the accent never looks foreign.
    "on-accent":
      [ink, paper].find((color) => contrast(color, accent) >= 4.5) ?? readableOn(ink, accent),
    "shell-paper": isDark(paper) ? mixHex(paper, "#000000", 0.45) : ink,
    "shell-ink": isDark(paper) ? ink : paper,
    "tint-1": mixHex(paper, ink, 0.045),
    "tint-2": mixHex(paper, ink, 0.1),
    "tint-3": mixHex(paper, ink, 0.22),
    muted: readableOn(mixHex(paper, ink, 0.58), paper, 4.5),
    motif: mixHex(paper, storefront.direction.layout === "poster" ? accent : ink, 0.14),
  };
  for (const [name, value] of Object.entries(colors)) root.style.setProperty(`--${name}`, value);
  root.dataset.typeface = look.typeface;
  root.dataset.corners = look.corners;
  root.dataset.density = look.density;
}

/** Makes the name as large as its box allows, whatever its length and typeface. */
function fitName(name: HTMLElement) {
  const text = name.firstElementChild as HTMLElement;
  return () => {
    name.style.fontSize = "100px";
    const wanted = (name.clientWidth / Math.max(1, text.offsetWidth)) * 100;
    const limit = Number.parseFloat(getComputedStyle(name).getPropertyValue("--limit")) || 30;
    name.style.fontSize = `${Math.min(wanted * 0.985, (innerHeight * limit) / 100)}px`;
  };
}

function build() {
  const { storefront, look, labels } = state;
  shown = storefront;
  devices = [];
  root.lang = storefront.language;
  root.dataset.motion = storefront.direction.motion;
  root.dataset.layout = storefront.direction.layout;
  const context: PageContext = {
    state,
    addDevice: (screen) => {
      const screens =
        screen && !look.screens.includes(screen) ? [...look.screens, screen] : look.screens;
      const device = createDevice(storefront, {
        kind: look.devices[0]!,
        screens,
        screen,
        badges: look.badges,
      });
      devices.push(screen === undefined ? { device } : { device, screen });
      return device;
    },
  };
  const { hero, name } = renderHero(context, configure);
  const heroArt = backdrop(storefront);
  const previewArt = backdrop(storefront);
  drawings = [heroArt, previewArt];
  hero.prepend(heroArt.canvas);
  story.replaceChildren(
    hero,
    ...storefront.story.map((section, index) => renderSection(section, context, index)),
    renderClosing(storefront, labels.configure, configure),
  );
  previewKind = look.devices[0]!;
  previewDevice = createDevice(storefront, {
    kind: previewKind,
    screens: look.screens,
    badges: look.badges,
  });
  switcher = h("div", { class: "switcher", role: "group", "aria-label": labels.preview });
  preview.replaceChildren(
    previewArt.canvas,
    h("div", { class: "preview-stage" }, previewDevice.element),
    switcher,
  );
  fit = fitName(name);
  fit();
  heroArt.play();
  previewArt.play();
  const entrance = [name, ...hero.querySelectorAll(".tagline, .pitch, .cta, .hero-device")];
  for (const [index, element] of entrance.entries()) {
    animate(
      element,
      [
        { opacity: 0, translate: "0 2rem" },
        { opacity: 1, translate: "0 0" },
      ],
      {
        duration: 900,
        delay: 120 + index * 90,
      },
    );
  }
}

function update() {
  const { look, labels, screen: wanted } = state;
  for (const { device, screen } of devices) {
    const screens =
      screen && !look.screens.includes(screen) ? [...look.screens, screen] : look.screens;
    device.update({ kind: look.devices[0]!, screens, badges: look.badges });
  }
  if (!look.devices.includes(previewKind)) previewKind = look.devices[0]!;
  const draw = () => {
    previewDevice.update({
      kind: previewKind,
      screens: look.screens,
      badges: look.badges,
      screen: wanted,
    });
    switcher.replaceChildren(
      ...(look.devices.length < 2
        ? []
        : look.devices.map((kind) =>
            h("button", {
              type: "button",
              text: labels.devices[kind],
              "aria-pressed": String(kind === previewKind),
              "data-on": kind === previewKind,
              on: {
                click: () => {
                  previewKind = kind;
                  draw();
                  animate(
                    previewDevice.element,
                    [
                      { opacity: 0, scale: 0.94 },
                      { opacity: 1, scale: 1 },
                    ],
                    { duration: 480 },
                  );
                },
              },
            }),
          )),
    );
  };
  draw();
}

addEventListener("message", (event: MessageEvent<PageState>) => {
  if (event.source !== parent || event.data?.type !== "websplainer:state") return;
  const previousMode = state?.mode;
  state = event.data;
  setReducedMotion(state.reducedMotion);
  root.toggleAttribute("data-calm", state.reducedMotion);
  root.dataset.mode = state.mode;
  paint();
  const isNew = JSON.stringify(shown) !== JSON.stringify(state.storefront);
  if (isNew) {
    build();
    scrollTo(0, 0);
  }
  update();
  if (previousMode !== state.mode) {
    fit();
    if (!isNew)
      animate(state.mode === "story" ? story : preview, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 420,
      });
  }
  // The colours change over time, and the drawings have to end on the last one.
  for (const { redraw } of drawings) {
    redraw();
    setTimeout(redraw, 520);
  }
});
addEventListener("resize", () => {
  fit();
  for (const { redraw } of drawings) redraw();
});
send({ type: "websplainer:ready" });
