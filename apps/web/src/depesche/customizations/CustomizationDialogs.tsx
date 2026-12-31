import type { Customization, CustomizationContent } from "@t3tools/contracts/customization";
import { msg, T, useGT, Var } from "gt-react";
import { CopyIcon, DownloadIcon, TriangleAlertIcon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Textarea } from "~/components/ui/textarea";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { MAX_SHARE_BYTES, readShare, SHARE_FILE_SUFFIX, shareFileName, writeShare } from "./share";
import { runsCode } from "./store";

export function CustomizationIcon({ icon }: { icon: string | undefined }) {
  return (
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-lg leading-none"
    >
      {icon || "🧩"}
    </span>
  );
}

function saveFile(name: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  // Delay revocation so browsers can open the download stream.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function ShareCustomizationsDialog({
  customizations,
  initialIds,
  onClose,
}: {
  customizations: ReadonlyArray<Customization>;
  initialIds: ReadonlyArray<string>;
  onClose: () => void;
}) {
  const gt = useGT();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set(initialIds));
  const selected = customizations.filter(({ id }) => selectedIds.has(id));
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    target: {
      target: "customizations",
      unavailableMessage: msg("The clipboard is not available."),
      failureMessage: msg("Could not copy."),
    },
  });
  const toggle = (id: string, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) next.add(id);
    else next.delete(id);
    setSelectedIds(next);
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>
            <T>Share with friends</T>
          </DialogTitle>
          <DialogDescription>
            <T>
              Choose what you want to send. Your friend opens Settings, then Customizations, and
              adds the file or the copied text there.
            </T>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <ul className="flex flex-col gap-1">
            {customizations.map(({ id, name, description, icon }) => (
              <li key={id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-accent/50">
                  <Checkbox
                    checked={selectedIds.has(id)}
                    onCheckedChange={(checked) => toggle(id, checked)}
                    aria-label={gt`Share ${{ name }}`}
                  />
                  <CustomizationIcon icon={icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium" dir="auto">
                      {name}
                    </span>
                    {description ? (
                      <span className="block truncate text-xs text-muted-foreground" dir="auto">
                        {description}
                      </span>
                    ) : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </DialogPanel>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={selected.length === 0}
            onClick={() => copyToClipboard(writeShare(selected), undefined)}
          >
            <CopyIcon />
            {isCopied ? <T>Copied</T> : <T>Copy as text</T>}
          </Button>
          <Button
            disabled={selected.length === 0}
            onClick={() => {
              saveFile(shareFileName(selected), writeShare(selected));
              onClose();
            }}
          >
            <DownloadIcon />
            <T>Save file</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function CodeBlock({ name, code }: { name: string; code: string }) {
  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-border/70">
      <p className="border-b border-border/70 px-3 py-1.5 text-xs text-muted-foreground">{name}</p>
      <pre className="max-h-56 overflow-auto px-3 py-2 text-xs" dir="ltr">
        {code}
      </pre>
    </div>
  );
}

export function ImportCustomizationsDialog({
  onImport,
  onClose,
}: {
  /** False when they could not be added; the dialog then stays open. */
  onImport: (
    contents: ReadonlyArray<CustomizationContent>,
    options: { readonly turnOn: boolean },
  ) => Promise<boolean>;
  onClose: () => void;
}) {
  const gt = useGT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [found, setFound] = useState<ReadonlyArray<CustomizationContent> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const read = (contents: string) => {
    const customizations = readShare(contents);
    setFound(customizations);
    setError(customizations === null ? gt`This is not a Depesche customization.` : null);
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_SHARE_BYTES) setError(gt`This file is too large.`);
    else read(await file.text());
  };
  const add = async (turnOn: boolean) => {
    if (found === null) return;
    setBusy(true);
    const added = await onImport(found, { turnOn });
    setBusy(false);
    if (added) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void readFile(event.dataTransfer.files[0]);
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {found === null ? <T>Add from a friend</T> : <T>Add to your Depesche?</T>}
          </DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col items-start gap-4 *:w-full">
            {found === null ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  accept={`${SHARE_FILE_SUFFIX},.json`}
                  onChange={(event) => {
                    void readFile(event.currentTarget.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
                <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                  <UploadIcon />
                  <T>Choose file</T>
                </Button>
                <Textarea
                  aria-label={gt`Shared text`}
                  placeholder={gt`Or paste the text you got`}
                  value={text}
                  rows={5}
                  onChange={(event) => setText(event.target.value)}
                />
                {error ? <Alert variant="error">{error}</Alert> : null}
              </>
            ) : (
              <>
                {found.some(runsCode) ? (
                  <Alert variant="warning">
                    <TriangleAlertIcon />
                    <AlertTitle>
                      <T>Only add code from people you trust</T>
                    </AlertTitle>
                    <AlertDescription>
                      <T>
                        Its code can do everything that Depesche can. That includes reading your
                        chats and sending messages to your agents.
                      </T>
                    </AlertDescription>
                  </Alert>
                ) : null}
                <ul className="flex flex-col gap-3">
                  {found.map((customization) => (
                    <li key={customization.id}>
                      <div className="flex items-center gap-3">
                        <CustomizationIcon icon={customization.icon} />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 text-sm font-medium">
                            <span className="truncate" dir="auto">
                              {customization.name}
                            </span>
                            <Badge
                              size="sm"
                              variant={runsCode(customization) ? "warning" : "secondary"}
                            >
                              {runsCode(customization) ? <T>With code</T> : <T>Only design</T>}
                            </Badge>
                          </p>
                          {customization.description ? (
                            <p className="text-xs text-muted-foreground" dir="auto">
                              {customization.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <details className="mt-1 ps-12 text-xs text-muted-foreground">
                        <summary className="cursor-pointer">
                          <T>Show content</T>
                        </summary>
                        {customization.script === undefined ? null : (
                          <CodeBlock name="script.js" code={customization.script} />
                        )}
                        {customization.css === undefined ? null : (
                          <CodeBlock name="style.css" code={customization.css} />
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </DialogPanel>
        <DialogFooter>
          {found === null ? (
            <Button disabled={text.trim() === ""} onClick={() => read(text)}>
              <T>Continue</T>
            </Button>
          ) : (
            <>
              <Button variant="outline" disabled={busy} onClick={() => void add(false)}>
                <T>Add, but leave off</T>
              </Button>
              <Button disabled={busy} onClick={() => void add(true)}>
                <T>
                  Add and turn on <Var>{found.length > 1 ? `(${found.length})` : ""}</Var>
                </T>
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
