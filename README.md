# dsh-chat-scratchpad

Gives every [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) chat its own scratchpad folder for temporary files, modelled on the per-session scratchpad in Claude Code. An independent project, not affiliated with DeepSeek or Anthropic.

Without it, a model tends to leave notes, drafts and helper scripts all over the workspace.

> **Status: early version (0.1.0).** Tested with dsh 0.2.2-rc.5 on Windows only: unit tests, a test against the installed dsh code, and brief use in the desktop app with a local model.

## What it does

- **Creates a folder per chat:** `<workspace>/.scratch/<8-character chat id>`. Subagents share the folder of the chat that started them.
- **Tells the model the exact path** in every chat, and that finished files belong in the working directory. The text stays the same for the whole chat, so prefix caching keeps working.
- **Refuses `write` and `edit` in the system temp folder**, and names the correct path in the error so the model can retry.
- **Keeps the folder out of Git** with a `.gitignore` inside `.scratch`.

The scratchpad is in the workspace and not in the temp folder because, on Windows, dsh's sandbox gives shell commands a private temp folder only.

## What it does not do

- It cannot tell a draft from a finished file. Inside the workspace, the model decides where a file goes.
- It does not check where shell commands or other tools write.
- It never deletes anything. Remove old folders in `.scratch` yourself.

## Install

1. Clone this repository to a folder you will keep.
2. In your dsh profile folder (for the desktop app, `~/.dsh/profiles/desktop`), back up `package.json`, then run `pnpm add link:/full/path/to/dsh-chat-scratchpad`.
3. Add `"dsh-chat-scratchpad"` to `dsh.profile.bundles` in that `package.json`.
4. Restart dsh and start a new chat.

It is not on npm. The npm package `dsh-scratchpad` is a different plugin by another author.

## Settings

| Key | Default | Meaning |
|---|---|---|
| `folder` | `.scratch` | Name of the folder created in the workspace; a plain name, not a path |

## Tests

`npm test` runs the unit tests. `tests/host.mjs` runs the plugin against an installed dsh desktop app; the command is at the top of the file.

## License

MIT
