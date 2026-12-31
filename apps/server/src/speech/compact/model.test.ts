import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { type CompactModel, loadCompactModel } from "./model.ts";

describe.each([
  { runtime: "native", baseUrl: new URL("./model.ts", import.meta.url).href },
  // Nothing resolves from here, as on a computer without the native library.
  { runtime: "WebAssembly", baseUrl: "file:///nowhere/model.js" },
])("the shipped dictation model on the $runtime runtime", ({ baseUrl }) => {
  let model: CompactModel;
  beforeAll(async () => {
    model = await loadCompactModel(new URL("./model/", import.meta.url), baseUrl);
  });
  afterAll(() => model.dispose());

  it.each([
    [
      "Im also ich möchte, dass du die Login-Seite änderst. Der Button soll blau sein. Nein, warte, grün. Und bitte ändere auf keinen Fall die Datenbank.",
      "Ich möchte, dass du die Login-Seite änderst. Der Button soll grün sein. Und ändere auf keinen Fall die Datenbank.",
    ],
    [
      "Please change the button in the login file, make it blue, no wait, green, and don't delete the database under any circumstances.",
      "Change the button in the login file, make it green, and don't delete the database under any circumstances.",
    ],
  ])("applies what was taken back in %s", async (said, wanted) => {
    expect(await model.compact(said)).toBe(wanted);
  });

  it.each([
    "Nein, nicht löschen, nur ausblenden.",
    "Can you open the camera on Android from a web page?",
    "Ajoute un test pour la fonction de connexion et ne modifie pas la base de données.",
    "Ja.",
  ])("leaves %s alone", async (said) => {
    expect(await model.compact(said)).toBe(said);
  });
});
