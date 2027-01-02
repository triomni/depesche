import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  WEBSPLAINER_IDEA_MAX_LENGTH,
  type WebsplainerProductSummary,
} from "@t3tools/contracts/websplainer";
import { readableOn } from "@t3tools/shared/storefrontColor";
import { resolveWebsplainerModelSelection } from "@t3tools/shared/serverSettings";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { Link, useSearch } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import { Trash2Icon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { ensureLocalApi } from "~/localApi";
import { SidebarInset } from "~/components/ui/sidebar";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbText,
} from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { useActiveProjectTarget } from "~/hooks/useActiveProjectTarget";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { useScratchProject } from "~/hooks/useScratchProject";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useProjects } from "~/state/entities";
import { useConnectedEnvironmentIds, usePrimaryEnvironmentId } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

import { Emblem } from "./Emblem";
import { useOpenWebsplainer, useWebsplainerFailure, WEBSPLAINER } from "./useOpenWebsplainer";

const NO_PROJECT = "none";

function ProductTile({
  environmentId,
  product,
}: {
  readonly environmentId: EnvironmentId;
  readonly product: WebsplainerProductSummary;
}) {
  const gt = useGT();
  const remove = useAtomCommand(serverEnvironment.websplainerDelete, { reportFailure: false });
  const succeeded = useWebsplainerFailure();
  const { direction, design } = product;
  const name = product.name ?? product.idea;
  const status =
    product.threadId !== null ? (
      <T>Ordered</T>
    ) : design.status === "designing" ? (
      <T>Page is being designed</T>
    ) : design.status === "failed" ? (
      <T>Page could not be designed</T>
    ) : (
      <T>Ready to configure</T>
    );
  const confirmRemoval = async () => {
    const question = product.threadId
      ? gt`Remove ${{ name }}? Its page and order go away. The chat and the files stay.`
      : gt`Remove ${{ name }}? Its page and your choices go away.`;
    const confirmed = await settlePromise(() => ensureLocalApi().dialogs.confirm(question));
    if (confirmed._tag === "Failure" || !confirmed.value) return;
    succeeded(
      await remove({ environmentId, input: { id: product.id } }),
      gt`Could not remove the product`,
    );
  };
  return (
    <li className="group relative">
      <Link
        to="/websplainer/$environmentId/$productId"
        params={{ environmentId, productId: product.id }}
        className="flex h-full min-h-44 flex-col justify-between gap-6 overflow-hidden rounded-2xl bg-muted p-5 outline-none ring-ring transition-transform duration-300 ease-out hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-inset motion-reduce:transition-none"
        style={
          direction
            ? { background: direction.paper, color: readableOn(direction.ink, direction.paper, 7) }
            : undefined
        }
      >
        {direction ? (
          <Emblem shapes={product.emblem} direction={direction} className="size-14" />
        ) : design.status === "designing" ? (
          <Spinner size="lg" tone="muted" />
        ) : (
          <span />
        )}
        <span className="grid gap-1">
          <span dir="auto" className="line-clamp-2 text-lg font-semibold leading-tight">
            {name}
          </span>
          {product.tagline ? (
            <span dir="auto" className="line-clamp-2 text-sm opacity-75">
              {product.tagline}
            </span>
          ) : null}
          <span className="mt-1 text-sm font-medium">{status}</span>
        </span>
      </Link>
      <span className="absolute end-3 top-3 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
        <Button
          variant="overlay"
          size="icon-sm"
          aria-label={gt`Remove ${{ name }}`}
          onClick={() => void confirmRemoval()}
        >
          <Trash2Icon />
        </Button>
      </span>
    </li>
  );
}

function Products({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const list = useEnvironmentQuery(
    serverEnvironment.websplainerListLive({ environmentId, input: {} }),
  );
  return (list.data?.products ?? []).map((product) => (
    <ProductTile key={product.id} environmentId={environmentId} product={product} />
  ));
}

function PageModel({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const settings = useEnvironmentSettings(environmentId);
  return (
    <p className="text-sm text-muted-foreground">
      <T>
        <Var>{resolveWebsplainerModelSelection(settings).model}</Var> designs the page. Nothing is
        built until you order.
      </T>{" "}
      <Link
        to="/settings/threads"
        hash="websplainer-model"
        className="underline underline-offset-4 hover:text-foreground"
      >
        <T>Change model</T>
      </Link>
    </p>
  );
}

export function WebsplainerShop() {
  const gt = useGT();
  const search = useSearch({ from: "/_chat/websplainer/" });
  const projects = useProjects().filter((project) => project.archivedAt == null);
  const connected = useConnectedEnvironmentIds();
  const primary = usePrimaryEnvironmentId();
  const active = useActiveProjectTarget();
  const scratch = useScratchProject();
  const open = useOpenWebsplainer();
  const [idea, setIdea] = useState(search.idea ?? "");
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const keyOf = (project: (typeof projects)[number]) => `${project.environmentId} ${project.id}`;
  const project =
    pickedKey === NO_PROJECT
      ? null
      : (projects.find((candidate) => keyOf(candidate) === pickedKey) ??
        projects.find(
          (candidate) =>
            candidate.environmentId === active?.environmentId &&
            candidate.title === active.projectName,
        ) ??
        projects[0] ??
        null);
  const scratchEnvironmentId = scratch.scratchEnvironmentId(primary);
  const environmentId = project?.environmentId ?? scratchEnvironmentId;
  const canStart = idea.trim() !== "" && environmentId !== null && !pending;
  const labels = {
    ...(scratchEnvironmentId === null ? {} : { [NO_PROJECT]: gt`Without a project` }),
    ...Object.fromEntries(projects.map((candidate) => [keyOf(candidate), candidate.title])),
  };
  const start = async () => {
    if (!canStart) return;
    setPending(true);
    const target =
      project ??
      (scratchEnvironmentId === null
        ? null
        : await scratch.openScratchProject(scratchEnvironmentId));
    if (target) {
      await open(idea.trim(), { environmentId: target.environmentId, projectId: target.id });
    }
    setPending(false);
  };
  return (
    <SidebarInset
      {...workspaceAreaProps("websplainer", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron}>
          <WorkspaceBreadcrumb ariaLabel={gt`Websplainer breadcrumb`} className="flex-1">
            <WorkspaceBreadcrumbItem current>
              <WorkspaceBreadcrumbText>{WEBSPLAINER}</WorkspaceBreadcrumbText>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both">
          <div className="mx-auto grid w-full max-w-5xl gap-12 px-6 pt-16 pb-16">
            <form
              className="grid max-w-3xl gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                void start();
              }}
            >
              <h1 className="text-4xl font-semibold leading-none tracking-tight text-balance sm:text-5xl">
                <T>See it before it is built.</T>
              </h1>
              <p className="max-w-xl text-base text-muted-foreground">
                <T>
                  Describe what you want. You get a product page to try and configure. When you
                  order, your coding agent builds it.
                </T>
              </p>
              <Textarea
                size="lg"
                rows={4}
                autoFocus
                aria-label={gt`Your idea`}
                placeholder={gt`An app that reminds me to water each plant on its own schedule`}
                maxLength={WEBSPLAINER_IDEA_MAX_LENGTH}
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void start();
                }}
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" size="lg" disabled={!canStart} aria-busy={pending}>
                  {pending ? <Spinner /> : null}
                  <T>Design page</T>
                </Button>
                {environmentId === null ? null : (
                  <Select
                    items={labels}
                    value={project ? keyOf(project) : NO_PROJECT}
                    onValueChange={(value) => setPickedKey(value)}
                  >
                    <SelectTrigger size="lg" className="w-auto max-w-72" aria-label={gt`Project`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectPopup>
                      {Object.entries(labels).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>
                )}
              </div>
              {environmentId === null ? null : <PageModel environmentId={environmentId} />}
            </form>
            <ul
              aria-label={gt`Your products`}
              className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-4"
            >
              {connected.map((id) => (
                <Products key={id} environmentId={id} />
              ))}
            </ul>
          </div>
        </div>
      </div>
    </SidebarInset>
  );
}
