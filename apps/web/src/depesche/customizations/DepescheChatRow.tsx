import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { T, useGT } from "gt-react";
import { SquarePenIcon } from "lucide-react";

import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { T3Wordmark } from "~/components/T3Wordmark";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { cn } from "~/lib/utils";
import { messagePreview } from "../messagePreview";

export function DepescheAvatar({ size, working = false }: { size: number; working?: boolean }) {
  return (
    <span
      aria-hidden
      data-dp="avatar"
      data-own=""
      data-working={working || undefined}
      style={{ width: size, height: size }}
    >
      <T3Wordmark style={{ width: size / 2, height: size / 2 }} />
    </span>
  );
}

/** The first chat of the list, like Telegram's Saved Messages: its agent changes the app itself. */
export function DepescheChatRow({
  thread,
  active,
  tall,
  onOpen,
  onNew,
}: {
  /** The conversation it opens. Null before the first message. */
  thread: EnvironmentThreadShell | null;
  active: boolean;
  /** Matches the rows below: a chat with avatar and preview, or one line. */
  tall: boolean;
  onOpen: () => void;
  onNew: () => void;
}) {
  const gt = useGT();
  const status = thread === null ? null : resolveThreadListRowStatus(thread);
  const working = status === "preparing" || status === "working";
  const unread = thread !== null && !active && hasUnseenCompletion(thread);
  const preview = thread?.latestMessage ? messagePreview(thread.latestMessage.text) : "";
  return (
    <div className="group/own-chat relative" data-dp="own-chat">
      <button
        type="button"
        aria-current={active ? "page" : undefined}
        data-dp-chat-row={tall || undefined}
        onClick={onOpen}
        className={cn(
          "flex w-full cursor-pointer items-center overflow-hidden rounded-md px-2 text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          tall ? "h-17 gap-2.5" : "h-9 gap-2",
          active
            ? "bg-sidebar-row-active text-sidebar-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-row-hover",
        )}
      >
        <DepescheAvatar size={tall ? 52 : 20} working={working} />
        <span className="min-w-0 flex-1">
          <span className="flex h-5 items-center gap-1.5">
            <span data-dp="chat-title" className="min-w-0 flex-1 truncate text-sm font-medium">
              {"Depesche"}
            </span>
            {thread === null ? null : (
              <span className="shrink-0 text-xs text-secondary-label tabular-nums group-has-[[data-new]:focus-visible]/own-chat:invisible group-hover/own-chat:invisible">
                <RelativeTimeLabel timestamp={resolveThreadActivityTimestamp(thread)} />
              </span>
            )}
          </span>
          {tall ? (
            <span className="flex h-5 items-center gap-1.5 text-xs">
              <span
                data-dp="chat-preview"
                dir="auto"
                className="h-4 min-w-0 flex-1 truncate text-secondary-label"
              >
                {preview || <T>Make the app yours</T>}
              </span>
              {unread ? (
                <span
                  role="img"
                  aria-label={gt`Unread`}
                  className="size-2 rounded-full bg-primary"
                />
              ) : null}
            </span>
          ) : null}
        </span>
      </button>
      {thread === null ? null : (
        <SharedTooltipTrigger
          label={<T>New conversation</T>}
          render={
            <button
              type="button"
              data-new=""
              aria-label={gt`New conversation about Depesche`}
              onClick={onNew}
              className={cn(
                "absolute right-1.5 grid size-7 cursor-pointer place-items-center rounded-full text-muted-foreground opacity-0 outline-none hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring group-hover/own-chat:opacity-100",
                tall ? "top-2.5" : "top-1",
              )}
            />
          }
        >
          <SquarePenIcon className="size-4" />
        </SharedTooltipTrigger>
      )}
    </div>
  );
}
