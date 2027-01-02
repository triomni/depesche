import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { WebsplainerProduct } from "@t3tools/contracts/websplainer";
import { resolveWebsplainerModelSelection } from "@t3tools/shared/serverSettings";
import { Link } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

import "./websplainer.css";
import { useWebsplainerFailure } from "./useOpenWebsplainer";

/** The outline of a page. It draws itself once and then waits. */
const OUTLINE = [
  "M12 1H388a11 11 0 0 1 11 11V238a11 11 0 0 1-11 11H12A11 11 0 0 1 1 238V12A11 11 0 0 1 12 1Z",
  "M1 26H399",
  "M30 74H168M30 92H140",
  "M30 122H176M30 134H170M30 146H128",
  "M36 170H88a6 6 0 0 1 6 6V186a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6V176a6 6 0 0 1 6-6Z",
  "M222 64L372 52V206L222 190Z",
  "M238 166L268 130L292 148L324 100L356 122",
  "M30 222H120M150 222H240M270 222H360",
];

/** What is shown until the first page of a product exists. */
export function DesigningPage({
  environmentId,
  product,
}: {
  readonly environmentId: EnvironmentId;
  readonly product: WebsplainerProduct;
}) {
  const gt = useGT();
  const settings = useEnvironmentSettings(environmentId);
  const redesign = useAtomCommand(serverEnvironment.websplainerRedesign, { reportFailure: false });
  const succeeded = useWebsplainerFailure();
  const [retrying, setRetrying] = useState(false);
  const { design } = product;
  const failed = design.status === "failed";
  const model = resolveWebsplainerModelSelection(settings).model;
  const retry = async () => {
    setRetrying(true);
    succeeded(
      await redesign({ environmentId, input: { id: product.id } }),
      gt`Could not design the page`,
    );
    setRetrying(false);
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both">
      <div className="mx-auto grid min-h-full w-full max-w-5xl content-center gap-10 px-6 py-12 lg:grid-cols-2 lg:items-center">
        <div className="grid justify-items-start gap-5">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-balance">
            {failed ? (
              <T>The page could not be designed</T>
            ) : (
              <T>Your product page is being designed</T>
            )}
          </h1>
          <blockquote
            dir="auto"
            className="line-clamp-6 border-s-2 border-primary ps-4 text-base whitespace-pre-wrap text-muted-foreground"
          >
            {product.idea}
          </blockquote>
          {failed ? (
            <>
              <p role="alert" className="text-sm text-destructive wrap-anywhere">
                {design.message}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void retry()} disabled={retrying} aria-busy={retrying}>
                  {retrying ? <Spinner /> : null}
                  <T>Try again</T>
                </Button>
                <Button
                  variant="outline"
                  render={<Link to="/settings/threads" hash="websplainer-model" />}
                >
                  <T>Change model</T>
                </Button>
                <Button
                  variant="ghost"
                  render={<Link to="/websplainer" search={{ idea: product.idea }} />}
                >
                  <T>Edit idea</T>
                </Button>
              </div>
            </>
          ) : (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner size="sm" />
              <T>
                <Var>{model}</Var> is working on it. You can leave this page.
              </T>
            </p>
          )}
        </div>
        <svg
          viewBox="0 0 400 250"
          aria-hidden
          data-ws="outline"
          fill="none"
          className="w-full stroke-current text-muted-foreground/60"
        >
          {OUTLINE.map((d, index) => (
            <path key={d} d={d} pathLength={1} style={{ "--i": index } as React.CSSProperties} />
          ))}
        </svg>
      </div>
    </div>
  );
}
