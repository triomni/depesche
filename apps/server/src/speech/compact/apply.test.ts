import { describe, expect, it } from "vite-plus/test";

import { applyLabels, type Label } from "./apply.ts";
import { compactLanguage } from "./lexicon.ts";

/** "-word" is proposed for deletion, "<word" as taken back, ">word" as its replacement. */
const run = (marked: string, language: "de" | "en") => {
  const labels: Label[] = [];
  const words = marked.split(" ").map((word) => {
    const label = word.length > 1 ? "-<>".indexOf(word[0]!) + 1 : 0;
    labels.push(label as Label);
    return label ? word.slice(1) : word;
  });
  return applyLabels(words, labels, language);
};

describe("applyLabels", () => {
  it.each([
    ["-Ähm, -also mach den Button -halt größer.", "de", "Mach den Button größer."],
    ["-Könntest -du -bitte die Tests starten?", "de", "Die Tests starten."],
    ["-Could -you -please rename the file?", "en", "Rename the file."],
    ["Make it <blue, -no -wait, green.", "en", "Make it green."],
    ["Der Button soll <blau sein. -Nein, -warte, >grün.", "de", "Der Button soll grün sein."],
    [
      "Setz es auf <40 <Pixel hoch, -quatsch, >32 >Pixel, und fertig.",
      "de",
      "Setz es auf 32 Pixel hoch, und fertig.",
    ],
    ["-The the price is wrong.", "en", "The price is wrong."],
    ["Schick es am <Dienstag, -nee, am Donnerstag.", "de", "Schick es am Donnerstag."],
    [
      "Retry <three times, -no -wait, >five times, then stop.",
      "en",
      "Retry five times, then stop.",
    ],
    ["Das ist -ja viel zu klein.", "de", "Das ist viel zu klein."],
    ["Do not touch the tests, -okay?", "en", "Do not touch the tests."],
  ] as const)("shortens %s", (marked, language, expected) => {
    expect(run(marked, language)).toBe(expected);
  });

  it.each([
    // Not an empty word, so a wrong label must not delete it.
    ["Lösch -nicht die Datenbank.", "de", "Lösch nicht die Datenbank."],
    ["Only -if the cart is empty.", "en", "Only if the cart is empty."],
    // Nothing was taken back out loud.
    ["Mach den Button <blau und grün.", "de", "Mach den Button blau und grün."],
    ["Use <React -please, not Vue.", "en", "Use React please, not Vue."],
    // A number is never replaced by a word.
    ["Wait <30 seconds, -sorry, >later.", "en", "Wait 30 seconds, sorry, later."],
    // May be asked and not requested.
    ["-Can -you open the camera from a page?", "en", "Can you open the camera from a page?"],
    // A reason, emphasis, and an answer.
    ["It was slow, -so I want to know why.", "en", "It was slow, so I want to know why."],
    ["It was -very, very slow.", "en", "It was very, very slow."],
    ["Ich schau nach, -ja, er ist rot.", "de", "Ich schau nach, ja, er ist rot."],
    ["You know what -I -mean, the arrows.", "en", "You know what I mean, the arrows."],
    ["-Okay is the label, not Confirm.", "en", "Okay is the label, not Confirm."],
    ["Das läuft -mal und -mal nicht.", "de", "Das läuft mal und mal nicht."],
    ["Das liegt -im Ordner.", "de", "Das liegt im Ordner."],
    [
      "Nimm WebSockets, -denn Polling ist langsam.",
      "de",
      "Nimm WebSockets, denn Polling ist langsam.",
    ],
    // A bare answer.
    ["-Okay.", "en", "Okay."],
    ["-Ja, -bitte.", "de", "Ja, bitte."],
    // A polite opener in the middle of a sentence is content.
    ["Ask whether -could -you is formal.", "en", "Ask whether could you is formal."],
  ] as const)("keeps meaning in %s", (marked, language, expected) => {
    expect(run(marked, language)).toBe(expected);
  });
});

describe("compactLanguage", () => {
  it("covers only the trained languages", () => {
    expect(compactLanguage("Mach bitte den Button auf der Seite größer")).toBe("de");
    expect(compactLanguage("Please make the button on the page bigger")).toBe("en");
    expect(compactLanguage("Ajoute un test pour la fonction de connexion")).toBeUndefined();
  });
});
