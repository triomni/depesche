import { T, useGT } from "gt-react";

import { Button } from "~/components/ui/button";
import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";

/** The empty Depesche chat. The examples show what kind of wish works here. */
export function CustomizationDraftHero({ draftId }: { draftId: DraftId | null }) {
  const gt = useGT();
  const examples = [
    gt`Make my message bubbles green`,
    gt`Add a timer to the top of every chat`,
    gt`Hide the time next to each chat`,
  ];
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center">
      <h1 className="w-full text-center font-normal text-2xl text-foreground tracking-tight sm:text-3xl">
        <T>What should Depesche be like?</T>
      </h1>
      <p className="mt-2 max-w-md text-center text-sm text-muted-foreground">
        <T>
          Say what you want to add or change. It only changes your Depesche, and you can send it to
          friends later.
        </T>
      </p>
      {draftId === null ? null : (
        <div className="pointer-events-auto mt-4 flex flex-wrap justify-center gap-2">
          {examples.map((example) => (
            <Button
              key={example}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => useComposerDraftStore.getState().setPrompt(draftId, example)}
            >
              {example}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
