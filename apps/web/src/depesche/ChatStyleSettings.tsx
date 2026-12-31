import { type Msg, msg, T, useGT, useMessages } from "gt-react";
import { CheckCheckIcon, CheckIcon, PaletteIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useId } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Switch } from "../components/ui/switch";
import {
  SettingResetButton,
  SettingsRow,
  SettingsSection,
} from "../components/settings/settingsLayout";
import { useSearchableSetting } from "../components/settings/settingsSearch";
import {
  BUBBLE_RADIUS_RANGE,
  type ChatStyle,
  DEFAULT_CHAT_STYLE,
  MESSAGE_SCALE_RANGE,
  PATTERN_STRENGTH_RANGE,
  readableOn,
  updateChatStyle,
  useChatStyle,
} from "./chatStyle";
import { revealLook } from "./motion";
import { DepescheAvatar } from "./customizations/DepescheChatRow";

const ACCENTS: ReadonlyArray<{ color: string; label: string | Msg }> = [
  { color: "#1a7fd4", label: msg("Sky") },
  { color: "#12909c", label: msg("Lagoon") },
  { color: "#2c8a3d", label: msg("Meadow") },
  { color: "#d0762a", label: msg("Amber") },
  { color: "#d2455a", label: msg("Coral") },
  { color: "#b14bc9", label: msg("Orchid") },
  { color: "#6350e0", label: msg("Violet") },
];

const WALLPAPERS: ReadonlyArray<{ value: ChatStyle["wallpaper"]; label: string | Msg }> = [
  { value: "stationery", label: msg("Stationery") },
  { value: "morse", label: msg("Morse code") },
  { value: "blueprint", label: msg("Blueprint") },
  { value: "plain", label: msg({ context: "chat wallpaper without a pattern" })`Plain` },
];

const TINTS: ReadonlyArray<{ value: ChatStyle["tint"]; label: string | Msg }> = [
  { value: "theme", label: msg("Match theme") },
  { value: "meadow", label: msg("Meadow") },
  { value: "lagoon", label: msg("Lagoon") },
  { value: "dusk", label: msg("Dusk") },
  { value: "peach", label: msg("Peach") },
  { value: "graphite", label: msg("Graphite") },
];

const LOOKS: ReadonlyArray<{ value: ChatStyle["look"]; label: string | Msg }> = [
  { value: "bubbles", label: "Depesche" },
  { value: "clean", label: msg({ context: "mode of the app without decoration" })`Clean` },
];

const LISTS: ReadonlyArray<{ value: ChatStyle["list"]; label: string | Msg }> = [
  { value: "chats", label: msg({ context: "thread list with avatars" })`Chats` },
  { value: "cards", label: msg({ context: "denser thread list" })`Compact cards` },
];

function ResetFor<K extends keyof ChatStyle>({ name, label }: { name: K; label: string }) {
  const style = useChatStyle();
  return style[name] === DEFAULT_CHAT_STYLE[name] ? null : (
    <SettingResetButton
      ariaLabel={label}
      onClick={() => updateChatStyle({ [name]: DEFAULT_CHAT_STYLE[name] })}
    />
  );
}

function StyleSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string | Msg }>;
  onChange: (value: T) => void;
}) {
  const m = useMessages();
  return (
    <div className="w-full sm:w-44">
      <Select
        value={value}
        onValueChange={(next) => {
          const option = options.find((candidate) => candidate.value === next);
          if (option) onChange(option.value);
        }}
      >
        <SelectTrigger size="sm" className="w-full min-w-0" aria-label={label}>
          <SelectValue>{m(options.find((option) => option.value === value)!.label)}</SelectValue>
        </SelectTrigger>
        <SelectPopup align="end" alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {m(option.label)}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </div>
  );
}

function StyleSlider({
  label,
  value,
  unit,
  range,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  range: { readonly min: number; readonly max: number };
  step?: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const ratio = (value - range.min) / (range.max - range.min);
  return (
    <div className="flex w-full items-center gap-3 sm:w-52">
      <output
        className="min-w-14 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
        htmlFor={id}
      >
        {value}
        {unit}
      </output>
      <input
        aria-label={label}
        className="settings-slider min-w-0 flex-1"
        id={id}
        max={range.max}
        min={range.min}
        step={step}
        type="range"
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        style={
          {
            "--settings-slider-progress": `${ratio * 100}%`,
            "--settings-slider-fill-offset": `${0.5 - ratio}rem`,
          } as CSSProperties
        }
      />
    </div>
  );
}

function PreviewStamp({ children, mine = false }: { children: ReactNode; mine?: boolean }) {
  return (
    <span data-dp="stamp">
      {children}
      {mine ? <CheckCheckIcon className="size-3.5 text-primary" /> : null}
    </span>
  );
}

/** The real classes on made-up messages, so the preview cannot drift from the chat. */
function ChatStylePreview() {
  const bubbles = useChatStyle().look === "bubbles";
  return (
    <div
      aria-hidden
      data-chat-style-preview
      className="relative flex flex-col gap-2 overflow-hidden rounded-xl border border-border/70 bg-background p-4 text-sm"
    >
      <div className="flex items-end gap-2">
        {bubbles ? <DepescheAvatar size={30} /> : null}
        <div data-dp-bubble="" className="ms-1">
          <T>Tests are green. Shall I open the pull request?</T>
          <PreviewStamp>{"14:02"}</PreviewStamp>
        </div>
      </div>
      <div
        data-user-message-bubble=""
        className="relative me-2 self-end bg-message p-3 text-message-foreground rounded-2xl"
      >
        <T>Yes, but leave the database alone.</T>
        <PreviewStamp mine>{"14:03"}</PreviewStamp>
      </div>
    </div>
  );
}

const bar = (className: string) => <span className={cn("block h-1 rounded-full", className)} />;

/** The two modes as small drawings of the window. */
function ModePicker() {
  const { look } = useChatStyle();
  const gt = useGT();
  const m = useMessages();
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:w-80" role="group" aria-label={gt`Mode`}>
      {LOOKS.map((option) => {
        const selected = option.value === look;
        return (
          <button
            key={option.value}
            type="button"
            data-dp="mode"
            aria-pressed={selected}
            onClick={() => {
              if (!selected) revealLook(() => updateChatStyle({ look: option.value }));
            }}
            className={cn(
              "cursor-pointer rounded-lg p-1.5 text-center text-xs font-medium outline-none ring-inset focus-visible:ring-2 focus-visible:ring-ring",
              selected
                ? "text-foreground ring-2 ring-primary forced-colors:bg-[Highlight]"
                : "text-muted-foreground ring-1 ring-border hover:text-foreground",
            )}
          >
            {option.value === "bubbles" ? (
              <span
                aria-hidden
                data-dp="mode-paper"
                className="flex h-20 gap-1.5 overflow-hidden rounded-md p-1.5"
              >
                <span className="flex w-1/3 flex-col gap-1.5 rounded-md bg-sidebar p-1.5">
                  {[0, 1, 2].map((row) => (
                    <span key={row} className="flex items-center gap-1">
                      <span className="size-3 shrink-0 rounded-full bg-primary/70" />
                      {bar("flex-1 bg-foreground/20")}
                    </span>
                  ))}
                </span>
                <span className="flex flex-1 flex-col justify-end gap-1.5">
                  <span className="w-3/4 rounded-md bg-card p-1.5">{bar("bg-foreground/25")}</span>
                  <span className="w-1/2 self-end rounded-md bg-message p-1.5">
                    {bar("bg-foreground/25")}
                  </span>
                </span>
              </span>
            ) : (
              <span
                aria-hidden
                className="flex h-20 overflow-hidden rounded-md border border-border bg-background"
              >
                <span className="flex w-1/3 flex-col gap-2.5 border-e border-border p-2 pt-3">
                  {bar("w-4/5 bg-foreground/45")}
                  {bar("w-full bg-foreground/15")}
                  {bar("w-3/5 bg-foreground/15")}
                </span>
                <span className="flex flex-1 flex-col gap-2 p-2 pt-3">
                  <span className="w-1/2 self-end rounded-sm bg-foreground/8 p-1">
                    {bar("bg-foreground/25")}
                  </span>
                  {bar("w-full bg-foreground/20")}
                  {bar("w-5/6 bg-foreground/20")}
                  {bar("w-2/3 bg-foreground/20")}
                </span>
              </span>
            )}
            <span className="mt-1.5 block">{m(option.label)}</span>
          </button>
        );
      })}
    </div>
  );
}

function AccentPicker() {
  const { accent } = useChatStyle();
  const gt = useGT();
  const m = useMessages();
  const isCustom = accent !== null && !ACCENTS.some((option) => option.color === accent);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={gt`Accent color`}>
      {ACCENTS.map(({ color, label }) => (
        <button
          key={color}
          type="button"
          aria-label={m(label)}
          aria-pressed={accent === color}
          onClick={() => updateChatStyle({ accent: color })}
          className="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground"
          style={{ background: color, color: readableOn(color) }}
        >
          {accent === color ? <CheckIcon className="size-4" /> : null}
        </button>
      ))}
      <label
        className="relative grid size-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-border bg-muted text-foreground focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring"
        style={isCustom ? { background: accent, color: readableOn(accent) } : undefined}
      >
        <PaletteIcon className="size-4" />
        <input
          type="color"
          aria-label={gt`Custom accent color`}
          value={accent ?? "#1a7fd4"}
          onChange={(event) => updateChatStyle({ accent: event.currentTarget.value })}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

export function ChatStyleSettings() {
  const style = useChatStyle();
  const gt = useGT();
  const searchable = useSearchableSetting();
  const bubbles = style.look === "bubbles";
  return (
    <SettingsSection
      id="chat-style"
      title={gt`Chat style`}
      headerAction={
        <Button
          size="xs"
          variant="ghost"
          onClick={() => revealLook(() => updateChatStyle(DEFAULT_CHAT_STYLE))}
        >
          <T>Reset all</T>
        </Button>
      }
    >
      <div className="px-3 py-3 sm:px-4">
        <ChatStylePreview />
      </div>
      <SettingsRow
        {...searchable("chat-look")}
        devicePreference
        description={gt`Depesche shows bubbles on a wallpaper. Clean leaves only your chats and the text.`}
        control={<ModePicker />}
      />
      <SettingsRow
        {...searchable("chat-accent")}
        devicePreference
        description={gt`Buttons, links, and the open chat. Reset to use the theme's own color.`}
        resetAction={<ResetFor name="accent" label={gt`Use the theme's accent color`} />}
        control={<AccentPicker />}
      />
      {bubbles ? (
        <>
          <SettingsRow
            {...searchable("chat-wallpaper")}
            devicePreference
            description={gt`The drawing behind your messages.`}
            resetAction={<ResetFor name="wallpaper" label={gt`Reset wallpaper to default`} />}
            control={
              <StyleSelect
                label={gt`Wallpaper`}
                value={style.wallpaper}
                options={WALLPAPERS}
                onChange={(wallpaper) => updateChatStyle({ wallpaper })}
              />
            }
          />
          {style.wallpaper === "morse" ? (
            <SettingsRow
              title={gt`Morse text`}
              devicePreference
              description={gt`The wallpaper spells this in dots and dashes.`}
              resetAction={<ResetFor name="morseText" label={gt`Reset Morse text to default`} />}
              control={
                <div className="w-full sm:w-52">
                  <Input
                    aria-label={gt`Morse text`}
                    maxLength={40}
                    value={style.morseText}
                    onChange={(event) => updateChatStyle({ morseText: event.currentTarget.value })}
                  />
                </div>
              }
            />
          ) : null}
          <SettingsRow
            title={gt`Wallpaper color`}
            devicePreference
            resetAction={<ResetFor name="tint" label={gt`Reset wallpaper color to default`} />}
            control={
              <StyleSelect
                label={gt`Wallpaper color`}
                value={style.tint}
                options={TINTS}
                onChange={(tint) => updateChatStyle({ tint })}
              />
            }
          />
          {style.wallpaper === "plain" ? null : (
            <SettingsRow
              title={gt`Pattern strength`}
              devicePreference
              resetAction={
                <ResetFor name="patternStrength" label={gt`Reset pattern strength to default`} />
              }
              control={
                <StyleSlider
                  label={gt`Pattern strength`}
                  value={style.patternStrength}
                  unit="%"
                  range={PATTERN_STRENGTH_RANGE}
                  step={5}
                  onChange={(patternStrength) => updateChatStyle({ patternStrength })}
                />
              }
            />
          )}
          <SettingsRow
            {...searchable("chat-bubble-corners")}
            devicePreference
            resetAction={
              <ResetFor name="bubbleRadius" label={gt`Reset bubble corners to default`} />
            }
            control={
              <StyleSlider
                label={gt`Bubble corners`}
                value={style.bubbleRadius}
                unit=" px"
                range={BUBBLE_RADIUS_RANGE}
                onChange={(bubbleRadius) => updateChatStyle({ bubbleRadius })}
              />
            }
          />
          <SettingsRow
            title={gt`Bubble tails`}
            devicePreference
            control={
              <Switch
                aria-label={gt`Bubble tails`}
                checked={style.tails}
                onCheckedChange={(tails) => updateChatStyle({ tails })}
              />
            }
          />
          <SettingsRow
            {...searchable("chat-message-size")}
            devicePreference
            resetAction={<ResetFor name="messageScale" label={gt`Reset message size to default`} />}
            control={
              <StyleSlider
                label={gt`Message size`}
                value={style.messageScale}
                unit="%"
                range={MESSAGE_SCALE_RANGE}
                step={5}
                onChange={(messageScale) => updateChatStyle({ messageScale })}
              />
            }
          />
        </>
      ) : null}
      <SettingsRow
        {...searchable("chat-list-style")}
        devicePreference
        description={gt`Chats show the last message.`}
        resetAction={<ResetFor name="list" label={gt`Reset thread list to default`} />}
        control={
          <StyleSelect
            label={gt`Thread list`}
            value={style.list}
            options={LISTS}
            onChange={(list) => updateChatStyle({ list })}
          />
        }
      />
      <SettingsRow
        {...searchable("chat-folders")}
        devicePreference
        description={gt`A tab for each project above the thread list.`}
        control={
          <Switch
            aria-label={gt`Folder tabs`}
            checked={style.folders}
            onCheckedChange={(folders) => updateChatStyle({ folders })}
          />
        }
      />
      <SettingsRow
        {...searchable("chat-motion")}
        devicePreference
        description={gt`Messages, chats, and menus move into place. Your system's reduced motion setting always wins.`}
        control={
          <Switch
            aria-label={gt`Animations`}
            checked={style.motion}
            onCheckedChange={(motion) => updateChatStyle({ motion })}
          />
        }
      />
      {bubbles ? (
        <SettingsRow
          title={gt`Floating sidebar`}
          devicePreference
          description={gt`Set the sidebar off from the window's edge as a rounded panel.`}
          control={
            <Switch
              aria-label={gt`Floating sidebar`}
              checked={style.floatingPanel}
              onCheckedChange={(floatingPanel) => updateChatStyle({ floatingPanel })}
            />
          }
        />
      ) : null}
    </SettingsSection>
  );
}
