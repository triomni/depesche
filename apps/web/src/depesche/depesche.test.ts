import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_CHAT_STYLE, parseChatStyle, readableOn } from "./chatStyle";
import { messagePreview } from "./messagePreview";
import { avatarGradient, avatarInitials } from "./ThreadAvatar";
import { toMorse, wallpaperPattern } from "./wallpaper";

describe("parseChatStyle", () => {
  it("falls back to the defaults", () => {
    for (const stored of [null, undefined, "x", []])
      expect(parseChatStyle(stored)).toEqual(DEFAULT_CHAT_STYLE);
  });

  it("drops only the setting that is broken", () => {
    expect(
      parseChatStyle({ look: "minimal", tint: "neon", bubbleRadius: 900, accent: "#ABCDEF" }),
    ).toEqual({ ...DEFAULT_CHAT_STYLE, look: "minimal", bubbleRadius: 22, accent: "#abcdef" });
    expect(parseChatStyle({ accent: "url(javascript:0)" }).accent).toBeNull();
    expect(parseChatStyle({ messageScale: Number.NaN }).messageScale).toBe(100);
  });
});

it("picks a readable color on an accent", () => {
  expect(readableOn("#1b4d8f")).toBe("#ffffff");
  expect(readableOn("#ffe66d")).toBe("#0b0f14");
});

it("spells Morse and skips what has no code", () => {
  expect(toMorse("SOS 🙂 ok")).toEqual([
    ["...", "---", "..."],
    ["---", "-.-"],
  ]);
  // A text without any code still gets a wallpaper that can be drawn.
  expect(() => wallpaperPattern("morse", "🙂")).not.toThrow();
});

it("builds initials from project names", () => {
  expect(["wetter-app", "myShop", "über", "", "🚀 launch"].map(avatarInitials)).toEqual([
    "WA",
    "MS",
    "Ü",
    "",
    "🚀L",
  ]);
  expect(avatarGradient("shop")).toEqual(avatarGradient("shop"));
});

it("previews a message as one plain line", () => {
  expect(messagePreview("## Fertig\n\nDie **Tests** sind [grün](https://example.com).")).toBe(
    "Fertig Die Tests sind grün.",
  );
});
