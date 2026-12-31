import type { SVGProps } from "react";

/** The Depesche mark: a message whose text is the Morse letter D (dash, dot, dot). */
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M7 3h10a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5h-6.2l-4.5 3.1A.8.8 0 0 1 5 21.4V18.6A5 5 0 0 1 2 14V8a5 5 0 0 1 5-5Zm-.2 6.6a1.4 1.4 0 0 0 0 2.8h3.6a1.4 1.4 0 0 0 0-2.8H6.800Zm7.400 0a1.4 1.4 0 1 0 0 2.800 1.4 1.4 0 0 0 0-2.800Zm4 0a1.4 1.4 0 1 0 0 2.800 1.4 1.4 0 0 0 0-2.800Z"
      />
    </svg>
  );
}
