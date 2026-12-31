import type { SVGProps } from "react";

/** The Depesche mark: two brackets around a square. It fills the width of its box. */
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="56 56 144 144" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="currentColor"
        d="M56 91 106 63V91L80 106V150L106 165V193L56 165ZM200 91 150 63V91L176 106V150L150 165V193L200 165ZM116 116H140V140H116Z"
      />
    </svg>
  );
}
