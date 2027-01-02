import type { StorefrontItem, StorefrontScreen } from "@t3tools/contracts/websplainer";

import { artwork } from "./art.ts";
import { animate, flip, h, hash, random, s, tween } from "./dom.ts";

/** One screen of the product. Everything on it reacts, so a page never shows a dead button. */
export interface ScreenView {
  readonly element: HTMLElement;
  /** The main button of the product. */
  readonly act: () => void;
  /** Points at one entry. */
  readonly focus: (index: number) => void;
}

type Render = (screen: StorefrontScreen, language: string) => ScreenView;

const wrap = (index: number, length: number) => ((index % length) + length) % length;

/** Marks one of several elements as the current one. */
function selector(elements: ReadonlyArray<Element>, show?: (index: number) => void) {
  let current = 0;
  const select = (index: number) => {
    current = wrap(index, elements.length);
    for (const [at, element] of elements.entries()) {
      element.toggleAttribute("data-on", at === current);
      if (element instanceof HTMLButtonElement)
        element.setAttribute("aria-pressed", String(at === current));
    }
    show?.(current);
  };
  return { select, next: () => select(current + 1), current: () => current };
}

const tagOf = (item: StorefrontItem) =>
  item.tag ? h("span", { class: "tag", text: item.tag }) : null;
const meter = (value: number) =>
  h("span", { class: "meter" }, h("i", { style: { "--value": value / 100 } }));
const words = (title: string, detail: string) =>
  h(
    "span",
    { class: "words" },
    h("b", { text: title }),
    detail ? h("small", { text: detail }) : null,
  );

/** A smooth line through values, in a 300 by 100 box. */
function curve(values: ReadonlyArray<number>) {
  const points = values.map((value, index) => ({
    x: (index / Math.max(1, values.length - 1)) * 300,
    y: 88 - value * 0.72,
  }));
  const line = points.reduce((path, point, index) => {
    const previous = points[index - 1];
    if (!previous) return `M${point.x} ${point.y}`;
    const middle = (previous.x + point.x) / 2;
    return `${path}C${middle} ${previous.y} ${middle} ${point.y} ${point.x} ${point.y}`;
  }, "");
  return { line, points };
}

const dashboard: Render = ({ items }) => {
  const plot = h("div", { class: "plot" });
  const title = h("b");
  const detail = h("small");
  const value = h("span", { class: "figure" });
  const tiles = items.map((item, index) =>
    h(
      "button",
      { class: "tile", type: "button", on: { click: () => pick.select(index) } },
      words(item.title, item.detail),
      meter(item.value),
    ),
  );
  const pick = selector(tiles, (index) => {
    const item = items[index]!;
    title.textContent = item.title;
    detail.textContent = item.detail;
    value.textContent = item.tag;
    const next = random(hash(item.title));
    const values = Array.from({ length: 9 }, (_, at) =>
      at === 8
        ? item.value
        : Math.min(98, Math.max(4, item.value * (0.5 + at * 0.06) + next() * 34 - 12)),
    );
    const { line, points } = curve(values);
    const end = points.at(-1)!;
    const path = s("path", { d: line, class: "stroke" });
    const area = s("path", { d: `${line}V100H0Z`, class: "area" });
    plot.replaceChildren(
      s("svg", { viewBox: "0 0 300 100", preserveAspectRatio: "none" }, area, path),
      h("i", { class: "dot", style: { left: "100%", top: `${end.y}%` } }),
    );
    animate(plot, [{ clipPath: "inset(-20% 100% 0 0)" }, { clipPath: "inset(-20% -5% 0 0)" }], {
      duration: 900,
    });
  });
  pick.select(0);
  const element = h(
    "div",
    { class: "dashboard" },
    h(
      "section",
      { class: "lead" },
      h("header", {}, h("span", { class: "words" }, title, detail), value),
      plot,
    ),
    h("div", { class: "tiles" }, ...tiles),
  );
  return { element, act: pick.next, focus: pick.select };
};

const list: Render = ({ items }) => {
  const rows = items.map((item, index) => {
    const row = h(
      "button",
      {
        class: "row",
        type: "button",
        "aria-pressed": String(item.value >= 100),
        "data-done": item.value >= 100,
        "data-flip": true,
        on: { click: () => toggle(index) },
      },
      h(
        "span",
        { class: "check" },
        s("svg", { viewBox: "0 0 16 16" }, s("path", { d: "M3.5 8.5l3 3 6-7", pathLength: 1 })),
      ),
      words(item.title, item.detail),
      tagOf(item),
    );
    return row;
  });
  const toggle = (index: number) => {
    const done = rows[index]!.toggleAttribute("data-done");
    rows[index]!.setAttribute("aria-pressed", String(done));
  };
  const focus = selector(rows.map((row) => row.querySelector(".words")!));
  return {
    element: h("div", { class: "list" }, ...rows),
    act: () => {
      const open = rows.findIndex((row) => !row.hasAttribute("data-done"));
      if (open === -1) for (const index of rows.keys()) toggle(index);
      else toggle(open);
    },
    focus: (index) => {
      focus.select(index);
      for (const [at, row] of rows.entries())
        row.toggleAttribute("data-on", at === wrap(index, rows.length));
    },
  };
};

const board: Render = ({ items }) => {
  const names = [...new Set(items.map(({ tag }) => tag || "•"))].slice(0, 4);
  const columns = names.map((name) => h("div", { class: "column" }, h("h4", { text: name })));
  const element = h("div", { class: "board", style: { "--columns": columns.length } }, ...columns);
  const cards = items.map((item, index) => {
    const card = h(
      "button",
      { class: "card", type: "button", "data-flip": true, on: { click: () => move(index) } },
      words(item.title, item.detail),
      meter(item.value),
    );
    columns[Math.max(0, names.indexOf(item.tag || "•"))]!.append(card);
    return card;
  });
  const focus = selector(cards);
  const move = (index: number) => {
    const card = cards[index]!;
    const at = columns.findIndex((column) => column.contains(card));
    flip(element, () => columns[wrap(at + 1, columns.length)]!.append(card));
    focus.select(index);
  };
  return { element, act: () => move(focus.current()), focus: focus.select };
};

const calendar: Render = ({ items }, language) => {
  const monday = new Date(2026, 0, 5);
  const days = Array.from({ length: 5 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const name = new Intl.DateTimeFormat(language, { weekday: "short" }).format(date);
    return h("div", { class: "day" }, h("h4", { text: name }));
  });
  const taken = days.map(() => 4);
  const detail = h("div", { class: "detail" });
  const events = items.map((item, index) => {
    const day = (index * 2) % days.length;
    const length = 17 + (item.value % 15);
    const top = Math.min(100 - length, Math.max(taken[day]!, (index * 19) % 48));
    taken[day] = top + length + 3;
    const event = h(
      "button",
      {
        class: "event",
        type: "button",
        "data-tone": index % 3,
        style: { top: `${top}%`, height: `${length}%` },
        on: { click: () => pick.select(index) },
      },
      h("b", { text: item.title }),
    );
    days[day]!.append(event);
    return event;
  });
  const pick = selector(events, (index) => {
    const item = items[index]!;
    detail.replaceChildren(
      words(item.title, item.detail),
      ...[tagOf(item)].filter((tag) => tag !== null),
    );
  });
  pick.select(0);
  return {
    element: h("div", { class: "calendar" }, h("div", { class: "week" }, ...days), detail),
    act: pick.next,
    focus: pick.select,
  };
};

const chat: Render = ({ items }) => {
  const self = items.length > 1 ? items[1]!.tag : "";
  const messages = items.map((item) =>
    h(
      "div",
      { class: "message", "data-self": item.tag === self },
      item.tag ? h("small", { text: item.tag }) : null,
      h("p", { text: item.title }),
      item.detail ? h("span", { text: item.detail }) : null,
    ),
  );
  const log = h("div", { class: "log" }, ...messages.slice(0, Math.max(3, messages.length - 2)));
  let at = log.childElementCount;
  const act = () => {
    if (at >= messages.length) {
      log.replaceChildren();
      at = 0;
    }
    const message = messages[at]!;
    at += 1;
    log.append(message);
    log.scrollTop = log.scrollHeight;
    animate(
      message,
      [
        { opacity: 0, transform: "translateY(1em) scale(.96)" },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: 380,
      },
    );
  };
  const draft = h("button", { class: "draft", type: "button", on: { click: act } });
  draft.append(
    h("span"),
    s("svg", { viewBox: "0 0 16 16" }, s("path", { d: "M8 13V3M3.5 7.5L8 3l4.5 4.5" })),
  );
  return {
    element: h("div", { class: "chat" }, log, draft),
    act,
    focus: (index) => {
      const target = messages[wrap(index, messages.length)]!;
      for (const message of messages) message.toggleAttribute("data-on", message === target);
    },
  };
};

const table: Render = ({ items }) => {
  const rows = items.map((item) =>
    h(
      "div",
      { class: "line", "data-flip": true },
      words(item.title, item.detail),
      tagOf(item) ?? h("span"),
      meter(item.value),
      h("output", { text: String(item.value) }),
    ),
  );
  const body = h("div", { class: "lines" }, ...rows);
  let descending = false;
  const act = () => {
    descending = !descending;
    const order = items
      .map(({ value }, index) => ({ value, index }))
      .sort((a, b) => (descending ? b.value - a.value : a.index - b.index));
    flip(body, () => body.append(...order.map(({ index }) => rows[index]!)));
  };
  return { element: h("div", { class: "table" }, body), act, focus: selector(rows).select };
};

const editor: Render = ({ title, items }) => {
  const blocks = items.map((item) =>
    h("section", {}, h("h4", { text: item.title }), h("p", { text: item.detail })),
  );
  const outline = items.map((item, index) =>
    h("button", { type: "button", text: item.title, on: { click: () => pick.select(index) } }),
  );
  const page = h("div", { class: "sheet" }, h("h3", { text: title }), ...blocks);
  const pick = selector(outline, (index) => {
    for (const [at, block] of blocks.entries()) block.toggleAttribute("data-on", at === index);
    page.scrollTo({
      top: Math.max(0, blocks[index]!.offsetTop - page.clientHeight * 0.35),
      behavior: "smooth",
    });
  });
  pick.select(0);
  return {
    element: h("div", { class: "editor" }, h("nav", { class: "outline" }, ...outline), page),
    act: pick.next,
    focus: pick.select,
  };
};

const gallery: Render = ({ items }) => {
  const element = h("div", { class: "gallery" });
  const pieces = items.map((item, index) =>
    h(
      "button",
      {
        class: "piece",
        type: "button",
        "data-flip": true,
        on: { click: () => flip(element, () => pick.select(index)) },
      },
      artwork(item.title),
      h(
        "span",
        { class: "caption" },
        h("b", { text: item.title }),
        h("small", { text: item.detail || item.tag }),
      ),
    ),
  );
  element.append(...pieces);
  const pick = selector(pieces);
  pick.select(0);
  return {
    element,
    act: () => flip(element, pick.next),
    focus: (index) => flip(element, () => pick.select(index)),
  };
};

const player: Render = ({ items }) => {
  const cover = h("div", { class: "cover" });
  const title = h("span", { class: "words" });
  const bars = h("div", { class: "bars" });
  const icon = s("path");
  let stop: (() => void) | null = null;
  const halt = () => {
    stop?.();
    stop = null;
    icon.setAttribute("d", "M5 3l8 5-8 5Z");
  };
  const act = () => {
    if (stop) return halt();
    icon.setAttribute("d", "M4 3h3v10H4ZM9 3h3v10H9Z");
    const all = [...bars.children];
    stop = tween(
      14_000,
      (progress) => {
        for (const [index, bar] of all.entries())
          bar.toggleAttribute("data-on", index / all.length < progress);
      },
      halt,
    );
  };
  const tracks = items.map((item, index) =>
    h(
      "button",
      { class: "track", type: "button", on: { click: () => pick.select(index) } },
      words(item.title, item.detail),
      tagOf(item),
    ),
  );
  const pick = selector(tracks, (index) => {
    halt();
    const item = items[index]!;
    cover.replaceChildren(artwork(item.title));
    title.replaceChildren(h("b", { text: item.title }), h("small", { text: item.detail }));
    const next = random(hash(item.title));
    bars.replaceChildren(
      ...Array.from({ length: 48 }, (_, at) =>
        h("i", {
          style: { height: `${18 + next() * 52 * (0.5 + Math.abs(Math.sin(at / 6))) + 10}%` },
        }),
      ),
    );
  });
  pick.select(0);
  const play = h("button", {
    class: "play",
    type: "button",
    "aria-label": items[0]!.title,
    on: { click: act },
  });
  play.append(s("svg", { viewBox: "0 0 16 16" }, icon));
  return {
    element: h(
      "div",
      { class: "player" },
      h(
        "div",
        { class: "now" },
        cover,
        h("div", { class: "controls" }, title, h("div", { class: "transport" }, play, bars)),
      ),
      h("div", { class: "tracks" }, ...tracks),
    ),
    act,
    focus: pick.select,
  };
};

const map: Render = ({ title, items }) => {
  const next = random(hash(title + items[0]!.title));
  const roads = Array.from({ length: 9 }, (_, index) => {
    const a = next() * 100;
    const b = next() * 100;
    const c = next() * 100;
    return index % 2 === 0
      ? `M-5 ${a}C30 ${b} 60 ${c} 105 ${b}`
      : `M${a} -5C${b} 30 ${c} 60 ${b} 105`;
  });
  const water = 20 + next() * 40;
  const pins = items.map((item, index) => {
    const x = 12 + ((index * 37 + next() * 14) % 76);
    const y = 16 + ((index * 23 + next() * 12) % 58);
    return h(
      "button",
      {
        class: "pin",
        type: "button",
        "aria-label": item.title,
        style: { left: `${x}%`, top: `${y}%` },
        on: { click: () => pick.select(index) },
      },
      h("i"),
    );
  });
  const card = h("div", { class: "place" });
  const pick = selector(pins, (index) => {
    const item = items[index]!;
    card.replaceChildren(
      words(item.title, item.detail),
      ...[tagOf(item)].filter((tag) => tag !== null),
    );
    animate(
      card,
      [
        { opacity: 0, transform: "translateY(.6em)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 300 },
    );
  });
  pick.select(0);
  return {
    element: h(
      "div",
      { class: "map" },
      s(
        "svg",
        { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" },
        s("path", {
          class: "water",
          d: `M-5 ${water}C20 ${water + 22} 45 ${water - 18} 62 ${water + 20}S90 ${water + 40} 105 ${water + 22}V105H-5Z`,
        }),
        ...roads.map((d, index) => s("path", { class: index < 3 ? "road wide" : "road", d })),
      ),
      ...pins,
      card,
    ),
    act: pick.next,
    focus: pick.select,
  };
};

const form: Render = ({ items }) => {
  const fields = items.map((item, index) => {
    const control =
      index % 3 === 0
        ? h("input", {
            class: "entry",
            type: "text",
            value: item.detail || item.tag,
            "aria-label": item.title,
          })
        : index % 3 === 1
          ? h("input", {
              class: "range",
              type: "range",
              min: 0,
              max: 100,
              value: item.value,
              "aria-label": item.title,
              style: { "--value": `${item.value}%` },
              on: {
                input: (event) => {
                  const range = event.currentTarget as HTMLInputElement;
                  range.style.setProperty("--value", `${range.value}%`);
                },
              },
            })
          : h("button", {
              class: "switch",
              type: "button",
              role: "switch",
              "aria-checked": String(item.value >= 50),
              "aria-label": item.title,
              on: {
                click: (event) => {
                  const toggle = event.currentTarget as HTMLElement;
                  toggle.setAttribute(
                    "aria-checked",
                    String(toggle.getAttribute("aria-checked") !== "true"),
                  );
                },
              },
            });
    return h(
      "div",
      { class: "field", "data-kind": index % 3 },
      words(item.title, index % 3 === 0 ? item.tag : item.detail),
      control,
    );
  });
  const pick = selector(fields);
  return {
    element: h("div", { class: "form" }, ...fields),
    act: () => {
      for (const [index, field] of fields.entries()) {
        animate(field, [{ opacity: 0.35 }, { opacity: 1 }], { duration: 320, delay: index * 60 });
      }
    },
    focus: pick.select,
  };
};

const graph: Render = ({ title, items }) => {
  const next = random(hash(title));
  const places = items.map((item, index) => {
    if (index === 0) return { x: 50, y: 46, size: 7 };
    const angle = (index / (items.length - 1)) * Math.PI * 2 + next() * 0.4 - Math.PI / 2;
    return {
      x: 50 + Math.cos(angle) * 34,
      y: 47 + Math.sin(angle) * 32,
      size: 3.6 + item.value / 30,
    };
  });
  const links = places.slice(1).map((place, index) => ({ from: 0, to: index + 1, place }));
  for (let index = 1; index + 1 < places.length; index += 2) {
    links.push({ from: index, to: index + 1, place: places[index + 1]! });
  }
  const lines = links.map(({ from, place }) =>
    s("line", { x1: places[from]!.x, y1: places[from]!.y, x2: place.x, y2: place.y }),
  );
  const nodes = items.map((item, index) => {
    const { x, y, size } = places[index]!;
    return h(
      "button",
      {
        class: "node",
        type: "button",
        style: { left: `${x}%`, top: `${y}%`, "--size": `${size / 4}em` },
        on: { click: () => pick.select(index) },
      },
      h("i"),
      h("b", { text: item.title }),
    );
  });
  const detail = h("div", { class: "place" });
  const pick = selector(nodes, (index) => {
    const item = items[index]!;
    detail.replaceChildren(
      words(item.title, item.detail),
      ...[tagOf(item)].filter((tag) => tag !== null),
    );
    for (const [at, line] of lines.entries()) {
      line.toggleAttribute("data-on", links[at]!.from === index || links[at]!.to === index);
    }
  });
  pick.select(0);
  return {
    element: h(
      "div",
      { class: "graph" },
      s(
        "svg",
        { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" },
        ...lines,
      ),
      ...nodes,
      detail,
    ),
    act: pick.next,
    focus: pick.select,
  };
};

const terminal: Render = ({ items }) => {
  const entries = items.map((item) =>
    h(
      "div",
      { class: "command" },
      h("p", {}, h("i", { text: "$ " }), h("b", { text: item.title })),
      item.detail ? h("pre", { text: item.detail }) : null,
      item.tag ? h("em", { text: item.tag }) : null,
    ),
  );
  const screen = h("div", { class: "shell" }, ...entries.slice(0, Math.max(2, entries.length - 2)));
  const caret = h("p", { class: "caret" }, h("i", { text: "$ " }), h("span"));
  screen.append(caret);
  let at = screen.childElementCount - 1;
  let stop = () => {};
  const act = () => {
    stop();
    if (at >= entries.length) {
      screen.replaceChildren(caret);
      at = 0;
    }
    const entry = entries[at]!;
    const text = items[at]!.title;
    at += 1;
    const typed = entry.querySelector("b")!;
    const rest = [...entry.children].slice(1) as HTMLElement[];
    for (const part of rest) part.hidden = true;
    caret.before(entry);
    stop = tween(
      Math.min(900, text.length * 28),
      (progress) => {
        typed.textContent = text.slice(0, Math.ceil(text.length * progress));
      },
      () => {
        for (const part of rest) part.hidden = false;
        screen.scrollTop = screen.scrollHeight;
      },
    );
  };
  return { element: screen, act, focus: selector(entries).select };
};

const game: Render = ({ title, items }) => {
  const columns = 9;
  const rows = 6;
  const score = h("b", { class: "score" });
  const found = items.map((item) => h("li", { text: item.title }));
  const field = h("div", {
    class: "field-grid",
    tabindex: 0,
    role: "application",
    "aria-label": title,
  });
  const hero = h("i", { class: "piece-hero" });
  let tokens: HTMLElement[] = [];
  let position = { x: 0, y: 0 };
  const place = (element: HTMLElement, x: number, y: number) => {
    element.style.setProperty("--x", String(x));
    element.style.setProperty("--y", String(y));
  };
  const count = () => {
    score.textContent = `${tokens.filter((token) => token.hasAttribute("data-taken")).length} / ${tokens.length}`;
  };
  const move = (x: number, y: number) => {
    position = { x: Math.min(columns - 1, Math.max(0, x)), y: Math.min(rows - 1, Math.max(0, y)) };
    place(hero, position.x, position.y);
    for (const [index, token] of tokens.entries()) {
      if (token.dataset.at !== `${position.x}:${position.y}` || token.hasAttribute("data-taken"))
        continue;
      token.setAttribute("data-taken", "");
      found[index]!.setAttribute("data-on", "");
    }
    count();
  };
  let round = 0;
  const start = () => {
    round += 1;
    const next = random(hash(title) + round);
    const used = new Set(["0:0"]);
    tokens = items.map((_, index) => {
      let at = "0:0";
      while (used.has(at)) at = `${Math.floor(next() * columns)}:${Math.floor(next() * rows)}`;
      used.add(at);
      const token = h("i", { class: "token", "data-at": at, "data-tone": index % 3 });
      const [x, y] = at.split(":").map(Number) as [number, number];
      place(token, x, y);
      return token;
    });
    for (const entry of found) entry.removeAttribute("data-on");
    field.replaceChildren(...tokens, hero);
    move(0, 0);
  };
  field.addEventListener("click", (event) => {
    const box = field.getBoundingClientRect();
    move(
      Math.floor(((event.clientX - box.left) / box.width) * columns),
      Math.floor(((event.clientY - box.top) / box.height) * rows),
    );
  });
  field.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    if (!step) return;
    event.preventDefault();
    move(position.x + step[0]!, position.y + step[1]!);
  });
  start();
  return {
    element: h(
      "div",
      { class: "game" },
      field,
      h("div", { class: "found" }, score, h("ul", {}, ...found)),
    ),
    act: start,
    focus: (index) => {
      const [x, y] = tokens[wrap(index, tokens.length)]!.dataset.at!.split(":").map(Number) as [
        number,
        number,
      ];
      move(x, y);
    },
  };
};

export const SCREENS: Record<StorefrontScreen["layout"], Render> = {
  dashboard,
  list,
  board,
  calendar,
  chat,
  table,
  editor,
  gallery,
  player,
  map,
  form,
  graph,
  terminal,
  game,
};
