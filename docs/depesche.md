# Working on Depesche

Depesche is a desktop app for macOS and Windows: T3 Code's engine with the look of a messenger and its own dictation. This page holds what the fork adds and what the T3 Code guides get wrong for it.

## Start

The tools come with the repository, so put them on the path first. `node --version` must match `engines.node` in `package.json`.

```bash
pnpm install
export PATH="$PWD/node_modules/.bin:$PATH"
vp run dev --home-dir /tmp/depesche-dev
```

Open the `pairingUrl` it prints. The `Replay (dev)` provider answers for free, so no account is needed. Never use `~/.depesche` as the home of a development build: it holds the real chats.

## Where things are

| What                     | Where                                                                                                                                                                                                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Look, wallpapers, motion | `apps/web/src/depesche/`: `chatStyle.ts` stores the settings and sets the attributes on `<html>` that `depesche.css` reads                                                                                                                                                                         |
| Settings for the look    | `ChatStyleSettings.tsx`, shown in Settings → Appearance                                                                                                                                                                                                                                            |
| Chat list                | `components/Sidebar.tsx`, `components/sidebar/SidebarThreadRow.tsx`, `ChatFolderTabs.tsx`, `ThreadAvatar.tsx`                                                                                                                                                                                      |
| Messages                 | `components/chat/MessagesTimeline.tsx`, `TimelineAssistantRows.tsx`, `TimelineUserMessageRow.tsx`, `BubbleStamp.tsx`                                                                                                                                                                               |
| Changes made by the user | `apps/web/src/depesche/customizations/` runs them, `apps/server/src/customizations/` stores them; `guide.ts` there is what the agent reads                                                                                                                                                         |
| Websplainer              | `apps/web/src/depesche/websplainer/` (shop, order animation, tracking), its `page/` draws the product pages in a sandboxed frame, `apps/server/src/websplainer/` stores products and orders and reads the progress from the chat, `packages/shared/src/websplainer.ts` checks what the model wrote |
| Color themes             | `packages/shared/src/themePalettes.ts`                                                                                                                                                                                                                                                             |
| Speech recognition       | `apps/server/src/speech/tinyasr/`                                                                                                                                                                                                                                                                  |
| Shortening dictations    | `apps/server/src/speech/compact/`, trained in `tools/dictation-tagger/`                                                                                                                                                                                                                            |
| Icons                    | `scripts/generate-brand-icons.mjs` writes `assets/`                                                                                                                                                                                                                                                |
| Installers               | `scripts/build-desktop-artifact.ts`, `apps/desktop/resources/installer.nsh`                                                                                                                                                                                                                        |

`git diff b45d39ed HEAD` shows everything the fork changed; that commit is the plain T3 Code import.

## Design rules

- One corner radius and one spacing grid. Use the `--dp-*` variables in `depesche.css`, not new values.
- There are two modes, set by `look`. In Depesche mode everything floats on one flat wallpaper: chat list, title, composer, panels. Clean mode is one plain sheet: no wallpaper, avatars, shadows or capsules, and color only for what is new or can be pressed.
- Flat colors in both. No gradients, gloss, glass or soft shadows as decoration, and no hover effects that move things.
- Check light and dark, `look: "clean"`, `list: "cards"`, and reduced motion.
- Windows draws its window buttons over the top right corner of the page. The `.wco` class on `<html>` marks that; nothing clickable may sit there. A Mac does not show the problem.
- Motion answers an action and then stops. No animation repaints forever.
- The shortener may only remove words. It must keep every negation, number and condition.

## Before a commit

```bash
vp run check
vp run i18n:check
(cd apps/web && vp test run --project unit src/depesche src/components/chat src/components/sidebar)
(cd apps/server && vp test run src/speech src/websplainer)
(cd packages/shared && vp test run src/websplainer.test.ts)
```

New interface text needs `vp run i18n:generate` in `apps/web`. Two contrast tests in `apps/mobile/src/lib/mobileTheme.test.ts` fail for the Depesche themes; the mobile app is not built here.

## Release

Commit and publish only when the owner asks. The repository is public: no names, home paths or keys in code, notes or installers.

1. `node .github/scripts/set-release-version.cjs <version>`, and the placeholder in `.github/ISSUE_TEMPLATE/bug_report.yml`.
2. Commit, then build one after the other; the builds share a lock:

   ```bash
   export RUSTFLAGS="--remap-path-prefix=$HOME/.cargo=/cargo --remap-path-prefix=$PWD=/depesche --remap-path-prefix=$HOME/.rustup=/rustup"
   vp run dist:desktop:dmg:arm64
   T3CODE_DESKTOP_SKIP_BUILD=1 vp run dist:desktop:dmg:x64
   T3CODE_DESKTOP_SKIP_BUILD=1 T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR=1 vp run dist:desktop:win:x64
   ```

3. Unpack the installers and search them for the home path. Start the Mac app once with a separate `HOME` and `T3CODE_HOME`, and `--use-mock-keychain`.
4. Push, create the release `v<version>` as a draft with the two `.dmg` and the `.exe`, compare the checksums, then publish it.

On Windows leave out `T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR`. On a Mac it takes the helper from `native/resource-monitor/target/x86_64-pc-windows-msvc/release/`, which must be cross-compiled first with [llvm-mingw](https://github.com/mstorsjo/llvm-mingw) on the path:

```bash
cd native/resource-monitor
CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER=x86_64-w64-mingw32-clang \
RUSTFLAGS="-C target-feature=+crt-static $RUSTFLAGS" \
cargo build --locked --release --target x86_64-pc-windows-gnullvm
mkdir -p target/x86_64-pc-windows-msvc/release
cp target/x86_64-pc-windows-gnullvm/release/*.exe target/x86_64-pc-windows-msvc/release/
```

A Mac cannot test the Windows app. Say so instead of claiming it works.

## Taking changes from T3 Code

The history starts at an import, so `git merge upstream/main` finds no common ancestor. Fetch https://github.com/pingdotgg/t3code, then apply the diff between `54edf6af` and the wanted commit with `git apply --3way`. Keep Depesche's name, data folder, switched-off usage data and switched-off updates.
