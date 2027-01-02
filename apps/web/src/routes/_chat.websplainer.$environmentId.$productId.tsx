import { createFileRoute } from "@tanstack/react-router";

import { WebsplainerProductPage } from "../depesche/websplainer/WebsplainerProductPage";

export const Route = createFileRoute("/_chat/websplainer/$environmentId/$productId")({
  validateSearch: (raw: Record<string, unknown>): { readonly configure?: true } =>
    raw.configure === true ? { configure: true } : {},
  component: WebsplainerProductPage,
});
