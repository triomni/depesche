import { useAtomValue } from "@effect/atom-react";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { scheduledTaskDefaultModel } from "@t3tools/client-runtime/scheduled-task-model";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { useState } from "react";

import { useEnvironmentSettings } from "~/hooks/useSettings";
import { getCustomModelOptionsByInstance } from "~/modelSelection";
import { providerInstanceEntriesFor } from "~/providerInstances";
import { useManagedPolicy } from "~/state/managedPolicy";
import { providersIgnoringCheckedAtAtom } from "~/state/server";

/** The coding agent that builds an order: the project's default until another one is picked. */
export function useCodingModel(environmentId: EnvironmentId, project: EnvironmentProject | null) {
  const settings = useEnvironmentSettings(environmentId);
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(environmentId));
  const managedPolicy = useManagedPolicy(environmentId);
  const [picked, setPicked] = useState<ModelSelection | null>(null);
  const entries = providerInstanceEntriesFor(providers, settings, project?.id ?? null);
  const usable = (selection: ModelSelection | null) =>
    selection !== null &&
    entries.some(
      ({ instanceId, enabled, isAvailable }) =>
        instanceId === selection.instanceId && enabled && isAvailable,
    );
  const fallback = scheduledTaskDefaultModel({ settings, providers, managedPolicy }, project);
  const selection = usable(picked) ? picked : usable(fallback) ? fallback : null;
  const instanceId = selection?.instanceId ?? entries[0]?.instanceId ?? null;
  return {
    selection,
    setSelection: setPicked,
    runtimeMode: resolveProjectSettings(settings, project?.id ?? null, project ?? undefined)
      .settings.defaultRuntimeMode,
    entries,
    entry: entries.find((entry) => entry.instanceId === instanceId) ?? null,
    options:
      instanceId === null
        ? null
        : getCustomModelOptionsByInstance(settings, providers, instanceId, selection?.model ?? "", {
            keepHiddenSelection: true,
          }),
  };
}
