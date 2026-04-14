# codex-mentor

`codex-mentor` is a read-only CLI for indexing and inspecting local Codex activity.

It scans raw Codex session logs from `~/.codex/sessions`, builds a local SQLite index, and lets you drill into activity by project, session, turn, and event.

## What It Does

- Indexes local Codex JSONL session logs into SQLite
- Preserves raw log evidence while projecting higher-level views
- Lets you browse activity by working directory, conversation thread, request/response cycle, and individual event
- Shows compact timelines and detailed event payloads from one CLI

## Install

```bash
npm i -g codex-mentor
```

Requires Node `>=22.13.0`.

## Quick Start

```bash
codex-mentor projects list
codex-mentor projects show "$PWD"
codex-mentor sessions list --project "$PWD"
codex-mentor sessions show <session_id>
codex-mentor turns show <turn_id>
codex-mentor events show <event_id>
```

`codex-mentor` reads from the indexed SQLite view. If no healthy writer is running, it starts `codex-mentor-sync` automatically and waits for a fresh index before reading.

## Core Concepts

- `project`: a working directory containing indexed Codex activity
- `session`: one conversation thread inside a project
- `turn`: one request/response cycle derived from events; a turn can span multiple sessions when subagents are involved
- `event`: one indexed log record; the smallest drill-down unit

## Runtime Defaults

- Runtime home: `~/.codex-mentor`
- Database path: `~/.codex-mentor/codex-mentor.sqlite`
- Sessions root: `~/.codex/sessions`

You can override them with flags or environment variables:

- `--home <path>` or `CODEX_MENTOR_HOME`
- `--db <path>` or `CODEX_MENTOR_DB_PATH`
- `--sessions-root <path>` or `CODEX_MENTOR_SESSIONS_ROOT`

## Reader And Writer Commands

Read commands:

```bash
codex-mentor --help
codex-mentor projects list
codex-mentor projects show /path/to/project
codex-mentor sessions list --project /path/to/project
codex-mentor sessions show <session_id>
codex-mentor turns list --session <session_id>
codex-mentor turns show <turn_id>
codex-mentor events show <event_id>
```

Sync commands:

```bash
codex-mentor-sync start
codex-mentor-sync run
codex-mentor-sync status
codex-mentor-sync stop
```

## Repository Layout

This repository is a pnpm workspace monorepo. The published package is `codex-mentor`; the other packages provide the ingestion and indexing pipeline behind it.

| Package | Responsibility |
| --- | --- |
| `codex-mentor` | Published CLI for browsing indexed Codex activity |
| `@codex-mentor/codex-raw-types` | Raw JSONL parsing, session discovery, and corpus scanning |
| `@codex-mentor/sqlite-store` | Shared SQLite schema, repositories, and runtime path resolution |
| `@codex-mentor/codex-scan-raw-log` | Raw log polling and ingestion into SQLite |
| `@codex-mentor/codex-adapter` | Projection from raw SQLite records into abstract project/session/turn/event views |

## Local Development

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

Common workspace commands:

```bash
pnpm scan:corpus
pnpm scan:raw-log
pnpm cli -- --help
pnpm link:global
```

After `pnpm link:global`, the global `codex-mentor` command points at your local workspace build. Re-run `pnpm build` after code changes before validating from another directory.
