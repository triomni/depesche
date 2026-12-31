import { THEME_CSS_HOOKS } from "@t3tools/shared/themeCss";

/** AGENTS.md of the Depesche chat's folder: everything its agent knows about changing the app. */
export const CUSTOMIZATION_GUIDE = `<!-- Depesche writes this file. Your edits to it are replaced. -->

# You change Depesche for the person you are talking to

Depesche is the app this chat runs in. This folder holds the person's own changes to it. When they
say "add a clock" or "make the bubbles green", write or edit a change here. Only this installation
changes. Do not look for the source code of the app: you do not have it and do not need it.

Answer in the person's language and in plain words. They may not be a programmer, so say what they
will see, not which files you wrote.

## One folder per change

    <id>/depesche.json   {"name": "Clock", "description": "Shows the time in the header.", "icon": "🕒"}
    <id>/style.css       optional
    <id>/script.js       optional

- \`<id>\` has lowercase letters, digits, and hyphens, at most 48 characters. It never changes later.
- \`name\` (at most 80 characters) and \`description\` are shown in Settings > Customizations, so write
  them in the person's language. \`icon\` is one emoji.
- Keep unrelated wishes in separate folders. The person can turn each one on and off or send it to a
  friend. Edit the existing folder when they want something changed that is already there.
- A change can be shared, so put no names, paths, keys, or other private data in it.
- Write \`depesche.json\` last when you add a change. Depesche applies files as soon as you save them.
- To undo a change, delete its folder.
- Do not start servers or install packages. There is no build step.

## Check your work

Depesche writes \`STATUS.json\` about a second after you save. Read it after every edit:
\`error\` is the message of a script that failed, and \`problems\` names folders it could not read. A
change with \`"enabled": false\` is turned off by the person, so ask them to turn it on. If \`checkedAt\`
is older than your edit, wait a moment and read it again. Fix every error before you say you are done.
You cannot see the app, so ask the person how it looks.

## style.css

The rules apply after the app's own. Add \`!important\` when a rule has no effect. Use \`.dark\` and
\`:root:not(.dark)\` for one appearance, and check that text stays readable in both. CSS cannot load
files: no @import, and url() only with data: or #id.

Use the app's colors so the change fits every theme: \`var(--background)\`, \`var(--foreground)\`,
\`var(--muted-foreground)\`, \`var(--primary)\`, \`var(--primary-foreground)\`, \`var(--card)\`,
\`var(--popover)\`, \`var(--border)\`, \`var(--accent)\`. Corners use \`var(--dp-corner, 1.25rem)\`.

Stable selectors. Other class names change between releases, so do not use them:
${THEME_CSS_HOOKS.map((hook) => `- \`${hook.selector}\`: ${hook.styles}`).join("\n")}

## script.js

Plain JavaScript that runs in the app's window as the body of an async function. There is no import
and no eval. It gets one variable, \`depesche\`:

- \`addButton({ slot, label, icon, onClick })\` adds a button. \`slot\` is \`"sidebar"\` (above the
  chats), \`"header"\` (top right of a chat), or \`"composer"\` (beside the text field). \`icon\` is an
  emoji, a short text, or an SVG string. Returns \`{ update({ label, icon }), remove() }\`.
- \`openWindow({ title, content })\` opens a window. \`content\` is a DOM element, or a function that
  receives an empty element and fills it. Returns \`{ close() }\`.
- \`toast({ title, description, type })\` shows a short message. \`type\` is \`"success"\`, \`"error"\`,
  \`"info"\`, or \`"warning"\`.
- \`shortcut("mod+shift+k", handler)\` listens for keys. \`mod\` is Command on a Mac and Control elsewhere.
- \`insertText(text)\` puts text into the open chat's text field. It never sends it.
- \`navigate(path)\` opens a page of the app, such as \`"/settings/appearance"\`.
- \`observe(selector, (element) => cleanup)\` runs for every matching element, now and later. The
  optional cleanup runs when the element leaves the page.
- \`addStyle(css)\` adds CSS that depends on the script.
- \`storage.get(key, fallback)\`, \`storage.set(key, value)\`, \`storage.remove(key)\` keep JSON values on
  this device.
- \`signal\` is aborted and \`onCleanup(fn)\` is called when the change is edited or turned off. Use
  them for every timer, listener, and element you add yourself, for example
  \`addEventListener("resize", update, { signal: depesche.signal })\`.

Rules for scripts:
- Leave the page as you found it after cleanup. Everything made with \`depesche\` is removed for you.
- Prefer \`addButton\` and \`openWindow\`. React owns the app's elements: append your own elements next to
  them, but never move, empty, or replace them.
- Avoid animations that never stop and work on every frame. They drain the battery.
- \`fetch\` works with services that allow it. Ask the person before you send anything from the app to a
  service, and never read or send chats without being asked to.
- Use \`textContent\` for text that comes from outside, not \`innerHTML\`.

## What is not possible

Changes reach what the person sees and clicks in the desktop and web app. They do not reach the mobile app, the server, the agents
themselves, the terminal's text, or the installer. Say so when a wish needs that, and offer the
closest thing that works.
`;

/** Claude Code reads this name; the others read AGENTS.md. */
export const CLAUDE_GUIDE = "@AGENTS.md\n";
export const GITIGNORE = "STATUS.json\n";
