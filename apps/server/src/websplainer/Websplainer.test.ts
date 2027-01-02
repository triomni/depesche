import * as NodeServices from "@effect/platform-node/NodeServices";
import { it } from "@effect/vitest";
import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { TextGenerationError } from "@t3tools/contracts/git";
import {
  WebsplainerError,
  type WebsplainerProduct,
  WebsplainerProductId,
} from "@t3tools/contracts/websplainer";
import * as TextGenerationOperations from "@t3tools/provider-core/server/textGenerationOperations";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import { expect } from "vite-plus/test";

import * as ServerConfig from "../config.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import * as Websplainer from "./Websplainer.ts";

const choice = (id: string, value: string, recommended = false) => ({
  id,
  label: id,
  detail: "",
  effort: 1,
  recommended,
  requirement: `Build ${id}`,
  effect: "theme",
  value,
});
const page = {
  name: "Tidewatch",
  tagline: "Know the water",
  direction: {},
  device: "phone",
  screens: [
    { id: "today", label: "Today", title: "Today", layout: "list", items: [{ title: "One" }] },
  ],
  options: [
    {
      id: "theme",
      group: "design",
      title: "Theme",
      multiple: false,
      choices: [choice("light", "light", true), choice("dark", "dark")],
    },
  ],
};

const textGeneration = TextGeneration.TextGeneration.of({
  ...TextGenerationOperations.fromRunner("Test", (request) =>
    Effect.fail(
      new TextGenerationError({ operation: request.operation, detail: "Only pages are designed." }),
    ),
  ),
  generateStorefront: () => Effect.succeed(page),
});

const layer = Websplainer.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      Layer.succeed(TextGeneration.TextGeneration, textGeneration),
      ProviderRegistry.layerEmpty,
      ServerSettings.layerTest(),
    ),
  ),
  Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "depesche-websplainer-" })),
  Layer.provideMerge(Layer.merge(NodeServices.layer, SecureRandom.layerWebCrypto)),
);

const id = WebsplainerProductId.make("3c5f0f0e-2f35-4c55-9f2f-7e1c5c3f5f10");
const order = {
  id,
  selections: { theme: ["dark", "gone"], unknown: ["x"] },
  wishes: "Large type",
  modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "test" },
  runtimeMode: "full-access" as const,
};
const settled = (service: Websplainer.WebsplainerService["Service"]) =>
  service.subscribeProduct(id).pipe(
    Stream.filter((product: WebsplainerProduct) => product.design.status !== "designing"),
    Stream.take(1),
    Stream.runCollect,
    Effect.map(([product]) => product!),
  );

it.layer(layer, { excludeTestServices: true })("WebsplainerService", (it) => {
  it.effect("keeps a product until it is ordered, and hands the order over once", () =>
    Effect.gen(function* () {
      const service = yield* Websplainer.WebsplainerService;
      yield* service.create({
        id,
        projectId: ProjectId.make("project"),
        idea: "Tides for sailors",
        locale: "en",
      });
      expect(yield* settled(service)).toMatchObject({
        design: { status: "ready" },
        selections: { theme: ["light"] },
      });

      const refused = yield* service
        .order(order, {
          launch: () => Effect.fail(new WebsplainerError({ message: "No agent" })),
          threadExists: () => Effect.succeed(false),
        })
        .pipe(Effect.flip);
      expect(refused.message).toBe("No agent");
      expect((yield* service.get(id)).order).toBeNull();

      const prompts: Array<string> = [];
      const services = {
        launch: ({ text }: { readonly text: string }) => Effect.sync(() => void prompts.push(text)),
        threadExists: () => Effect.succeed(true),
      };
      const first = yield* service.order(order, services);
      const second = yield* service.order(order, services);
      expect(second).toEqual(first);
      expect(prompts).toHaveLength(1);
      expect(prompts[0]).toContain("Build dark");
      expect(prompts[0]).not.toContain("Build light");
      expect(prompts[0]).toContain("Large type");
      expect((yield* service.redesign({ id, change: "" }).pipe(Effect.flip)).message).toBe(
        "This product has already been ordered.",
      );

      // What a restarted server reads.
      const { websplainerDir } = yield* ServerConfig.ServerConfig;
      const fs = yield* FileSystem.FileSystem;
      expect(yield* fs.readDirectory(websplainerDir)).toEqual([`${id}.json`]);
      expect(yield* fs.readFileString(`${websplainerDir}/${id}.json`)).toContain(first.number);
      yield* service.delete(id);
      expect(yield* fs.readDirectory(websplainerDir)).toEqual([]);
    }),
  );
});
