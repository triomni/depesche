import { useMediaQuery } from "~/hooks/useMediaQuery";

import { useChatStyle } from "../chatStyle";

/** True when the system or Depesche asks for no motion. */
export function useStillMotion(): boolean {
  const { motion } = useChatStyle();
  return useMediaQuery("(prefers-reduced-motion: reduce)") || !motion;
}
