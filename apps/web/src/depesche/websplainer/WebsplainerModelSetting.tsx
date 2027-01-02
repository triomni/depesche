import { useAtomValue } from "@effect/atom-react";
import { createModelSelection } from "@t3tools/shared/model";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { resolveWebsplainerModelSelection } from "@t3tools/shared/serverSettings";
import { useGT } from "gt-react";

import { ProviderModelPicker } from "~/components/chat/ProviderModelPicker";
import { TraitsPicker } from "~/components/chat/TraitsPicker";
import {
  SETTINGS_PICKER_TRIGGER_CLASSNAME,
  SettingsRow,
} from "~/components/settings/settingsLayout";
import { useSearchableSetting } from "~/components/settings/settingsSearch";
import { Switch } from "~/components/ui/switch";
import { useEnvironmentSettings, useUpdateEnvironmentSettings } from "~/hooks/useSettings";
import { getTextGenerationModelOptionsByInstance } from "~/modelSelection";
import { useTextGenerationTargets } from "~/textGenerators";
import { providersIgnoringCheckedAtAtom } from "~/state/server";

/** The model that designs product pages, apart from the one that builds the products. */
export function WebsplainerModelSetting({
  environmentId,
}: {
  readonly environmentId: EnvironmentId;
}) {
  const gt = useGT();
  const setting = useSearchableSetting();
  const settings = useEnvironmentSettings(environmentId);
  const updateSettings = useUpdateEnvironmentSettings(environmentId);
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(environmentId)).filter(
    (provider) => provider.supportsTextGeneration !== false,
  );
  const own = settings.websplainerModelSelection !== null;
  const selection =
    settings.websplainerModelSelection ?? resolveWebsplainerModelSelection(settings);
  const targets = useTextGenerationTargets({
    environmentId,
    settings,
    providers,
    projectId: null,
    selections: [selection],
  });
  const entry = targets.entries.find(({ instanceId }) => instanceId === selection.instanceId);
  const save = (next: typeof selection | null) =>
    updateSettings({ websplainerModelSelection: next });
  return (
    <SettingsRow
      serverScoped
      settingKeys={["websplainerModelSelection"]}
      {...setting("websplainer-model")}
      description={gt`Designs the product pages. A small, fast model is enough. When disabled, the text generation model does it. The coding agent is picked with each order.`}
      control={
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {own ? (
            <ProviderModelPicker
              environmentId={environmentId}
              activeInstanceId={selection.instanceId}
              model={selection.model}
              lockedProvider={null}
              instanceEntries={targets.entries}
              modelOptionsByInstance={getTextGenerationModelOptionsByInstance(
                settings,
                targets.providers,
                selection.instanceId,
                selection.model,
              )}
              triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
              onInstanceModelChange={(instanceId, model) =>
                save(createModelSelection(instanceId, model))
              }
            />
          ) : null}
          {own && entry ? (
            <TraitsPicker
              provider={entry.driverKind}
              models={entry.models}
              model={selection.model}
              modelOptions={selection.options ?? []}
              allowPromptInjectedEffort={false}
              triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
              onModelOptionsChange={(options) =>
                save(createModelSelection(selection.instanceId, selection.model, options))
              }
            />
          ) : null}
          <Switch
            checked={own}
            onCheckedChange={(checked) => save(checked ? selection : null)}
            aria-label={gt`Use a separate model for product pages`}
          />
        </div>
      }
    />
  );
}
