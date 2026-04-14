import type { ResourceName } from "./read-command-types.js";

function renderRootHelp() {
  return [
    "Usage:",
    "  codex-mentor <resource> <action> [options]",
    "",
    "Runtime options:",
    "  --home <path>           Root directory for codex-mentor runtime state.",
    "  --db <path>             Override the SQLite database path.",
    "  --sessions-root <path>  Override the Codex raw sessions root.",
    "",
    "Concepts:",
    "  project  A working directory containing indexed Codex activity.",
    "  session  A conversation thread. A project usually has many sessions.",
    "  turn     One request/response cycle derived from events.",
    "           A turn may span multiple sessions when subagents are involved.",
    "  event    One indexed log record. Events are the smallest drill-down unit.",
    "",
    "Resources:",
    "  projects   Browse indexed projects",
    "  sessions   Browse session summaries and details",
    "  turns      Browse turn summaries and details",
    "  events     Inspect raw event details and call drill-down",
    "",
    "Examples:",
    "  codex-mentor projects list",
    "  codex-mentor projects show /path/to/project",
    "  codex-mentor sessions list --project /path/to/project",
    "  codex-mentor sessions show <session_id>",
    "  codex-mentor turns list --session <session_id>",
    "  codex-mentor events show <event_id>",
    "",
    "Sync behavior:",
    "  codex-mentor reads the indexed SQLite view.",
    "  If no healthy writer is running, it starts codex-mentor-sync automatically.",
    "  Reads wait for a fresh index before opening the database.",
  ].join("\n");
}

function renderProjectsHelp() {
  return [
    "Usage:",
    "  codex-mentor projects list [--home <path>] [--db <path>] [--sessions-root <path>]",
    "  codex-mentor projects show <project_path> [--home <path>] [--db <path>] [--sessions-root <path>]",
    "",
    "Projects are working directories that contain indexed Codex activity.",
    "Use sessions list --project <project_path> to inspect conversation threads.",
  ].join("\n");
}

function renderSessionsHelp() {
  return [
    "Usage:",
    "  codex-mentor sessions list --project <project_path> [--home <path>] [--db <path>] [--sessions-root <path>]",
    "  codex-mentor sessions show <session_id> [--home <path>] [--db <path>] [--sessions-root <path>]",
    "",
    "Sessions are conversation threads within a project.",
    "Use turns list --session <session_id> to inspect turn summaries.",
  ].join("\n");
}

function renderTurnsHelp() {
  return [
    "Usage:",
    "  codex-mentor turns list --project <project_path> [--home <path>] [--db <path>] [--sessions-root <path>]",
    "  codex-mentor turns list --session <session_id> [--home <path>] [--db <path>] [--sessions-root <path>]",
    "  codex-mentor turns show <turn_id> [--home <path>] [--db <path>] [--sessions-root <path>]",
    "",
    "Turns are request/response cycles derived from indexed events.",
    "A turn may include activity from multiple sessions when subagents are involved.",
  ].join("\n");
}

function renderEventsHelp() {
  return [
    "Usage:",
    "  codex-mentor events show <event_id> [--home <path>] [--db <path>] [--sessions-root <path>]",
    "",
    "Events are the raw indexed records behind sessions, turns, and tool calls.",
    "Use the event id from a timeline to drill into payload and call details.",
  ].join("\n");
}

export function renderHelp(topic: "root" | ResourceName) {
  switch (topic) {
    case "root":
      return renderRootHelp();
    case "projects":
      return renderProjectsHelp();
    case "sessions":
      return renderSessionsHelp();
    case "turns":
      return renderTurnsHelp();
    case "events":
      return renderEventsHelp();
  }
}
