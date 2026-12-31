import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_CHAT_STYLE, parseChatStyle, readableOn } from "./chatStyle";
import { messagePreview } from "./messagePreview";
import { arrivesNow } from "./motion";
import { avatarGradient, avatarLetters, avatarRosette } from "./ThreadAvatar";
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

it("takes the first two letters of the chat name", () => {
  expect(
    ["Timer-App", "creative timer", "3 Bugs", "über", "x", "", "🚀 launch"].map(avatarLetters),
  ).toEqual(["TI", "CR", "3B", "ÜB", "X", "", "🚀L"]);
  expect(avatarGradient("shop")).toEqual(avatarGradient("shop"));
});

it("previews a message as one plain line", () => {
  expect(messagePreview("## Fertig\n\nDie **Tests** sind [grün](https://example.com).")).toBe(
    "Fertig Die Tests sind grün.",
  );
});

it("draws the same seal for the same chat, and different ones across chats", () => {
  expect(avatarRosette("thread-1")).toBe(avatarRosette("thread-1"));
  const keys = Array.from({ length: 40 }, (_, index) => `thread-${index}`);
  expect(new Set(keys.map(avatarRosette)).size).toBeGreaterThan(20);
});

it("animates a message once, and only when it was just written", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  expect(arrivesNow("fresh", "2026-01-01T11:59:59Z", now)).toBe(true);
  expect(arrivesNow("fresh", "2026-01-01T11:59:59Z", now)).toBe(false);
  expect(arrivesNow("history", "2026-01-01T11:00:00Z", now)).toBe(false);
  expect(arrivesNow("undated", null, now)).toBe(false);
});
