import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { getMessages, msg } from "gt-react";

import { stackedThreadToast, toastManager } from "~/components/ui/toast";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { readPrimaryEnvironmentId, usePrimaryEnvironmentId } from "~/state/environments";
import { projectEnvironment } from "~/state/projects";
import { customizationListAtom } from "./runtime";

type ProjectPlace = Pick<EnvironmentProject, "environmentId" | "workspaceRoot">;

/** Tells whether a project is the one behind the Depesche chat, whose agent changes the app. */
export function useIsCustomizationProject(): (project: ProjectPlace | null | undefined) => boolean {
  const folder = useAtomValue(customizationListAtom)?.folder;
  const environmentId = usePrimaryEnvironmentId();
  return (project) =>
    folder !== undefined &&
    project?.environmentId === environmentId &&
    project?.workspaceRoot === folder;
}

const activityMs = (thread: EnvironmentThreadShell) =>
  Date.parse(resolveThreadActivityTimestamp(thread) ?? thread.updatedAt);

/** The conversation that the pinned Depesche row opens: the one used last. */
export function latestCustomizationThread(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  project: Pick<EnvironmentProject, "environmentId" | "id"> | undefined,
): EnvironmentThreadShell | null {
  if (project === undefined) return null;
  let latest: EnvironmentThreadShell | null = null;
  for (const thread of threads) {
    if (thread.environmentId !== project.environmentId || thread.projectId !== project.id) continue;
    if (thread.archivedAt !== null) continue;
    if (latest === null || activityMs(thread) > activityMs(latest)) latest = thread;
  }
  return latest;
}

/** Starts a new conversation with the agent that changes Depesche. */
export function useStartCustomizationChat() {
  const handleNewThread = useNewThreadHandler();
  return async (prompt?: string): Promise<void> => {
    const environmentId = readPrimaryEnvironmentId();
    if (environmentId === null) return;
    const command = projectEnvironment.openCustomizations;
    const result = await runAtomCommand(
      appAtomRegistry,
      command,
      { environmentId, input: {} },
      { label: command.label, reportFailure: false, reportDefect: true },
    );
    if (result._tag === "Success") {
      await handleNewThread(scopeProjectRef(result.value.environmentId, result.value.id), {
        // The app reads the folder itself, so a change made in a worktree would never show.
        envMode: "local",
        ...(prompt === undefined ? {} : { prompt }),
      });
      return;
    }
    if (isAtomCommandInterrupted(result)) return;
    const m = await getMessages();
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: m(msg("Could not open the Depesche chat")),
        description:
          thrownErrorMessage(squashAtomCommandFailure(result), m) ?? m(msg("An error occurred.")),
      }),
    );
  };
}
