import * as Schema from "effect/Schema";

import { IsoDateTime, ProjectId, ThreadId, TrimmedNonEmptyString } from "./baseSchemas.ts";
import { ModelSelection } from "./modelSelection.ts";
import { RuntimeMode } from "./providerPolicy.ts";

// Websplainer turns an idea into a product page, lets people configure the product, and hands
// the configured specification to a coding agent once they order it.

export const WebsplainerProductId = TrimmedNonEmptyString.check(
  Schema.isPattern(/^[a-z0-9-]{8,64}$/),
);
export type WebsplainerProductId = typeof WebsplainerProductId.Type;

export const WEBSPLAINER_IDEA_MAX_LENGTH = 8_000;
export const WEBSPLAINER_WISHES_MAX_LENGTH = 4_000;

export const STOREFRONT_LAYOUTS = ["stage", "split", "poster", "panorama"] as const;
export const STOREFRONT_TYPEFACES = [
  "grotesk",
  "editorial",
  "rounded",
  "mono",
  "condensed",
  "humanist",
] as const;
export const STOREFRONT_MOTIFS = [
  "contours",
  "constellation",
  "weave",
  "waves",
  "blueprint",
  "orbits",
  "petals",
  "blocks",
  "halftone",
  "rays",
] as const;
export const STOREFRONT_CORNERS = ["sharp", "soft", "round"] as const;
export const STOREFRONT_MOTIONS = ["calm", "snappy", "playful"] as const;
export const STOREFRONT_DEVICES = ["desktop", "browser", "phone", "tablet", "terminal"] as const;
export const STOREFRONT_SCREEN_LAYOUTS = [
  "dashboard",
  "list",
  "board",
  "calendar",
  "chat",
  "table",
  "editor",
  "gallery",
  "player",
  "map",
  "form",
  "graph",
  "terminal",
  "game",
] as const;
export const STOREFRONT_SECTIONS = [
  "feature",
  "diagram",
  "layers",
  "steps",
  "facts",
  "statement",
] as const;
export const STOREFRONT_OPTION_GROUPS = [
  "design",
  "features",
  "platforms",
  "technical",
  "extras",
] as const;
export const STOREFRONT_EFFECTS = [
  "accent",
  "theme",
  "corners",
  "density",
  "typeface",
  "device",
  "screen",
  "badge",
] as const;

// The presentation model answers in this shape, so it holds no length or pattern checks: strict
// structured output refuses them. `normalizeStorefront` in packages/shared enforces the limits.

/** One filled path in a 64 × 64 box. */
export const StorefrontShape = Schema.Struct({
  d: Schema.String,
  tone: Schema.Literals(["ink", "accent", "second", "paper"]),
});
export type StorefrontShape = typeof StorefrontShape.Type;

export const StorefrontDirection = Schema.Struct({
  layout: Schema.Literals(STOREFRONT_LAYOUTS),
  typeface: Schema.Literals(STOREFRONT_TYPEFACES),
  motif: Schema.Literals(STOREFRONT_MOTIFS),
  corners: Schema.Literals(STOREFRONT_CORNERS),
  motion: Schema.Literals(STOREFRONT_MOTIONS),
  paper: Schema.String,
  ink: Schema.String,
  accent: Schema.String,
  second: Schema.String,
});
export type StorefrontDirection = typeof StorefrontDirection.Type;

export const StorefrontItem = Schema.Struct({
  title: Schema.String,
  detail: Schema.String,
  tag: Schema.String,
  /** 0 to 100: progress, a bar, or how big something is. */
  value: Schema.Number,
});
export type StorefrontItem = typeof StorefrontItem.Type;

export const StorefrontScreen = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  title: Schema.String,
  layout: Schema.Literals(STOREFRONT_SCREEN_LAYOUTS),
  action: Schema.String,
  items: Schema.Array(StorefrontItem),
});
export type StorefrontScreen = typeof StorefrontScreen.Type;

export const StorefrontSection = Schema.Struct({
  kind: Schema.Literals(STOREFRONT_SECTIONS),
  title: Schema.String,
  text: Schema.String,
  screen: Schema.String,
  points: Schema.Array(Schema.Struct({ title: Schema.String, detail: Schema.String })),
});
export type StorefrontSection = typeof StorefrontSection.Type;

export const StorefrontChoice = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  detail: Schema.String,
  /** 1 small, 2 medium, 3 large: what the choice adds to the work. */
  effort: Schema.Number,
  recommended: Schema.Boolean,
  /** What the coding agent must build for this choice. */
  requirement: Schema.String,
  effect: Schema.Literals(STOREFRONT_EFFECTS),
  value: Schema.String,
});
export type StorefrontChoice = typeof StorefrontChoice.Type;

export const StorefrontOption = Schema.Struct({
  id: Schema.String,
  group: Schema.Literals(STOREFRONT_OPTION_GROUPS),
  title: Schema.String,
  help: Schema.String,
  multiple: Schema.Boolean,
  choices: Schema.Array(StorefrontChoice),
});
export type StorefrontOption = typeof StorefrontOption.Type;

export const Storefront = Schema.Struct({
  name: Schema.String,
  tagline: Schema.String,
  pitch: Schema.String,
  /** BCP 47, for hyphenation and screen readers. */
  language: Schema.String,
  emblem: Schema.Array(StorefrontShape),
  direction: StorefrontDirection,
  device: Schema.Literals(STOREFRONT_DEVICES),
  screens: Schema.Array(StorefrontScreen),
  story: Schema.Array(StorefrontSection),
  options: Schema.Array(StorefrontOption),
  brief: Schema.Struct({
    summary: Schema.String,
    audience: Schema.String,
    requirements: Schema.Array(Schema.String),
    acceptance: Schema.Array(Schema.String),
  }),
});
export type Storefront = typeof Storefront.Type;

/** Chosen choice ids by option id. */
export const WebsplainerSelections = Schema.Record(Schema.String, Schema.Array(Schema.String));
export type WebsplainerSelections = typeof WebsplainerSelections.Type;

/** Everything that was ordered. Frozen with the order, and what the coding agent receives. */
export const ProductSpecification = Schema.Struct({
  version: Schema.Literal(1),
  idea: Schema.String,
  name: Schema.String,
  tagline: Schema.String,
  summary: Schema.String,
  audience: Schema.String,
  requirements: Schema.Array(Schema.String),
  acceptance: Schema.Array(Schema.String),
  design: Schema.Struct({
    paper: Schema.String,
    ink: Schema.String,
    accent: Schema.String,
    second: Schema.String,
    typeface: Schema.Literals(STOREFRONT_TYPEFACES),
    corners: Schema.Literals(STOREFRONT_CORNERS),
    density: Schema.Literals(["compact", "roomy"]),
  }),
  platforms: Schema.Array(Schema.Literals(STOREFRONT_DEVICES)),
  screens: Schema.Array(
    Schema.Struct({
      label: Schema.String,
      title: Schema.String,
      layout: Schema.Literals(STOREFRONT_SCREEN_LAYOUTS),
      examples: Schema.Array(Schema.String),
    }),
  ),
  choices: Schema.Array(
    Schema.Struct({
      group: Schema.Literals(STOREFRONT_OPTION_GROUPS),
      option: Schema.String,
      label: Schema.String,
      requirement: Schema.String,
    }),
  ),
  declined: Schema.Array(Schema.Struct({ option: Schema.String, label: Schema.String })),
  wishes: Schema.String,
});
export type ProductSpecification = typeof ProductSpecification.Type;

export const WebsplainerOrder = Schema.Struct({
  number: Schema.String,
  placedAt: IsoDateTime,
  threadId: ThreadId,
  modelSelection: ModelSelection,
  specification: ProductSpecification,
});
export type WebsplainerOrder = typeof WebsplainerOrder.Type;

export const WebsplainerDesign = Schema.Union([
  Schema.Struct({ status: Schema.Literal("designing"), startedAt: IsoDateTime }),
  Schema.Struct({ status: Schema.Literal("ready") }),
  Schema.Struct({ status: Schema.Literal("failed"), message: Schema.String }),
]);
export type WebsplainerDesign = typeof WebsplainerDesign.Type;

export const WebsplainerProduct = Schema.Struct({
  version: Schema.Literal(1),
  id: WebsplainerProductId,
  projectId: ProjectId,
  idea: Schema.String,
  /** The language of the app, for a page whose idea does not say one. */
  locale: Schema.String,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  design: WebsplainerDesign,
  /** The last page that worked. It stays while another one is designed. */
  storefront: Schema.NullOr(Storefront),
  selections: WebsplainerSelections,
  wishes: Schema.String,
  order: Schema.NullOr(WebsplainerOrder),
});
export type WebsplainerProduct = typeof WebsplainerProduct.Type;

export const WebsplainerProductSummary = Schema.Struct({
  id: WebsplainerProductId,
  projectId: ProjectId,
  name: Schema.NullOr(Schema.String),
  tagline: Schema.NullOr(Schema.String),
  idea: Schema.String,
  emblem: Schema.Array(StorefrontShape),
  direction: Schema.NullOr(StorefrontDirection),
  design: WebsplainerDesign,
  threadId: Schema.NullOr(ThreadId),
  updatedAt: IsoDateTime,
});
export type WebsplainerProductSummary = typeof WebsplainerProductSummary.Type;

export const WebsplainerList = Schema.Struct({
  products: Schema.Array(WebsplainerProductSummary),
});
export type WebsplainerList = typeof WebsplainerList.Type;

export const WebsplainerProductInput = Schema.Struct({ id: WebsplainerProductId });

const Idea = TrimmedNonEmptyString.check(Schema.isMaxLength(WEBSPLAINER_IDEA_MAX_LENGTH));

export const WebsplainerCreateInput = Schema.Struct({
  /** Chosen by the client, so a repeated request finds the same product. */
  id: WebsplainerProductId,
  projectId: ProjectId,
  idea: Idea,
  locale: Schema.String.check(Schema.isMaxLength(35)),
});
export type WebsplainerCreateInput = typeof WebsplainerCreateInput.Type;

/** Designs the page again. `change` says what should be different. */
export const WebsplainerRedesignInput = Schema.Struct({
  id: WebsplainerProductId,
  change: Schema.optionalKey(Idea),
});
export type WebsplainerRedesignInput = typeof WebsplainerRedesignInput.Type;

export const WebsplainerConfigureInput = Schema.Struct({
  id: WebsplainerProductId,
  selections: WebsplainerSelections,
  wishes: Schema.String.check(Schema.isMaxLength(WEBSPLAINER_WISHES_MAX_LENGTH)),
});
export type WebsplainerConfigureInput = typeof WebsplainerConfigureInput.Type;

/** Carries the configuration too, so the order never misses the last change on screen. */
export const WebsplainerOrderInput = Schema.Struct({
  ...WebsplainerConfigureInput.fields,
  modelSelection: ModelSelection,
  runtimeMode: RuntimeMode,
});
export type WebsplainerOrderInput = typeof WebsplainerOrderInput.Type;

export const WebsplainerOrderReceipt = Schema.Struct({ number: Schema.String });
export type WebsplainerOrderReceipt = typeof WebsplainerOrderReceipt.Type;

export const WEBSPLAINER_STAGES = [
  "confirmed",
  "planning",
  "building",
  "checking",
  "delivered",
] as const;
export const WebsplainerStage = Schema.Literals(WEBSPLAINER_STAGES);
export type WebsplainerStage = typeof WebsplainerStage.Type;

export const WebsplainerCheckKind = Schema.Literals(["test", "types", "lint", "build"]);
export type WebsplainerCheckKind = typeof WebsplainerCheckKind.Type;

export const WebsplainerCheck = Schema.Struct({
  id: Schema.String,
  kind: WebsplainerCheckKind,
  command: Schema.String,
  status: Schema.Literals(["running", "passed", "failed", "unknown"]),
  exitCode: Schema.NullOr(Schema.Int),
  /** The end of what the command printed. */
  output: Schema.String,
  at: Schema.NullOr(IsoDateTime),
});
export type WebsplainerCheck = typeof WebsplainerCheck.Type;

export const WebsplainerArtifact = Schema.Struct({
  /** Relative to the workspace of the order. */
  path: Schema.String,
  label: Schema.String,
  directory: Schema.Boolean,
  bytes: Schema.NullOr(Schema.Number),
});
export type WebsplainerArtifact = typeof WebsplainerArtifact.Type;

export const WebsplainerDelivery = Schema.Struct({
  summary: Schema.String,
  /** A command that starts the product. Shown to copy, never run by itself. */
  start: Schema.NullOr(Schema.String),
  /** An HTML file that is the product, or null. */
  page: Schema.NullOr(Schema.String),
  /** Only files the server found. */
  artifacts: Schema.Array(WebsplainerArtifact),
  /** Announced by the agent, but not there. */
  missing: Schema.Array(Schema.String),
});
export type WebsplainerDelivery = typeof WebsplainerDelivery.Type;

export const WebsplainerTracking = Schema.Struct({
  stage: WebsplainerStage,
  /**
   * `attention`: the agent waits for an answer. `stopped`: nothing runs and nothing was
   * delivered. `missing`: the chat of the order was deleted.
   */
  state: Schema.Literals(["active", "attention", "stopped", "failed", "delivered", "missing"]),
  /** When each stage was first reached. */
  reached: Schema.Array(Schema.Struct({ stage: WebsplainerStage, at: IsoDateTime })),
  plan: Schema.Array(
    Schema.Struct({
      text: Schema.String,
      status: Schema.Literals(["pending", "running", "completed"]),
    }),
  ),
  activity: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      kind: Schema.Literals(["file", "command", "search", "message"]),
      text: Schema.String,
      running: Schema.Boolean,
      failed: Schema.Boolean,
      at: IsoDateTime,
    }),
  ),
  files: Schema.Struct({
    count: Schema.Number,
    additions: Schema.Number,
    deletions: Schema.Number,
  }),
  checks: Schema.Array(WebsplainerCheck),
  startedAt: Schema.NullOr(IsoDateTime),
  finishedAt: Schema.NullOr(IsoDateTime),
  error: Schema.NullOr(Schema.String),
  delivery: Schema.NullOr(WebsplainerDelivery),
});
export type WebsplainerTracking = typeof WebsplainerTracking.Type;

export class WebsplainerError extends Schema.TaggedError<WebsplainerError>()("WebsplainerError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}
