export type ResourceName = "projects" | "sessions" | "turns" | "events";

export interface RuntimeOptions {
  runtimeHome: string | undefined;
  databasePath: string | undefined;
  sessionsRoot: string | undefined;
}

export type ReadCommand =
  | { kind: "help"; topic: "root" | ResourceName }
  | { kind: "projects-list" }
  | { kind: "projects-show"; projectPath: string }
  | { kind: "sessions-list"; projectPath: string }
  | { kind: "sessions-show"; sessionId: string }
  | { kind: "turns-list-project"; projectPath: string }
  | { kind: "turns-list-session"; sessionId: string }
  | { kind: "turns-show"; turnId: string }
  | { kind: "events-show"; eventId: string };

export interface ParsedReadCliArgs extends RuntimeOptions {
  command: ReadCommand;
}
