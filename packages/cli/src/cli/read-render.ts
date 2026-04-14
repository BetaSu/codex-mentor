import type { DatabaseSync } from "node:sqlite";
import type { AbstractEventType } from "@codex-mentor/sqlite-store";
import { buildCallDetail, buildTimelineDisplayRows } from "./timeline-display.js";
import type { ReadCommand } from "./read-command-types.js";

interface PwdSummaryRow {
  pwd: string;
  session_count: number;
  turn_count: number;
  event_count: number;
  last_activity_at: string | null;
}

interface GroupedPwdSummaryRow extends PwdSummaryRow {
  worktrees: PwdSummaryRow[];
}

interface SessionSummaryRow {
  pwd: string | null;
  session_id: string;
  relationship: string;
  agent_role: string | null;
  started_at: string | null;
  ended_at: string | null;
  updated_at: string;
  turn_count: number;
  event_count: number;
}

interface SessionDetailRow {
  pwd: string | null;
  session_id: string;
  relationship: string;
  agent_role: string | null;
  started_at: string | null;
  ended_at: string | null;
  updated_at: string;
}

interface EventRow {
  id: string;
  source_key: string;
  session_id: string;
  timestamp: string | null;
  type: AbstractEventType;
  turn_id: string;
  call_id: string | null;
  source_file_id: number;
  source_line_number: number;
  payload_json: string;
}

interface TurnTimeline {
  turnId: string;
  sessionIds: string[];
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  events: EventRow[];
}

interface TurnSummaryRow {
  turn_id: string;
  session_ids_text: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
  event_count: number;
}

function asRows<T>(rows: unknown): T[] {
  return rows as T[];
}

function displayTimestamp(timestamp: string | null) {
  return timestamp ?? "unknown-time";
}

function formatCompactTimestamp(timestamp: string | null) {
  if (!timestamp) {
    return "unknown-time";
  }

  const match = /T(\d{2}:\d{2}:\d{2})/.exec(timestamp);
  return match?.[1] ?? timestamp;
}

function displayRange(start: string | null, end: string | null) {
  return `${start ?? "unknown"} -> ${end ?? "open"}`;
}

function prettyPrintJson(payloadJson: string) {
  try {
    return JSON.stringify(JSON.parse(payloadJson), null, 2);
  } catch {
    return payloadJson;
  }
}

function formatCompactEventBlock(
  row: {
    anchorEvent: Pick<EventRow, "id" | "timestamp">;
    label: string;
    detail: string | null;
    detailLines: string[];
  },
  baseIndent = "",
) {
  const lines = [`${baseIndent}[${formatCompactTimestamp(row.anchorEvent.timestamp)}][${row.anchorEvent.id}][${row.label}]${
    row.detail ? ` ${row.detail}` : ""
  }`];

  for (const detailLine of row.detailLines) {
    lines.push(`${baseIndent}  ${detailLine}`);
  }

  return lines;
}

function compareActivityDescending(left: string | null, right: string | null) {
  const normalizedLeft = left ?? "";
  const normalizedRight = right ?? "";

  if (normalizedLeft === normalizedRight) {
    return 0;
  }

  return normalizedLeft > normalizedRight ? -1 : 1;
}

function deriveKnownWorktreeParent(
  pwd: string,
  knownPwds: ReadonlySet<string>,
): string | null {
  const marker = `${"/"}.worktrees/`;
  const markerIndex = pwd.indexOf(marker);

  if (markerIndex === -1) {
    return null;
  }

  const candidateParent = pwd.slice(0, markerIndex);
  return knownPwds.has(candidateParent) ? candidateParent : null;
}

function groupPwdSummaries(rows: PwdSummaryRow[]): GroupedPwdSummaryRow[] {
  const knownPwds = new Set(rows.map((row) => row.pwd));
  const rowByPwd = new Map(rows.map((row) => [row.pwd, row] as const));
  const grouped = new Map<string, GroupedPwdSummaryRow>();

  for (const row of rows) {
    const parentPwd = deriveKnownWorktreeParent(row.pwd, knownPwds);

    if (!parentPwd) {
      if (grouped.has(row.pwd)) {
        continue;
      }

      grouped.set(row.pwd, {
        ...row,
        worktrees: [],
      });
      continue;
    }

    const parent =
      grouped.get(parentPwd) ??
      (() => {
        const parentRow = rowByPwd.get(parentPwd);

        if (!parentRow) {
          throw new Error(`Expected known parent pwd for worktree: ${parentPwd}`);
        }

        const created: GroupedPwdSummaryRow = {
          ...parentRow,
          worktrees: [],
        };
        grouped.set(parentPwd, created);
        return created;
      })();

    parent.session_count += row.session_count;
    parent.turn_count += row.turn_count;
    parent.event_count += row.event_count;

    if (
      compareActivityDescending(row.last_activity_at, parent.last_activity_at) < 0
    ) {
      parent.last_activity_at = row.last_activity_at;
    }

    parent.worktrees.push(row);
  }

  const groupedRows = Array.from(grouped.values()).filter((row) => {
    const parentPwd = deriveKnownWorktreeParent(row.pwd, knownPwds);
    return parentPwd === null;
  });

  groupedRows.sort((left, right) => {
    const activityOrder = compareActivityDescending(
      left.last_activity_at,
      right.last_activity_at,
    );

    if (activityOrder !== 0) {
      return activityOrder;
    }

    return left.pwd.localeCompare(right.pwd);
  });

  for (const row of groupedRows) {
    row.worktrees.sort((left, right) => {
      const activityOrder = compareActivityDescending(
        left.last_activity_at,
        right.last_activity_at,
      );

      if (activityOrder !== 0) {
        return activityOrder;
      }

      return left.pwd.localeCompare(right.pwd);
    });
  }

  return groupedRows;
}

function formatWorktreeLabel(parentPwd: string, worktreePwd: string) {
  const prefix = `${parentPwd}/`;

  if (!worktreePwd.startsWith(prefix)) {
    return worktreePwd;
  }

  return worktreePwd.slice(prefix.length);
}

function splitJoinedIds(value: string | null) {
  if (!value) {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function loadPwdSummaries(db: DatabaseSync) {
  const rows = db
    .prepare(
      `
        SELECT
          s.pwd AS pwd,
          COUNT(DISTINCT s.session_id) AS session_count,
          COUNT(DISTINCT e.turn_id) AS turn_count,
          COUNT(e.id) AS event_count,
          MAX(COALESCE(e.timestamp, s.started_at, s.updated_at)) AS last_activity_at
        FROM abstract_sessions s
        LEFT JOIN abstract_events e
          ON e.session_id = s.session_id
        WHERE s.pwd IS NOT NULL
        GROUP BY s.pwd
        ORDER BY last_activity_at DESC, s.pwd ASC
      `,
    )
    .all() as unknown;

  return asRows<PwdSummaryRow>(rows);
}

function loadProjectSummary(db: DatabaseSync, projectPath: string) {
  const row = db
    .prepare(
      `
        SELECT
          s.pwd AS pwd,
          COUNT(DISTINCT s.session_id) AS session_count,
          COUNT(DISTINCT e.turn_id) AS turn_count,
          COUNT(e.id) AS event_count,
          MAX(COALESCE(e.timestamp, s.started_at, s.updated_at)) AS last_activity_at
        FROM abstract_sessions s
        LEFT JOIN abstract_events e
          ON e.session_id = s.session_id
        WHERE s.pwd = ?
        GROUP BY s.pwd
      `,
    )
    .get(projectPath) as unknown;

  const rows = asRows<PwdSummaryRow>(row ? [row] : []);
  return rows[0] ?? null;
}

function loadSessionsForProject(db: DatabaseSync, projectPath: string) {
  const rows = db
    .prepare(
      `
        SELECT
          s.pwd AS pwd,
          s.session_id AS session_id,
          s.relationship AS relationship,
          s.agent_role AS agent_role,
          s.started_at AS started_at,
          s.ended_at AS ended_at,
          s.updated_at AS updated_at,
          COUNT(DISTINCT e.turn_id) AS turn_count,
          COUNT(e.id) AS event_count
        FROM abstract_sessions s
        LEFT JOIN abstract_events e
          ON e.session_id = s.session_id
        WHERE s.pwd = ?
        GROUP BY
          s.pwd,
          s.session_id,
          s.relationship,
          s.agent_role,
          s.started_at,
          s.ended_at,
          s.updated_at
        ORDER BY COALESCE(s.started_at, s.updated_at) ASC, s.session_id ASC
      `,
    )
    .all(projectPath) as unknown;

  return asRows<SessionSummaryRow>(rows);
}

function loadSessionById(db: DatabaseSync, sessionId: string) {
  const row = db
    .prepare(
      `
        SELECT
          pwd,
          session_id,
          relationship,
          agent_role,
          started_at,
          ended_at,
          updated_at
        FROM abstract_sessions
        WHERE session_id = ?
        ORDER BY COALESCE(started_at, updated_at) ASC, id ASC
        LIMIT 1
      `,
    )
    .get(sessionId) as unknown;

  const sessions = asRows<SessionDetailRow>(row ? [row] : []);
  return sessions[0] ?? null;
}

function loadEventsForSession(db: DatabaseSync, sessionId: string) {
  const rows = db
    .prepare(
      `
        SELECT
          id,
          source_key,
          session_id,
          timestamp,
          type,
          turn_id,
          call_id,
          source_file_id,
          source_line_number,
          payload_json
        FROM abstract_events
        WHERE session_id = ?
        ORDER BY COALESCE(timestamp, '') ASC, source_file_id ASC, source_line_number ASC
      `,
    )
    .all(sessionId) as unknown;

  return asRows<EventRow>(rows);
}

function loadTurnSummariesForProject(db: DatabaseSync, projectPath: string) {
  const rows = db
    .prepare(
      `
        SELECT
          e.turn_id,
          GROUP_CONCAT(DISTINCT e.session_id) AS session_ids_text,
          t.first_seen_at,
          t.last_seen_at,
          COUNT(e.id) AS event_count
        FROM abstract_sessions s
        INNER JOIN abstract_events e
          ON e.session_id = s.session_id
        LEFT JOIN abstract_turns t
          ON t.id = e.turn_id
        WHERE s.pwd = ?
        GROUP BY e.turn_id, t.first_seen_at, t.last_seen_at
        ORDER BY
          COALESCE(t.first_seen_at, MIN(COALESCE(e.timestamp, '')), '') ASC,
          e.turn_id ASC
      `,
    )
    .all(projectPath) as unknown;

  return asRows<TurnSummaryRow>(rows);
}

function loadTurnSummariesForSession(db: DatabaseSync, sessionId: string) {
  const rows = db
    .prepare(
      `
        SELECT
          e.turn_id,
          GROUP_CONCAT(DISTINCT e.session_id) AS session_ids_text,
          t.first_seen_at,
          t.last_seen_at,
          COUNT(e.id) AS event_count
        FROM abstract_events e
        LEFT JOIN abstract_turns t
          ON t.id = e.turn_id
        WHERE e.session_id = ?
        GROUP BY e.turn_id, t.first_seen_at, t.last_seen_at
        ORDER BY
          COALESCE(t.first_seen_at, MIN(COALESCE(e.timestamp, '')), '') ASC,
          e.turn_id ASC
      `,
    )
    .all(sessionId) as unknown;

  return asRows<TurnSummaryRow>(rows);
}

function loadEventsForTurn(db: DatabaseSync, turnId: string) {
  const rows = db
    .prepare(
      `
        SELECT
          e.id,
          e.source_key,
          e.session_id,
          e.timestamp,
          e.type,
          e.turn_id,
          e.call_id,
          e.source_file_id,
          e.source_line_number,
          e.payload_json
        FROM abstract_events e
        WHERE e.turn_id = ?
        ORDER BY
          COALESCE(e.timestamp, '') ASC,
          e.source_file_id ASC,
          e.source_line_number ASC
      `,
    )
    .all(turnId) as unknown;

  return asRows<EventRow>(rows);
}

function loadEventById(db: DatabaseSync, eventId: string) {
  const row = db
    .prepare(
      `
        SELECT
          id,
          source_key,
          session_id,
          timestamp,
          type,
          turn_id,
          call_id,
          source_file_id,
          source_line_number,
          payload_json
        FROM abstract_events
        WHERE id = ?
      `,
    )
    .get(eventId) as unknown;

  const events = asRows<EventRow>(row ? [row] : []);
  return events[0] ?? null;
}

function loadEventsForCall(db: DatabaseSync, sessionId: string, callId: string) {
  const rows = db
    .prepare(
      `
        SELECT
          id,
          source_key,
          session_id,
          timestamp,
          type,
          turn_id,
          call_id,
          source_file_id,
          source_line_number,
          payload_json
        FROM abstract_events
        WHERE session_id = ? AND call_id = ?
        ORDER BY
          COALESCE(timestamp, '') ASC,
          source_file_id ASC,
          source_line_number ASC
      `,
    )
    .all(sessionId, callId) as unknown;

  return asRows<EventRow>(rows);
}

function loadTurnTimelineById(db: DatabaseSync, turnId: string) {
  const turnRow = db
    .prepare(
      `
        SELECT
          id,
          first_seen_at,
          last_seen_at
        FROM abstract_turns
        WHERE id = ?
      `,
    )
    .get(turnId) as
    | {
        id: string;
        first_seen_at: string | null;
        last_seen_at: string | null;
      }
    | undefined;

  const events = loadEventsForTurn(db, turnId);

  if (!turnRow && events.length === 0) {
    return null;
  }

  const sessionIds = Array.from(new Set(events.map((event) => event.session_id)));

  return {
    turnId,
    sessionIds,
    firstSeenAt: turnRow?.first_seen_at ?? events[0]?.timestamp ?? null,
    lastSeenAt:
      turnRow?.last_seen_at ??
      events.at(-1)?.timestamp ??
      events[0]?.timestamp ??
      null,
    events,
  } satisfies TurnTimeline;
}

function renderProjectsList(db: DatabaseSync) {
  const rows = groupPwdSummaries(loadPwdSummaries(db));
  const lines = ["Projects", "--------"];

  if (rows.length === 0) {
    lines.push("(empty)");
    return lines.join("\n");
  }

  for (const row of rows) {
    lines.push(row.pwd);
    lines.push(`  sessions: ${row.session_count}`);
    lines.push(`  turns: ${row.turn_count}`);
    lines.push(`  events: ${row.event_count}`);
    lines.push(`  last activity: ${row.last_activity_at ?? "unknown"}`);

    if (row.worktrees.length === 0) {
      continue;
    }

    lines.push("  worktrees:");

    for (const worktree of row.worktrees) {
      lines.push(`    ${formatWorktreeLabel(row.pwd, worktree.pwd)}`);
      lines.push(`      sessions: ${worktree.session_count}`);
      lines.push(`      turns: ${worktree.turn_count}`);
      lines.push(`      events: ${worktree.event_count}`);
      lines.push(`      last activity: ${worktree.last_activity_at ?? "unknown"}`);
    }
  }

  return lines.join("\n");
}

function renderProjectShow(db: DatabaseSync, projectPath: string) {
  const project = loadProjectSummary(db, projectPath);

  if (!project) {
    throw new Error(`Unknown project '${projectPath}'.`);
  }

  return [
    `Project ${project.pwd}`,
    "--------",
    `sessions: ${project.session_count}`,
    `turns: ${project.turn_count}`,
    `events: ${project.event_count}`,
    `last activity: ${project.last_activity_at ?? "unknown"}`,
    "Next:",
    `  codex-mentor sessions list --project ${project.pwd}`,
    `  codex-mentor turns list --project ${project.pwd}`,
  ].join("\n");
}

function renderSessionsList(db: DatabaseSync, projectPath: string) {
  const sessions = loadSessionsForProject(db, projectPath);
  const lines = [`Project: ${projectPath}`, "Sessions", "--------"];

  if (sessions.length === 0) {
    lines.push("(empty)");
    return lines.join("\n");
  }

  for (const session of sessions) {
    lines.push(`Session ${session.session_id} [${session.relationship}]`);
    lines.push(`  agent: ${session.agent_role ?? "unknown"}`);
    lines.push(`  time: ${displayRange(session.started_at, session.ended_at)}`);
    lines.push(`  turns: ${session.turn_count}  events: ${session.event_count}`);
  }

  return lines.join("\n");
}

function renderSessionShow(db: DatabaseSync, sessionId: string) {
  const session = loadSessionById(db, sessionId);

  if (!session) {
    throw new Error(`Unknown session id: ${sessionId}`);
  }

  const events = loadEventsForSession(db, session.session_id);
  const displayRows = buildTimelineDisplayRows(events);
  const lines = [
    `Project: ${session.pwd ?? "unknown"}`,
    "Sessions",
    "--------",
    `Session ${session.session_id} [${session.relationship}]`,
    `  agent: ${session.agent_role ?? "unknown"}`,
    `  time: ${displayRange(session.started_at, session.ended_at)}`,
    `  turns: ${new Set(events.map((event) => event.turn_id)).size}  events: ${events.length}`,
  ];

  for (const row of displayRows) {
    lines.push(...formatCompactEventBlock(row, "  "));
  }

  return lines.join("\n");
}

function renderTurnSummaryLines(turns: TurnSummaryRow[]) {
  const lines: string[] = [];

  for (const turn of turns) {
    lines.push(`Turn ${turn.turn_id}`);
    lines.push(`  session: ${splitJoinedIds(turn.session_ids_text).join(", ")}`);
    lines.push(`  time: ${displayRange(turn.first_seen_at, turn.last_seen_at)}`);
    lines.push(`  events: ${turn.event_count}`);
  }

  return lines;
}

function renderTurnsListForProject(db: DatabaseSync, projectPath: string) {
  const turns = loadTurnSummariesForProject(db, projectPath);
  const lines = [`Project: ${projectPath}`, "Turns", "-----"];

  if (turns.length === 0) {
    lines.push("(empty)");
    return lines.join("\n");
  }

  lines.push(...renderTurnSummaryLines(turns));
  return lines.join("\n");
}

function renderTurnsListForSession(db: DatabaseSync, sessionId: string) {
  const turns = loadTurnSummariesForSession(db, sessionId);
  const lines = [`Session: ${sessionId}`, "Turns", "-----"];

  if (turns.length === 0) {
    lines.push("(empty)");
    return lines.join("\n");
  }

  lines.push(...renderTurnSummaryLines(turns));
  return lines.join("\n");
}

function renderTurnShow(db: DatabaseSync, turnId: string) {
  const turn = loadTurnTimelineById(db, turnId);
  const lines = ["Turns", "-----"];

  if (!turn) {
    throw new Error(`Unknown turn id: ${turnId}`);
  }

  lines.push(`Turn ${turn.turnId}`);
  lines.push(`  session: ${turn.sessionIds.join(", ")}`);
  lines.push(`  time: ${displayRange(turn.firstSeenAt, turn.lastSeenAt)}`);

  for (const row of buildTimelineDisplayRows(turn.events)) {
    lines.push(...formatCompactEventBlock(row, "  "));
  }

  return lines.join("\n");
}

function renderEventShow(db: DatabaseSync, eventId: string) {
  const event = loadEventById(db, eventId);

  if (!event) {
    throw new Error(`Unknown event id: ${eventId}`);
  }

  const lines = [
    `Event ${event.id}`,
    `  time: ${displayTimestamp(event.timestamp)}`,
    `  session: ${event.session_id}`,
    `  turn: ${event.turn_id}`,
    `  type: ${event.type}`,
    `  call_id: ${event.call_id ?? "none"}`,
    `  source_key: ${event.source_key}`,
    "  payload:",
  ];

  for (const line of prettyPrintJson(event.payload_json).split("\n")) {
    lines.push(`    ${line}`);
  }

  if (!event.call_id) {
    return lines.join("\n");
  }

  const callDetail = buildCallDetail(
    event,
    loadEventsForCall(db, event.session_id, event.call_id),
  );

  if (!callDetail) {
    return lines.join("\n");
  }

  lines.push("Call Detail");
  lines.push(`  call_id: ${callDetail.callId}`);
  lines.push(`  session: ${callDetail.sessionId}`);
  lines.push(`  tool: ${callDetail.toolName ?? "unknown"}`);
  lines.push(`  start: ${displayTimestamp(callDetail.startTime)}`);
  lines.push(`  end: ${displayTimestamp(callDetail.endTime)}`);
  lines.push(`  status: ${callDetail.status ?? "unknown"}`);

  if (callDetail.displayEventId) {
    lines.push(`  display_event_id: ${callDetail.displayEventId}`);
  }

  lines.push(`  member_events: ${callDetail.memberRows.length}`);

  for (const row of callDetail.memberRows) {
    lines.push(...formatCompactEventBlock(row, "  "));
  }

  return lines.join("\n");
}

export function renderReadCommand(db: DatabaseSync, command: ReadCommand) {
  switch (command.kind) {
    case "projects-list":
      return renderProjectsList(db);
    case "projects-show":
      return renderProjectShow(db, command.projectPath);
    case "sessions-list":
      return renderSessionsList(db, command.projectPath);
    case "sessions-show":
      return renderSessionShow(db, command.sessionId);
    case "turns-list-project":
      return renderTurnsListForProject(db, command.projectPath);
    case "turns-list-session":
      return renderTurnsListForSession(db, command.sessionId);
    case "turns-show":
      return renderTurnShow(db, command.turnId);
    case "events-show":
      return renderEventShow(db, command.eventId);
    case "help":
      throw new Error("renderReadCommand does not render help topics");
  }
}
