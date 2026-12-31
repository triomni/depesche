# Contributing

Depesche is an unofficial fork of [T3 Code](https://github.com/pingdotgg/t3code), kept in spare time.
Bug reports and small, focused pull requests are welcome.

- **Is it a Depesche problem?** Look, dictation, installers and anything under `src/depesche` belong
  here. If the same thing happens in T3 Code, its authors have their own rules for reports.
- **Bugs:** say what you did, what happened, your version and your system. Remove names, paths and
  keys from logs and screenshots.
- **Larger changes:** open an issue first.

## One problem

A pull request solves one problem. Split independent fixes.

## Before a pull request

```bash
vp run check       # format, lint, types
vp run i18n:check  # translations
```

Run the tests next to the files you changed with `vp test run <files>` inside the package. The code
rules are in [AGENTS.md](./AGENTS.md). Never point a development build at your real data: pass
`--home-dir` with an empty folder.
