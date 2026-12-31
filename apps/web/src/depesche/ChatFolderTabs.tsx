import { useGT } from "gt-react";

import { cn } from "~/lib/utils";
import { followSelection } from "./motion";

export interface ChatFolder {
  readonly key: string;
  readonly label: string;
  readonly unread: number;
}

const followFolder = (tabs: HTMLElement | null) =>
  tabs ? followSelection(tabs, "[aria-pressed=true]") : undefined;

/** Projects as chat folders. The first tab shows every chat. */
export function ChatFolderTabs({
  folders,
  selectedKeys,
  totalUnread,
  onSelect,
}: {
  folders: ReadonlyArray<ChatFolder>;
  selectedKeys: ReadonlyArray<string>;
  totalUnread: number;
  onSelect: (keys: ReadonlyArray<string>) => void;
}) {
  const gt = useGT();
  const tabs = [
    {
      key: null,
      label: gt({ context: "chat folder showing every thread" })`All`,
      unread: totalUnread,
    },
    ...folders,
  ];
  return (
    <div
      ref={followFolder}
      role="group"
      aria-label={gt`Chat folders`}
      data-dp="folders"
      className="relative mt-2 flex gap-0.5 overflow-x-auto rounded-full p-0.5"
    >
      {tabs.map((tab) => {
        const selected =
          tab.key === null ? selectedKeys.length === 0 : selectedKeys.includes(tab.key);
        return (
          <button
            key={tab.key ?? "all"}
            type="button"
            aria-pressed={selected}
            data-dp="folder"
            onClick={(event) => {
              onSelect(tab.key === null ? [] : [tab.key]);
              event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className={cn(
              "relative flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              selected
                ? "text-primary"
                : "text-sidebar-muted-foreground hover:text-sidebar-foreground",
            )}
          >
            <span dir="auto" className="max-w-36 truncate">
              {tab.label}
            </span>
            {tab.unread > 0 ? (
              <span
                className={cn(
                  "grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-2xs font-semibold tabular-nums",
                  selected
                    ? "bg-primary text-primary-foreground"
                    : "bg-sidebar-control-surface text-sidebar-foreground",
                )}
              >
                {tab.unread}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
