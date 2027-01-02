import { OrchestrationV2Run, OrchestrationV2TurnItem } from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { deriveTracking, readCommand } from "./tracking.ts";

const decodeRun = Schema.decodeUnknownSync(Schema.toType(OrchestrationV2Run));
const decodeItem = Schema.decodeUnknownSync(Schema.toType(OrchestrationV2TurnItem));
const at = (second: number) => DateTime.makeUnsafe(Date.UTC(2026, 0, 1, 12, 0, second));
const run = (status: OrchestrationV2Run["status"], ordinal = 1) =>
  decodeRun({
    id: `run-${ordinal}`,
    threadId: "thread",
    ordinal,
    providerInstanceId: "codex",
    modelSelection: { instanceId: "codex", model: "m" },
    providerThreadId: null,
    userMessageId: "message",
    rootNodeId: null,
    activeAttemptId: null,
    status,
    requestedAt: at(1),
    startedAt: at(2),
    completedAt: status === "running" ? null : at(50),
    checkpointId: null,
    contextHandoffId: null,
  });
const item = (second: number, fields: Record<string, unknown>) =>
  decodeItem({
    id: `item-${second}`,
    threadId: "thread",
    runId: "run-1",
    nodeId: null,
    providerThreadId: null,
    providerTurnId: null,
    nativeItemRef: null,
    parentItemId: null,
    ordinal: second,
    status: "completed",
    title: null,
    startedAt: at(second),
    completedAt: at(second + 1),
    updatedAt: at(second + 1),
    ...fields,
  });
const command = (second: number, input: string, fields = {}) =>
  item(second, { type: "command_execution", input, ...fields });
const change = (second: number, fileName: string) =>
  item(second, { type: "file_change", fileName, additions: 3, deletions: 1 });
const derive = (
  runs: ReadonlyArray<OrchestrationV2Run>,
  items: ReadonlyArray<OrchestrationV2TurnItem> = [],
) =>
  deriveTracking({ order: { placedAt: "2026-01-01T12:00:00.000Z" }, runs, items, delivery: null });

describe("readCommand", () => {
  it.each([
    ["npm test", "test"],
    ["pnpm --filter web run test:unit", "test"],
    ['/bin/zsh -lc "cd app && npx vitest run"', "test"],
    ["CI=1 python3 -m pytest -q", "test"],
    ["cargo test", "test"],
    ["node --test", "test"],
    ["npx tsc --noEmit", "types"],
    ["node --check app.js", "types"],
    ["npm run lint", "lint"],
    ["npm run build", "build"],
    ["xcodebuild -scheme App build", "build"],
  ])("recognizes %s", (input, kind) => {
    expect(readCommand(input)).toMatchObject({ check: kind, conclusive: true });
  });

  it.each(["cat vitest.config.ts", "npm install -D vitest", "rg test src", "ls build", "vite dev"])(
    "does not take %s for a check",
    (input) => {
      expect(readCommand(input).check).toBeNull();
    },
  );

  it("does not trust an exit code that belongs to another command", () => {
    expect(readCommand("npm test | tail -20").conclusive).toBe(false);
    expect(readCommand("npm test; echo done").conclusive).toBe(false);
    expect(readCommand("npm test || true").conclusive).toBe(false);
    expect(readCommand("npm test && npm run build").conclusive).toBe(true);
    expect(readCommand("npm test 2>&1").conclusive).toBe(true);
  });

  it("notices files that a shell command writes", () => {
    expect(readCommand("cat > index.html <<'EOF'\nhi\nEOF").writes).toBe(true);
    expect(readCommand("ls 2>/dev/null").writes).toBe(false);
    expect(readCommand("ls 2>&1").writes).toBe(false);
  });
});

describe("deriveTracking", () => {
  it("only moves on when the agent did something", () => {
    expect(derive([])).toMatchObject({ stage: "confirmed", state: "active", startedAt: null });
    expect(derive([run("running")], [command(3, "ls")]).stage).toBe("planning");
    expect(derive([run("running")], [change(3, "a.ts")]).stage).toBe("building");
    const checking = [change(3, "a.ts"), command(4, "npm test", { exitCode: 1 })];
    expect(derive([run("running")], checking).stage).toBe("checking");
    expect(derive([run("running")], [...checking, change(6, "a.ts")])).toMatchObject({
      stage: "building",
      files: { count: 1, additions: 6, deletions: 2 },
    });
  });

  it("shows the last result of a check and never invents a pass", () => {
    const { checks } = derive(
      [run("running")],
      [
        command(3, "npm test", { exitCode: 1, output: "1 failed" }),
        command(5, "npm test", { exitCode: 0, output: "4 passed" }),
        command(7, "npm run build | tail -3", { exitCode: 0 }),
        command(9, "npm run lint", { status: "running", completedAt: null }),
      ],
    );
    expect(checks.map(({ command: text, status }) => [text, status])).toEqual([
      ["npm test", "passed"],
      ["npm run build | tail -3", "unknown"],
      ["npm run lint", "running"],
    ]);
  });

  it("names files from the project folder on every system", () => {
    const named = (workspace: string, fileName: string) =>
      deriveTracking({
        order: { placedAt: "2026-01-01T12:00:00.000Z" },
        runs: [run("running")],
        items: [change(1, fileName)],
        delivery: null,
        workspace,
      }).activity.map(({ text }) => text);
    expect(named("/home/a/shop", "/home/a/shop/src/a.ts")).toEqual(["src/a.ts"]);
    expect(named("C:\\Shop", "c:\\shop\\src\\a.ts")).toEqual(["src/a.ts"]);
    expect(named("/home/a/shop", "/home/a/shop-old/a.ts")).toEqual(["/home/a/shop-old/a.ts"]);
  });

  it("delivers only after work, and reports waiting, stopping and failing", () => {
    expect(derive([run("completed")], [change(3, "a.ts")])).toMatchObject({
      stage: "delivered",
      state: "delivered",
      delivery: { artifacts: [] },
    });
    expect(derive([run("completed")])).toMatchObject({ state: "stopped", delivery: null });
    expect(derive([run("waiting")]).state).toBe("attention");
    expect(derive([run("interrupted")]).state).toBe("stopped");
    expect(derive([run("completed"), run("running", 2)], [change(3, "a.ts")]).state).toBe("active");
    const error = item(4, {
      type: "error",
      status: "failed",
      failure: { class: "usage_limit", message: "Limit reached", code: null, retryable: null },
    });
    expect(derive([run("failed")], [error])).toMatchObject({
      state: "failed",
      error: "Limit reached",
    });
  });
});
