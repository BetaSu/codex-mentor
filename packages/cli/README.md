# codex-mentor

`codex-mentor` is a global CLI for inspecting local Codex project, session, turn, and event history.

## Install

```bash
npm i -g codex-mentor
```

Requires Node `>=22.13.0`.

## Usage

```bash
codex-mentor projects list
codex-mentor projects show "$PWD"
codex-mentor sessions list --project "$PWD"
codex-mentor turns show <turn_id>
codex-mentor events show <event_id>
```

The CLI manages its local runtime state under `~/.codex-mentor/` by default. Most users do not need to manage the database files directly.

## Local Development

From the monorepo root:

```bash
pnpm install
pnpm build
pnpm link:global
```

After that, the global `codex-mentor` command points at your local workspace build. Re-run `pnpm build` after code changes, then validate from any project directory.
