import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  WebsplainerArtifact,
  WebsplainerOrder,
  WebsplainerProduct,
  WebsplainerTracking,
} from "@t3tools/contracts/websplainer";
import { readableOn } from "@t3tools/shared/storefrontColor";
import { msg, T, useGT, Var } from "gt-react";
import { CheckIcon, CopyIcon, FileIcon, FolderIcon } from "lucide-react";

import { useOpenAssetUrlState } from "~/assets/openAssetUrl";
import { BrowserDocumentFrame } from "~/components/files/BrowserDocumentFrame";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { useFileContextMenu } from "~/fileContextMenu";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { formatBytes } from "~/lib/formatBytes";
import { useProject } from "~/state/entities";

import { Emblem } from "./Emblem";
import { ChatLink, Checks } from "./OrderTracking";

function StartCommand({ command }: { readonly command: string }) {
  const gt = useGT();
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    target: {
      target: "start command",
      unavailableMessage: msg("Clipboard API is unavailable while copying the start command."),
      failureMessage: msg("Failed to copy the start command to the clipboard."),
    },
  });
  return (
    <div className="flex items-center gap-2 rounded-lg bg-muted py-1.5 ps-3 pe-1.5">
      <code dir="ltr" className="min-w-0 flex-1 truncate text-sm">
        {command}
      </code>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={isCopied ? gt`Copied` : gt`Copy start command`}
        onClick={() => copyToClipboard(command, undefined)}
      >
        {isCopied ? <CheckIcon /> : <CopyIcon />}
      </Button>
    </div>
  );
}

/** The finished product itself, running in a frame without access to the app. */
function ProductFrame({
  environmentId,
  order,
  page,
  revision,
}: {
  readonly environmentId: EnvironmentId;
  readonly order: WebsplainerOrder;
  readonly page: string;
  readonly revision: string | null;
}) {
  const { assetUrl, reconnects } = useOpenAssetUrlState(
    environmentId,
    { _tag: "workspace-file", threadId: order.threadId, path: page },
    revision,
  );
  return (
    <div
      data-ws="unwrap"
      className="relative flex h-[min(70vh,44rem)] overflow-hidden rounded-2xl border bg-white"
    >
      {assetUrl._tag === "Success" ? (
        <BrowserDocumentFrame
          src={assetUrl.url}
          title={order.specification.name}
          pdf={false}
          documentKey={`${page}:${revision}`}
          reconnects={reconnects}
        />
      ) : assetUrl._tag === "Failure" ? (
        <p className="m-auto p-6 text-sm text-black/60">
          <T>The product could not be shown here. Open it from the list of files.</T>
        </p>
      ) : (
        <Spinner size="lg" tone="muted" className="m-auto" />
      )}
    </div>
  );
}

export function Delivery({
  environmentId,
  product,
  order,
  tracking,
}: {
  readonly environmentId: EnvironmentId;
  readonly product: WebsplainerProduct;
  readonly order: WebsplainerOrder;
  readonly tracking: WebsplainerTracking;
}) {
  const gt = useGT();
  const project = useProject({ environmentId, projectId: product.projectId });
  const files = useFileContextMenu(environmentId);
  const { design, name } = order.specification;
  const { delivery } = tracking;
  const target = (path: string, isDirectory = false) => ({
    environmentId,
    filePath: path,
    workspaceRoot: project?.workspaceRoot,
    isDirectory,
  });
  const page = delivery?.page ?? null;
  const artifactActions = (artifact: WebsplainerArtifact) => (
    <>
      {files.capabilities.canOpenDefault ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void files.activate("open", target(artifact.path, artifact.directory))}
        >
          <T context="verb, opens a file">Open</T>
        </Button>
      ) : null}
      {files.capabilities.revealLabel === undefined ? null : (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            void files.activate("reveal-in-folder", target(artifact.path, artifact.directory))
          }
        >
          {files.capabilities.revealLabel}
        </Button>
      )}
    </>
  );
  return (
    <section aria-label={gt`Delivery`} className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid max-w-2xl gap-2">
          <h2 dir="auto" className="text-3xl font-semibold tracking-tight text-balance">
            <T>
              <Var>{name}</Var> has arrived.
            </T>
          </h2>
          <p dir="auto" className="text-base text-muted-foreground">
            {delivery?.summary ? (
              delivery.summary
            ) : (
              <T>The agent finished without a delivery note. The chat says what was built.</T>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ChatLink environmentId={environmentId} order={order} prominent={false} />
          {page !== null && files.capabilities.canOpenDefault ? (
            <Button onClick={() => void files.activate("open", target(page))}>
              <T>Open product</T>
            </Button>
          ) : null}
        </div>
      </div>
      {page === null ? (
        <div
          data-ws="unwrap"
          className="grid min-h-64 place-items-center rounded-2xl p-10"
          style={{ background: design.accent, color: readableOn(design.ink, design.accent) }}
        >
          <div className="grid justify-items-center gap-5">
            <span className="rounded-2xl p-6" style={{ background: design.paper }}>
              <Emblem
                shapes={product.storefront?.emblem ?? []}
                direction={design}
                className="size-24"
              />
            </span>
            <p className="text-lg font-semibold">
              {delivery?.start ? (
                <T>Start it with the command below.</T>
              ) : (
                <T>The files are in your project.</T>
              )}
            </p>
          </div>
        </div>
      ) : (
        <ProductFrame
          environmentId={environmentId}
          order={order}
          page={page}
          revision={tracking.finishedAt}
        />
      )}
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="grid content-start gap-6">
          {delivery?.start ? (
            <div className="grid gap-2">
              <h3 className="text-lg font-semibold">
                <T>Start command</T>
              </h3>
              <StartCommand command={delivery.start} />
            </div>
          ) : null}
          {delivery && delivery.artifacts.length > 0 ? (
            <div className="grid gap-1">
              <h3 className="text-lg font-semibold">
                <T>Files for you</T>
              </h3>
              <ul className="grid divide-y">
                {delivery.artifacts.map((artifact) => (
                  <li key={artifact.path} className="flex items-center gap-3 py-2">
                    {artifact.directory ? (
                      <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="grid min-w-0 flex-1">
                      <span dir="auto" className="truncate text-sm font-medium">
                        {artifact.label}
                      </span>
                      <span dir="ltr" className="truncate text-xs text-muted-foreground">
                        {artifact.path}
                        {artifact.bytes === null ? "" : ` (${formatBytes(artifact.bytes)})`}
                      </span>
                    </span>
                    {artifactActions(artifact)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {delivery && delivery.missing.length > 0 ? (
            <p role="status" className="text-sm text-warning-foreground">
              <T>
                Announced by the agent, but not found: <Var>{delivery.missing.join(", ")}</Var>
              </T>
            </p>
          ) : null}
        </div>
        <div className="grid content-start gap-1">
          <h3 className="text-lg font-semibold">
            <T>Checks that ran</T>
          </h3>
          {tracking.checks.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              <T>The agent ran no tests or builds.</T>
            </p>
          ) : (
            <Checks checks={tracking.checks} />
          )}
        </div>
      </div>
    </section>
  );
}
