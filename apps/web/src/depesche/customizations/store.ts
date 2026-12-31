import type { Customization, CustomizationId } from "@t3tools/contracts/customization";
import { create } from "zustand";

export type CustomizationSlotName = "sidebar" | "header" | "composer";

export interface CustomizationButton {
  readonly key: number;
  readonly slot: CustomizationSlotName;
  readonly label: string;
  readonly icon: string;
  readonly onClick: () => void;
}

export interface CustomizationWindow {
  readonly key: number;
  readonly title: string;
  /** Used as a ref, so it must stay the same function while the window is open. */
  readonly fill: (container: HTMLElement | null) => void;
}

interface CustomizationUiState {
  readonly paused: boolean;
  readonly buttons: ReadonlyArray<CustomizationButton>;
  readonly windows: ReadonlyArray<CustomizationWindow>;
  /** The last error of each change that is running. */
  readonly errors: ReadonlyMap<CustomizationId, string>;
}

export const useCustomizationUi = create<CustomizationUiState>(() => ({
  paused: false,
  buttons: [],
  windows: [],
  errors: new Map(),
}));

/** The code of someone else runs with every right of the app, so people see it before it runs. */
export const runsCode = (customization: Pick<Customization, "script">): boolean =>
  customization.script !== undefined;
