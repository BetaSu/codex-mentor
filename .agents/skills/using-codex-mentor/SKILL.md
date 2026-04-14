---
name: using-codex-mentor
description: Use when inspecting local Codex project, session, turn, or event history through the codex-mentor CLI in this repository
---

# Using codex-mentor

## Overview

`codex-mentor` is the read-only CLI in this repo for indexed Codex activity. Prefer it over ad hoc SQLite queries because it ensures a healthy `codex-mentor-sync` writer and waits for a fresh index before reading.

Run from the repo root with `pnpm exec codex-mentor ...`.

## When to Use

- Need to answer what happened in a Codex project, session, turn, or event
- Need a compact timeline before drilling into raw payload details
- Need to inspect local `~/.codex/sessions` data without parsing JSONL by hand

Do not use this skill for writes. `codex-mentor` only reads indexed data.

## Mental Model

- `project`: a working directory with indexed Codex activity
- `session`: one conversation thread inside a project
- `turn`: one request/response cycle; can span sessions when subagents are involved
- `event`: the smallest indexed record

Use the CLI as a drill-down:

1. `pnpm exec codex-mentor projects list`
2. `pnpm exec codex-mentor projects show "$PWD"`
3. `pnpm exec codex-mentor sessions list --project "$PWD"`
4. `pnpm exec codex-mentor sessions show <session_id>`
5. `pnpm exec codex-mentor turns list --session <session_id>`
6. `pnpm exec codex-mentor turns show <turn_id>`
7. `pnpm exec codex-mentor events show <event_id>`

## Pick the Right Command

- Need all active workdirs: `projects list`
- Need a project summary and next-step IDs: `projects show <project_path>`
- Need session IDs under one project: `sessions list --project <project_path>`
- Need a compact event timeline for one thread: `sessions show <session_id>`
- Need request/response summaries: `turns list --project <project_path>` or `turns list --session <session_id>`
- Need one turn timeline: `turns show <turn_id>`
- Need exact `payload_json`, `source_key`, or derived call detail: `events show <event_id>`

## Runtime Overrides

- Runtime home: `--home <path>` or `CODEX_MENTOR_HOME`
- Database path: `--db <path>` or `CODEX_MENTOR_DB_PATH`
- Sessions root: `--sessions-root <path>` or `CODEX_MENTOR_SESSIONS_ROOT`
- Default runtime home: `~/.codex-mentor`
- Default database: `~/.codex-mentor/codex-mentor.sqlite`
- Default sessions root: `~/.codex/sessions`

`codex-mentor` auto-starts `codex-mentor-sync` when no healthy writer is running. Use `pnpm exec codex-mentor-sync status` when you need to inspect sync state explicitly.

## Troubleshooting

- Empty or stale data: run `pnpm exec codex-mentor-sync status`
- Need root help: run `pnpm exec codex-mentor --help`
- After incompatible local schema changes, rebuild the SQLite view:

```bash
rm ~/.codex-mentor/codex-mentor.sqlite
pnpm exec codex-mentor projects list
```

If you are using a custom `--db` path or `CODEX_MENTOR_DB_PATH`, remove that database file instead.
