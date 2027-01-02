import { describe, expect, it } from "vite-plus/test";

import { contrast } from "./storefrontColor.ts";
import {
  buildSpecification,
  deriveLook,
  normalizeStorefront,
  parseWebsplainerCommand,
  resolveSelections,
  toggleChoice,
} from "./websplainer.ts";

const screen = (id: string, layout = "list") => ({
  id,
  label: id,
  title: id,
  layout,
  action: "Add",
  items: [{ title: "One", detail: "", tag: "", value: 20 }],
});
const choice = (id: string, effect: string, value: string, recommended = false) => ({
  id,
  label: id,
  detail: "",
  effort: 1,
  recommended,
  requirement: `Build ${id}`,
  effect,
  value,
});
const raw = {
  name: "Tidewatch",
  tagline: "Know the water",
  direction: { paper: "#fff", ink: "#eeeeee", accent: "#0a7", second: "nope", layout: "split" },
  device: "phone",
  screens: [screen("today"), screen("map", "map")],
  options: [
    {
      id: "theme",
      group: "design",
      title: "Theme",
      multiple: false,
      choices: [choice("light", "theme", "light", true), choice("dark", "theme", "dark")],
    },
    {
      id: "extras",
      group: "features",
      title: "Extras",
      multiple: true,
      choices: [choice("map", "screen", "map"), choice("offline", "badge", "Offline", true)],
    },
    { id: "single", title: "No choice", multiple: false, choices: [choice("a", "badge", "")] },
  ],
};
const storefront = normalizeStorefront(raw)!;

describe("normalizeStorefront", () => {
  it("repairs unreadable colours and fills what a model left out", () => {
    expect(contrast(storefront.direction.ink, storefront.direction.paper)).toBeGreaterThan(7);
    expect(storefront.direction.second).toMatch(/^#[0-9a-f]{6}$/);
    expect(storefront.direction.layout).toBe("split");
    expect(normalizeStorefront(raw)).toEqual(storefront);
  });

  it("drops options without a decision and effects that point nowhere", () => {
    expect(storefront.options.map(({ id }) => id)).toEqual(["theme", "extras"]);
    const broken = normalizeStorefront({
      ...raw,
      options: [{ ...raw.options[1], choices: [choice("x", "screen", "missing")] }],
    })!;
    expect(broken.options[0]!.choices[0]).toMatchObject({ effect: "badge", value: "" });
  });

  it("keeps markup and links out of drawings", () => {
    const { emblem } = normalizeStorefront({
      ...raw,
      emblem: [
        { d: "M0 0L64 64Z", tone: "accent" },
        { d: 'M0 0"/><script>', tone: "ink" },
        { d: "url(https://example.com)", tone: "ink" },
      ],
    })!;
    expect(emblem).toEqual([{ d: "M0 0L64 64Z", tone: "accent" }]);
  });

  it("rejects an answer that shows no product", () => {
    expect(normalizeStorefront("no")).toBeNull();
    expect(normalizeStorefront({ name: "X", screens: [] })).toBeNull();
  });
});

describe("configuration", () => {
  it("starts with the recommendations and always has one choice where one is needed", () => {
    expect(resolveSelections(storefront, {})).toEqual({ theme: ["light"], extras: ["offline"] });
    expect(resolveSelections(storefront, { theme: ["gone"], extras: [] })).toEqual({
      theme: ["light"],
      extras: [],
    });
  });

  it("changes the product at once", () => {
    expect(deriveLook(storefront, {})).toMatchObject({ screens: ["today"], badges: ["Offline"] });
    const look = deriveLook(storefront, { theme: ["dark"], extras: ["map"] });
    expect(look.screens).toEqual(["today", "map"]);
    expect(look.badges).toEqual([]);
    expect(contrast(look.paper, "#000000")).toBeLessThan(3);
    expect(contrast(look.ink, look.paper)).toBeGreaterThan(7);
  });

  it("toggles in the order of the page", () => {
    const extras = storefront.options[1]!;
    expect(toggleChoice(extras, ["offline"], "map")).toEqual(["map", "offline"]);
    expect(toggleChoice(extras, ["map", "offline"], "map")).toEqual(["offline"]);
    expect(toggleChoice(storefront.options[0]!, ["light"], "dark")).toEqual(["dark"]);
  });

  it("orders what was chosen and says what was not", () => {
    const specification = buildSpecification({
      idea: "Tides",
      storefront,
      selections: { theme: ["dark"], extras: ["map"] },
      wishes: " Fast ",
    });
    expect(specification).toMatchObject({
      wishes: "Fast",
      platforms: ["phone"],
      declined: [{ option: "Extras", label: "offline" }],
    });
    expect(specification.choices.map(({ requirement }) => requirement)).toEqual([
      "Build dark",
      "Build map",
    ]);
    expect(specification.screens).toHaveLength(2);
  });
});

it("reads the command only at the start of a message", () => {
  expect(parseWebsplainerCommand("/websplainer a tide app\nfor sailors")).toEqual({
    idea: "a tide app\nfor sailors",
  });
  expect(parseWebsplainerCommand("/websplainer")).toEqual({ idea: "" });
  expect(parseWebsplainerCommand("/websplainers x")).toBeNull();
  expect(parseWebsplainerCommand("see /websplainer")).toBeNull();
});
