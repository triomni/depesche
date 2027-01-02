import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { WEBSPLAINER_IDEA_MAX_LENGTH, WebsplainerProductId } from "@t3tools/contracts/websplainer";
import { useNavigate } from "@tanstack/react-router";
import { useGT, useLocale, useMessages } from "gt-react";

import { stackedThreadToast, toastManager } from "~/components/ui/toast";
import { randomUUID } from "~/lib/utils";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

/** The name of the feature, the same in every language. */
export const WEBSPLAINER = "Websplainer";

/** Shows why a Websplainer request failed. True when it did not fail. */
export function useWebsplainerFailure() {
  const m = useMessages();
  return (result: Parameters<typeof isAtomCommandInterrupted>[0], title: string): boolean => {
    if (result._tag === "Success") return true;
    if (!isAtomCommandInterrupted(result)) {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title,
          description: thrownErrorMessage(squashAtomCommandFailure(result), m),
        }),
      );
    }
    return false;
  };
}

/** Designs a page for the idea and opens it. Without an idea or a project it opens the shop. */
export function useOpenWebsplainer() {
  const gt = useGT();
  const locale = useLocale();
  const navigate = useNavigate();
  const create = useAtomCommand(serverEnvironment.websplainerCreate, { reportFailure: false });
  const succeeded = useWebsplainerFailure();
  return async (
    idea: string,
    target: { readonly environmentId: EnvironmentId; readonly projectId: ProjectId } | null,
  ): Promise<boolean> => {
    if (idea === "" || target === null) {
      await navigate({ to: "/websplainer", search: idea === "" ? {} : { idea } });
      return true;
    }
    if (idea.length > WEBSPLAINER_IDEA_MAX_LENGTH) {
      toastManager.add({
        type: "error",
        title: gt`The idea is too long`,
        description: gt`Use at most ${{ count: WEBSPLAINER_IDEA_MAX_LENGTH }} characters.`,
      });
      return false;
    }
    const id = WebsplainerProductId.make(randomUUID());
    const result = await create({
      environmentId: target.environmentId,
      input: { id, projectId: target.projectId, idea, locale },
    });
    if (!succeeded(result, gt`Could not design the page`)) return false;
    await navigate({
      to: "/websplainer/$environmentId/$productId",
      params: { environmentId: target.environmentId, productId: id },
    });
    return true;
  };
}
