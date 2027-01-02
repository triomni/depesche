import { CommandId, type ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";
import {
  type WebsplainerConfigureInput,
  type WebsplainerCreateInput,
  type WebsplainerDelivery,
  WebsplainerError,
  type WebsplainerList,
  type WebsplainerOrderInput,
  type WebsplainerOrderReceipt,
  WebsplainerProduct,
  WebsplainerProductId,
  type WebsplainerRedesignInput,
  type WebsplainerTracking,
} from "@t3tools/contracts/websplainer";
import { fromJsonStringPretty } from "@t3tools/shared/schemaJson";
import { resolveWebsplainerModelSelection } from "@t3tools/shared/serverSettings";
import {
  buildSpecification,
  normalizeStorefront,
  resolveSelections,
} from "@t3tools/shared/websplainer";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Scope from "effect/Scope";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";

import * as ServerConfig from "../config.ts";
import type * as ThreadManagementService from "../orchestration-v2/ThreadManagementService.ts";
import type * as ProjectService from "../project/ProjectService.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import { buildOrderPrompt, buildStorefrontPrompt, deliveryFile } from "./prompts.ts";
import { deriveTracking, TRACKED_ITEM_TYPES } from "./tracking.ts";

const decodeProduct = Schema.decodeUnknownEffect(Schema.fromJsonString(WebsplainerProduct));
const encodeProduct = Schema.encodeEffect(fromJsonStringPretty(WebsplainerProduct));
const isProductId = Schema.is(WebsplainerProductId);
const isWebsplainerError = Schema.is(WebsplainerError);

/** Lenient, because an agent writes it. What is wrong is left out instead of losing the rest. */
const DeliveryFile = Schema.fromJsonString(
  Schema.Struct({
    summary: Schema.optionalKey(Schema.String),
    start: Schema.optionalKey(Schema.NullOr(Schema.String)),
    page: Schema.optionalKey(Schema.NullOr(Schema.String)),
    artifacts: Schema.optionalKey(
      Schema.Array(
        Schema.Struct({ path: Schema.String, label: Schema.optionalKey(Schema.String) }),
      ),
    ),
  }),
);
const decodeDelivery = Schema.decodeUnknownEffect(DeliveryFile);
const MAX_DELIVERY_BYTES = 200_000;
const MAX_ARTIFACTS = 30;

type Products = ReadonlyMap<WebsplainerProductId, WebsplainerProduct>;

/** Starts the coding agent. The request handler owns the command queue and its rules. */
export type LaunchOrder = (input: {
  readonly commandId: CommandId;
  readonly threadId: ThreadId;
  readonly projectId: ProjectId;
  readonly title: string;
  readonly text: string;
  readonly modelSelection: ModelSelection;
  readonly runtimeMode: RuntimeMode;
}) => Effect.Effect<void, WebsplainerError>;

export class WebsplainerService extends Context.Service<
  WebsplainerService,
  {
    readonly subscribeList: Stream.Stream<WebsplainerList>;
    /** The product, then every later version of it. Ends when it is deleted. */
    readonly subscribeProduct: (
      id: WebsplainerProductId,
    ) => Stream.Stream<WebsplainerProduct, WebsplainerError>;
    readonly get: (id: WebsplainerProductId) => Effect.Effect<WebsplainerProduct, WebsplainerError>;
    readonly create: (input: WebsplainerCreateInput) => Effect.Effect<void, WebsplainerError>;
    readonly redesign: (input: WebsplainerRedesignInput) => Effect.Effect<void, WebsplainerError>;
    readonly configure: (input: WebsplainerConfigureInput) => Effect.Effect<void, WebsplainerError>;
    readonly order: (
      input: WebsplainerOrderInput,
      services: {
        readonly launch: LaunchOrder;
        readonly threadExists: (threadId: ThreadId) => Effect.Effect<boolean>;
      },
    ) => Effect.Effect<WebsplainerOrderReceipt, WebsplainerError>;
    readonly delete: (id: WebsplainerProductId) => Effect.Effect<void, WebsplainerError>;
  }
>()("t3/websplainer/Websplainer/WebsplainerService") {}

const failWith = (message: string) => (cause: unknown) =>
  isWebsplainerError(cause) ? cause : new WebsplainerError({ message, cause });

const toList = (products: Products): WebsplainerList => ({
  products: [...products.values()]
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((product) => ({
      id: product.id,
      projectId: product.projectId,
      name: product.storefront?.name ?? null,
      tagline: product.storefront?.tagline ?? null,
      idea: product.idea.slice(0, 240),
      emblem: product.storefront?.emblem ?? [],
      direction: product.storefront?.direction ?? null,
      design: product.design,
      threadId: product.order?.threadId ?? null,
      updatedAt: product.updatedAt,
    })),
});

const make = Effect.gen(function* () {
  const { websplainerDir } = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const textGeneration = yield* TextGeneration.TextGeneration;
  const settingsService = yield* ServerSettings.ServerSettingsService;
  const providerRegistry = yield* ProviderRegistry.ProviderRegistry;
  const random = yield* SecureRandom.SecureRandom;
  const scope = yield* Scope.Scope;
  const semaphore = yield* Semaphore.make(1);
  const designs = new Map<WebsplainerProductId, Fiber.Fiber<void>>();
  const now = Effect.map(DateTime.now, DateTime.formatIso);
  const fileOf = (id: WebsplainerProductId) => path.join(websplainerDir, `${id}.json`);

  const write = Effect.fnUntraced(
    function* (product: WebsplainerProduct) {
      const file = fileOf(product.id);
      const staging = `${file}.staging-${process.pid}`;
      yield* fs.makeDirectory(websplainerDir, { recursive: true });
      yield* fs.writeFileString(staging, `${yield* encodeProduct(product)}\n`).pipe(
        Effect.andThen(fs.rename(staging, file)),
        Effect.tapError(() => fs.remove(staging, { force: true }).pipe(Effect.ignore)),
      );
    },
    Effect.mapError(failWith("The product could not be saved.")),
  );

  const readAll = Effect.gen(function* () {
    const names = yield* fs
      .readDirectory(websplainerDir)
      .pipe(Effect.orElseSucceed(() => [] as Array<string>));
    const products = new Map<WebsplainerProductId, WebsplainerProduct>();
    for (const name of names) {
      const id = name.replace(/\.json$/, "");
      if (!name.endsWith(".json") || !isProductId(id)) continue;
      const product = yield* fs.readFileString(fileOf(id)).pipe(
        Effect.flatMap(decodeProduct),
        Effect.tapError((cause) =>
          Effect.logWarning("a Websplainer product could not be read", { id, cause }),
        ),
        Effect.option,
      );
      if (Option.isNone(product)) continue;
      // Its generation ended with the server, so nothing would ever finish it.
      products.set(
        id,
        product.value.design.status === "designing"
          ? {
              ...product.value,
              design: {
                status: "failed",
                message: "Depesche was closed while the page was being designed.",
              },
            }
          : product.value,
      );
    }
    return products;
  });

  const products = yield* SubscriptionRef.make<Products>(yield* readAll);

  const get = Effect.fnUntraced(function* (id: WebsplainerProductId) {
    const product = (yield* SubscriptionRef.get(products)).get(id);
    if (!product) return yield* new WebsplainerError({ message: "This product no longer exists." });
    return product;
  });
  /** Writes before it publishes. Callers hold the semaphore. */
  const save = Effect.fnUntraced(function* (product: WebsplainerProduct) {
    const next = { ...product, updatedAt: yield* now };
    yield* write(next);
    yield* SubscriptionRef.update(products, (all) => new Map(all).set(next.id, next));
  });
  const requireOpen = Effect.fnUntraced(function* (id: WebsplainerProductId) {
    const product = yield* get(id);
    if (product.order) {
      return yield* new WebsplainerError({ message: "This product has already been ordered." });
    }
    return product;
  });

  const generate = Effect.fn("WebsplainerService.generate")(function* (
    product: WebsplainerProduct,
    change: string | undefined,
  ) {
    const settings = yield* settingsService.getSettings;
    const providers = yield* providerRegistry.getProviders;
    // Coding agents run in a working directory. This one must not see a project.
    const cwd = yield* fs.makeTempDirectoryScoped({ prefix: "depesche-websplainer-" });
    const { storefront } = product;
    const raw = yield* textGeneration.generateStorefront({
      cwd,
      prompt: buildStorefrontPrompt({
        idea: product.idea,
        locale: product.locale,
        previous: storefront && change ? { storefront, change } : undefined,
        avoid: storefront && !change ? storefront : undefined,
      }),
      modelSelection: resolveWebsplainerModelSelection(settings, providers),
    });
    const next = normalizeStorefront(raw);
    if (next === null) {
      return yield* new WebsplainerError({
        message: "The model answered, but not with a usable page. Try again or pick another model.",
      });
    }
    return next;
  }, Effect.scoped);

  const startDesign = Effect.fnUntraced(function* (
    product: WebsplainerProduct,
    change: string | undefined,
  ) {
    yield* save({ ...product, design: { status: "designing", startedAt: yield* now } });
    const fiber = yield* generate(product, change).pipe(
      Effect.result,
      Effect.flatMap((result) =>
        Effect.gen(function* () {
          designs.delete(product.id);
          // Deleted meanwhile.
          const current = (yield* SubscriptionRef.get(products)).get(product.id);
          if (!current) return;
          if (result._tag === "Failure") {
            yield* Effect.logWarning("a Websplainer page could not be designed", {
              id: product.id,
              cause: result.failure,
            });
            const error = result.failure;
            const message = error._tag === "TextGenerationError" ? error.detail : error.message;
            yield* save({ ...current, design: { status: "failed", message } });
            return;
          }
          const storefront = result.success;
          yield* save({
            ...current,
            // The coding agent must learn about the change too.
            idea: change ? `${current.idea}\n\n${change}` : current.idea,
            design: { status: "ready" },
            storefront,
            selections: resolveSelections(storefront, current.selections),
          });
        }).pipe(semaphore.withPermits(1)),
      ),
      Effect.ignoreCause({ log: true }),
      Effect.forkIn(scope),
    );
    designs.set(product.id, fiber);
  });

  return WebsplainerService.of({
    subscribeList: SubscriptionRef.changes(products).pipe(Stream.map(toList)),
    subscribeProduct: (id) =>
      SubscriptionRef.changes(products).pipe(
        Stream.map((all) => all.get(id)),
        Stream.changes,
        Stream.mapEffect((product) =>
          product
            ? Effect.succeed(product)
            : Effect.fail(new WebsplainerError({ message: "This product no longer exists." })),
        ),
      ),
    get,
    create: Effect.fn("WebsplainerService.create")(function* (input) {
      if ((yield* SubscriptionRef.get(products)).has(input.id)) return;
      const at = yield* now;
      yield* startDesign(
        {
          version: 1,
          id: input.id,
          projectId: input.projectId,
          idea: input.idea,
          locale: input.locale,
          createdAt: at,
          updatedAt: at,
          design: { status: "ready" },
          storefront: null,
          selections: {},
          wishes: "",
          order: null,
        },
        undefined,
      );
    }, semaphore.withPermits(1)),
    redesign: Effect.fn("WebsplainerService.redesign")(function* ({ id, change }) {
      const product = yield* requireOpen(id);
      if (product.design.status === "designing") return;
      yield* startDesign(product, change);
    }, semaphore.withPermits(1)),
    configure: Effect.fn("WebsplainerService.configure")(function* (input) {
      const product = yield* requireOpen(input.id);
      if (!product.storefront) return;
      yield* save({
        ...product,
        selections: resolveSelections(product.storefront, input.selections),
        wishes: input.wishes,
      });
    }, semaphore.withPermits(1)),
    order: Effect.fn("WebsplainerService.order")(function* (input, { launch, threadExists }) {
      const product = yield* get(input.id);
      // A repeated order, unless its chat never came to be or was deleted.
      if (product.order && (yield* threadExists(product.order.threadId))) {
        return { number: product.order.number };
      }
      const { storefront } = product;
      if (!storefront || product.design.status === "designing") {
        return yield* new WebsplainerError({ message: "The product page is not finished yet." });
      }
      const selections = resolveSelections(storefront, input.selections);
      const specification = buildSpecification({
        idea: product.idea,
        storefront,
        selections,
        wishes: input.wishes,
      });
      const placedAt = yield* now;
      const threadId = ThreadId.make(
        yield* random.uuidV4().pipe(Effect.mapError(failWith("The order could not be placed."))),
      );
      const number = `${placedAt.slice(2, 10).replaceAll("-", "")}-${threadId.slice(0, 4).toUpperCase()}`;
      // Saved first: an order that runs without being known here could never be followed.
      yield* save({
        ...product,
        selections,
        wishes: input.wishes,
        order: {
          number,
          placedAt,
          threadId,
          modelSelection: input.modelSelection,
          specification,
        },
      });
      yield* launch({
        commandId: CommandId.make(`websplainer-order:${threadId}`),
        threadId,
        projectId: product.projectId,
        title: storefront.name,
        text: buildOrderPrompt({ productId: product.id, number, specification }),
        modelSelection: input.modelSelection,
        runtimeMode: input.runtimeMode,
      }).pipe(
        Effect.onError(() =>
          save({ ...product, selections, wishes: input.wishes }).pipe(Effect.ignore),
        ),
      );
      return { number };
    }, semaphore.withPermits(1)),
    delete: Effect.fn("WebsplainerService.delete")(function* (id) {
      const fiber = designs.get(id);
      designs.delete(id);
      if (fiber) yield* Fiber.interrupt(fiber);
      yield* fs
        .remove(fileOf(id), { force: true })
        .pipe(Effect.mapError(failWith("The product could not be deleted.")));
      yield* SubscriptionRef.update(products, (all) => {
        const next = new Map(all);
        next.delete(id);
        return next;
      });
    }),
  });
});

export const layer = Layer.effect(WebsplainerService, make);

/** What the agent says it delivered, limited to what really is in its workspace. */
export const readDelivery = Effect.fn("Websplainer.readDelivery")(function* (input: {
  readonly workspace: string;
  readonly productId: WebsplainerProductId;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.realPath(input.workspace);
  const file = path.join(root, deliveryFile(input.productId));
  if (Number((yield* fs.stat(file)).size) > MAX_DELIVERY_BYTES) return null;
  const announced = yield* fs.readFileString(file).pipe(Effect.flatMap(decodeDelivery));
  const inspect = Effect.fnUntraced(
    function* (given: string) {
      // realPath, so a link inside the workspace cannot name a file outside of it.
      const real = yield* fs.realPath(path.resolve(root, given));
      const relative = path.relative(root, real);
      if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) return null;
      const info = yield* fs.stat(real);
      const directory = info.type === "Directory";
      return { path: relative, directory, bytes: directory ? null : Number(info.size) };
    },
    Effect.orElseSucceed(() => null),
  );

  const artifacts: Array<WebsplainerDelivery["artifacts"][number]> = [];
  const missing: Array<string> = [];
  for (const { path: given, label } of (announced.artifacts ?? []).slice(0, MAX_ARTIFACTS)) {
    const found = yield* inspect(given);
    if (found === null) missing.push(given.slice(0, 200));
    else
      artifacts.push({
        ...found,
        label: (label?.trim() || path.basename(found.path)).slice(0, 120),
      });
  }
  const page = announced.page ? yield* inspect(announced.page) : null;
  return {
    summary: (announced.summary ?? "").trim().slice(0, 2_000),
    start: announced.start?.trim().slice(0, 300) || null,
    page: page && !page.directory && /\.html?$/i.test(page.path) ? page.path : null,
    artifacts,
    missing,
  } satisfies WebsplainerDelivery;
});

/** Follows the chat of an order: its state now, then again after everything its agent does. */
export const trackOrder = (services: {
  readonly websplainer: WebsplainerService["Service"];
  readonly threads: Pick<
    ThreadManagementService.ThreadManagementServiceShape,
    "getThreadRecords" | "streamReactorEvents"
  >;
  readonly projects: Pick<ProjectService.ProjectService["Service"], "getById">;
  readonly id: WebsplainerProductId;
}) =>
  Stream.unwrap(
    Effect.gen(function* () {
      const { order } = yield* services.websplainer.get(services.id);
      if (!order) return yield* new WebsplainerError({ message: "This product is not ordered." });
      const read = Effect.gen(function* () {
        const { thread, runs } = yield* services.threads.getThreadRecords(order.threadId, ["runs"]);
        if (thread.deletedAt !== null) return missingTracking(order.placedAt);
        const { turnItems } = yield* services.threads.getThreadRecords(
          order.threadId,
          ["turnItems"],
          { turnItemTypes: TRACKED_ITEM_TYPES },
        );
        const workspace =
          thread.worktreePath ??
          Option.getOrUndefined(yield* services.projects.getById(thread.projectId))?.workspaceRoot;
        const finished = runs.some((run) => run.status === "completed");
        const delivery =
          finished && workspace
            ? yield* readDelivery({ workspace, productId: services.id }).pipe(
                Effect.orElseSucceed(() => null),
              )
            : null;
        return deriveTracking({ order, runs, items: turnItems, delivery, workspace });
      }).pipe(
        Effect.catch((cause) =>
          Effect.logWarning("the chat of a Websplainer order could not be read", {
            id: services.id,
            cause,
          }).pipe(Effect.as(missingTracking(order.placedAt))),
        ),
      );
      const changes = services.threads.streamReactorEvents("withTurnItems").pipe(
        Stream.filter((event) => event.threadId === order.threadId),
        Stream.mapError(failWith("The progress of the order could not be read.")),
        // Covers an event between the first read and the subscription.
        Stream.merge(Stream.fromEffect(Effect.sleep("1 second"))),
        // A burst of events becomes one read, and the last event always gets one.
        Stream.buffer({ capacity: 1, strategy: "sliding" }),
        Stream.mapEffect(() => Effect.andThen(Effect.sleep("300 millis"), read)),
      );
      return Stream.concat(Stream.fromEffect(read), changes).pipe(
        Stream.changesWith((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      );
    }),
  );

const missingTracking = (placedAt: string): WebsplainerTracking => ({
  stage: "confirmed",
  state: "missing",
  reached: [{ stage: "confirmed", at: placedAt }],
  plan: [],
  activity: [],
  files: { count: 0, additions: 0, deletions: 0 },
  checks: [],
  startedAt: null,
  finishedAt: null,
  error: null,
  delivery: null,
});
