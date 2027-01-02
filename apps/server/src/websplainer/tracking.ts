import type {
  OrchestrationV2Run,
  OrchestrationV2TurnItem,
} from "@t3tools/contracts/orchestrationV2";
import type {
  WebsplainerCheck,
  WebsplainerCheckKind,
  WebsplainerDelivery,
  WebsplainerOrder,
  WebsplainerStage,
  WebsplainerTracking,
} from "@t3tools/contracts/websplainer";
import * as DateTime from "effect/DateTime";

/** What a run writes to say where an order stands. Everything else would only cost memory. */
export const TRACKED_ITEM_TYPES = [
  "file_change",
  "command_execution",
  "file_search",
  "web_search",
  "todo_list",
  "assistant_message",
  "approval_request",
  "user_input_request",
  "error",
] as const satisfies ReadonlyArray<OrchestrationV2TurnItem["type"]>;

const MAX_ACTIVITY = 60;
const MAX_CHECKS = 20;
const OUTPUT_TAIL = 4_000;

const PREFIX =
  /^(?:(?:env\s+)?(?:[A-Za-z_]\w*=\S*\s+)+|(?:sudo|time|command|npx|bunx|uvx)\s+(?:--?\S+\s+)*|(?:pnpm|yarn|bun|npm)\s+(?:exec|dlx|x)\s+(?:--\s+)?|(?:uv|poetry|pipenv|bundle)\s+(?:run|exec)\s+|python3?\s+-m\s+|\.?\.?\/?node_modules\/\.bin\/)/;
const SCRIPT = String.raw`(?:npm|pnpm|yarn|bun|vp|deno|just|make|task|composer|rake)(?:\s+(?:--filter|-F|--prefix|-C|-w|--workspace|--cwd)[\s=]\S+|\s+--?\S+)*(?:\s+(?:run|task))?\s+`;
const CHECKS: ReadonlyArray<readonly [WebsplainerCheckKind, RegExp]> = [
  [
    "test",
    new RegExp(
      String.raw`^(?:vitest|jest|pytest|unittest|mocha|ava|rspec|phpunit|ctest|tox|playwright\s+test|cypress\s+run|node\s+(?:--\S+\s+)*--test|(?:cargo|go|swift|dotnet|flutter|dart|deno|bun|mix|zig)\s+(?:\S+\s+)?test|xcodebuild\b.*\btest|(?:\./)?(?:gradlew?|mvnw?)\b.*\b(?:test|check|verify)|${SCRIPT}[\w:.-]*(?:test|spec|e2e)[\w:.-]*)(?=\s|$)`,
    ),
  ],
  [
    "types",
    new RegExp(
      String.raw`^(?:tsc|vue-tsc|svelte-check|mypy|pyright|py_compile|compileall|node\s+--check|(?:cargo|deno)\s+check|go\s+vet|${SCRIPT}[\w:.-]*(?:types?|typecheck|tsc|check)[\w:.-]*)(?=\s|$)`,
    ),
  ],
  [
    "lint",
    new RegExp(
      String.raw`^(?:eslint|oxlint|biome|ruff|flake8|stylelint|shellcheck|rubocop|swiftlint|golangci-lint|prettier\s+.*--check|cargo\s+clippy|${SCRIPT}[\w:.-]*lint[\w:.-]*)(?=\s|$)`,
    ),
  ],
  [
    "build",
    new RegExp(
      String.raw`^(?:(?:vite|next|astro|nuxt|ng|rollup|webpack|esbuild|parcel|tsup|expo|electron-builder|electron-forge|pyinstaller)\b(?!\s+(?:dev|preview|start|serve)).*|(?:cargo|go|swift|dotnet|flutter|docker|zig|hugo)\s+build|xcodebuild|cmake\s+--build|(?:\./)?(?:gradlew?|mvnw?)\b.*\b(?:build|assemble\w*|package)|make|${SCRIPT}[\w:.-]*(?:build|package|dist|bundle)[\w:.-]*)(?=\s|$)`,
    ),
  ],
];

const WRITES_FILES =
  /(?:^|[^0-9>&])>{1,2}\s*(?!\/dev\/|&)[\w"'./~$]|\btee\s|\bsed\s+-i|^(?:npm|pnpm|yarn|bun)\s+(?:create|init|install|add|i)\b|^(?:mkdir|cp|mv|touch|git\s+(?:apply|init)|cargo\s+(?:new|init|add)|go\s+mod\s+init|apply_patch)\b/;

/** `zsh -lc "npm test"` runs `npm test`. */
function unwrapShell(command: string): string {
  const match = /^(?:\S*\/)?(?:ba|z|da)?sh\s+-\w*c\s+(["'])([\s\S]*)\1\s*$/.exec(command.trim());
  return match ? match[2]!.replaceAll(`\\${match[1]}`, match[1]!) : command.trim();
}

/** The commands of a line, each with what follows it. Quoted separators are text. */
function segments(
  command: string,
): ReadonlyArray<{ readonly text: string; readonly next: string }> {
  const parts: Array<{ text: string; next: string }> = [];
  let current = "";
  let quote = "";
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index]!;
    if (char === "\\") {
      current += char + (command[index + 1] ?? "");
      index += 1;
      continue;
    }
    if (quote !== "") {
      if (char === quote) quote = "";
      current += char;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    const separator = /^(?:&&|\|\||[;|\n]|&(?![>\d]))/.exec(command.slice(index, index + 2))?.[0];
    if (separator && command[index - 1] !== ">") {
      parts.push({ text: current.trim(), next: separator });
      current = "";
      index += separator.length - 1;
    } else current += char;
  }
  parts.push({ text: current.trim(), next: "" });
  return parts.filter(({ text }) => text !== "");
}

export interface CommandReading {
  readonly check: WebsplainerCheckKind | null;
  /** The exit code belongs to the check. It does not behind a pipe or before `; echo done`. */
  readonly conclusive: boolean;
  readonly writes: boolean;
}

/** What a shell command of the agent is for. Mentioning a test tool is not running it. */
export function readCommand(input: string): CommandReading {
  const command = unwrapShell(input);
  const parts = segments(command);
  for (const [index, part] of parts.entries()) {
    let text = part.text.replace(/^[({\s]+/, "");
    for (let prefix = PREFIX.exec(text); prefix; prefix = PREFIX.exec(text)) {
      text = text.slice(prefix[0].length);
    }
    const kind = CHECKS.find(([, pattern]) => pattern.test(text))?.[0];
    if (kind) {
      const rest = parts.slice(index);
      const conclusive = rest.every(({ next }, at) => next === "&&" || at === rest.length - 1);
      return { check: kind, conclusive: conclusive || /pipefail/.test(command), writes: false };
    }
  }
  return {
    check: null,
    conclusive: false,
    writes: parts.some(({ text }) => WRITES_FILES.test(text)),
  };
}

const iso = (time: DateTime.Utc | null) => (time === null ? null : DateTime.formatIso(time));
const startOf = (item: OrchestrationV2TurnItem) => item.startedAt ?? item.updatedAt;
const firstLine = (text: string, max: number) => {
  const line = text.trim().split("\n")[0] ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};
const isOpen = (item: OrchestrationV2TurnItem) =>
  item.status === "pending" || item.status === "running" || item.status === "waiting";

function checkStatus(
  item: Extract<OrchestrationV2TurnItem, { type: "command_execution" }>,
  conclusive: boolean,
): WebsplainerCheck["status"] {
  if (isOpen(item)) return "running";
  if (item.status === "cancelled" || item.status === "interrupted") return "unknown";
  if (item.status === "failed" || item.outputIndicatesFailure === true) return "failed";
  if (item.exitCode !== undefined && item.exitCode !== 0) return "failed";
  return conclusive ? "passed" : "unknown";
}

/**
 * Where an order stands, read only from what the agent really did. The stage follows the latest
 * work, so it goes back to building when a failed test is being fixed.
 */
export function deriveTracking(input: {
  readonly order: Pick<WebsplainerOrder, "placedAt">;
  readonly runs: ReadonlyArray<OrchestrationV2Run>;
  readonly items: ReadonlyArray<OrchestrationV2TurnItem>;
  readonly delivery: WebsplainerDelivery | null;
  /** Agents name files in full. The customer knows them from here on. */
  readonly workspace?: string | undefined;
}): WebsplainerTracking {
  const root = input.workspace?.replaceAll("\\", "/").replace(/\/?$/, "/");
  const local = (file: string) => {
    const path = file.replaceAll("\\", "/");
    return root && path.toLowerCase().startsWith(root.toLowerCase())
      ? path.slice(root.length)
      : path;
  };
  const runs = input.runs
    .filter((run) => run.status !== "rolled_back")
    .toSorted((a, b) => a.ordinal - b.ordinal);
  const items = input.items.toSorted(
    (a, b) =>
      DateTime.toEpochMillis(startOf(a)) - DateTime.toEpochMillis(startOf(b)) ||
      a.ordinal - b.ordinal,
  );
  const reached = new Map<WebsplainerStage, string>([["confirmed", input.order.placedAt]]);
  let stage: WebsplainerStage = "confirmed";
  const enter = (next: WebsplainerStage, at: string) => {
    stage = next;
    if (!reached.has(next)) reached.set(next, at);
  };
  const started = runs.find((run) => run.startedAt !== null);
  if (started) enter("planning", iso(started.startedAt)!);

  const files = new Map<string, { additions: number; deletions: number }>();
  const checks = new Map<string, WebsplainerCheck>();
  const activity: Array<WebsplainerTracking["activity"][number]> = [];
  let plan: WebsplainerTracking["plan"] = [];
  let lastError: string | null = null;
  let lastMessage = "";
  for (const item of items) {
    const at = iso(startOf(item))!;
    const note = (kind: (typeof activity)[number]["kind"], text: string) => {
      if (text === "") return;
      const failed = item.status === "failed";
      activity.push({ id: item.id, kind, text, running: isOpen(item), failed, at });
    };
    if (item.type === "file_change") {
      enter("building", at);
      const name = local(item.fileName);
      const previous = files.get(name);
      files.set(name, {
        additions: (previous?.additions ?? 0) + (item.additions ?? 0),
        deletions: (previous?.deletions ?? 0) + (item.deletions ?? 0),
      });
      for (const { path } of item.changes ?? []) {
        if (!files.has(local(path))) files.set(local(path), { additions: 0, deletions: 0 });
      }
      note("file", name);
    } else if (item.type === "command_execution") {
      const { check, conclusive, writes } = readCommand(item.input);
      const command = firstLine(unwrapShell(item.input), 200);
      if (check !== null) {
        enter("checking", at);
        // Only the latest result of a command says something about the product.
        checks.delete(command);
        checks.set(command, {
          id: item.id,
          kind: check,
          command,
          status: checkStatus(item, conclusive),
          exitCode: item.exitCode ?? null,
          output: (item.output ?? "").slice(-OUTPUT_TAIL),
          at: iso(item.completedAt),
        });
      } else if (writes) enter("building", at);
      note("command", command);
    } else if (item.type === "file_search") note("search", item.pattern ?? "");
    else if (item.type === "web_search") note("search", item.patterns?.[0] ?? "");
    else if (item.type === "todo_list") {
      plan = item.steps.map(({ text, status }) => ({ text, status }));
    } else if (item.type === "assistant_message") {
      lastMessage = item.text.trim() || lastMessage;
      note("message", firstLine(item.text, 240));
    } else if (item.type === "error") lastError = item.failure.message;
  }

  const latest = runs.at(-1);
  const asks = items.some(
    (item) =>
      (item.type === "approval_request" || item.type === "user_input_request") && isOpen(item),
  );
  let state: WebsplainerTracking["state"] = "active";
  if (latest?.status === "completed") {
    // A run that only talked has delivered nothing, whatever its status says.
    state = files.size > 0 || reached.has("building") || input.delivery ? "delivered" : "stopped";
  } else if (latest?.status === "failed") state = "failed";
  else if (latest?.status === "interrupted" || latest?.status === "cancelled") state = "stopped";
  else if (latest?.status === "waiting" || asks) state = "attention";
  const finishedAt =
    state === "active" || state === "attention" ? null : iso(latest?.completedAt ?? null);
  if (state === "delivered") enter("delivered", finishedAt ?? input.order.placedAt);

  const totals = [...files.values()];
  return {
    stage,
    state,
    reached: [...reached].map(([reachedStage, at]) => ({ stage: reachedStage, at })),
    plan,
    activity: activity.slice(-MAX_ACTIVITY),
    files: {
      count: files.size,
      additions: totals.reduce((sum, { additions }) => sum + additions, 0),
      deletions: totals.reduce((sum, { deletions }) => sum + deletions, 0),
    },
    checks: [...checks.values()].slice(-MAX_CHECKS),
    startedAt: started ? iso(started.startedAt) : null,
    finishedAt,
    error: state === "failed" ? lastError : null,
    delivery:
      state === "delivered"
        ? (input.delivery ?? {
            summary: firstLine(lastMessage.replaceAll("\n", " "), 600),
            start: null,
            page: null,
            artifacts: [],
            missing: [],
          })
        : null,
  };
}
