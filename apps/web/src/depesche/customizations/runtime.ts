import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type {
  Customization,
  CustomizationId,
  CustomizationList,
} from "@t3tools/contracts/customization";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { getMessages, msg } from "gt-react";

import { whenLocaleReady } from "~/i18n/runtime";
import { toastManager } from "~/components/ui/toast";
import type { AppRouter } from "~/router";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { primaryEnvironmentIdAtom } from "~/state/primaryEnvironment";
import { serverEnvironment } from "~/state/server";
import { addCssLayer } from "~/themeCss";
import { createCustomizationApi, customizationHost, type CustomizationApi } from "./api";
import { useCustomizationUi } from "./store";

/** Set while scripts start and removed once the app has survived them. */
const STARTING_KEY = "depesche:customizations:starting";
const PAUSED_KEY = "depesche:customizations:paused";
/** For the agent, so it is not translated. */
const PAUSED_REPORT =
  "The person paused all changes. They can continue them in Settings > Customizations.";
const SURVIVED_AFTER_MS = 5_000;
const REPORT_AFTER_MS = 400;

/** Only this computer's own server may change the app, never another connected one. */
export const customizationListAtom = Atom.make((get): CustomizationList | null => {
  const environmentId = get(primaryEnvironmentIdAtom);
  if (environmentId === null) return null;
  const result = get(serverEnvironment.customizationsLive({ environmentId, input: {} }));
  return AsyncResult.isSuccess(result) ? result.value : null;
});

interface Running {
  readonly source: string;
  readonly stop: () => void;
}
const running = new Map<CustomizationId, Running>();
let survivedTimer: ReturnType<typeof setTimeout> | null = null;
let reportTimer: ReturnType<typeof setTimeout> | null = null;

const scriptUrl = (id: string) => `depesche-customization/${id}/script.js`;

const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) return String(error);
  const line = /script\.js:(\d+)/.exec(error.stack ?? "")?.[1];
  return `${error.name}: ${error.message}${line ? ` (script.js, line ${line})` : ""}`;
};

function setError(id: CustomizationId, message: string | null) {
  const { errors } = useCustomizationUi.getState();
  if ((errors.get(id) ?? null) === message) return;
  const next = new Map(errors);
  if (message === null) next.delete(id);
  else next.set(id, message);
  useCustomizationUi.setState({ errors: next });
  scheduleReport();
}

function scheduleReport() {
  if (reportTimer !== null) clearTimeout(reportTimer);
  reportTimer = setTimeout(() => {
    reportTimer = null;
    const environmentId = appAtomRegistry.get(primaryEnvironmentIdAtom);
    const list = appAtomRegistry.get(customizationListAtom);
    if (environmentId === null || list === null) return;
    const { errors, paused } = useCustomizationUi.getState();
    const command = serverEnvironment.reportCustomizations;
    void runAtomCommand(
      appAtomRegistry,
      command,
      {
        environmentId,
        input: {
          results: list.customizations
            .filter(({ enabled }) => enabled)
            .map(({ id }) => ({
              id,
              error: paused ? PAUSED_REPORT : (errors.get(id)?.slice(0, 4_000) ?? null),
            })),
        },
      },
      { label: command.label, reportFailure: false, reportDefect: true },
    );
  }, REPORT_AFTER_MS);
}

function survive() {
  if (survivedTimer !== null) clearTimeout(survivedTimer);
  survivedTimer = null;
  localStorage.removeItem(STARTING_KEY);
}

/**
 * Runs the script as an inline element: the desktop app's content policy allows no eval. A syntax
 * error does not throw there, it reaches `window` while the element is added.
 */
function runScript(id: CustomizationId, script: string, api: CustomizationApi) {
  localStorage.setItem(STARTING_KEY, id);
  if (survivedTimer !== null) clearTimeout(survivedTimer);
  survivedTimer = setTimeout(survive, SURVIVED_AFTER_MS);

  const entry = `__depesche_${id.replaceAll("-", "_")}`;
  const scope = globalThis as unknown as Record<string, unknown>;
  scope[entry] = (body: (depesche: CustomizationApi) => Promise<unknown>) => {
    body(api).catch((error: unknown) => {
      if (!api.signal.aborted) setError(id, describeError(error));
    });
  };
  const element = document.createElement("script");
  // One line before the code would shift the line numbers in errors.
  element.textContent = `${entry}(async (depesche) => {${script}\n});\n//# sourceURL=${scriptUrl(id)}`;
  document.head.append(element);
  element.remove();
  delete scope[entry];
}

function start({ id, css, script }: Customization): () => void {
  const controller = new AbortController();
  // The style stays below what the script adds.
  let removeCss: (() => void) | null = null;
  try {
    if (css !== undefined) removeCss = addCssLayer(css);
  } catch (error) {
    setError(id, `style.css: ${describeError(error)}`);
  }
  if (script !== undefined) {
    const api = createCustomizationApi(id, controller.signal, (error) =>
      setError(id, describeError(error)),
    );
    runScript(id, script, api);
  }
  return () => {
    controller.abort();
    removeCss?.();
  };
}

function apply(list: CustomizationList) {
  const { paused } = useCustomizationUi.getState();
  const wanted = new Map(
    list.customizations
      .filter(({ enabled }) => enabled && !paused)
      .map((customization) => [customization.id, customization]),
  );
  for (const [id, { source, stop }] of running) {
    const next = wanted.get(id);
    if (next !== undefined && source === sourceOf(next)) continue;
    running.delete(id);
    stop();
    setError(id, null);
  }
  for (const customization of wanted.values()) {
    if (running.has(customization.id)) continue;
    const source = sourceOf(customization);
    // Listed before it starts, so that an error during the start finds its change.
    running.set(customization.id, { source, stop: () => undefined });
    running.set(customization.id, { source, stop: start(customization) });
  }
  scheduleReport();
}

export const areCustomizationsRunning = () => running.size > 0;

const sourceOf = ({ css, script }: Customization) => JSON.stringify([css, script]);

export function setCustomizationsPaused(paused: boolean) {
  closePausedToast();
  if (paused) localStorage.setItem(PAUSED_KEY, "1");
  else localStorage.removeItem(PAUSED_KEY);
  useCustomizationUi.setState({ paused });
  const list = appAtomRegistry.get(customizationListAtom);
  if (list !== null) apply(list);
}

let pausedToast: string | null = null;

function closePausedToast() {
  if (pausedToast !== null) toastManager.close(pausedToast);
  pausedToast = null;
}

async function showPausedToast(router: AppRouter) {
  await whenLocaleReady();
  const m = await getMessages();
  if (!useCustomizationUi.getState().paused) return;
  if (window.location.pathname === "/settings/customizations") return;
  pausedToast = toastManager.add({
    type: "warning",
    title: m(msg("Your customizations are paused")),
    description: m(msg("Depesche started without them.")),
    timeout: 0,
    actionProps: {
      children: m(msg("Show")),
      onClick: () => {
        closePausedToast();
        void router.navigate({ to: "/settings/customizations" });
      },
    },
  });
}

export function startCustomizations(router: AppRouter): void {
  // A window that never finished starting its scripts opens without them, so that a change can
  // never lock the person out. The menu asks for the same.
  if (
    localStorage.getItem(STARTING_KEY) !== null ||
    window.desktopBridge?.takeCustomizationPauseRequest?.() === true
  ) {
    localStorage.setItem(PAUSED_KEY, "1");
    localStorage.removeItem(STARTING_KEY);
    void showPausedToast(router);
  }
  useCustomizationUi.setState({ paused: localStorage.getItem(PAUSED_KEY) !== null });
  window.addEventListener("pagehide", survive);

  customizationHost.navigate = (path) => router.history.push(path);

  const attribute = (source: string, error: unknown, fallback: string) => {
    for (const id of running.keys()) {
      if (source.includes(scriptUrl(id))) return setError(id, describeError(error ?? fallback));
    }
  };
  window.addEventListener("error", ({ error, filename, lineno, message }) =>
    attribute(
      `${filename} ${error instanceof Error ? error.stack : ""}`,
      // A syntax error has no useful stack.
      error instanceof SyntaxError ? `${message} (script.js, line ${lineno})` : error,
      message,
    ),
  );
  window.addEventListener("unhandledrejection", ({ reason }) =>
    attribute(reason instanceof Error ? (reason.stack ?? "") : "", reason, ""),
  );

  appAtomRegistry.subscribe(
    customizationListAtom,
    // Null while the connection is lost. What runs keeps running.
    (list) => {
      if (list !== null) apply(list);
    },
    { immediate: true },
  );
}
