import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import { type Customization, CustomizationId } from "@t3tools/contracts/customization";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";
import { describe, expect } from "vite-plus/test";

import * as ServerConfig from "../config.ts";
import * as Customizations from "./Customizations.ts";

const layer = Customizations.layer.pipe(
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "depesche-custom-" })),
  Layer.provideMerge(NodeServices.layer),
);

const waitFor = (matches: (customizations: ReadonlyArray<Customization>) => boolean) =>
  Effect.gen(function* () {
    const service = yield* Customizations.CustomizationService;
    const [list] = yield* service.subscribeList.pipe(
      Stream.filter(({ customizations }) => matches(customizations)),
      Stream.take(1),
      Stream.runCollect,
    );
    return list!;
  });

const write = Effect.fnUntraced(function* (id: string, files: Record<string, string>) {
  const { customizationsDir } = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* fs.makeDirectory(path.join(customizationsDir, id), { recursive: true });
  for (const [name, contents] of Object.entries(files)) {
    yield* fs.writeFileString(path.join(customizationsDir, id, name), contents);
  }
});

describe("freeCustomizationId", () => {
  it("numbers a taken id and stays within the length limit", () => {
    const long = "a".repeat(48);
    expect(Customizations.freeCustomizationId("clock", new Set())).toBe("clock");
    expect(Customizations.freeCustomizationId("clock", new Set(["clock", "clock-2"]))).toBe(
      "clock-3",
    );
    expect(Customizations.freeCustomizationId(long, new Set([long]))).toBe(`${"a".repeat(46)}-2`);
  });
});

it.layer(layer, { excludeTestServices: true })("CustomizationService", (it) => {
  it.effect("turns on what is written here and keeps what comes from others off", () =>
    Effect.gen(function* () {
      const service = yield* Customizations.CustomizationService;
      yield* write("clock", { "script.js": "1", "depesche.json": '{"name":"Clock"}' });
      const local = yield* waitFor((all) => all.some(({ id }) => id === "clock"));
      expect(local.customizations).toEqual([
        { id: "clock", name: "Clock", script: "1", enabled: true, imported: false },
      ]);

      const { ids } = yield* service.import([
        { id: CustomizationId.make("clock"), name: "Friend's clock", css: "a{}" },
      ]);
      expect(ids).toEqual(["clock-2"]);
      const id = ids[0]!;
      const imported = yield* waitFor((all) => all.length === 2);
      expect(imported.customizations[1]).toEqual({
        id,
        name: "Friend's clock",
        css: "a{}",
        enabled: false,
        imported: true,
      });

      yield* service.setEnabled({ id, enabled: true });
      const enabled = yield* waitFor((all) => all.length === 2);
      expect(enabled.customizations[1]).toMatchObject({ enabled: true, imported: true });

      yield* service.delete(id);
      expect((yield* waitFor(() => true)).customizations.map((entry) => entry.id)).toEqual([
        "clock",
      ]);
      const gone = yield* Effect.flip(service.setEnabled({ id, enabled: true }));
      assert.strictEqual(gone._tag, "CustomizationError");
    }),
  );

  it.effect("tells the agent about script errors and unreadable folders", () =>
    Effect.gen(function* () {
      const service = yield* Customizations.CustomizationService;
      const { customizationsDir } = yield* ServerConfig.ServerConfig;
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* write("broken", { "depesche.json": "{" });
      yield* service.subscribeList.pipe(
        Stream.filter(({ problems }) => problems.some(({ id }) => id === "broken")),
        Stream.take(1),
        Stream.runDrain,
      );
      yield* service.report({
        results: [{ id: CustomizationId.make("clock"), error: "x is not defined" }],
      });
      const status = JSON.parse(
        yield* fs.readFileString(path.join(customizationsDir, "STATUS.json")),
      );
      expect(status.customizations).toEqual([
        { id: "clock", enabled: true, error: "x is not defined" },
      ]);
      expect(status.problems).toHaveLength(1);
      expect(status.checkedAt).toBeTypeOf("string");
    }),
  );

  it.effect("keeps every change off while the saved choices cannot be read", () =>
    Effect.gen(function* () {
      const { customizationsDir } = yield* ServerConfig.ServerConfig;
      const fs = yield* FileSystem.FileSystem;
      yield* fs.writeFileString(`${customizationsDir}-state.json`, "not json");
      yield* write("later", { "depesche.json": '{"name":"Later"}' });
      const list = yield* waitFor((all) => all.some(({ id }) => id === "later"));
      expect(list.customizations.every(({ enabled }) => !enabled)).toBe(true);
    }),
  );
});
