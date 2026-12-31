import { createFileRoute } from "@tanstack/react-router";
import { CustomizationsSettingsPanel } from "../depesche/customizations/CustomizationsSettingsPanel";

export const Route = createFileRoute("/_chat/settings/customizations")({
  component: CustomizationsSettingsPanel,
});
