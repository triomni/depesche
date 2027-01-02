import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  WEBSPLAINER_IDEA_MAX_LENGTH,
  WEBSPLAINER_WISHES_MAX_LENGTH,
  type Storefront,
  type WebsplainerProduct,
  WebsplainerProductId,
  type WebsplainerSelections,
} from "@t3tools/contracts/websplainer";
import {
  deriveLook,
  resolveSelections,
  storefrontSeed,
  toggleChoice,
} from "@t3tools/shared/websplainer";
import { createModelSelection } from "@t3tools/shared/model";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import { Volume2Icon, VolumeXIcon } from "lucide-react";
import { type MouseEvent, useEffect, useEffectEvent, useRef, useState } from "react";

import { ProviderModelPicker } from "~/components/chat/ProviderModelPicker";
import { TraitsPicker } from "~/components/chat/TraitsPicker";
import { SETTINGS_PICKER_TRIGGER_CLASSNAME } from "~/components/settings/settingsLayout";
import { Button } from "~/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { SidebarInset } from "~/components/ui/sidebar";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
  WorkspaceBreadcrumbText,
} from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { useProject } from "~/state/entities";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

import { ConfiguratorOptions, OrderSummary } from "./Configurator";
import { DesigningPage } from "./DesigningPage";
import { OrderAnimation, type RunningOrder } from "./order/OrderAnimation";
import { createOrderSound, readOrderSound, writeOrderSound } from "./order/orderSound";
import { OrderTracking } from "./OrderTracking";
import { ProductPageFrame } from "./ProductPageFrame";
import { useCodingModel } from "./useCodingModel";
import { useWebsplainerFailure, WEBSPLAINER } from "./useOpenWebsplainer";

const SAVE_DELAY = 500;

/** Keeps the configuration on the server, a moment after the last change and when leaving. */
function useConfiguration(
  environmentId: EnvironmentId,
  product: WebsplainerProduct,
  storefront: Storefront,
) {
  const gt = useGT();
  const configure = useAtomCommand(serverEnvironment.websplainerConfigure, {
    reportFailure: false,
  });
  const succeeded = useWebsplainerFailure();
  const [draft, setDraft] = useState(() => ({
    selections: resolveSelections(storefront, product.selections),
    wishes: product.wishes,
  }));
  const unsaved = useRef<typeof draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useEffectEvent(() => {
    clearTimeout(timer.current);
    const next = unsaved.current;
    unsaved.current = null;
    if (next === null) return;
    void configure({ environmentId, input: { id: product.id, ...next } }).then((result) =>
      succeeded(result, gt`Could not save the configuration`),
    );
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- sends the last unsaved change to the server on unmount
  useEffect(() => () => save(), []);
  const change = (next: typeof draft) => {
    setDraft(next);
    unsaved.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(), SAVE_DELAY);
  };
  return {
    ...draft,
    setSelections: (selections: WebsplainerSelections) => change({ ...draft, selections }),
    setWishes: (wishes: string) => change({ ...draft, wishes }),
    /** The order carries the configuration itself. */
    forget: () => {
      clearTimeout(timer.current);
      unsaved.current = null;
    },
  };
}

function Store({
  environmentId,
  product,
  storefront,
  reordering,
  onOrder,
}: {
  readonly environmentId: EnvironmentId;
  readonly product: WebsplainerProduct;
  readonly storefront: Storefront;
  /** The chat of the last order is gone, so the product can be ordered again. */
  readonly reordering: boolean;
  readonly onOrder: (order: RunningOrder) => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const { configure: configuring = false } = useSearch({
    from: "/_chat/websplainer/$environmentId/$productId",
  });
  const project = useProject({ environmentId, projectId: product.projectId });
  const configuration = useConfiguration(environmentId, product, storefront);
  const { selections, wishes } = configuration;
  const coding = useCodingModel(environmentId, project);
  const [screen, setScreen] = useState<string | null>(null);
  const [sound, setSound] = useState(readOrderSound);
  const [ordering, setOrdering] = useState(false);
  const order = useAtomCommand(serverEnvironment.websplainerOrder, { reportFailure: false });
  const succeeded = useWebsplainerFailure();
  const look = deriveLook(storefront, selections);
  const openConfigurator = () =>
    void navigate({
      to: "/websplainer/$environmentId/$productId",
      params: { environmentId, productId: product.id },
      search: { configure: true },
    });
  const { selection } = coding;
  const buy = (event: MouseEvent<HTMLButtonElement>) => {
    if (selection === null || ordering) return;
    setOrdering(true);
    configuration.forget();
    const button = event.currentTarget.getBoundingClientRect();
    const area = event.currentTarget.closest("[data-websplainer-area]");
    const box = area?.getBoundingClientRect();
    const placed = order({
      environmentId,
      input: {
        id: product.id,
        selections,
        wishes,
        modelSelection: selection,
        runtimeMode: coding.runtimeMode,
      },
    }).then((result) => {
      setOrdering(false);
      succeeded(result, gt`Could not place the order`);
      return result._tag === "Success" ? result.value.number : null;
    });
    onOrder({
      storefront,
      look,
      placed,
      origin: {
        x: button.left + button.width / 2 - (box?.left ?? 0),
        y: button.top + button.height / 2 - (box?.top ?? 0),
      },
      sound: createOrderSound(sound),
    });
  };
  return (
    <div className="flex min-h-0 flex-1 max-lg:flex-col">
      <div className="relative min-h-0 min-w-0 flex-1">
        <ProductPageFrame
          storefront={storefront}
          look={look}
          mode={configuring ? "configure" : "story"}
          screen={screen}
          onConfigure={openConfigurator}
        />
      </div>
      {configuring ? (
        <aside
          aria-label={gt`Configurator`}
          className="flex min-h-0 flex-col border-s bg-background max-lg:h-3/5 max-lg:border-s-0 max-lg:border-t lg:w-[25rem]"
        >
          <ScrollArea className="min-h-0 flex-1">
            <div className="grid gap-8 p-6">
              <div className="grid gap-1.5">
                <h2 dir="auto" className="text-2xl font-semibold leading-tight tracking-tight">
                  {storefront.name}
                </h2>
                <p dir="auto" className="text-sm text-muted-foreground">
                  {storefront.brief.summary}
                </p>
              </div>
              {reordering ? (
                <p role="status" className="text-sm text-warning-foreground">
                  <T>The chat of the last order was deleted. You can order again.</T>
                </p>
              ) : null}
              <ConfiguratorOptions
                storefront={storefront}
                selections={selections}
                look={look}
                onToggle={(option, choice) => {
                  const next = toggleChoice(option, selections[option.id] ?? [], choice.id);
                  configuration.setSelections({ ...selections, [option.id]: next });
                  setScreen(
                    choice.effect === "screen" && next.includes(choice.id) ? choice.value : null,
                  );
                }}
              />
              <label className="grid gap-2">
                <span className="text-base font-semibold">
                  <T>Anything else?</T>
                </span>
                <Textarea
                  rows={3}
                  maxLength={WEBSPLAINER_WISHES_MAX_LENGTH}
                  placeholder={gt`Wishes for your coding agent`}
                  value={wishes}
                  onChange={(event) => configuration.setWishes(event.target.value)}
                />
              </label>
              <OrderSummary storefront={storefront} selections={selections} accent={look.accent} />
            </div>
          </ScrollArea>
          <div className="grid gap-3 border-t p-6 pt-4">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="me-auto text-sm text-muted-foreground">
                <T>Built by</T>
              </span>
              {coding.entry && coding.options ? (
                <ProviderModelPicker
                  environmentId={environmentId}
                  activeInstanceId={coding.entry.instanceId}
                  model={selection?.model ?? ""}
                  lockedProvider={null}
                  instanceEntries={coding.entries}
                  modelOptionsByInstance={coding.options}
                  isComposerOwned={false}
                  triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
                  onInstanceModelChange={(instanceId, model) =>
                    coding.setSelection(createModelSelection(instanceId, model))
                  }
                />
              ) : null}
              {coding.entry && selection ? (
                <TraitsPicker
                  provider={coding.entry.driverKind}
                  models={coding.entry.models}
                  model={selection.model}
                  modelOptions={selection.options ?? []}
                  allowPromptInjectedEffort={false}
                  triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
                  onModelOptionsChange={(options) =>
                    coding.setSelection(
                      createModelSelection(selection.instanceId, selection.model, options),
                    )
                  }
                />
              ) : null}
            </div>
            <div className="flex gap-2">
              <Button
                size="xl"
                className="flex-1"
                disabled={selection === null || ordering || project === null}
                aria-busy={ordering}
                onClick={buy}
              >
                <T context="button that orders the configured product">Buy</T>
              </Button>
              <Button
                size="icon-xl"
                variant="ghost"
                aria-pressed={sound}
                aria-label={sound ? gt`Turn off the order sound` : gt`Turn on the order sound`}
                onClick={() => {
                  writeOrderSound(!sound);
                  setSound(!sound);
                }}
              >
                {sound ? <Volume2Icon /> : <VolumeXIcon />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {project === null ? (
                <T>The project of this product is gone.</T>
              ) : selection === null ? (
                <T>Set up a coding agent in Settings to order.</T>
              ) : (
                <T>
                  This costs no money. It starts the agent in the folder of{" "}
                  <Var>{project.title}</Var> and uses your plan with that agent.
                </T>
              )}
            </p>
          </div>
        </aside>
      ) : null}
    </div>
  );
}

function RedesignPopover({
  environmentId,
  product,
}: {
  readonly environmentId: EnvironmentId;
  readonly product: WebsplainerProduct;
}) {
  const gt = useGT();
  const redesign = useAtomCommand(serverEnvironment.websplainerRedesign, { reportFailure: false });
  const succeeded = useWebsplainerFailure();
  const [open, setOpen] = useState(false);
  const [change, setChange] = useState("");
  const submit = async () => {
    const wanted = change.trim();
    const result = await redesign({
      environmentId,
      input: { id: product.id, ...(wanted === "" ? {} : { change: wanted }) },
    });
    if (succeeded(result, gt`Could not design the page`)) {
      setOpen(false);
      setChange("");
    }
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="ghost" size="sm" />}>
        <T>Change page</T>
      </PopoverTrigger>
      <PopoverPopup align="end" className="w-88">
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Textarea
            rows={4}
            autoFocus
            aria-label={gt`What should be different?`}
            placeholder={gt`What should be different? Leave it empty for a new design.`}
            maxLength={WEBSPLAINER_IDEA_MAX_LENGTH}
            value={change}
            onChange={(event) => setChange(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            <T>Designing again resets your choices.</T>
          </p>
          <Button type="submit" size="sm" className="justify-self-end">
            <T>Design again</T>
          </Button>
        </form>
      </PopoverPopup>
    </Popover>
  );
}

function ProductView({
  environmentId,
  product,
}: {
  readonly environmentId: EnvironmentId;
  readonly product: WebsplainerProduct;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const { configure: configuring = false } = useSearch({
    from: "/_chat/websplainer/$environmentId/$productId",
  });
  const [running, setRunning] = useState<RunningOrder | null>(null);
  const [covered, setCovered] = useState(false);
  const tracking = useEnvironmentQuery(
    product.order === null
      ? null
      : serverEnvironment.websplainerTrackingLive({ environmentId, input: { id: product.id } }),
  );
  const { storefront, design, order } = product;
  const missing = tracking.data?.state === "missing";
  // The store stays until the order animation hides it.
  const ordered = order !== null && !missing && (running === null || covered);
  const params = { environmentId, productId: product.id };
  const inStore = storefront !== null && !ordered;
  return (
    <>
      <WorkspacePageHeader electron={isElectron} className="border-b">
        <WorkspaceBreadcrumb ariaLabel={gt`Websplainer breadcrumb`} className="flex-1">
          <WorkspaceBreadcrumbItem>
            <Link
              to="/websplainer"
              className="rounded-sm outline-none ring-ring hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset"
            >
              <WorkspaceBreadcrumbText>{WEBSPLAINER}</WorkspaceBreadcrumbText>
            </Link>
          </WorkspaceBreadcrumbItem>
          <WorkspaceBreadcrumbSeparator />
          <WorkspaceBreadcrumbItem current>
            <WorkspaceBreadcrumbText dir="auto">
              {storefront?.name ?? product.idea}
            </WorkspaceBreadcrumbText>
          </WorkspaceBreadcrumbItem>
        </WorkspaceBreadcrumb>
        {inStore && design.status === "designing" ? (
          <span role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner size="sm" />
            <T>Designing a new page</T>
          </span>
        ) : null}
        {inStore && design.status !== "designing" ? (
          <>
            {design.status === "failed" ? (
              <span role="alert" className="truncate text-sm text-destructive">
                <T>
                  The new page failed: <Var>{design.message}</Var>
                </T>
              </span>
            ) : null}
            <RedesignPopover environmentId={environmentId} product={product} />
            <Button
              size="sm"
              variant={configuring ? "outline" : "default"}
              onClick={() =>
                void navigate({
                  to: "/websplainer/$environmentId/$productId",
                  params,
                  search: configuring ? {} : { configure: true },
                })
              }
            >
              {configuring ? <T>Presentation</T> : <T>Configure</T>}
            </Button>
          </>
        ) : null}
      </WorkspacePageHeader>
      {ordered && order ? (
        <OrderTracking
          environmentId={environmentId}
          product={product}
          order={order}
          tracking={tracking.data}
          error={tracking.error}
        />
      ) : storefront ? (
        <Store
          // A new page has other options, so the choices start over with it.
          key={storefrontSeed(JSON.stringify(storefront))}
          environmentId={environmentId}
          product={product}
          storefront={storefront}
          // An order being placed has no chat yet.
          reordering={missing && running === null}
          onOrder={setRunning}
        />
      ) : (
        <DesigningPage environmentId={environmentId} product={product} />
      )}
      {running ? (
        <OrderAnimation
          order={running}
          onPlaced={() => setCovered(true)}
          onDone={() => {
            running.sound.close();
            setRunning(null);
            setCovered(false);
          }}
        />
      ) : null}
    </>
  );
}

export function WebsplainerProductPage() {
  const gt = useGT();
  const params = useParams({ from: "/_chat/websplainer/$environmentId/$productId" });
  const environmentId = params.environmentId as EnvironmentId;
  const id = WebsplainerProductId.make(params.productId);
  const product = useEnvironmentQuery(
    serverEnvironment.websplainerProductLive({ environmentId, input: { id } }),
  );
  return (
    <SidebarInset
      {...workspaceAreaProps("websplainer", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div
        data-websplainer-area
        className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-background"
      >
        {product.data ? (
          <ProductView key={id} environmentId={environmentId} product={product.data} />
        ) : (
          <>
            <WorkspacePageHeader electron={isElectron}>
              <WorkspaceBreadcrumb ariaLabel={gt`Websplainer breadcrumb`}>
                <WorkspaceBreadcrumbItem>
                  <Link to="/websplainer">{WEBSPLAINER}</Link>
                </WorkspaceBreadcrumbItem>
              </WorkspaceBreadcrumb>
            </WorkspacePageHeader>
            <div className="grid flex-1 place-items-center p-6 text-sm text-muted-foreground">
              {product.error ? <p role="alert">{product.error}</p> : <Spinner size="lg" />}
            </div>
          </>
        )}
      </div>
    </SidebarInset>
  );
}
