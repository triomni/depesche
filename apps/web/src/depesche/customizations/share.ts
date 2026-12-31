import {
  type Customization,
  CustomizationBundle,
  type CustomizationContent,
} from "@t3tools/contracts/customization";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const SHARE_FILE_SUFFIX = ".depesche";
/** Checked before a file is read, so a wrong file cannot fill the memory. */
export const MAX_SHARE_BYTES = 10 * 1024 * 1024;

const BundleJson = Schema.fromJsonString(CustomizationBundle);
const decodeBundle = Schema.decodeUnknownOption(BundleJson);
const encodeBundle = Schema.encodeSync(BundleJson);

/** The text of a share file. It leaves out what the person decided about each change. */
export function writeShare(customizations: ReadonlyArray<Customization>): string {
  return encodeBundle({
    format: "depesche-customizations",
    version: 1,
    customizations: customizations.map(
      ({ enabled: _enabled, imported: _imported, ...content }): CustomizationContent => content,
    ),
  });
}

/** Reads a share file, or the same text out of a message with words or a code fence around it. */
export function readShare(text: string): ReadonlyArray<CustomizationContent> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end < start) return null;
  return Option.getOrNull(
    Option.map(decodeBundle(text.slice(start, end + 1)), (bundle) => bundle.customizations),
  );
}

export function shareFileName(customizations: ReadonlyArray<Customization>): string {
  const only = customizations.length === 1 ? customizations[0] : undefined;
  return `${only?.id ?? "depesche-customizations"}${SHARE_FILE_SUFFIX}`;
}
