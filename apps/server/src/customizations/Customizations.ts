import { CommandId, ProjectId } from "@t3tools/contracts/baseSchemas";
import {
  CUSTOMIZATION_CODE_MAX_LENGTH,
  type Customization,
  type CustomizationContent,
  CustomizationError,
  CustomizationId,
  type CustomizationList,
  CustomizationManifest,
  type CustomizationReportInput,
  MAX_CUSTOMIZATIONS,
} from "@t3tools/contracts/customization";
import { fromJsonStringPretty } from "@t3tools/shared/schemaJson";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";

import * as ServerConfig from "../config.ts";
import { readThemeFileGuarded as readFileGuarded } from "../environmentTheme.ts";
import type * as ProjectService from "../project/ProjectService.ts";
import type * as VcsProvisioningService from "../vcs/VcsProvisioningService.ts";
import { watchDirectoryPath } from "../watchDirectoryReplacements.ts";
import { CLAUDE_GUIDE, CUSTOMIZATION_GUIDE, GITIGNORE } from "./guide.ts";

const MANIFEST_FILE = "depesche.json";
const STYLE_FILE = "style.css";
const SCRIPT_FILE = "script.js";
const STATUS_FILE = "STATUS.json";
/** A character takes at most four bytes, so no code of an allowed length is refused by size. */
const MAX_CODE_BYTES = 4 * CUSTOMIZATION_CODE_MAX_LENGTH;
/** Every client gets the whole list on each change. */
const MAX_TOTAL_LENGTH = 4_000_000;

/** What the person decided about a change. Kept beside the folder that the agent writes in. */
const State = Schema.Record(
  Schema.String,
  Schema.Struct({ enabled: Schema.Boolean, imported: Schema.Boolean }),
);
type State = typeof State.Type;
// A change without an entry was written on this computer, so it is on at once.
const LOCAL_DEFAULT: State[string] = { enabled: true, imported: false };

const decodeState = Schema.decodeUnknownEffect(Schema.fromJsonString(State));
const encodeState = Schema.encodeEffect(fromJsonStringPretty(State));
const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(CustomizationManifest));
const encodeManifest = Schema.encodeEffect(fromJsonStringPretty(CustomizationManifest));
const isCustomizationId = Schema.is(CustomizationId);
const isCustomizationError = Schema.is(CustomizationError);
const encodeStatus = Schema.encodeEffect(fromJsonStringPretty(Schema.Json));

/** The first free id: `clock`, then `clock-2`. */
export function freeCustomizationId(id: string, taken: ReadonlySet<string>): CustomizationId {
  let candidate = id;
  for (let copy = 2; taken.has(candidate); copy += 1) {
    const suffix = `-${copy}`;
    candidate = `${id.slice(0, 48 - suffix.length).replace(/-+$/, "")}${suffix}`;
  }
  return CustomizationId.make(candidate);
}

export class CustomizationService extends Context.Service<
  CustomizationService,
  {
    /** The current list, then every later one. */
    readonly subscribeList: Stream.Stream<CustomizationList>;
    readonly setEnabled: (input: {
      readonly id: CustomizationId;
      readonly enabled: boolean;
    }) => Effect.Effect<void, CustomizationError>;
    readonly delete: (id: CustomizationId) => Effect.Effect<void, CustomizationError>;
    /** Adds changes from someone else. They stay off until the person turns them on. */
    readonly import: (
      customizations: ReadonlyArray<CustomizationContent>,
    ) => Effect.Effect<{ readonly ids: ReadonlyArray<CustomizationId> }, CustomizationError>;
    readonly report: (input: CustomizationReportInput) => Effect.Effect<void, CustomizationError>;
    /** Creates the folder with the guide for its agent. */
    readonly prepareFolder: Effect.Effect<
      { readonly folder: string; readonly hasRepository: boolean },
      CustomizationError
    >;
  }
>()("t3/customizations/Customizations/CustomizationService") {}

const failWith = (message: string) => (cause: unknown) =>
  isCustomizationError(cause) ? cause : new CustomizationError({ message, cause });

const make = Effect.gen(function* () {
  const { customizationsDir } = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stateFile = `${customizationsDir}-state.json`;
  const fileIn = (id: string, name: string) => path.join(customizationsDir, id, name);

  const list = yield* SubscriptionRef.make<CustomizationList>({
    folder: customizationsDir,
    customizations: [],
    problems: [],
  });
  const pathMissing = yield* Ref.make(false);
  const report = yield* Ref.make<{
    readonly checkedAt: string;
    readonly errors: ReadonlyMap<string, string | null>;
  } | null>(null);
  // Reads and writes one at a time, so a slow read cannot publish an older list.
  const semaphore = yield* Semaphore.make(1);

  // An unreadable state file must not turn someone else's code on, so it fails closed below.
  const readState = Effect.gen(function* () {
    if (!(yield* fs.exists(stateFile))) return {} as State;
    return yield* fs.readFileString(stateFile).pipe(Effect.flatMap(decodeState));
  });

  const replaceFile = (file: string, contents: string) => {
    const staging = `${file}.staging-${process.pid}`;
    return fs.writeFileString(staging, contents).pipe(
      Effect.andThen(fs.rename(staging, file)),
      Effect.tapError(() => fs.remove(staging, { force: true }).pipe(Effect.ignore)),
    );
  };

  const updateState = (update: (state: State) => State) =>
    readState.pipe(
      Effect.map(update),
      Effect.flatMap(encodeState),
      Effect.flatMap((contents) => replaceFile(stateFile, contents)),
      Effect.mapError(failWith("Your choice could not be saved.")),
    );

  const readCustomization = Effect.fnUntraced(function* (id: string, state: State | null) {
    const manifestText = readFileGuarded(fileIn(id, MANIFEST_FILE), 16_384);
    if (manifestText === null) {
      return yield* new CustomizationError({ message: `${MANIFEST_FILE} is missing.` });
    }
    const manifest = yield* decodeManifest(manifestText).pipe(
      Effect.mapError(
        (cause) => new CustomizationError({ message: `${MANIFEST_FILE}: ${cause.message}`, cause }),
      ),
    );
    const readCode = (name: string) =>
      Effect.suspend(() => {
        let missing = false;
        const code = readFileGuarded(fileIn(id, name), MAX_CODE_BYTES, () => {
          missing = true;
        });
        if (missing || code?.trim() === "") return Effect.undefined;
        if (code === null || code.length > CUSTOMIZATION_CODE_MAX_LENGTH) {
          return Effect.fail(
            new CustomizationError({ message: `${name} is too large or cannot be read.` }),
          );
        }
        return Effect.succeed(code);
      });
    const css = yield* readCode(STYLE_FILE);
    const script = yield* readCode(SCRIPT_FILE);
    const decision =
      state === null ? { enabled: false, imported: false } : (state[id] ?? LOCAL_DEFAULT);
    return {
      id: CustomizationId.make(id),
      ...manifest,
      ...(css === undefined ? {} : { css }),
      ...(script === undefined ? {} : { script }),
      ...decision,
    } satisfies Customization;
  });

  const readList = Effect.gen(function* () {
    const entries = yield* fs
      .readDirectory(customizationsDir)
      .pipe(
        Effect.catch((error) =>
          Effect.as(
            error.reason._tag === "NotFound" ? Ref.set(pathMissing, true) : Effect.void,
            [] as Array<string>,
          ),
        ),
      );
    const state = yield* readState.pipe(
      Effect.tapError((cause) =>
        Effect.logWarning("customization state is unreadable, so every change stays off", {
          path: stateFile,
          cause,
        }),
      ),
      Effect.orElseSucceed(() => null),
    );
    const customizations: Array<Customization> = [];
    const problems: Array<{ id: string; message: string }> = [];
    let totalLength = 0;
    for (const id of entries.toSorted()) {
      if (id.startsWith(".") || id.startsWith("_") || id === "node_modules") continue;
      const isDirectory = yield* fs.stat(path.join(customizationsDir, id)).pipe(
        Effect.map((info) => info.type === "Directory"),
        Effect.orElseSucceed(() => false),
      );
      if (!isDirectory) continue;
      if (!isCustomizationId(id)) {
        problems.push({ id, message: "The folder name is not a valid id." });
        continue;
      }
      const result = yield* Effect.result(readCustomization(id, state));
      if (result._tag === "Failure") {
        problems.push({ id, message: result.failure.message });
        continue;
      }
      const { css, script } = result.success;
      totalLength += (css?.length ?? 0) + (script?.length ?? 0);
      if (customizations.length >= MAX_CUSTOMIZATIONS || totalLength > MAX_TOTAL_LENGTH) {
        problems.push({ id, message: "There are too many changes. Delete some." });
        continue;
      }
      customizations.push(result.success);
    }
    return { folder: customizationsDir, customizations, problems } satisfies CustomizationList;
  });

  /** The agent cannot see the app. This file tells it what happened to its last edit. */
  const writeStatus = Effect.gen(function* () {
    const { customizations, problems } = yield* SubscriptionRef.get(list);
    const latest = yield* Ref.get(report);
    const status = {
      checkedAt: latest?.checkedAt ?? null,
      customizations: customizations.map(({ id, enabled }) => ({
        id,
        enabled,
        error: latest?.errors.get(id) ?? null,
      })),
      problems,
    };
    const contents = `${yield* encodeStatus(status)}\n`;
    const file = path.join(customizationsDir, STATUS_FILE);
    if (readFileGuarded(file, 1_000_000) === contents) return;
    yield* replaceFile(file, contents);
  }).pipe(Effect.ignoreCause({ log: true }));

  const refreshUnlocked = Effect.gen(function* () {
    const next = yield* readList;
    if (Equal.equals(yield* SubscriptionRef.get(list), next)) return;
    yield* SubscriptionRef.set(list, next);
    if (!(yield* Ref.get(pathMissing))) yield* writeStatus;
  });
  const refresh = semaphore.withPermits(1)(refreshUnlocked);

  yield* fs
    .makeDirectory(customizationsDir, { recursive: true })
    .pipe(Effect.ignoreCause({ log: true }));

  const watchFolder = Stream.unwrap(
    Effect.gen(function* () {
      const ready = yield* Deferred.make<void>();
      const markReady = () => Deferred.doneUnsafe(ready, Exit.void);
      const events = fs.watch(customizationsDir, { onReady: markReady, recursive: true }).pipe(
        Stream.as(undefined),
        Stream.catchIf(
          (error) => error.reason._tag === "NotFound",
          () => Stream.empty,
        ),
        Stream.ignoreCause({ log: true }),
        Stream.ensuring(Effect.sync(markReady)),
      );
      return Stream.merge(events, Stream.fromEffect(Deferred.await(ready)));
    }),
  );

  yield* refresh;
  yield* watchDirectoryPath(customizationsDir, watchFolder, Ref.getAndSet(pathMissing, false)).pipe(
    // An agent saves several files at once.
    Stream.debounce(Duration.millis(200)),
    Stream.runForEach(() => refresh.pipe(Effect.ignoreCause({ log: true }))),
    Effect.ignoreCause({ log: true }),
    Effect.forkScoped,
  );

  const requireKnown = Effect.fnUntraced(function* (id: CustomizationId) {
    const { customizations } = yield* SubscriptionRef.get(list);
    if (!customizations.some((entry) => entry.id === id)) {
      return yield* new CustomizationError({ message: "This change no longer exists." });
    }
  });

  return CustomizationService.of({
    subscribeList: SubscriptionRef.changes(list),
    setEnabled: Effect.fn("CustomizationService.setEnabled")(function* ({ id, enabled }) {
      yield* requireKnown(id);
      yield* updateState((state) => ({
        ...state,
        [id]: { ...(state[id] ?? LOCAL_DEFAULT), enabled },
      }));
      yield* refreshUnlocked;
    }, semaphore.withPermits(1)),
    delete: Effect.fn("CustomizationService.delete")(function* (id) {
      yield* requireKnown(id);
      // The files go first: a leftover entry does nothing, but leftover files without one
      // would count as local and turn on.
      yield* fs
        .remove(path.join(customizationsDir, id), { recursive: true, force: true })
        .pipe(Effect.mapError(failWith("This change could not be deleted.")));
      yield* updateState(({ [id]: _, ...rest }) => rest);
      yield* refreshUnlocked;
    }, semaphore.withPermits(1)),
    import: Effect.fn("CustomizationService.import")(function* (contents) {
      const current = yield* readList;
      const total = [...current.customizations, ...contents].reduce(
        (sum, { css, script }) => sum + (css?.length ?? 0) + (script?.length ?? 0),
        0,
      );
      if (
        current.customizations.length + contents.length > MAX_CUSTOMIZATIONS ||
        total > MAX_TOTAL_LENGTH
      ) {
        return yield* new CustomizationError({
          message: "There is no room for more changes. Delete some first.",
        });
      }
      yield* fs
        .makeDirectory(customizationsDir, { recursive: true })
        .pipe(Effect.mapError(failWith("The change could not be added.")));
      // Folders that are not a readable change still hold their name.
      const taken = new Set(
        yield* fs
          .readDirectory(customizationsDir)
          .pipe(Effect.mapError(failWith("The change could not be added."))),
      );
      const added = contents.map((content) => {
        const id = freeCustomizationId(content.id, taken);
        taken.add(id);
        return { ...content, id };
      });
      // Before the files, so that someone else's code is never on for a moment.
      yield* updateState((state) => ({
        ...state,
        ...Object.fromEntries(added.map(({ id }) => [id, { enabled: false, imported: true }])),
      }));
      yield* Effect.forEach(
        added,
        ({ id, css, script, ...manifest }) =>
          Effect.gen(function* () {
            yield* fs.makeDirectory(path.join(customizationsDir, id));
            if (css !== undefined) yield* fs.writeFileString(fileIn(id, STYLE_FILE), css);
            if (script !== undefined) {
              yield* fs.writeFileString(fileIn(id, SCRIPT_FILE), script);
            }
            yield* fs.writeFileString(
              fileIn(id, MANIFEST_FILE),
              `${yield* encodeManifest(manifest)}\n`,
            );
          }),
        { discard: true },
      ).pipe(Effect.mapError(failWith("The change could not be added.")));
      yield* refreshUnlocked;
      return { ids: added.map(({ id }) => id) };
    }, semaphore.withPermits(1)),
    report: Effect.fn("CustomizationService.report")(function* ({ results }) {
      const checkedAt = DateTime.formatIso(yield* DateTime.now);
      yield* Ref.set(report, {
        checkedAt,
        errors: new Map(results.map(({ id, error }) => [id, error])),
      });
      yield* writeStatus;
    }, semaphore.withPermits(1)),
    prepareFolder: Effect.gen(function* () {
      yield* fs.makeDirectory(customizationsDir, { recursive: true });
      for (const [name, contents] of [
        ["AGENTS.md", CUSTOMIZATION_GUIDE],
        ["CLAUDE.md", CLAUDE_GUIDE],
        [".gitignore", GITIGNORE],
      ] as const) {
        const file = path.join(customizationsDir, name);
        if (readFileGuarded(file, 1_000_000) !== contents) yield* replaceFile(file, contents);
      }
      const hasRepository = yield* fs.exists(path.join(customizationsDir, ".git"));
      return { folder: customizationsDir, hasRepository };
    }).pipe(Effect.mapError(failWith("The folder of the Depesche chat could not be created."))),
  });
});

export const layer = Layer.effect(CustomizationService, make);

/** Finds or creates the project behind the Depesche chat. Its folder identifies it. */
export const openCustomizationChat = Effect.fn("openCustomizationChat")(
  function* (services: {
    readonly customizations: CustomizationService["Service"];
    readonly projects: Pick<ProjectService.ProjectService["Service"], "bootstrap" | "update">;
    readonly vcs: VcsProvisioningService.VcsProvisioningService["Service"];
  }) {
    const { folder, hasRepository } = yield* services.customizations.prepareFolder;
    // Turns can only be undone in a repository. Without git the chat still works.
    if (!hasRepository) {
      yield* services.vcs
        .initRepository({ cwd: folder, kind: "git" })
        .pipe(Effect.ignoreCause({ log: true }));
    }
    const random = yield* SecureRandom.SecureRandom;
    const id = yield* random.uuidV4();
    const { project, created } = yield* services.projects
      .bootstrap({
        commandId: CommandId.make(`customization-project:${id}`),
        projectId: ProjectId.make(id),
        title: "Depesche",
        workspaceRoot: folder,
      })
      .pipe(
        // bootstrap reads before locking; racing creates return the winner in a conflict.
        Effect.catchTags({
          ProjectConflictError: (conflict) =>
            Effect.succeed({ project: { id: conflict.conflictingProjectId }, created: false }),
        }),
      );
    if (created) {
      yield* services.projects.update({
        commandId: CommandId.make(`customization-project-icon:${id}`),
        projectId: project.id,
        projectIcon: { kind: "lucide", name: "puzzle", color: "blue" },
        // The app reads this folder, so a change made in a worktree would never show.
        defaultThreadEnvMode: "local",
      });
    }
    return { projectId: project.id };
  },
  Effect.mapError(failWith("The Depesche chat could not be opened.")),
);
