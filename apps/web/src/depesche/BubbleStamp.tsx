import { useMessages } from "gt-react";
import { CheckCheckIcon, CheckIcon } from "lucide-react";
import { use } from "react";

import { TimelineRowCtx } from "../components/chat/timelineRowContext";
import { formatDayAwareTimestamp } from "../timestampFormat";

/**
 * The time in a bubble's corner, with ticks on the user's own messages: one once written, two once
 * the server has it. The hover actions carry the same time for screen readers.
 */
export function BubbleStamp({ at, delivered }: { at: string; delivered?: boolean }) {
  const ctx = use(TimelineRowCtx);
  const m = useMessages();
  return (
    <span aria-hidden data-dp="stamp">
      {formatDayAwareTimestamp(at, ctx.timestampFormat, undefined, undefined, m)}
      {delivered === undefined ? null : delivered ? (
        <CheckCheckIcon className="size-3.5 text-primary" />
      ) : (
        <CheckIcon className="size-3.5" />
      )}
    </span>
  );
}
