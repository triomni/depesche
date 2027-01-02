import {
  type ProductSpecification,
  STOREFRONT_CORNERS,
  STOREFRONT_DEVICES,
  STOREFRONT_EFFECTS,
  STOREFRONT_LAYOUTS,
  STOREFRONT_MOTIFS,
  STOREFRONT_MOTIONS,
  STOREFRONT_OPTION_GROUPS,
  STOREFRONT_SCREEN_LAYOUTS,
  STOREFRONT_SECTIONS,
  STOREFRONT_TYPEFACES,
  type Storefront,
  type StorefrontChoice,
  type StorefrontOption,
  type StorefrontScreen,
  type StorefrontSection,
  type StorefrontShape,
  type WebsplainerSelections,
} from "@t3tools/contracts/websplainer";

import { contrast, isDark, mixHex, parseHex, readableOn, toHex } from "./storefrontColor.ts";

const MAX_SCREENS = 6;
const MAX_ITEMS = 8;
const MAX_SECTIONS = 7;
const MAX_OPTIONS = 9;
const MAX_CHOICES = 8;

type Fields = { readonly [key: string]: unknown };

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const fields = (value: unknown): Fields => (isFields(value) ? value : {});
const list = (value: unknown, max: number): ReadonlyArray<Fields> =>
  Array.isArray(value) ? value.filter(isFields).slice(0, max) : [];

// Line breaks and control characters in a label would only break its layout.
function text(value: unknown, max: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const clean = String(value)
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1).replace(/[\ud800-\udbff]$/, "");
  return `${cut.replace(/\s+\S*$/, "") || cut}…`;
}

const texts = (value: unknown, count: number, max: number): ReadonlyArray<string> =>
  Array.isArray(value)
    ? value
        .map((entry) => text(entry, max))
        .filter((entry) => entry !== "")
        .slice(0, count)
    : [];

/** A stable number for a text, so what a model left out is filled the same way every time. */
export function storefrontSeed(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16_777_619);
  }
  return hash >>> 0;
}

/** For a page whose model drew nothing usable: a mark that still belongs to the name alone. */
function fallbackEmblem(name: string): Storefront["emblem"] {
  const tones = ["accent", "ink", "accent", "second", "accent"] as const;
  return Array.from({ length: 9 }, (_, index) => {
    const seed = storefrontSeed(`${name}${index}`);
    const x = 8 + (index % 3) * 16;
    const y = 8 + Math.floor(index / 3) * 16;
    const shapes = [
      `M${x} ${y}h16a16 16 0 0 1-16 16Z`,
      `M${x + 16} ${y}v16a16 16 0 0 1-16-16Z`,
      `M${x + 16} ${y + 16}h-16a16 16 0 0 1 16-16Z`,
      `M${x} ${y + 16}v-16a16 16 0 0 1 16 16Z`,
      `M${x} ${y}h16v16h-16Z`,
    ];
    return { d: shapes[(seed >>> 4) % 5]!, tone: tones[(seed >>> 9) % 5]! };
  });
}

function oneOf<const T extends string>(value: unknown, allowed: ReadonlyArray<T>, seed: number): T {
  return allowed.find((entry) => entry === value) ?? allowed[seed % allowed.length]!;
}

const isOneOf = <const T extends string>(value: string, allowed: ReadonlyArray<T>): value is T =>
  allowed.some((entry) => entry === value);

const hex = (value: unknown): string | null => {
  const parsed = typeof value === "string" ? parseHex(value) : null;
  return parsed === null ? null : toHex(parsed);
};

function uniqueId(value: unknown, fallback: string, taken: Set<string>): string {
  const base =
    text(value, 40)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || fallback;
  let id = base;
  for (let copy = 2; taken.has(id); copy += 1) id = `${base}-${copy}`;
  taken.add(id);
  return id;
}

/** Only path data, so a shape can never carry markup, a link, or a huge drawing. */
function shapes(value: unknown): ReadonlyArray<StorefrontShape> {
  return list(value, 8).flatMap((shape) => {
    const d = typeof shape.d === "string" ? shape.d.trim() : "";
    return /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]{3,900}$/.test(d)
      ? [{ d, tone: oneOf(shape.tone, ["ink", "accent", "second", "paper"], 0) }]
      : [];
  });
}

function normalizeEffect(
  effect: StorefrontChoice["effect"],
  value: string,
  screens: ReadonlyArray<StorefrontScreen>,
): Pick<StorefrontChoice, "effect" | "value"> {
  const valid =
    effect === "accent"
      ? hex(value)
      : effect === "screen"
        ? (screens.find((screen) => screen.id === uniqueId(value, "", new Set()))?.id ?? null)
        : effect === "badge"
          ? value || null
          : isOneOf(
                value,
                {
                  theme: ["light", "dark"],
                  corners: STOREFRONT_CORNERS,
                  density: ["compact", "roomy"],
                  typeface: STOREFRONT_TYPEFACES,
                  device: STOREFRONT_DEVICES,
                }[effect],
              )
            ? value
            : null;
  return valid === null ? { effect: "badge", value: "" } : { effect, value: valid };
}

/**
 * Turns a model's answer into a page that always renders: it cuts what is too long, repairs
 * colours nobody could read, and drops references to things that do not exist. Null when too
 * little is left to show or order.
 */
export function normalizeStorefront(raw: unknown): Storefront | null {
  const page = fields(raw);
  const name = text(page.name, 32);
  if (name === "") return null;
  const seed = storefrontSeed(name);

  const direction = fields(page.direction);
  const paper = hex(direction.paper) ?? (seed % 2 === 0 ? "#f3f5f7" : "#101418");
  const rawInk = hex(direction.ink) ?? (isDark(paper) ? "#f4f6f8" : "#12161c");
  const ink = contrast(rawInk, paper) >= 7 ? rawInk : readableOn(rawInk, paper, 9);
  const accent = hex(direction.accent) ?? "#2f6bff";
  const second = hex(direction.second) ?? mixHex(accent, ink, 0.45);

  const screenIds = new Set<string>();
  const screens = list(page.screens, MAX_SCREENS).flatMap((screen, index): StorefrontScreen[] => {
    const label = text(screen.label, 18) || text(screen.title, 18);
    const items = list(screen.items, MAX_ITEMS).flatMap((item) => {
      const title = text(item.title, 64);
      if (title === "") return [];
      const value = typeof item.value === "number" && Number.isFinite(item.value) ? item.value : 50;
      return [
        {
          title,
          detail: text(item.detail, 120),
          tag: text(item.tag, 18),
          value: Math.round(Math.min(100, Math.max(0, value))),
        },
      ];
    });
    if (label === "" || items.length === 0) return [];
    return [
      {
        id: uniqueId(screen.id, `screen-${index + 1}`, screenIds),
        label,
        title: text(screen.title, 48) || label,
        layout: oneOf(screen.layout, STOREFRONT_SCREEN_LAYOUTS, 1),
        action: text(screen.action, 24),
        items,
      },
    ];
  });
  if (screens.length === 0) return null;

  const story = list(page.story, MAX_SECTIONS).flatMap((section): StorefrontSection[] => {
    const title = text(section.title, 90);
    const points = list(section.points, 6).flatMap((point) => {
      const pointTitle = text(point.title, 48);
      return pointTitle === "" ? [] : [{ title: pointTitle, detail: text(point.detail, 180) }];
    });
    const kind = oneOf(section.kind, STOREFRONT_SECTIONS, 0);
    // A diagram or a list of facts without entries would be an empty box.
    if (title === "" || (kind !== "statement" && kind !== "feature" && points.length < 2))
      return [];
    const wanted = uniqueId(section.screen, "", new Set());
    return [
      {
        kind,
        title,
        text: text(section.text, 320),
        screen: screens.find((screen) => screen.id === wanted)?.id ?? screens[0]!.id,
        points,
      },
    ];
  });

  const optionIds = new Set<string>();
  const options = list(page.options, MAX_OPTIONS).flatMap((option, index): StorefrontOption[] => {
    const title = text(option.title, 48);
    const choiceIds = new Set<string>();
    const choices = list(option.choices, MAX_CHOICES).flatMap((choice, at): StorefrontChoice[] => {
      const label = text(choice.label, 40);
      if (label === "") return [];
      const effect = oneOf(choice.effect, STOREFRONT_EFFECTS, 7);
      const effort = typeof choice.effort === "number" ? Math.round(choice.effort) : 1;
      return [
        {
          id: uniqueId(choice.id, `choice-${at + 1}`, choiceIds),
          label,
          detail: text(choice.detail, 120),
          effort: Math.min(3, Math.max(1, Number.isFinite(effort) ? effort : 1)),
          recommended: choice.recommended === true,
          requirement: text(choice.requirement, 400) || label,
          ...normalizeEffect(effect, text(choice.value, 40), screens),
        },
      ];
    });
    const multiple = option.multiple === true;
    // One single choice is no decision.
    if (title === "" || choices.length < (multiple ? 1 : 2)) return [];
    return [
      {
        id: uniqueId(option.id, `option-${index + 1}`, optionIds),
        group: oneOf(option.group, STOREFRONT_OPTION_GROUPS, 1),
        title,
        help: text(option.help, 160),
        multiple,
        choices,
      },
    ];
  });

  const emblem = shapes(page.emblem);
  const brief = fields(page.brief);
  const pitch = text(page.pitch, 280);
  return {
    name,
    tagline: text(page.tagline, 90) || pitch,
    pitch,
    language: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(text(page.language, 20))
      ? text(page.language, 20)
      : "en",
    emblem: emblem.length > 0 ? emblem : fallbackEmblem(name),
    direction: {
      layout: oneOf(direction.layout, STOREFRONT_LAYOUTS, seed),
      typeface: oneOf(direction.typeface, STOREFRONT_TYPEFACES, seed >>> 3),
      motif: oneOf(direction.motif, STOREFRONT_MOTIFS, seed >>> 5),
      corners: oneOf(direction.corners, STOREFRONT_CORNERS, seed >>> 7),
      motion: oneOf(direction.motion, STOREFRONT_MOTIONS, seed >>> 9),
      paper,
      ink,
      accent,
      second,
    },
    device: oneOf(page.device, STOREFRONT_DEVICES, 0),
    screens,
    story,
    options,
    brief: {
      summary: text(brief.summary, 800) || pitch,
      audience: text(brief.audience, 240),
      requirements: texts(brief.requirements, 16, 320),
      acceptance: texts(brief.acceptance, 10, 320),
    },
  };
}

/**
 * The stored choices as the page allows them: unknown ids are dropped, and an option that needs
 * one choice always has exactly one.
 */
export function resolveSelections(
  storefront: Storefront,
  selections: WebsplainerSelections,
): WebsplainerSelections {
  return Object.fromEntries(
    storefront.options.map((option) => {
      const chosen = selections[option.id];
      const recommended = option.choices.filter((choice) => choice.recommended);
      const valid =
        chosen === undefined ? recommended : option.choices.filter(({ id }) => chosen.includes(id));
      const picked = option.multiple ? valid : [valid[0] ?? recommended[0] ?? option.choices[0]!];
      return [option.id, picked.map(({ id }) => id)];
    }),
  );
}

/** The choices after a click on `choiceId`. */
export function toggleChoice(
  option: StorefrontOption,
  chosen: ReadonlyArray<string>,
  choiceId: string,
): ReadonlyArray<string> {
  if (!option.multiple) return [choiceId];
  return option.choices
    .map(({ id }) => id)
    .filter((id) => (id === choiceId ? !chosen.includes(id) : chosen.includes(id)));
}

/** What the product looks like with a configuration. The page preview draws exactly this. */
export interface StorefrontLook {
  readonly paper: string;
  readonly ink: string;
  readonly accent: string;
  readonly second: string;
  readonly typeface: Storefront["direction"]["typeface"];
  readonly corners: Storefront["direction"]["corners"];
  readonly density: "compact" | "roomy";
  readonly devices: ReadonlyArray<Storefront["device"]>;
  readonly screens: ReadonlyArray<string>;
  readonly badges: ReadonlyArray<string>;
}

const chosenChoices = (storefront: Storefront, selections: WebsplainerSelections) =>
  storefront.options.flatMap((option) =>
    option.choices
      .filter(({ id }) => selections[option.id]?.includes(id))
      .map((choice) => ({ option, choice })),
  );

export function deriveLook(
  storefront: Storefront,
  selections: WebsplainerSelections,
): StorefrontLook {
  const { direction } = storefront;
  const look: { -readonly [Key in keyof StorefrontLook]: StorefrontLook[Key] } = {
    paper: direction.paper,
    ink: direction.ink,
    accent: direction.accent,
    second: direction.second,
    typeface: direction.typeface,
    corners: direction.corners,
    density: "roomy",
    devices: [],
    screens: [],
    badges: [],
  };
  const optional = new Set(
    storefront.options.flatMap(({ choices }) =>
      choices.filter(({ effect }) => effect === "screen").map(({ value }) => value),
    ),
  );
  const added = new Set<string>();
  const devices = new Set<Storefront["device"]>();
  const badges: Array<string> = [];
  for (const { choice } of chosenChoices(storefront, resolveSelections(storefront, selections))) {
    const { effect, value } = choice;
    if (effect === "accent") look.accent = value;
    else if (effect === "theme" && isDark(look.paper) !== (value === "dark")) {
      // The product keeps its hue when it changes between light and dark.
      const { paper, ink } = look;
      const dark = value === "dark";
      look.paper = mixHex(ink, dark ? "#000000" : "#ffffff", dark ? 0.35 : 0.6);
      look.ink = mixHex(paper, dark ? "#ffffff" : "#000000", dark ? 0.5 : 0.4);
    } else if (effect === "corners" && isOneOf(value, STOREFRONT_CORNERS)) look.corners = value;
    else if (effect === "typeface" && isOneOf(value, STOREFRONT_TYPEFACES)) look.typeface = value;
    else if (effect === "density") look.density = value === "compact" ? "compact" : "roomy";
    else if (effect === "device" && isOneOf(value, STOREFRONT_DEVICES)) devices.add(value);
    else if (effect === "screen") added.add(value);
    else if (effect === "badge" && value !== "") badges.push(value);
  }
  const screens = storefront.screens
    .map(({ id }) => id)
    .filter((id) => !optional.has(id) || added.has(id));
  return {
    ...look,
    ink: readableOn(look.ink, look.paper, 9),
    badges,
    devices: devices.size > 0 ? [...devices] : [storefront.device],
    // Everything can be optional. A product without any screen still needs one to show.
    screens: screens.length > 0 ? screens : [storefront.screens[0]!.id],
  };
}

/** How much the configuration adds to the work, from 0 to 1. */
export function configurationEffort(
  storefront: Storefront,
  selections: WebsplainerSelections,
): number {
  const total = (pick: (option: StorefrontOption) => number) =>
    storefront.options.reduce((sum, option) => sum + pick(option), 0);
  const most = total(({ multiple, choices }) =>
    multiple
      ? choices.reduce((sum, { effort }) => sum + effort, 0)
      : Math.max(...choices.map(({ effort }) => effort)),
  );
  const chosen = chosenChoices(storefront, selections).reduce(
    (sum, { choice }) => sum + choice.effort,
    0,
  );
  return most === 0 ? 0 : chosen / most;
}

export function buildSpecification(input: {
  readonly idea: string;
  readonly storefront: Storefront;
  readonly selections: WebsplainerSelections;
  readonly wishes: string;
}): ProductSpecification {
  const { storefront } = input;
  const selections = resolveSelections(storefront, input.selections);
  const look = deriveLook(storefront, selections);
  const chosen = chosenChoices(storefront, selections);
  const isChosen = new Set(chosen.map(({ choice }) => choice));
  return {
    version: 1,
    idea: input.idea,
    name: storefront.name,
    tagline: storefront.tagline,
    summary: storefront.brief.summary,
    audience: storefront.brief.audience,
    requirements: storefront.brief.requirements,
    acceptance: storefront.brief.acceptance,
    design: {
      paper: look.paper,
      ink: look.ink,
      accent: look.accent,
      second: look.second,
      typeface: look.typeface,
      corners: look.corners,
      density: look.density,
    },
    platforms: look.devices,
    screens: storefront.screens
      .filter(({ id }) => look.screens.includes(id))
      .map(({ label, title, layout, items }) => ({
        label,
        title,
        layout,
        examples: items.map((item) => item.title),
      })),
    choices: chosen.map(({ option, choice }) => ({
      group: option.group,
      option: option.title,
      label: choice.label,
      requirement: choice.requirement,
    })),
    declined: storefront.options.flatMap((option) =>
      option.multiple
        ? option.choices
            .filter((choice) => !isChosen.has(choice))
            .map(({ label }) => ({ option: option.title, label }))
        : [],
    ),
    wishes: input.wishes.trim(),
  };
}

/** `/websplainer an idea`, or null. The idea is empty when only the command was typed. */
export function parseWebsplainerCommand(value: string): { readonly idea: string } | null {
  const match = /^\/websplainer(?=\s|$)\s*([\s\S]*)$/i.exec(value.trim());
  return match ? { idea: match[1]!.trim() } : null;
}
