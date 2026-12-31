import * as Schema from "effect/Schema";

import { ProjectId, TrimmedNonEmptyString } from "./baseSchemas.ts";

// Changes to Depesche itself. Each one is a folder with `depesche.json`, `style.css` and
// `script.js` that the Depesche chat writes and that people can pass on.

/** Also the folder name, so it must be safe on every file system. */
export const CustomizationId = TrimmedNonEmptyString.check(
  Schema.isPattern(/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/),
);
export type CustomizationId = typeof CustomizationId.Type;

export const CUSTOMIZATION_CODE_MAX_LENGTH = 400_000;
export const MAX_CUSTOMIZATIONS = 100;

export const CustomizationManifest = Schema.Struct({
  name: TrimmedNonEmptyString.check(Schema.isMaxLength(80)),
  description: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(500))),
  icon: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(16))),
});
export type CustomizationManifest = typeof CustomizationManifest.Type;

const Code = Schema.String.check(Schema.isMaxLength(CUSTOMIZATION_CODE_MAX_LENGTH));

/** What travels between people: everything the change is, nothing about this computer. */
export const CustomizationContent = Schema.Struct({
  id: CustomizationId,
  ...CustomizationManifest.fields,
  css: Schema.optionalKey(Code),
  script: Schema.optionalKey(Code),
});
export type CustomizationContent = typeof CustomizationContent.Type;

export const Customization = Schema.Struct({
  ...CustomizationContent.fields,
  enabled: Schema.Boolean,
  /** Came from someone else, so its code was not written here. */
  imported: Schema.Boolean,
});
export type Customization = typeof Customization.Type;

export const CustomizationProblem = Schema.Struct({ id: Schema.String, message: Schema.String });

export const CustomizationList = Schema.Struct({
  /** The workspace of the Depesche chat. */
  folder: Schema.String,
  customizations: Schema.Array(Customization),
  /** Folders that could not be read as a change. */
  problems: Schema.Array(CustomizationProblem),
});
export type CustomizationList = typeof CustomizationList.Type;

export const CustomizationSetEnabledInput = Schema.Struct({
  id: CustomizationId,
  enabled: Schema.Boolean,
});
export const CustomizationDeleteInput = Schema.Struct({ id: CustomizationId });
export const CustomizationImportInput = Schema.Struct({
  customizations: Schema.Array(CustomizationContent).check(Schema.isMinLength(1)),
});
export const CustomizationImportResult = Schema.Struct({ ids: Schema.Array(CustomizationId) });

/** What the app saw when it ran the changes. The agent reads it from STATUS.json. */
export const CustomizationReportInput = Schema.Struct({
  results: Schema.Array(
    Schema.Struct({
      id: CustomizationId,
      error: Schema.NullOr(Schema.String.check(Schema.isMaxLength(4_000))),
    }),
  ).check(Schema.isMaxLength(MAX_CUSTOMIZATIONS)),
});
export type CustomizationReportInput = typeof CustomizationReportInput.Type;

export const CustomizationOpenChatResult = Schema.Struct({ projectId: ProjectId });

export class CustomizationError extends Schema.TaggedError<CustomizationError>()(
  "CustomizationError",
  { message: Schema.String, cause: Schema.optional(Schema.Defect()) },
) {}

/** The file people share. */
export const CustomizationBundle = Schema.Struct({
  format: Schema.Literal("depesche-customizations"),
  version: Schema.Literal(1),
  customizations: Schema.Array(CustomizationContent).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_CUSTOMIZATIONS),
  ),
});
export type CustomizationBundle = typeof CustomizationBundle.Type;
