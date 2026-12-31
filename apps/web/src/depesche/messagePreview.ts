/** A long reply only ever shows its first line or two, so the rest is never scanned. */
const SCANNED_LENGTH = 600;

/** One plain line of a message: no Markdown marks, no line breaks. */
export function messagePreview(text: string): string {
  return text
    .slice(0, SCANNED_LENGTH)
    .replace(/^\s*(`{3,}|~{3,}).*$/gm, " ")
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?)/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)(?=\S)(.+?)(?<=\S)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
}
