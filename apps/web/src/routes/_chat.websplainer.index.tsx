import { createFileRoute } from "@tanstack/react-router";

import { WebsplainerShop } from "../depesche/websplainer/WebsplainerShop";

export const Route = createFileRoute("/_chat/websplainer/")({
  validateSearch: (raw: Record<string, unknown>): { readonly idea?: string } =>
    typeof raw.idea === "string" && raw.idea.trim() ? { idea: raw.idea } : {},
  component: WebsplainerShop,
});
