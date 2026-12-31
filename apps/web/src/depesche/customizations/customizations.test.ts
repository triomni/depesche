import type { Customization } from "@t3tools/contracts/customization";
import { describe, expect, it } from "vite-plus/test";

import { matchesShortcut } from "./api";
import { readShare, shareFileName, writeShare } from "./share";

const clock = {
  id: "clock",
  name: "Uhr",
  icon: "🕒",
  script: "depesche.toast({ title: '}' })",
  enabled: true,
  imported: true,
} as Customization;

describe("sharing", () => {
  it("round-trips the content without the person's own choices", () => {
    const text = writeShare([clock]);
    expect(text).not.toContain("enabled");
    expect(text).not.toContain("imported");
    const { enabled: _enabled, imported: _imported, ...content } = clock;
    expect(readShare(text)).toEqual([content]);
    expect(readShare(`Probier mal:\n\`\`\`json\n${text}\n\`\`\`\nViel Spaß`)).toEqual([content]);
  });

  it.each([
    ["no share", "hello"],
    ["other JSON", '{"name":"x"}'],
    [
      "an id that leaves the folder",
      '{"format":"depesche-customizations","version":1,"customizations":[{"id":"../x","name":"x"}]}',
    ],
    ["an empty list", '{"format":"depesche-customizations","version":1,"customizations":[]}'],
  ])("refuses %s", (_name, text) => {
    expect(readShare(text)).toBeNull();
  });

  it("names the file after a single change", () => {
    expect(shareFileName([clock])).toBe("clock.depesche");
    expect(shareFileName([clock, clock])).toBe("depesche-customizations.depesche");
  });
});

describe("matchesShortcut", () => {
  const press = (key: string, modifiers: Partial<KeyboardEvent> = {}) => ({
    key,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...modifiers,
  });
  it("maps mod to Command on a Mac and Control elsewhere", () => {
    expect(matchesShortcut("mod+k", press("k", { metaKey: true }), true)).toBe(true);
    expect(matchesShortcut("mod+k", press("k", { ctrlKey: true }), true)).toBe(false);
    expect(matchesShortcut("mod+k", press("k", { ctrlKey: true }), false)).toBe(true);
  });
  it("needs exactly the named modifiers", () => {
    expect(matchesShortcut("alt+shift+K", press("K", { altKey: true, shiftKey: true }), true)).toBe(
      true,
    );
    expect(matchesShortcut("k", press("k", { shiftKey: true }), true)).toBe(false);
  });
});
