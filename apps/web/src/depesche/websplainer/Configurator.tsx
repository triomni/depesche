import type {
  Storefront,
  StorefrontChoice,
  StorefrontOption,
} from "@t3tools/contracts/websplainer";
import { configurationEffort, type StorefrontLook } from "@t3tools/shared/websplainer";
import { T, useGT } from "gt-react";
import { useId } from "react";

import { Checkbox } from "~/components/ui/checkbox";
import { Radio, RadioGroup } from "~/components/ui/radio-group";

const GROUPS = ["design", "features", "platforms", "technical", "extras"] as const;

const TYPEFACE: Record<Storefront["direction"]["typeface"], string> = {
  grotesk: '"Helvetica Neue", "Segoe UI", sans-serif',
  editorial: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Segoe UI", sans-serif',
  mono: 'ui-monospace, "SF Mono", "Cascadia Mono", monospace',
  condensed: '"Avenir Next Condensed", Bahnschrift, "Arial Narrow", sans-serif',
  humanist: 'Optima, Candara, "Gill Sans", sans-serif',
};
/** Shows a typeface in every language. */
const SPECIMEN = "Ag";
const CORNER = { sharp: 0, soft: 6, round: 14 };

/** Shows what a design choice changes, next to its name. */
function Swatch({
  choice,
  look,
}: {
  readonly choice: StorefrontChoice;
  readonly look: StorefrontLook;
}) {
  const { effect, value } = choice;
  if (effect === "accent") {
    return <i aria-hidden className="size-6 shrink-0 rounded-full" style={{ background: value }} />;
  }
  if (effect === "theme") {
    return (
      <i
        aria-hidden
        className="size-6 shrink-0 rounded-full border"
        style={{ background: value === "dark" ? "#16181c" : "#fbfbf9" }}
      />
    );
  }
  if (effect === "typeface" && value in TYPEFACE) {
    return (
      <span
        aria-hidden
        className="shrink-0 text-xl leading-6"
        style={{ fontFamily: TYPEFACE[value as keyof typeof TYPEFACE] }}
      >
        {SPECIMEN}
      </span>
    );
  }
  if (effect === "corners" && value in CORNER) {
    return (
      <i
        aria-hidden
        className="size-6 shrink-0 border-t-2 border-r-2"
        style={{
          borderColor: look.accent,
          borderTopRightRadius: CORNER[value as keyof typeof CORNER],
        }}
      />
    );
  }
  return null;
}

function Choice({
  choice,
  look,
  control,
}: {
  readonly choice: StorefrontChoice;
  readonly look: StorefrontLook;
  readonly control: React.ReactNode;
}) {
  return (
    <label className="-mx-3 flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent/60 has-data-checked:bg-accent">
      <span className="flex h-5 items-center">{control}</span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span dir="auto" className="text-sm font-medium leading-5">
          {choice.label}
        </span>
        {choice.detail ? (
          <span dir="auto" className="text-sm text-muted-foreground">
            {choice.detail}
          </span>
        ) : null}
      </span>
      <Swatch choice={choice} look={look} />
    </label>
  );
}

function Option({
  option,
  chosen,
  look,
  onToggle,
}: {
  readonly option: StorefrontOption;
  readonly chosen: ReadonlyArray<string>;
  readonly look: StorefrontLook;
  readonly onToggle: (choice: StorefrontChoice) => void;
}) {
  const id = useId();
  const pick = (choiceId: string) => {
    const choice = option.choices.find((candidate) => candidate.id === choiceId);
    if (choice) onToggle(choice);
  };
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <div className="grid gap-0.5">
        <h3 id={id} dir="auto" className="text-base font-semibold">
          {option.title}
        </h3>
        {option.help ? (
          <p dir="auto" className="text-sm text-muted-foreground">
            {option.help}
          </p>
        ) : null}
      </div>
      {option.multiple ? (
        <div className="grid gap-0.5">
          {option.choices.map((choice) => (
            <Choice
              key={choice.id}
              choice={choice}
              look={look}
              control={
                <Checkbox
                  checked={chosen.includes(choice.id)}
                  onCheckedChange={() => onToggle(choice)}
                />
              }
            />
          ))}
        </div>
      ) : (
        <RadioGroup
          aria-labelledby={id}
          value={chosen[0] ?? ""}
          onValueChange={(value) => pick(String(value))}
        >
          {option.choices.map((choice) => (
            <Choice
              key={choice.id}
              choice={choice}
              look={look}
              control={<Radio value={choice.id} />}
            />
          ))}
        </RadioGroup>
      )}
    </section>
  );
}

export function ConfiguratorOptions({
  storefront,
  selections,
  look,
  onToggle,
}: {
  readonly storefront: Storefront;
  readonly selections: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly look: StorefrontLook;
  readonly onToggle: (option: StorefrontOption, choice: StorefrontChoice) => void;
}) {
  // The order of a shop: how it looks first, the technical questions last.
  return GROUPS.flatMap((group) =>
    storefront.options
      .filter((option) => option.group === group)
      .map((option) => (
        <Option
          key={option.id}
          option={option}
          chosen={selections[option.id] ?? []}
          look={look}
          onToggle={(choice) => onToggle(option, choice)}
        />
      )),
  );
}

/** What will be ordered, as the coding agent will read it. */
export function OrderSummary({
  storefront,
  selections,
  accent,
}: {
  readonly storefront: Storefront;
  readonly selections: Readonly<Record<string, ReadonlyArray<string>>>;
  readonly accent: string;
}) {
  const gt = useGT();
  const effort = configurationEffort(storefront, selections);
  const size = effort < 0.4 ? gt`Small` : effort < 0.72 ? gt`Medium` : gt`Large`;
  return (
    <section aria-label={gt`Your order`} className="grid gap-4">
      <h3 className="text-base font-semibold">
        <T>Your order</T>
      </h3>
      <dl className="grid gap-2 text-sm">
        {storefront.options.map((option) => {
          const labels = option.choices
            .filter(({ id }) => selections[option.id]?.includes(id))
            .map(({ label }) => label);
          return (
            <div key={option.id} className="grid grid-cols-[2fr_3fr] gap-3">
              <dt dir="auto" className="text-muted-foreground">
                {option.title}
              </dt>
              <dd dir="auto">{labels.length > 0 ? labels.join(", ") : <T>Without</T>}</dd>
            </div>
          );
        })}
        <div className="grid grid-cols-[2fr_3fr] gap-3">
          <dt className="text-muted-foreground">
            <T>Scope</T>
          </dt>
          <dd className="flex items-center gap-3">
            <span className="w-14 shrink-0">{size}</span>
            <span aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none"
                style={{ background: accent, transform: `scaleX(${Math.max(0.06, effort)})` }}
              />
            </span>
          </dd>
        </div>
      </dl>
    </section>
  );
}
