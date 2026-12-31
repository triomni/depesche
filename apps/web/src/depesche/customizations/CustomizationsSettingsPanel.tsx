import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { Customization, CustomizationContent } from "@t3tools/contracts/customization";
import { T, useGT, useMessages, Var } from "gt-react";
import {
  EllipsisIcon,
  MessageSquareIcon,
  PauseIcon,
  Share2Icon,
  Trash2Icon,
  UserPlusIcon,
} from "lucide-react";
import { useState } from "react";

import {
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "~/components/settings/settingsLayout";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import { Switch } from "~/components/ui/switch";
import { toastManager } from "~/components/ui/toast";
import { ensureLocalApi } from "~/localApi";
import { usePrimaryEnvironmentId } from "~/state/environments";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import { clearCustomizationStorage } from "./api";
import {
  CustomizationIcon,
  ImportCustomizationsDialog,
  ShareCustomizationsDialog,
} from "./CustomizationDialogs";
import { useStartCustomizationChat } from "./customizationChat";
import { customizationListAtom, setCustomizationsPaused } from "./runtime";
import { runsCode, useCustomizationUi } from "./store";

type OpenDialog =
  | { readonly kind: "share"; readonly ids: ReadonlyArray<string> }
  | { readonly kind: "import" };

export function CustomizationsSettingsPanel() {
  const gt = useGT();
  const m = useMessages();
  const list = useAtomValue(customizationListAtom);
  const environmentId = usePrimaryEnvironmentId();
  const paused = useCustomizationUi((state) => state.paused);
  const errors = useCustomizationUi((state) => state.errors);
  const startChat = useStartCustomizationChat();
  const setEnabled = useAtomCommand(serverEnvironment.setCustomizationEnabled, {
    reportFailure: false,
  });
  const remove = useAtomCommand(serverEnvironment.deleteCustomization, { reportFailure: false });
  const importAll = useAtomCommand(serverEnvironment.importCustomizations, {
    reportFailure: false,
  });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  if (list === null || environmentId === null) {
    return (
      <SettingsPageContainer>
        <p className="py-10 text-center text-sm text-muted-foreground">
          <T>Depesche is not connected to this computer yet.</T>
        </p>
      </SettingsPageContainer>
    );
  }
  const { customizations, problems } = list;

  const succeeded = <A, E>(result: AtomCommandResult<A, E>): boolean => {
    if (result._tag === "Success") return true;
    if (!isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: gt`That did not work`,
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
    return false;
  };
  const toggle = async (customization: Customization, enabled: boolean) => {
    if (enabled && customization.imported && runsCode(customization)) {
      const confirmed = await ensureLocalApi().dialogs.confirm(
        gt`Turn on “${{ name: customization.name }}”? It came from someone else, and its code can do everything that Depesche can.`,
      );
      if (!confirmed) return;
    }
    succeeded(await setEnabled({ environmentId, input: { id: customization.id, enabled } }));
  };
  const deleteOne = async ({ id, name }: Customization) => {
    const confirmed = await ensureLocalApi().dialogs.confirm(
      gt`Delete “${{ name }}”? This cannot be undone.`,
      { variant: "destructive" },
    );
    if (!confirmed) return;
    if (succeeded(await remove({ environmentId, input: { id } }))) clearCustomizationStorage(id);
  };
  const addAll = async (
    contents: ReadonlyArray<CustomizationContent>,
    { turnOn }: { readonly turnOn: boolean },
  ) => {
    const result = await importAll({ environmentId, input: { customizations: contents } });
    if (!succeeded(result) || result._tag !== "Success") return false;
    if (turnOn) {
      for (const id of result.value.ids) {
        if (!succeeded(await setEnabled({ environmentId, input: { id, enabled: true } }))) break;
      }
    }
    return true;
  };

  return (
    <SettingsPageContainer
      banner={
        paused ? (
          <Alert variant="warning">
            <PauseIcon />
            <AlertTitle>
              <T>Your customizations are paused</T>
            </AlertTitle>
            <AlertDescription>
              <T>
                Depesche did not finish starting with them, or you paused them. Turn off the one
                that causes trouble before you continue.
              </T>
            </AlertDescription>
            <AlertAction>
              <Button size="xs" variant="outline" onClick={() => setCustomizationsPaused(false)}>
                <T>Continue</T>
              </Button>
            </AlertAction>
          </Alert>
        ) : undefined
      }
    >
      <SettingsSection
        id="customizations"
        title={gt`Customizations`}
        description={
          <T>
            What you added to your Depesche in the Depesche chat. Updates of the app keep these
            changes.
          </T>
        }
        headerAction={
          <div className="flex gap-1.5">
            <Button size="xs" variant="outline" onClick={() => setDialog({ kind: "import" })}>
              <UserPlusIcon />
              <T>Add from a friend</T>
            </Button>
            {customizations.length > 0 ? (
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  setDialog({
                    kind: "share",
                    ids: customizations.length === 1 ? [customizations[0]!.id] : [],
                  })
                }
              >
                <Share2Icon />
                <T>Share</T>
              </Button>
            ) : null}
          </div>
        }
      >
        {customizations.length === 0 && problems.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>
                <T>Nothing changed yet</T>
              </EmptyTitle>
              <EmptyDescription>
                <T>
                  Tell the Depesche chat what you want, such as a new button or other colors. It
                  appears right away.
                </T>
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" onClick={() => void startChat()}>
                <MessageSquareIcon />
                <T>Open the Depesche chat</T>
              </Button>
            </EmptyContent>
          </Empty>
        ) : null}
        {customizations.map((customization) => {
          const { id, name, description, icon, enabled, imported } = customization;
          const error = errors.get(id);
          return (
            <SettingsRow
              key={id}
              title={
                <span className="flex min-w-0 items-center gap-3">
                  <CustomizationIcon icon={icon} />
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate" dir="auto">
                        {name}
                      </span>
                      {imported ? (
                        <Badge size="sm" variant="secondary">
                          <T>From a friend</T>
                        </Badge>
                      ) : null}
                    </span>
                    {description ? (
                      <span className="block text-xs font-normal text-muted-foreground" dir="auto">
                        {description}
                      </span>
                    ) : null}
                    {error === undefined ? null : (
                      <span className="block text-xs font-normal text-destructive" dir="auto">
                        {error}
                      </span>
                    )}
                  </span>
                </span>
              }
              control={
                <span className="flex items-center gap-1.5">
                  <Menu>
                    <MenuTrigger
                      render={
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={gt`More for ${{ name }}`}
                        />
                      }
                    >
                      <EllipsisIcon />
                    </MenuTrigger>
                    <MenuPopup align="end">
                      <MenuItem
                        onClick={() =>
                          void startChat(
                            error === undefined
                              ? gt`Change “${{ name }}”: `
                              : gt`“${{ name }}” does not work: ${{ error }}. Please fix it.`,
                          )
                        }
                      >
                        <MessageSquareIcon />
                        <T>Change in the chat</T>
                      </MenuItem>
                      <MenuItem onClick={() => setDialog({ kind: "share", ids: [id] })}>
                        <Share2Icon />
                        <T>Share</T>
                      </MenuItem>
                      <MenuItem variant="destructive" onClick={() => void deleteOne(customization)}>
                        <Trash2Icon />
                        <T>Delete</T>
                      </MenuItem>
                    </MenuPopup>
                  </Menu>
                  <Switch
                    checked={enabled}
                    aria-label={gt`Use ${{ name }}`}
                    onCheckedChange={(next) => void toggle(customization, next)}
                  />
                </span>
              }
            />
          );
        })}
        {problems.map(({ id, message }) => (
          <SettingsRow
            key={id}
            title={
              <T>
                “<Var>{id}</Var>” could not be read
              </T>
            }
            description={message}
          />
        ))}
      </SettingsSection>
      {customizations.length > 0 && !paused ? (
        <p className="px-1 text-xs text-muted-foreground">
          <Button size="xs" variant="ghost" onClick={() => setCustomizationsPaused(true)}>
            <PauseIcon />
            <T>Pause all</T>
          </Button>
        </p>
      ) : null}
      {dialog?.kind === "share" ? (
        <ShareCustomizationsDialog
          customizations={customizations}
          initialIds={dialog.ids}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "import" ? (
        <ImportCustomizationsDialog onImport={addAll} onClose={() => setDialog(null)} />
      ) : null}
    </SettingsPageContainer>
  );
}
