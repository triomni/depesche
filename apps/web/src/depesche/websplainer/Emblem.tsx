import type { Storefront } from "@t3tools/contracts/websplainer";

/** A product's own sign, in its own colours wherever it is shown. */
export function Emblem({
  shapes,
  direction,
  className,
}: {
  readonly shapes: Storefront["emblem"];
  readonly direction: Pick<Storefront["direction"], "paper" | "ink" | "accent" | "second">;
  readonly className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      {shapes.map(({ d, tone }) => (
        <path key={d} d={d} fill={direction[tone]} />
      ))}
    </svg>
  );
}
