import { useEffect } from "react";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useComposerHandleContext } from "~/composerHandleContext";
import { customizationHost } from "./api";
import { type CustomizationSlotName, type CustomizationWindow, useCustomizationUi } from "./store";

function ButtonIcon({ icon }: { icon: string }) {
  if (!icon.trimStart().startsWith("<svg")) return icon;
  // The script that made this string can already do everything the app can.
  return <span className="contents [&>svg]:size-4" dangerouslySetInnerHTML={{ __html: icon }} />;
}

/** Buttons that the person's own changes add at this place of the app. */
export function CustomizationSlot({ name }: { name: CustomizationSlotName }) {
  const all = useCustomizationUi((state) => state.buttons);
  const buttons = all.filter((button) => button.slot === name);
  if (buttons.length === 0) return null;
  return (
    <div data-dp="slot" data-name={name}>
      {buttons.map(({ key, label, icon, onClick }) =>
        name === "sidebar" ? (
          <Button key={key} type="button" size="xs" variant="ghost" onClick={onClick}>
            {icon ? <ButtonIcon icon={icon} /> : null}
            <span className="truncate">{label}</span>
          </Button>
        ) : (
          <SharedTooltipTrigger
            key={key}
            label={label}
            render={
              <Button
                type="button"
                // A text icon, such as a clock, is wider than a square button.
                size="xs"
                variant="ghost"
                aria-label={label}
                onClick={onClick}
              />
            }
          >
            <ButtonIcon icon={icon || label} />
          </SharedTooltipTrigger>
        ),
      )}
    </div>
  );
}

function CustomizationDialog({ entry }: { entry: CustomizationWindow }) {
  const close = () =>
    useCustomizationUi.setState(({ windows }) => ({
      windows: windows.filter(({ key }) => key !== entry.key),
    }));
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{entry.title}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div ref={entry.fill} />
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}

/** Shows the windows of the person's own changes and connects their scripts to the open chat. */
export function CustomizationHost() {
  const windows = useCustomizationUi((state) => state.windows);
  const composer = useComposerHandleContext();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scripts run outside React and reach the composer only through this handle
  useEffect(() => {
    customizationHost.insertText = (text) =>
      composer?.current?.insertTextAtEnd(text, { ensureLeadingBoundary: true }) ?? false;
    return () => {
      customizationHost.insertText = null;
    };
  }, [composer]);
  return windows.map((entry) => <CustomizationDialog key={entry.key} entry={entry} />);
}
