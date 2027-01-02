import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  WEBSPLAINER_STAGES,
  type WebsplainerCheck,
  type WebsplainerOrder,
  type WebsplainerProduct,
  type WebsplainerTracking,
} from "@t3tools/contracts/websplainer";
import { isDark, mixHex, readableOn } from "@t3tools/shared/storefrontColor";
import { Link } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import {
  CheckIcon,
  CircleDashedIcon,
  FileIcon,
  LoaderCircleIcon,
  MessageSquareIcon,
  SearchIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { useClientSettings } from "~/hooks/useSettings";
import { cn } from "~/lib/utils";
import { formatDateTimeTimestamp, formatShortTimestamp } from "~/timestampFormat";

import { Delivery } from "./Delivery";
import { Emblem } from "./Emblem";
import "./websplainer.css";

const ACTIVITY_ICON = {
  file: FileIcon,
  command: TerminalIcon,
  search: SearchIcon,
  message: MessageSquareIcon,
};

function useStageLabels() {
  const gt = useGT();
  return {
    confirmed: gt`Order confirmed`,
    planning: gt`Planning`,
    building: gt`Development`,
    checking: gt`Quality control`,
    delivered: gt`Delivery`,
  };
}

/** The way of the parcel. It only moves when the agent really reached the next station. */
function Journey({
  product,
  order,
  tracking,
}: {
  readonly product: WebsplainerProduct;
  readonly order: WebsplainerOrder;
  readonly tracking: WebsplainerTracking | null;
}) {
  const gt = useGT();
  const labels = useStageLabels();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const { design, name } = order.specification;
  const stage = tracking?.stage ?? "confirmed";
  const at = WEBSPLAINER_STAGES.indexOf(stage);
  const last = WEBSPLAINER_STAGES.length - 1;
  const text = readableOn(design.ink, design.paper, 7);
  const accent = readableOn(design.accent, design.paper, 3);
  const faint = mixHex(design.paper, text, 0.16);
  const quiet = readableOn(mixHex(design.paper, text, 0.6), design.paper, 4.5);
  return (
    <section
      aria-label={gt`Order status`}
      className="grid gap-10 rounded-2xl p-6 sm:p-9"
      style={{
        background: design.paper,
        color: text,
        colorScheme: isDark(design.paper) ? "dark" : "light",
      }}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="grid min-w-0 gap-1.5">
          <h1 dir="auto" className="text-4xl font-semibold leading-none tracking-tight sm:text-5xl">
            {name}
          </h1>
          <p className="text-sm" style={{ color: quiet }}>
            <T>
              Order <Var>{order.number}</Var>, placed{" "}
              <Var>{formatDateTimeTimestamp(order.placedAt, timestampFormat)}</Var>, built by{" "}
              <Var>{order.modelSelection.model}</Var>
            </T>
          </p>
        </div>
      </div>
      <div className="relative pt-14">
        <div
          aria-hidden
          className="absolute top-0 size-11 -translate-x-1/2 rounded-xl p-2 transition-[left] duration-1000 ease-in-out motion-reduce:transition-none"
          style={{ left: `${((at + 0.5) / (last + 1)) * 100}%`, background: faint }}
        >
          <Emblem
            shapes={product.storefront?.emblem ?? []}
            direction={design}
            className="size-full"
          />
        </div>
        <div
          aria-hidden
          className="absolute inset-x-[10%] top-[3.875rem] h-0.5"
          style={{ background: faint }}
        >
          <div
            className="h-full origin-left transition-transform duration-1000 ease-in-out motion-reduce:transition-none rtl:origin-right"
            style={{ background: accent, transform: `scaleX(${at / last})` }}
          />
        </div>
        <ol className="relative grid grid-cols-5">
          {WEBSPLAINER_STAGES.map((name, index) => {
            const reached = tracking?.reached.find((entry) => entry.stage === name)?.at;
            const done = index < at || tracking?.state === "delivered";
            return (
              <li
                key={name}
                aria-current={index === at ? "step" : undefined}
                className="grid content-start justify-items-center gap-2 text-center"
              >
                <span
                  className="grid size-4.5 place-items-center rounded-full border-2 transition-colors duration-500"
                  style={{
                    borderColor: index <= at ? accent : faint,
                    background: done ? accent : design.paper,
                    color: design.paper,
                  }}
                >
                  {done ? <CheckIcon className="size-3" strokeWidth={4} /> : null}
                </span>
                <span
                  className={cn("text-sm leading-tight", index === at && "font-semibold")}
                  style={index > at ? { color: quiet } : undefined}
                >
                  {labels[name]}
                </span>
                {reached && index <= at ? (
                  <time dateTime={reached} className="text-xs" style={{ color: quiet }}>
                    {formatShortTimestamp(reached, timestampFormat)}
                  </time>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Notice({ tracking }: { readonly tracking: WebsplainerTracking }) {
  if (tracking.state === "attention") {
    return (
      <p role="alert" className="text-base">
        <T>
          <strong className="font-semibold">Your agent needs an answer.</strong> It waits in the
          chat.
        </T>
      </p>
    );
  }
  if (tracking.state === "failed") {
    return (
      <p role="alert" className="text-base wrap-anywhere">
        <strong className="font-semibold text-destructive">
          <T>Development stopped with an error.</T>
        </strong>{" "}
        {tracking.error ?? <T>Open the chat to see why and to continue.</T>}
      </p>
    );
  }
  if (tracking.state === "stopped") {
    return (
      <p role="status" className="text-base">
        <T>
          <strong className="font-semibold">The agent stopped before delivering.</strong> Write to
          it in the chat to continue.
        </T>
      </p>
    );
  }
  return null;
}

export function ChatLink({
  environmentId,
  order,
  prominent,
}: {
  readonly environmentId: EnvironmentId;
  readonly order: WebsplainerOrder;
  readonly prominent: boolean;
}) {
  return (
    <Button
      variant={prominent ? "default" : "outline"}
      render={
        <Link to="/$environmentId/$threadId" params={{ environmentId, threadId: order.threadId }} />
      }
    >
      <MessageSquareIcon />
      <T>Open chat and logs</T>
    </Button>
  );
}

/** The last result of every command, newest first. */
export function latestChecks(checks: ReadonlyArray<WebsplainerCheck>) {
  const latest = new Map<string, WebsplainerCheck & { readonly runs: number }>();
  for (const check of checks) {
    const runs = (latest.get(check.command)?.runs ?? 0) + 1;
    latest.delete(check.command);
    latest.set(check.command, { ...check, runs });
  }
  return [...latest.values()].toReversed();
}

export function Checks({ checks }: { readonly checks: ReadonlyArray<WebsplainerCheck> }) {
  const gt = useGT();
  const kinds = {
    test: gt({ context: "kind of check a coding agent ran" })`Tests`,
    types: gt`Types`,
    lint: gt`Code style`,
    build: gt({ context: "kind of check a coding agent ran" })`Build`,
  };
  const states = {
    running: gt`Running`,
    passed: gt`Passed`,
    failed: gt`Failed`,
    unknown: gt`Result unknown`,
  };
  return (
    <ul className="grid divide-y">
      {latestChecks(checks).map((check) => (
        <li key={check.id}>
          <details className="group py-2.5">
            <summary className="flex cursor-pointer items-center gap-3 rounded-sm outline-none ring-ring focus-visible:ring-2 focus-visible:ring-inset">
              {check.status === "running" ? (
                <Spinner size="md" tone="muted" />
              ) : check.status === "passed" ? (
                <CheckIcon className="size-4 shrink-0 text-success-foreground" />
              ) : check.status === "failed" ? (
                <XIcon className="size-4 shrink-0 text-destructive" />
              ) : (
                <CircleDashedIcon className="size-4 shrink-0 text-muted-foreground" />
              )}
              <span className="grid min-w-0 flex-1">
                <span className="text-sm font-medium">{kinds[check.kind]}</span>
                <code dir="ltr" className="truncate text-xs text-muted-foreground">
                  {check.command}
                </code>
              </span>
              <span className="shrink-0 text-sm">{states[check.status]}</span>
            </summary>
            <pre
              dir="ltr"
              className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap wrap-anywhere"
            >
              {check.output.trim() || gt`The command printed nothing.`}
            </pre>
          </details>
        </li>
      ))}
    </ul>
  );
}

export function OrderTracking({
  environmentId,
  product,
  order,
  tracking,
  error,
}: {
  readonly environmentId: EnvironmentId;
  readonly product: WebsplainerProduct;
  readonly order: WebsplainerOrder;
  readonly tracking: WebsplainerTracking | null;
  readonly error: string | null;
}) {
  const gt = useGT();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const delivered = tracking?.state === "delivered";
  const activity = tracking?.activity.toReversed() ?? [];
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both">
      <div className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-8">
        <Journey product={product} order={order} tracking={tracking} />
        {delivered ? null : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              {error !== null && tracking === null ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : tracking === null ? (
                <Spinner size="lg" tone="muted" />
              ) : tracking.state === "active" ? (
                <p dir="auto" role="status" className="flex items-center gap-2.5 text-base">
                  <Spinner size="md" tone="muted" />
                  <span className="truncate">
                    {activity[0]?.text ?? <T>Your agent is starting.</T>}
                  </span>
                </p>
              ) : (
                <Notice tracking={tracking} />
              )}
            </div>
            <ChatLink
              environmentId={environmentId}
              order={order}
              prominent={tracking !== null && tracking.state !== "active"}
            />
          </div>
        )}
        {delivered ? (
          <Delivery
            environmentId={environmentId}
            product={product}
            order={order}
            tracking={tracking}
          />
        ) : null}
        {tracking ? (
          <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
            <div className="grid content-start gap-10">
              {tracking.plan.length > 0 ? (
                <section className="grid gap-3">
                  <h2 className="text-lg font-semibold">
                    <T>Plan of the agent</T>
                  </h2>
                  <ol className="grid gap-2">
                    {tracking.plan.map((step) => (
                      <li key={step.text} className="flex items-start gap-3 text-sm leading-5">
                        {step.status === "completed" ? (
                          <CheckIcon
                            aria-label={gt`Done`}
                            className="mt-0.5 size-4 shrink-0 text-success-foreground"
                          />
                        ) : step.status === "running" ? (
                          <LoaderCircleIcon
                            aria-label={gt`In progress`}
                            className="mt-0.5 size-4 shrink-0"
                          />
                        ) : (
                          <CircleDashedIcon
                            aria-label={gt`Not started`}
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                          />
                        )}
                        <span
                          dir="auto"
                          className={cn(
                            step.status === "running" && "font-medium",
                            step.status === "pending" && "text-muted-foreground",
                          )}
                        >
                          {step.text}
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}
              <section className="grid gap-3">
                <h2 className="text-lg font-semibold">
                  <T>What happened</T>
                </h2>
                {activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    <T>Nothing yet. Files and commands appear here as the agent works.</T>
                  </p>
                ) : (
                  <ol className="max-h-96 overflow-y-auto">
                    {activity.map((entry) => {
                      const Icon = ACTIVITY_ICON[entry.kind];
                      return (
                        <li key={entry.id} className="flex items-center gap-3 py-1.5 text-sm">
                          <Icon
                            className={cn(
                              "size-4 shrink-0 text-muted-foreground",
                              entry.failed && "text-destructive",
                            )}
                          />
                          <span
                            dir={entry.kind === "message" ? "auto" : "ltr"}
                            className="min-w-0 flex-1 truncate text-start"
                          >
                            {entry.text}
                          </span>
                          <time
                            dateTime={entry.at}
                            className="shrink-0 text-xs tabular-nums text-muted-foreground"
                          >
                            {formatShortTimestamp(entry.at, timestampFormat)}
                          </time>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            </div>
            <div className="grid content-start gap-10">
              {delivered ? null : (
                <section className="grid gap-1">
                  <h2 className="text-lg font-semibold">
                    <T>Quality control</T>
                  </h2>
                  {tracking.checks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      <T>No tests or builds have run yet.</T>
                    </p>
                  ) : (
                    <Checks checks={tracking.checks} />
                  )}
                </section>
              )}
              <Specification order={order} files={tracking.files} />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Specification({
  order,
  files,
}: {
  readonly order: WebsplainerOrder;
  readonly files: WebsplainerTracking["files"];
}) {
  const { wishes } = order.specification;
  const choices = new Map<string, Array<string>>();
  for (const { option, label } of order.specification.choices) {
    choices.set(option, [...(choices.get(option) ?? []), label]);
  }
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">
        <T>What you ordered</T>
      </h2>
      <dl className="grid gap-2 text-sm">
        {[...choices].map(([option, labels]) => (
          <div key={option} className="grid grid-cols-[2fr_3fr] gap-3">
            <dt dir="auto" className="text-muted-foreground">
              {option}
            </dt>
            <dd dir="auto">{labels.join(", ")}</dd>
          </div>
        ))}
        {wishes ? (
          <div className="grid grid-cols-[2fr_3fr] gap-3">
            <dt className="text-muted-foreground">
              <T>Wishes</T>
            </dt>
            <dd dir="auto" className="whitespace-pre-wrap wrap-anywhere">
              {wishes}
            </dd>
          </div>
        ) : null}
        {files.count > 0 ? (
          <div className="grid grid-cols-[2fr_3fr] gap-3">
            <dt className="text-muted-foreground">
              <T>Files changed</T>
            </dt>
            <dd className="tabular-nums">
              {files.count}{" "}
              {files.additions + files.deletions > 0 ? (
                <span dir="ltr" className="text-muted-foreground">
                  +{files.additions} −{files.deletions}
                </span>
              ) : null}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
