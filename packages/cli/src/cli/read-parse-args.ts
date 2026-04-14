import type {
  ParsedReadCliArgs,
  ReadCommand,
  ResourceName,
} from "./read-command-types.js";

const RESOURCE_NAMES = new Set<ResourceName>([
  "projects",
  "sessions",
  "turns",
  "events",
]);

interface ExtractedArgs {
  runtimeHome: string | undefined;
  databasePath: string | undefined;
  sessionsRoot: string | undefined;
  positionals: string[];
}

function extractArgs(argv: string[]): ExtractedArgs {
  const positionals: string[] = [];
  let runtimeHome: string | undefined;
  let databasePath: string | undefined;
  let sessionsRoot: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (!arg) {
      continue;
    }

    if (arg === "--") {
      continue;
    }

    if (arg === "--db") {
      databasePath = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    if (arg === "--home") {
      runtimeHome = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    if (arg === "--sessions-root") {
      sessionsRoot = argv[index + 1] ?? undefined;
      index += 1;
      continue;
    }

    positionals.push(arg);
  }

  return {
    runtimeHome,
    databasePath,
    sessionsRoot,
    positionals,
  };
}

function isHelpFlag(value: string | undefined) {
  return value === "-h" || value === "--help";
}

function asResourceName(value: string | undefined): ResourceName | null {
  if (!value || !RESOURCE_NAMES.has(value as ResourceName)) {
    return null;
  }

  return value as ResourceName;
}

function parseProjectsCommand(rest: string[]): ReadCommand {
  const [action, ...tail] = rest;

  if (!action || isHelpFlag(action)) {
    return { kind: "help", topic: "projects" };
  }

  if (action === "list") {
    return { kind: "projects-list" };
  }

  if (action === "show") {
    const projectPath = tail[0];

    if (!projectPath) {
      throw new Error(
        "Missing required argument <project_path>. See: codex-mentor projects --help",
      );
    }

    return {
      kind: "projects-show",
      projectPath,
    };
  }

  throw new Error(
    `Unknown action '${action}' for resource 'projects'. See: codex-mentor projects --help`,
  );
}

function parseSessionsCommand(rest: string[]): ReadCommand {
  const [action, ...tail] = rest;

  if (!action || isHelpFlag(action)) {
    return { kind: "help", topic: "sessions" };
  }

  if (action === "list") {
    const projectFlagIndex = tail.indexOf("--project");
    const projectPath =
      projectFlagIndex === -1 ? undefined : tail[projectFlagIndex + 1];

    if (!projectPath) {
      throw new Error(
        "Missing required flag --project <project_path>. See: codex-mentor sessions --help",
      );
    }

    return {
      kind: "sessions-list",
      projectPath,
    };
  }

  if (action === "show") {
    const sessionId = tail[0];

    if (!sessionId) {
      throw new Error(
        "Missing required argument <session_id>. See: codex-mentor sessions --help",
      );
    }

    return {
      kind: "sessions-show",
      sessionId,
    };
  }

  throw new Error(
    `Unknown action '${action}' for resource 'sessions'. See: codex-mentor sessions --help`,
  );
}

function parseTurnsCommand(rest: string[]): ReadCommand {
  const [action, ...tail] = rest;

  if (!action || isHelpFlag(action)) {
    return { kind: "help", topic: "turns" };
  }

  if (action === "list") {
    const projectFlagIndex = tail.indexOf("--project");
    const sessionFlagIndex = tail.indexOf("--session");
    const projectPath =
      projectFlagIndex === -1 ? undefined : tail[projectFlagIndex + 1];
    const sessionId =
      sessionFlagIndex === -1 ? undefined : tail[sessionFlagIndex + 1];

    if (Boolean(projectPath) === Boolean(sessionId)) {
      throw new Error(
        "Expected exactly one of --project <project_path> or --session <session_id>. See: codex-mentor turns --help",
      );
    }

    if (projectPath) {
      return {
        kind: "turns-list-project",
        projectPath,
      };
    }

    if (!sessionId) {
      throw new Error(
        "Expected exactly one of --project <project_path> or --session <session_id>. See: codex-mentor turns --help",
      );
    }

    return {
      kind: "turns-list-session",
      sessionId,
    };
  }

  if (action === "show") {
    const turnId = tail[0];

    if (!turnId) {
      throw new Error(
        "Missing required argument <turn_id>. See: codex-mentor turns --help",
      );
    }

    return {
      kind: "turns-show",
      turnId,
    };
  }

  throw new Error(
    `Unknown action '${action}' for resource 'turns'. See: codex-mentor turns --help`,
  );
}

function parseEventsCommand(rest: string[]): ReadCommand {
  const [action, ...tail] = rest;

  if (!action || isHelpFlag(action)) {
    return { kind: "help", topic: "events" };
  }

  if (action === "show") {
    const eventId = tail[0];

    if (!eventId) {
      throw new Error(
        "Missing required argument <event_id>. See: codex-mentor events --help",
      );
    }

    return {
      kind: "events-show",
      eventId,
    };
  }

  throw new Error(
    `Unknown action '${action}' for resource 'events'. See: codex-mentor events --help`,
  );
}

export function parseReadCliArgs(argv: string[]): ParsedReadCliArgs {
  const extracted = extractArgs(argv);
  const [resourceToken, ...rest] = extracted.positionals;

  if (!resourceToken || isHelpFlag(resourceToken)) {
    return {
      command: { kind: "help", topic: "root" },
      runtimeHome: extracted.runtimeHome,
      databasePath: extracted.databasePath,
      sessionsRoot: extracted.sessionsRoot,
    };
  }

  const resource = asResourceName(resourceToken);

  if (!resource) {
    throw new Error(`Unknown resource '${resourceToken}'. See: codex-mentor --help`);
  }

  const command =
    resource === "projects"
      ? parseProjectsCommand(rest)
      : resource === "sessions"
        ? parseSessionsCommand(rest)
        : resource === "turns"
          ? parseTurnsCommand(rest)
          : parseEventsCommand(rest);

  return {
    command,
    runtimeHome: extracted.runtimeHome,
    databasePath: extracted.databasePath,
    sessionsRoot: extracted.sessionsRoot,
  };
}
