<p align="center">
  <img src="./assets/prod/logo.svg" width="96" height="96" alt="Depesche" />
</p>

<h1 align="center">Depesche</h1>

<p align="center">A messenger for your coding agents.</p>

<p align="center">
  <img src="./docs/images/depesche-dark.jpg" width="820" alt="Depesche with a chat list on the left and an open conversation" />
</p>

An unofficial fork based on the T3 Code source code. Depesche is not affiliated with, endorsed by, or supported by T3 Tools or Telegram.

Depesche turns the threads of your coding agents into chats: a chat list with previews, bubbles with tails, wallpapers, folders and accent colors you can change in **Settings → Appearance**. If you prefer less, the **Clean** mode there leaves only your chats and the text. It runs Claude Code, Codex, OpenCode and the other agents T3 Code supports.

## Websplainer

Type `/websplainer` and an idea. A small model designs a product page for it, with working previews you can configure like in a shop. Nothing is built until you press **Buy**. Then your coding agent gets the complete specification, and you follow the order until the finished product arrives. See [the guide](./docs/user/websplainer.md).

## Dictation

- **Recognition** uses [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR), Telegram's small speech model, on your own machine. The first use downloads about 104 MB.
- **Shorten dictations** runs a keep-or-delete model that ships with the app. It drops empty words and applies what you took back ("blue, no, green"). It can only leave words out, never write new ones, and a second check keeps every negation, number and condition. German and English. See [tools/dictation-tagger](./tools/dictation-tagger/README.md).

## Build

You need the Node version in `package.json` and pnpm.

```bash
pnpm install
vp run dist:desktop:dmg:arm64   # macOS, Apple silicon
vp run dist:desktop:dmg:x64     # macOS, Intel
vp run dist:desktop:win:x64     # Windows
```

Depesche keeps its data in `~/.depesche`, apart from any T3 Code installation. It sends no usage data and has no automatic updates.

The installers are not signed. macOS and Windows warn about them on the first launch. After you install a newer build, macOS also asks once whether it may use the keychain entry `depesche Safe Storage`; Depesche waits on its start screen until you answer.

The Windows build is new and only lightly tested; the Intel build has only been started through Rosetta. The mobile apps, the website and the hosted services in this repository are T3 Code's; Depesche neither builds nor runs them.

## Development

```bash
vp run dev --home-dir /tmp/depesche-dev   # keeps your real chats out of it
vp run check
```

Most of the fork lives in [`apps/web/src/depesche`](./apps/web/src/depesche) and [`tools/dictation-tagger`](./tools/dictation-tagger). Start with [Working on Depesche](./docs/depesche.md) and [CONTRIBUTING.md](./CONTRIBUTING.md). T3 Code's own release workflows are parked in [`.github/upstream-workflows`](./.github/upstream-workflows), where GitHub does not run them.

## License

The code is [MIT licensed](./LICENSE), with the copyright of the T3 Code authors. T3 Code's name and logos belong to T3 Tools; see [TRADEMARK.md](./TRADEMARK.md). TinyASR is Apache-2.0.
