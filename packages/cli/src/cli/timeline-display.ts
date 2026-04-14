export interface TimelineEventRow {
  id: string;
  source_key: string;
  session_id: string;
  timestamp: string | null;
  type: "message" | "invocation" | "usage" | "state" | "artifact" | "unknown";
  turn_id: string;
  call_id: string | null;
  source_file_id: number;
  source_line_number: number;
  payload_json: string;
}

export interface TimelineDisplayRow {
  anchorEvent: TimelineEventRow;
  sourceEvents: TimelineEventRow[];
  label: string;
  detail: string | null;
  detailLines: string[];
  summary: string;
}

export interface CallDetail {
  callId: string;
  sessionId: string;
  toolName: string | null;
  startTime: string | null;
  endTime: string | null;
  status: string | null;
  displayEventId: string | null;
  memberRows: TimelineDisplayRow[];
}

interface TokenUsageSnapshot {
  input: number;
  cached: number;
  output: number;
  reasoning: number;
  total: number;
  ctx: number | null;
}

interface DisplayDescriptor {
  label: string;
  detail: string | null;
  detailLines: string[];
  summary: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    return null;
  }

  return value;
}

function parsePayload(payloadJson: string) {
  try {
    return asRecord(JSON.parse(payloadJson));
  } catch {
    return null;
  }
}

function shortenText(text: string, limit = 72) {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

function flattenWhitespace(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function shortenInlineText(text: string, limit = 96) {
  return shortenText(flattenWhitespace(text), limit);
}

function humanizeToken(value: string) {
  return value.replace(/_/g, " ");
}

function joinDetailParts(parts: Array<string | null | undefined>) {
  const filtered = parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));

  return filtered.length > 0 ? filtered.join(" ") : null;
}

function joinSummaryParts(parts: Array<string | null | undefined>) {
  return joinDetailParts(parts);
}

function describe(
  label: string,
  detail: string | null = null,
  options: {
    detailLines?: string[];
    summary?: string;
  } = {},
): DisplayDescriptor {
  return {
    label,
    detail,
    detailLines: options.detailLines ?? [],
    summary: options.summary ?? (detail ? `${label} ${detail}` : label),
  };
}

function parseJsonValue(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseJsonRecordText(text: string | null) {
  if (!text) {
    return null;
  }

  return asRecord(parseJsonValue(text));
}

function commandTextFromPayload(payload: Record<string, unknown> | null) {
  const innerPayload = asRecord(payload?.payload);
  const command = asStringArray(innerPayload?.command);

  if (command && command.length > 0) {
    return command.join(" ");
  }

  const argumentsText = asString(innerPayload?.arguments);

  if (!argumentsText) {
    return null;
  }

  return asString(parseJsonRecordText(argumentsText)?.cmd);
}

function functionCallArgumentsFromPayload(payload: Record<string, unknown> | null) {
  const rawSubtype = asString(payload?.rawSubtype);

  if (rawSubtype !== "function_call" && rawSubtype !== "custom_tool_call") {
    return null;
  }

  return parseJsonRecordText(asString(asRecord(payload?.payload)?.arguments));
}

function functionCallOutputRecordFromPayload(payload: Record<string, unknown> | null) {
  const rawSubtype = asString(payload?.rawSubtype);

  if (
    rawSubtype !== "function_call_output" &&
    rawSubtype !== "custom_tool_call_output"
  ) {
    return null;
  }

  return parseJsonRecordText(asString(asRecord(payload?.payload)?.output));
}

function functionCallOutputTextFromPayload(payload: Record<string, unknown> | null) {
  const rawSubtype = asString(payload?.rawSubtype);

  if (
    rawSubtype !== "function_call_output" &&
    rawSubtype !== "custom_tool_call_output"
  ) {
    return null;
  }

  return asString(asRecord(payload?.payload)?.output);
}

interface StatusEntry {
  kind: string;
  value: unknown;
}

function extractStatusEntry(value: unknown): StatusEntry | null {
  if (typeof value === "string") {
    return {
      kind: flattenWhitespace(value),
      value,
    };
  }

  const record = asRecord(value);

  if (!record) {
    return null;
  }

  for (const key of [
    "completed",
    "failed",
    "timed_out",
    "cancelled",
    "running",
    "pending",
    "pending_init",
    "queued",
    "closed",
  ]) {
    if (key in record) {
      return {
        kind: key,
        value: record[key],
      };
    }
  }

  for (const nested of Object.values(record)) {
    const entry = extractStatusEntry(nested);

    if (entry) {
      return entry;
    }
  }

  return null;
}

function statusKindFromValue(value: unknown) {
  return extractStatusEntry(value)?.kind ?? null;
}

function statusTextFromValue(value: unknown) {
  const entry = extractStatusEntry(value);
  return typeof entry?.value === "string" ? entry.value : null;
}

function cleanStatusFragment(text: string) {
  return flattenWhitespace(text.replace(/\*\*/g, "").replace(/[✅❌]/g, ""));
}

function normalizeResultText(text: string) {
  const headingMatch = /^##\s+([^\n]+)/m.exec(text);
  const statusMatch = /^\*\*Status:\*\*\s*([^\n]+)/m.exec(text);

  if (headingMatch && statusMatch) {
    return `${flattenWhitespace(headingMatch[1] ?? "")} / ${cleanStatusFragment(statusMatch[1] ?? "")}`;
  }

  return shortenInlineText(text);
}

function summarizeResultValue(value: unknown) {
  const statusText = statusTextFromValue(value);

  if (statusText) {
    return normalizeResultText(statusText);
  }

  const statusKind = statusKindFromValue(value);
  return statusKind ? flattenWhitespace(statusKind) : null;
}

function summarizeStatusCounts(value: unknown) {
  const record = asRecord(value);

  if (!record) {
    return null;
  }

  const counts = new Map<string, number>();

  for (const nested of Object.values(record)) {
    const statusKind = statusKindFromValue(nested);

    if (!statusKind) {
      continue;
    }

    counts.set(statusKind, (counts.get(statusKind) ?? 0) + 1);
  }

  if (counts.size === 0) {
    return null;
  }

  return Array.from(counts.entries())
    .map(([kind, count]) => `${count} ${flattenWhitespace(kind)}`)
    .join(", ");
}

function pushLine(lines: string[], line: string | null) {
  const value = line?.trim();

  if (value) {
    lines.push(value);
  }
}

function pushSection(lines: string[], label: string, entries: Array<string | null>) {
  const filtered = entries
    .map((entry) => entry?.trim())
    .filter((entry): entry is string => Boolean(entry));

  if (filtered.length === 0) {
    return;
  }

  lines.push(`${label}:`);

  for (const entry of filtered) {
    lines.push(`  ${entry}`);
  }
}

function pushRefs(lines: string[], callId: string | null) {
  if (!callId) {
    return;
  }

  lines.push("refs:");
  lines.push(`  call_id: ${callId}`);
}

function lineForFunctionResult(payload: Record<string, unknown> | null) {
  const outputRecord = functionCallOutputRecordFromPayload(payload);

  if (outputRecord) {
    if (typeof outputRecord.submission_id === "string") {
      return `submission_id=${outputRecord.submission_id}`;
    }

    if (typeof outputRecord.agent_id === "string") {
      return `agent_id=${outputRecord.agent_id}`;
    }

    if (outputRecord.status !== undefined) {
      return summarizeResultValue(outputRecord.status) ?? statusKindFromValue(outputRecord.status);
    }
  }

  if (functionCallOutputTextFromPayload(payload)) {
    return "completed";
  }

  const status = asString(asRecord(payload?.payload)?.status);
  return status ?? null;
}

function messageTextFromPayload(payload: Record<string, unknown> | null) {
  const directMessage = asString(payload?.message);

  if (directMessage) {
    return directMessage;
  }

  const innerPayload = asRecord(payload?.payload);
  const content = innerPayload?.content;

  if (Array.isArray(content)) {
    for (const item of content) {
      const contentRecord = asRecord(item);
      const text = asString(contentRecord?.text);

      if (text) {
        return text;
      }
    }
  }

  return null;
}

function roleFromPayload(payload: Record<string, unknown> | null) {
  const role = asString(payload?.role);

  return asString(asRecord(payload?.payload)?.role) ?? role;
}

function normalizeToolName(toolName: string | null) {
  if (!toolName) {
    return null;
  }

  switch (toolName) {
    case "apply_patch":
    case "patch_apply":
      return "patch_apply";
    case "web_search_call":
    case "web_search":
      return "web_search";
    case "view_image_tool_call":
    case "view_image":
      return "view_image";
    default:
      return toolName;
  }
}

function toolNameFromPayload(payload: Record<string, unknown> | null) {
  const rawSubtype = asString(payload?.rawSubtype) ?? "invocation";
  const innerPayload = asRecord(payload?.payload);

  if (rawSubtype === "exec_command_end") {
    return "exec_command";
  }

  if (rawSubtype === "patch_apply_end") {
    return "patch_apply";
  }

  if (rawSubtype === "web_search_end" || rawSubtype === "web_search_call") {
    return "web_search";
  }

  if (rawSubtype === "view_image_tool_call") {
    return "view_image";
  }

  if (rawSubtype === "function_call" || rawSubtype === "custom_tool_call") {
    return normalizeToolName(asString(innerPayload?.name) ?? "tool");
  }

  return null;
}

function describeMessagePayload(payload: Record<string, unknown> | null) {
  const role = roleFromPayload(payload);
  const label = role ? `${role} message` : "message";
  const text = messageTextFromPayload(payload);

  return describe(label, text ? shortenText(text) : null);
}

function describeInvocationPayload(
  payload: Record<string, unknown> | null,
  canonicalToolName: string | null = null,
) {
  const rawSubtype = asString(payload?.rawSubtype) ?? "invocation";
  const innerPayload = asRecord(payload?.payload);
  const toolName =
    normalizeToolName(canonicalToolName) ?? toolNameFromPayload(payload) ?? rawSubtype;
  const label = humanizeToken(toolName);
  const commandText = commandTextFromPayload(payload);
  const status = asString(innerPayload?.status);
  const path = asString(innerPayload?.path);

  if (rawSubtype === "view_image_tool_call") {
    return describe(
      label,
      path ? `path=${JSON.stringify(path)}` : status,
    );
  }

  if (
    rawSubtype === "function_call_output" ||
    rawSubtype === "custom_tool_call_output"
  ) {
    return describe(label, status ?? "completed");
  }

  if (
    rawSubtype === "exec_command_end" ||
    rawSubtype === "patch_apply_end" ||
    rawSubtype === "web_search_end"
  ) {
    return describe(
      label,
      joinDetailParts([
        status ?? "completed",
        commandText ? `cmd=${JSON.stringify(commandText)}` : null,
      ]),
    );
  }

  if (rawSubtype === "web_search_call") {
    return describe(label, status);
  }

  return describe(
    label,
    joinDetailParts([
      status,
      commandText ? `cmd=${JSON.stringify(commandText)}` : null,
    ]),
  );
}

function describeStatePayload(payload: Record<string, unknown> | null) {
  const rawSubtype = asString(payload?.rawSubtype);
  const innerPayload = asRecord(payload?.payload);
  const lastAgentMessage = asString(innerPayload?.last_agent_message);
  const message = asString(innerPayload?.message);
  const reason = asString(innerPayload?.reason);
  const hint = asString(innerPayload?.user_facing_hint);

  const label =
    rawSubtype === "task_started"
      ? "task started"
      : rawSubtype === "task_complete"
        ? "task complete"
        : rawSubtype === "turn_aborted"
          ? "turn aborted"
          : rawSubtype === "context_compacted"
            ? "context compacted"
            : rawSubtype === "entered_review_mode"
              ? "entered review mode"
              : rawSubtype === "exited_review_mode"
                ? "exited review mode"
                : rawSubtype === "error"
                  ? "error"
                  : rawSubtype
                    ? humanizeToken(rawSubtype)
                    : "state";

  const detail = lastAgentMessage ?? message ?? reason ?? hint ?? null;
  return describe(label, detail ? shortenText(detail) : null);
}

function describeUsagePayload(payload: Record<string, unknown> | null) {
  const rawSubtype = asString(payload?.rawSubtype);

  if (rawSubtype === "token_count") {
    return describe("token count usage");
  }

  return describe(rawSubtype ? `${humanizeToken(rawSubtype)} usage` : "usage");
}

function describeReasoningPayload(payload: Record<string, unknown> | null) {
  const rawFamily = asString(payload?.rawFamily);
  const rawSubtype = asString(payload?.rawSubtype);
  const innerPayload = asRecord(payload?.payload);
  const text = asString(innerPayload?.text);

  if (rawSubtype === "agent_reasoning") {
    return describe("agent reasoning", text ? shortenText(text) : null);
  }

  if (rawFamily === "response_item" && rawSubtype === "reasoning") {
    return describe("response reasoning");
  }

  return describe(rawSubtype ? humanizeToken(rawSubtype) : "reasoning");
}

function describeCollaborationPayload(payload: Record<string, unknown> | null) {
  const rawSubtype = asString(payload?.rawSubtype);
  const innerPayload = asRecord(payload?.payload);
  const status = asString(innerPayload?.status);

  const label =
    rawSubtype === "collab_agent_spawn_end"
      ? "agent spawn"
      : rawSubtype === "collab_agent_interaction_end"
        ? "agent interaction"
        : rawSubtype === "collab_waiting_end"
          ? "agent waiting"
          : rawSubtype === "collab_close_end"
            ? "agent close"
            : rawSubtype
              ? humanizeToken(rawSubtype)
              : "collaboration";

  return describe(label, status);
}

function describeUnknownPayload(payload: Record<string, unknown> | null) {
  const rawFamily = asString(payload?.rawFamily);
  const rawSubtype = asString(payload?.rawSubtype);

  if (rawFamily && rawSubtype) {
    return describe(`unknown ${humanizeToken(rawFamily)}`, humanizeToken(rawSubtype));
  }

  if (rawFamily) {
    return describe(`unknown ${humanizeToken(rawFamily)}`);
  }

  if (rawSubtype) {
    return describe("unknown event", humanizeToken(rawSubtype));
  }

  return describe("unknown event");
}

function describeCompactedPayload(payload: Record<string, unknown> | null) {
  const innerPayload = asRecord(payload?.payload);
  const message = asString(innerPayload?.message);
  return describe("compacted", message ? shortenText(message) : null);
}

function describeRawEvent(
  event: TimelineEventRow,
  canonicalToolName: string | null = null,
): DisplayDescriptor {
  const payload = parsePayload(event.payload_json);
  const rawFamily = asString(payload?.rawFamily);
  const rawSubtype = asString(payload?.rawSubtype);

  if (
    rawSubtype === "user_message" ||
    rawSubtype === "agent_message" ||
    rawSubtype === "message"
  ) {
    return describeMessagePayload(payload);
  }

  if (
    rawSubtype === "function_call" ||
    rawSubtype === "function_call_output" ||
    rawSubtype === "custom_tool_call" ||
    rawSubtype === "custom_tool_call_output" ||
    rawSubtype === "exec_command_end" ||
    rawSubtype === "patch_apply_end" ||
    rawSubtype === "web_search_call" ||
    rawSubtype === "web_search_end" ||
    rawSubtype === "view_image_tool_call"
  ) {
    return describeInvocationPayload(payload, canonicalToolName);
  }

  if (rawSubtype === "token_count") {
    return describeUsagePayload(payload);
  }

  if (
    rawSubtype === "task_started" ||
    rawSubtype === "task_complete" ||
    rawSubtype === "turn_aborted" ||
    rawSubtype === "context_compacted" ||
    rawSubtype === "entered_review_mode" ||
    rawSubtype === "exited_review_mode" ||
    rawSubtype === "error"
  ) {
    return describeStatePayload(payload);
  }

  if (
    rawSubtype === "agent_reasoning" ||
    (rawFamily === "response_item" && rawSubtype === "reasoning")
  ) {
    return describeReasoningPayload(payload);
  }

  if (
    rawSubtype === "collab_agent_spawn_end" ||
    rawSubtype === "collab_agent_interaction_end" ||
    rawSubtype === "collab_waiting_end" ||
    rawSubtype === "collab_close_end"
  ) {
    return describeCollaborationPayload(payload);
  }

  if (rawFamily === "compacted") {
    return describeCompactedPayload(payload);
  }

  return describeUnknownPayload(payload);
}

export function summarizeRawEvent(event: TimelineEventRow) {
  return describeRawEvent(event).summary;
}

function compareEvents(left: TimelineEventRow, right: TimelineEventRow) {
  const leftTimestamp = left.timestamp ?? "";
  const rightTimestamp = right.timestamp ?? "";

  if (leftTimestamp !== rightTimestamp) {
    return leftTimestamp.localeCompare(rightTimestamp);
  }

  if (left.source_file_id !== right.source_file_id) {
    return left.source_file_id - right.source_file_id;
  }

  return left.source_line_number - right.source_line_number;
}

interface MessageIdentity {
  rawFamily: string | null;
  rawSubtype: string | null;
  role: string | null;
  text: string | null;
}

function extractMessageIdentity(row: TimelineDisplayRow): MessageIdentity | null {
  if (row.anchorEvent.type !== "message") {
    return null;
  }

  const payload = parsePayload(row.anchorEvent.payload_json);
  const rawFamily = asString(payload?.rawFamily);
  const rawSubtype = asString(payload?.rawSubtype);
  const role = asString(payload?.role) ?? asString(asRecord(payload?.payload)?.role);
  const directMessage = asString(payload?.message);

  if (directMessage) {
    return {
      rawFamily,
      rawSubtype,
      role,
      text: directMessage,
    };
  }

  const content = asRecord(payload?.payload)?.content;

  if (Array.isArray(content)) {
    for (const item of content) {
      const contentRecord = asRecord(item);
      const text = asString(contentRecord?.text);

      if (text) {
        return {
          rawFamily,
          rawSubtype,
          role,
          text,
        };
      }
    }
  }

  return {
    rawFamily,
    rawSubtype,
    role,
    text: null,
  };
}

function timestampDistanceMs(left: string | null, right: string | null) {
  if (!left || !right) {
    return Number.POSITIVE_INFINITY;
  }

  const leftMs = Date.parse(left);
  const rightMs = Date.parse(right);

  if (Number.isNaN(leftMs) || Number.isNaN(rightMs)) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.abs(leftMs - rightMs);
}

function isResponseItemMessage(identity: MessageIdentity | null) {
  return (
    identity?.rawFamily === "response_item" && identity.rawSubtype === "message"
  );
}

function isEventMsgMessage(identity: MessageIdentity | null) {
  return (
    identity?.rawFamily === "event_msg" &&
    (identity.rawSubtype === "user_message" ||
      identity.rawSubtype === "agent_message")
  );
}

function shouldMergeMessageRows(
  left: TimelineDisplayRow,
  right: TimelineDisplayRow,
) {
  if (left.sourceEvents.length !== 1 || right.sourceEvents.length !== 1) {
    return false;
  }

  const leftIdentity = extractMessageIdentity(left);
  const rightIdentity = extractMessageIdentity(right);

  if (!leftIdentity || !rightIdentity) {
    return false;
  }

  if (
    left.anchorEvent.session_id !== right.anchorEvent.session_id ||
    left.anchorEvent.turn_id !== right.anchorEvent.turn_id ||
    left.anchorEvent.source_file_id !== right.anchorEvent.source_file_id ||
    left.anchorEvent.call_id !== null ||
    right.anchorEvent.call_id !== null
  ) {
    return false;
  }

  if (
    leftIdentity.role !== rightIdentity.role ||
    leftIdentity.text === null ||
    leftIdentity.text !== rightIdentity.text
  ) {
    return false;
  }

  if (timestampDistanceMs(left.anchorEvent.timestamp, right.anchorEvent.timestamp) > 1000) {
    return false;
  }

  return (
    (isResponseItemMessage(leftIdentity) && isEventMsgMessage(rightIdentity)) ||
    (isEventMsgMessage(leftIdentity) && isResponseItemMessage(rightIdentity))
  );
}

function mergeMessageRows(left: TimelineDisplayRow, right: TimelineDisplayRow) {
  const leftIdentity = extractMessageIdentity(left);
  const canonical =
    isEventMsgMessage(leftIdentity) || !isEventMsgMessage(extractMessageIdentity(right))
      ? left
      : right;

  return {
    anchorEvent: canonical.anchorEvent,
    sourceEvents: [...left.sourceEvents, ...right.sourceEvents].sort(compareEvents),
    label: canonical.label,
    detail: canonical.detail,
    detailLines: canonical.detailLines,
    summary: canonical.summary,
  } satisfies TimelineDisplayRow;
}

function dedupeMessageRows(rows: TimelineDisplayRow[]) {
  const dedupedRows: TimelineDisplayRow[] = [];

  for (let index = 0; index < rows.length; index += 1) {
    const current = rows[index]!;
    const next = rows[index + 1];

    if (next && shouldMergeMessageRows(current, next)) {
      dedupedRows.push(mergeMessageRows(current, next));
      index += 1;
      continue;
    }

    dedupedRows.push(current);
  }

  return dedupedRows;
}

function callGroupKey(event: TimelineEventRow) {
  return `${event.session_id}\u001f${event.call_id ?? ""}`;
}

function deriveToolName(events: TimelineEventRow[]) {
  for (const event of events) {
    const payload = parsePayload(event.payload_json);
    const toolName = toolNameFromPayload(payload);

    if (toolName) {
      return toolName;
    }
  }

  return null;
}

function deriveCommandText(events: TimelineEventRow[]) {
  for (const event of events) {
    const payload = parsePayload(event.payload_json);
    const commandText = commandTextFromPayload(payload);

    if (commandText) {
      return commandText;
    }
  }

  return null;
}

function deriveTerminalStatus(events: TimelineEventRow[]) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const payload = parsePayload(events[index]!.payload_json);
    const rawSubtype = asString(payload?.rawSubtype);
    const innerPayload = asRecord(payload?.payload);
    const status = asString(innerPayload?.status);

    if (status) {
      return status;
    }

    if (
      rawSubtype === "function_call_output" ||
      rawSubtype === "custom_tool_call_output" ||
      rawSubtype === "exec_command_end" ||
      rawSubtype === "patch_apply_end" ||
      rawSubtype === "web_search_end"
    ) {
      return "completed";
    }
  }

  return null;
}

function findFirstFunctionCallArguments(events: TimelineEventRow[]) {
  for (const event of events) {
    const args = functionCallArgumentsFromPayload(parsePayload(event.payload_json));

    if (args) {
      return args;
    }
  }

  return null;
}

function findLastPayloadBySubtype(
  events: TimelineEventRow[],
  rawSubtype: string,
) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const payload = parsePayload(events[index]!.payload_json);

    if (asString(payload?.rawSubtype) === rawSubtype) {
      return payload;
    }
  }

  return null;
}

function findLastFunctionOutputPayload(events: TimelineEventRow[]) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const payload = parsePayload(events[index]!.payload_json);
    const rawSubtype = asString(payload?.rawSubtype);

    if (
      rawSubtype === "function_call_output" ||
      rawSubtype === "custom_tool_call_output"
    ) {
      return payload;
    }
  }

  return null;
}

function buildGenericCallDescriptor(
  toolName: string,
  events: TimelineEventRow[],
) {
  const label = humanizeToken(toolName);
  const callId = events[0]?.call_id ?? null;
  const commandText = deriveCommandText(events);
  const status = deriveTerminalStatus(events);
  const detailLines: string[] = [];
  const processEntries: string[] = [];

  pushLine(detailLines, commandText ? `cmd: ${commandText}` : null);
  pushLine(detailLines, status ? `result: ${status}` : null);

  for (const event of events) {
    const payload = parsePayload(event.payload_json);
    const rawSubtype = asString(payload?.rawSubtype);

    if (rawSubtype === "function_call" || rawSubtype === "custom_tool_call") {
      pushLine(
        processEntries,
        commandText ? `function call: cmd=${commandText}` : "function call",
      );
      continue;
    }

    if (
      rawSubtype === "function_call_output" ||
      rawSubtype === "custom_tool_call_output"
    ) {
      const result = lineForFunctionResult(payload);
      pushLine(
        processEntries,
        `function result: ${result ?? status ?? "completed"}`,
      );
      continue;
    }

    if (
      rawSubtype === "exec_command_end" ||
      rawSubtype === "patch_apply_end" ||
      rawSubtype === "web_search_end"
    ) {
      const eventStatus = asString(asRecord(payload?.payload)?.status) ?? "completed";
      pushLine(
        processEntries,
        `${humanizeToken(toolNameFromPayload(payload) ?? rawSubtype)}: ${eventStatus}`,
      );
    }
  }

  pushSection(detailLines, "process", processEntries);
  pushRefs(detailLines, callId);

  if (detailLines.length === 0) {
    return describe(
      label,
      joinDetailParts([
        status,
        commandText ? `cmd=${JSON.stringify(commandText)}` : null,
        events.length > 1 ? `events=${events.length}` : null,
      ]),
    );
  }

  return describe(label, null, {
    detailLines,
    summary:
      joinSummaryParts([
        label,
        status,
        commandText ? `cmd=${JSON.stringify(commandText)}` : null,
      ]) ?? label,
  });
}

function buildSendInputCallDescriptor(events: TimelineEventRow[]) {
  const label = humanizeToken("send_input");
  const callId = events[0]?.call_id ?? null;
  const args = findFirstFunctionCallArguments(events);
  const interactionPayload = asRecord(
    findLastPayloadBySubtype(events, "collab_agent_interaction_end")?.payload,
  );
  const outputPayload = findLastFunctionOutputPayload(events);
  const outputRecord = functionCallOutputRecordFromPayload(outputPayload);
  const targetThreadId =
    asString(interactionPayload?.receiver_thread_id) ?? asString(args?.target);
  const targetNickname = asString(interactionPayload?.receiver_agent_nickname);
  const targetLabel =
    targetNickname && targetThreadId
      ? `${targetNickname} (${targetThreadId})`
      : targetNickname ?? targetThreadId;
  const messageText =
    asString(args?.message) ?? asString(interactionPayload?.prompt) ?? null;
  const result =
    summarizeResultValue(interactionPayload?.status) ??
    summarizeResultValue(outputRecord?.status) ??
    deriveTerminalStatus(events);
  const processEntries: string[] = [];
  const detailLines: string[] = [];
  const interrupt = asBoolean(args?.interrupt);

  pushLine(detailLines, targetLabel ? `to: ${targetLabel}` : null);
  pushLine(
    detailLines,
    messageText ? `message: ${shortenInlineText(messageText)}` : null,
  );
  pushLine(detailLines, result ? `result: ${result}` : null);

  if (args) {
    pushLine(
      processEntries,
      joinSummaryParts([
        "function call:",
        targetThreadId ? `target=${targetThreadId}` : null,
        interrupt === null ? null : `interrupt=${String(interrupt)}`,
      ]),
    );
  }

  if (interactionPayload) {
    pushLine(
      processEntries,
      `agent interaction: ${statusKindFromValue(interactionPayload.status) ?? "completed"}`,
    );
  }

  if (outputPayload) {
    pushLine(
      processEntries,
      `function result: ${lineForFunctionResult(outputPayload) ?? "completed"}`,
    );
  }

  pushSection(detailLines, "process", processEntries);
  pushRefs(detailLines, callId);

  return describe(label, null, {
    detailLines,
    summary:
      joinSummaryParts([
        label,
        targetLabel ? `to=${targetLabel}` : null,
        result ? `result=${result}` : null,
      ]) ?? label,
  });
}

function buildSpawnAgentCallDescriptor(events: TimelineEventRow[]) {
  const label = humanizeToken("spawn_agent");
  const callId = events[0]?.call_id ?? null;
  const args = findFirstFunctionCallArguments(events);
  const spawnPayload = asRecord(
    findLastPayloadBySubtype(events, "collab_agent_spawn_end")?.payload,
  );
  const outputPayload = findLastFunctionOutputPayload(events);
  const outputRecord = functionCallOutputRecordFromPayload(outputPayload);
  const agent =
    asString(spawnPayload?.new_agent_nickname) ?? asString(outputRecord?.nickname);
  const role =
    asString(spawnPayload?.new_agent_role) ?? asString(args?.agent_type);
  const threadId =
    asString(spawnPayload?.new_thread_id) ?? asString(outputRecord?.agent_id);
  const promptText = asString(spawnPayload?.prompt) ?? asString(args?.message);
  const model = asString(spawnPayload?.model) ?? asString(args?.model);
  const reasoningEffort =
    asString(spawnPayload?.reasoning_effort) ?? asString(args?.reasoning_effort);
  const detailLines: string[] = [];
  const processEntries: string[] = [];

  pushLine(detailLines, agent ? `agent: ${agent}` : null);
  pushLine(detailLines, role ? `role: ${role}` : null);
  pushLine(detailLines, threadId ? `thread: ${threadId}` : null);
  pushLine(
    detailLines,
    promptText ? `prompt: ${shortenInlineText(promptText)}` : null,
  );

  if (args || spawnPayload) {
    pushLine(
      processEntries,
      joinSummaryParts([
        "function call:",
        model ? `model=${model}` : null,
        reasoningEffort ? `reasoning=${reasoningEffort}` : null,
      ]) ?? "function call",
    );
  }

  if (spawnPayload) {
    pushLine(
      processEntries,
      `agent spawn: ${asString(spawnPayload.status) ?? "completed"}`,
    );
  }

  if (outputPayload) {
    pushLine(
      processEntries,
      `function result: ${lineForFunctionResult(outputPayload) ?? "completed"}`,
    );
  }

  pushSection(detailLines, "process", processEntries);
  pushRefs(detailLines, callId);

  return describe(label, null, {
    detailLines,
    summary:
      joinSummaryParts([
        label,
        agent ? `agent=${agent}` : null,
        threadId ? `thread=${threadId}` : null,
      ]) ?? label,
  });
}

function buildWaitAgentCallDescriptor(events: TimelineEventRow[]) {
  const label = humanizeToken("wait_agent");
  const callId = events[0]?.call_id ?? null;
  const args = findFirstFunctionCallArguments(events);
  const waitingPayload = asRecord(
    findLastPayloadBySubtype(events, "collab_waiting_end")?.payload,
  );
  const outputRecord = functionCallOutputRecordFromPayload(findLastFunctionOutputPayload(events));
  const targets = asStringArray(args?.targets);
  const onLabel =
    targets && targets.length === 1
      ? targets[0]
      : targets && targets.length > 1
        ? `${targets.length} agents`
        : null;
  const result =
    summarizeResultValue(outputRecord?.status) ??
    summarizeStatusCounts(outputRecord?.status) ??
    summarizeStatusCounts(waitingPayload?.statuses) ??
    summarizeResultValue(waitingPayload?.statuses);
  const detailLines: string[] = [];
  const processEntries: string[] = [];

  pushLine(detailLines, onLabel ? `on: ${onLabel}` : null);
  pushLine(detailLines, result ? `result: ${result}` : null);

  if (targets) {
    pushLine(
      processEntries,
      targets.length === 1 ? `function call: target=${targets[0]}` : `function call: targets=${targets.length}`,
    );
  }

  if (waitingPayload) {
    pushLine(processEntries, "wait completed");
  }

  pushSection(detailLines, "process", processEntries);
  pushRefs(detailLines, callId);

  return describe(label, null, {
    detailLines,
    summary:
      joinSummaryParts([
        label,
        onLabel ? `on=${onLabel}` : null,
        result ? `result=${result}` : null,
      ]) ?? label,
  });
}

function buildCloseAgentCallDescriptor(events: TimelineEventRow[]) {
  const label = humanizeToken("close_agent");
  const callId = events[0]?.call_id ?? null;
  const args = findFirstFunctionCallArguments(events);
  const closePayload = asRecord(
    findLastPayloadBySubtype(events, "collab_close_end")?.payload,
  );
  const detailLines: string[] = [];
  const processEntries: string[] = [];
  const agent = asString(closePayload?.receiver_agent_nickname);
  const role = asString(closePayload?.receiver_agent_role);
  const threadId =
    asString(closePayload?.receiver_thread_id) ?? asString(args?.target);
  const result =
    summarizeResultValue(closePayload?.status) ??
    deriveTerminalStatus(events) ??
    "completed";

  pushLine(detailLines, agent ? `agent: ${agent}` : null);
  pushLine(detailLines, role ? `role: ${role}` : null);
  pushLine(detailLines, threadId ? `thread: ${threadId}` : null);
  pushLine(detailLines, result ? `result: ${result}` : null);

  if (args) {
    pushLine(
      processEntries,
      threadId ? `function call: target=${threadId}` : "function call",
    );
  }

  if (closePayload) {
    pushLine(
      processEntries,
      `agent close: ${statusKindFromValue(closePayload.status) ?? "completed"}`,
    );
  }

  pushSection(detailLines, "process", processEntries);
  pushRefs(detailLines, callId);

  return describe(label, null, {
    detailLines,
    summary:
      joinSummaryParts([
        label,
        agent ? `agent=${agent}` : null,
        result ? `result=${result}` : null,
      ]) ?? label,
  });
}

function summarizeCallGroup(events: TimelineEventRow[]) {
  const toolName = deriveToolName(events);

  if (!toolName) {
    const fallback = describeRawEvent(events[events.length - 1]!);
    return describe(
      fallback.label,
      joinDetailParts([
        fallback.detail,
        events.length > 1 ? `events=${events.length}` : null,
      ]),
      {
        detailLines: fallback.detailLines,
      },
    );
  }

  switch (toolName) {
    case "send_input":
      return buildSendInputCallDescriptor(events);
    case "spawn_agent":
      return buildSpawnAgentCallDescriptor(events);
    case "wait_agent":
      return buildWaitAgentCallDescriptor(events);
    case "close_agent":
      return buildCloseAgentCallDescriptor(events);
    default:
      return buildGenericCallDescriptor(toolName, events);
  }
}

function extractTokenUsageSnapshot(event: TimelineEventRow) {
  if (event.type !== "usage") {
    return null;
  }

  const payload = parsePayload(event.payload_json);

  if (asString(payload?.rawSubtype) !== "token_count") {
    return null;
  }

  const innerPayload = asRecord(payload?.payload);
  const info = asRecord(innerPayload?.info);
  const total = asRecord(info?.total_token_usage);

  if (!total) {
    return null;
  }

  const input = asNumber(total.input_tokens);
  const cached = asNumber(total.cached_input_tokens);
  const output = asNumber(total.output_tokens);
  const reasoning = asNumber(total.reasoning_output_tokens);
  const totalTokens = asNumber(total.total_tokens);

  if (
    input === null ||
    cached === null ||
    output === null ||
    reasoning === null ||
    totalTokens === null
  ) {
    return null;
  }

  return {
    input,
    cached,
    output,
    reasoning,
    total: totalTokens,
    ctx: asNumber(info?.model_context_window),
  } satisfies TokenUsageSnapshot;
}

function formatTokenUsageSummary(
  event: TimelineEventRow,
  previous: TokenUsageSnapshot | null,
) {
  const current = extractTokenUsageSnapshot(event);

  if (!current) {
    return {
      descriptor: describeRawEvent(event),
      snapshot: null,
    };
  }

  if (!previous) {
    return {
      descriptor: describe(
        "token count usage",
        `baseline total=${current.total}${current.ctx !== null ? ` | ctx=${current.ctx}` : ""}`,
      ),
      snapshot: current,
    };
  }

  const inputDelta = current.input - previous.input;
  const cachedDelta = current.cached - previous.cached;
  const outputDelta = current.output - previous.output;
  const reasoningDelta = current.reasoning - previous.reasoning;

  if (
    inputDelta < 0 ||
    cachedDelta < 0 ||
    outputDelta < 0 ||
    reasoningDelta < 0
  ) {
    return {
      descriptor: describe(
        "token count usage",
        `baseline total=${current.total}${current.ctx !== null ? ` | ctx=${current.ctx}` : ""}`,
      ),
      snapshot: current,
    };
  }

  return {
    descriptor: describe(
      "token count usage",
      `+in=${inputDelta} +cache=${cachedDelta} +out=${outputDelta} +reason=${reasoningDelta} | total=${current.total}${
        current.ctx !== null ? ` | ctx=${current.ctx}` : ""
      }`,
    ),
    snapshot: current,
  };
}

export function buildTimelineDisplayRows(events: TimelineEventRow[]) {
  const orderedEvents = [...events].sort(compareEvents);
  const groupedCalls = new Map<string, TimelineEventRow[]>();

  for (const event of orderedEvents) {
    if (!event.call_id) {
      continue;
    }

    const key = callGroupKey(event);
    const existing = groupedCalls.get(key);

    if (existing) {
      existing.push(event);
      continue;
    }

    groupedCalls.set(key, [event]);
  }

  const foldedRows: TimelineDisplayRow[] = [];

  for (const event of orderedEvents) {
    if (!event.call_id) {
      const descriptor = describeRawEvent(event);
      foldedRows.push({
        anchorEvent: event,
        sourceEvents: [event],
        label: descriptor.label,
        detail: descriptor.detail,
        detailLines: descriptor.detailLines,
        summary: descriptor.summary,
      });
      continue;
    }

    const group = groupedCalls.get(callGroupKey(event));
    const anchorEvent = group?.[group.length - 1];

    if (!group || !anchorEvent || anchorEvent.id !== event.id) {
      continue;
    }

    const descriptor = summarizeCallGroup(group);
    foldedRows.push({
      anchorEvent,
      sourceEvents: group,
      label: descriptor.label,
      detail: descriptor.detail,
      detailLines: descriptor.detailLines,
      summary: descriptor.summary,
    });
  }

  const visibleRows = dedupeMessageRows(foldedRows);
  const displayRows: TimelineDisplayRow[] = [];
  let previousUsage: TokenUsageSnapshot | null = null;

  for (const row of visibleRows) {
    if (row.anchorEvent.type !== "usage") {
      displayRows.push(row);
      continue;
    }

    const usageSummary = formatTokenUsageSummary(row.anchorEvent, previousUsage);
    previousUsage = usageSummary.snapshot ?? previousUsage;

    displayRows.push({
      ...row,
      label: usageSummary.descriptor.label,
      detail: usageSummary.descriptor.detail,
      detailLines: usageSummary.descriptor.detailLines,
      summary: usageSummary.descriptor.summary,
    });
  }

  return displayRows;
}

export function buildCallDetail(
  targetEvent: TimelineEventRow,
  siblingEvents: TimelineEventRow[],
) {
  if (!targetEvent.call_id) {
    return null;
  }

  const orderedEvents = siblingEvents
    .filter(
      (event) =>
        event.session_id === targetEvent.session_id && event.call_id === targetEvent.call_id,
    )
    .sort(compareEvents);

  if (orderedEvents.length === 0) {
    return null;
  }

  const anchorEvent = orderedEvents[orderedEvents.length - 1]!;
  const canonicalToolName = deriveToolName(orderedEvents);

  return {
    callId: targetEvent.call_id,
    sessionId: targetEvent.session_id,
    toolName: canonicalToolName,
    startTime: orderedEvents[0]?.timestamp ?? null,
    endTime: anchorEvent.timestamp,
    status: deriveTerminalStatus(orderedEvents),
    displayEventId: anchorEvent.id === targetEvent.id ? null : anchorEvent.id,
    memberRows: orderedEvents.map((event) => {
      const descriptor = describeRawEvent(event, canonicalToolName);

      return {
        anchorEvent: event,
        sourceEvents: [event],
        label: descriptor.label,
        detail: descriptor.detail,
        detailLines: descriptor.detailLines,
        summary: descriptor.summary,
      };
    }),
  } satisfies CallDetail;
}
