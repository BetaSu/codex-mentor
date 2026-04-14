import {
  advanceProjectionCursor,
  findAbstractEventsByCallId,
  getRawLogFileById,
  listRawLogLinesFromStart,
  listRawLogLinesInRange,
  type RawLogLineRecord,
  upsertAbstractEvent,
  upsertAbstractSession,
  upsertAbstractTurn,
} from "@codex-mentor/sqlite-store";
import {
  isJsonObject,
  parseEventMsg,
  parseJsonlLine,
  parseResponseItem,
  parseSessionMeta,
  parseTopLevelEvent,
  parseTurnContext,
  type RawEventMsgPayload,
  type JsonValue,
  type RawResponseItemPayload,
  type RawSessionMetaPayload,
} from "@codex-mentor/codex-raw-types";
import type { DatabaseSync } from "node:sqlite";
import type { ChangeBatchFileDelta } from "@codex-mentor/sqlite-store";
import { mapCompactedCandidate } from "../events/map-compacted.js";
import { type AbstractEventInput, finalizeMappedEvent, type MappedEventCandidate } from "../events/mapped-event.js";
import { mapEventMsgCandidate } from "../events/map-event-msg.js";
import { mapResponseItemCandidate } from "../events/map-response-item.js";
import { projectAbstractSession, type HeaderMetaLine } from "../session/project-abstract-session.js";
import { buildEventSourceKey, buildShortEventId } from "../source-keys/build-source-key.js";
import { resolveTurnId } from "../turns/resolve-turn-id.js";

export interface ProjectedFileResult {
  rawLogFileId: number;
  lastProjectedLineNumber: number;
  headerEndLineNumber: number | null;
  activeTurnId: string | null;
}

interface UnresolvedBufferedEvent {
  lineNumber: number;
  candidate: MappedEventCandidate;
  activeTurnIdAtLine: string | null;
}

function parseSessionMetaHeader(
  filePath: string,
  lines: RawLogLineRecord[],
): { headerMetas: HeaderMetaLine[]; headerEndLineNumber: number | null } {
  const headerMetas: HeaderMetaLine[] = [];

  for (const line of lines) {
    const parsedLine = parseJsonlLine(filePath, line.line_number, line.raw_text);

    if (!parsedLine.ok) {
      break;
    }

    const parsedTopLevel = parseTopLevelEvent(parsedLine.value);

    if (!parsedTopLevel.ok || parsedTopLevel.event.kind !== "known") {
      break;
    }

    if (parsedTopLevel.event.type !== "session_meta") {
      break;
    }

    if (!isJsonObject(parsedTopLevel.event.payload)) {
      break;
    }

    const parsedMeta = parseSessionMeta(parsedTopLevel.event.payload);

    if (!parsedMeta.ok) {
      break;
    }

    headerMetas.push({
      lineNumber: line.line_number,
      payload: parsedMeta.payload,
    });
  }

  return {
    headerMetas,
    headerEndLineNumber:
      headerMetas[headerMetas.length - 1]?.lineNumber ?? null,
  };
}

function eventMsgStateTransition(
  payload: RawEventMsgPayload,
  activeTurnId: string | null,
) {
  if (payload.knownSubtype && payload.type === "task_started") {
    return payload.turn_id;
  }

  if (
    payload.knownSubtype &&
    (payload.type === "task_complete" || payload.type === "turn_aborted")
  ) {
    return activeTurnId === payload.turn_id ? null : activeTurnId;
  }

  return activeTurnId;
}

export function projectFileDelta(
  db: DatabaseSync,
  fileDelta: ChangeBatchFileDelta,
): ProjectedFileResult {
  const file = getRawLogFileById(db, fileDelta.rawLogFileId);

  if (!file) {
    throw new Error(`Missing raw log file ${fileDelta.rawLogFileId}`);
  }

  const startLineNumber = file.last_projected_line_number + 1;
  const endLineNumber = file.last_ingested_line_number;

  if (startLineNumber > endLineNumber) {
    return {
      rawLogFileId: file.id,
      lastProjectedLineNumber: file.last_projected_line_number,
      headerEndLineNumber: file.header_end_line_number,
      activeTurnId: file.active_turn_id,
    };
  }

  const headerSourceLines =
    file.header_end_line_number !== null
      ? listRawLogLinesFromStart(db, file.id, file.header_end_line_number)
      : listRawLogLinesFromStart(db, file.id, endLineNumber);
  const headerInfo = parseSessionMetaHeader(file.absolute_path, headerSourceLines);
  const headerEndLineNumber =
    file.header_end_line_number ?? headerInfo.headerEndLineNumber;
  const updatedAt = new Date().toISOString();
  const sessionRow =
    headerInfo.headerMetas.length > 0
      ? upsertAbstractSession(
          db,
          projectAbstractSession({
            sourceFileId: file.id,
            sourceFileKey: file.source_file_key,
            headerMetas: headerInfo.headerMetas,
            updatedAt,
          }),
        )
      : null;
  const sessionId =
    sessionRow?.session_id ?? headerInfo.headerMetas[0]?.payload.id ?? file.source_file_key;
  const pwd = sessionRow?.pwd ?? headerInfo.headerMetas[0]?.payload.cwd ?? null;
  const pendingLines = listRawLogLinesInRange(
    db,
    file.id,
    startLineNumber,
    endLineNumber,
  );
  const callIdTurnMap = new Map<string, string>();
  const historicalTurnCache = new Map<string, string | null>();
  const committedEvents: AbstractEventInput[] = [];
  const committedTurns = new Set<string>();
  const blockedResolvedEvents: AbstractEventInput[] = [];
  const blockedResolvedTurns = new Set<string>();
  const committedHistoricalReplacements = new Map<string, AbstractEventInput>();
  const blockedHistoricalReplacements = new Map<string, AbstractEventInput>();
  const committedHistoricalTurns = new Set<string>();
  const blockedHistoricalTurns = new Set<string>();
  const unresolvedEvents: UnresolvedBufferedEvent[] = [];
  let activeTurnId = file.active_turn_id;
  let blockedLineNumber: number | null = null;
  let blockedActiveTurnId = activeTurnId;

  const historicalTurnIdForCallId = (callId: string) => {
    if (historicalTurnCache.has(callId)) {
      return historicalTurnCache.get(callId) ?? null;
    }

    const historicalEvents = findAbstractEventsByCallId(db, file.id, callId);
    const turnId = historicalEvents[0]?.turn_id ?? null;
    historicalTurnCache.set(callId, turnId);
    return turnId;
  };

  const stageEvent = (event: AbstractEventInput) => {
    if (blockedLineNumber === null) {
      committedEvents.push(event);
      committedTurns.add(event.turn_id);
      return;
    }

    blockedResolvedEvents.push(event);
    blockedResolvedTurns.add(event.turn_id);
  };

  const stageHistoricalReplacement = (replacement: AbstractEventInput) => {
    if (blockedLineNumber === null) {
      committedHistoricalReplacements.set(replacement.source_key, replacement);
      committedHistoricalTurns.add(replacement.turn_id);
      return;
    }

    blockedHistoricalReplacements.set(replacement.source_key, replacement);
    blockedHistoricalTurns.add(replacement.turn_id);
  };

  const strengthenTurnIdForCallId = (callId: string, turnId: string) => {
    for (const event of committedEvents) {
      if (event.call_id === callId) {
        event.turn_id = turnId;
      }
    }

    for (const event of blockedResolvedEvents) {
      if (event.call_id === callId) {
        event.turn_id = turnId;
      }
    }

    if (blockedLineNumber === null) {
      committedTurns.add(turnId);
    } else {
      blockedResolvedTurns.add(turnId);
    }

    for (const historicalEvent of findAbstractEventsByCallId(db, file.id, callId)) {
      if (historicalEvent.turn_id === turnId) {
        continue;
      }

      stageHistoricalReplacement({
        id: buildShortEventId({
          pwd,
          sessionId,
          sourceKey: historicalEvent.source_key,
        }),
        source_key: historicalEvent.source_key,
        source_file_id: historicalEvent.source_file_id,
        source_line_number: historicalEvent.source_line_number,
        session_id: historicalEvent.session_id,
        timestamp: historicalEvent.timestamp,
        type: historicalEvent.type,
        turn_id: turnId,
        call_id: historicalEvent.call_id,
        payload_json: historicalEvent.payload_json,
        updated_at: updatedAt,
      });
    }
  };

  const tryFlushBlockedRegion = () => {
    for (let index = unresolvedEvents.length - 1; index >= 0; index -= 1) {
      const unresolved = unresolvedEvents[index];

      if (!unresolved?.candidate.call_id) {
        continue;
      }

      const resolvedTurnId =
        callIdTurnMap.get(unresolved.candidate.call_id) ??
        historicalTurnIdForCallId(unresolved.candidate.call_id);

      if (!resolvedTurnId) {
        continue;
      }

      blockedResolvedEvents.push(
        finalizeMappedEvent(unresolved.candidate, resolvedTurnId),
      );
      blockedResolvedTurns.add(resolvedTurnId);
      unresolvedEvents.splice(index, 1);
    }

    if (blockedLineNumber === null || unresolvedEvents.length > 0) {
      return;
    }

    committedEvents.push(...blockedResolvedEvents);

    for (const turnId of blockedResolvedTurns) {
      committedTurns.add(turnId);
    }

    for (const [sourceKey, replacement] of blockedHistoricalReplacements) {
      committedHistoricalReplacements.set(sourceKey, replacement);
    }

    for (const turnId of blockedHistoricalTurns) {
      committedHistoricalTurns.add(turnId);
    }

    blockedResolvedEvents.length = 0;
    blockedResolvedTurns.clear();
    blockedHistoricalReplacements.clear();
    blockedHistoricalTurns.clear();
    blockedLineNumber = null;
  };

  const buildCandidate = (
    line: RawLogLineRecord,
    timestamp: string,
    payload: RawEventMsgPayload | RawResponseItemPayload | JsonValue,
    topLevelType: "event_msg" | "response_item" | "compacted",
  ) => {
    const baseOptions = {
      pwd,
      timestamp,
      sourceFileId: file.id,
      sourceKey: buildEventSourceKey(file.source_file_key, line.line_number),
      sourceLineNumber: line.line_number,
      sessionId,
      updatedAt,
    };

    if (topLevelType === "event_msg") {
      return mapEventMsgCandidate({
        ...baseOptions,
        payload: payload as RawEventMsgPayload,
      });
    }

    if (topLevelType === "response_item") {
      return mapResponseItemCandidate({
        ...baseOptions,
        payload: payload as RawResponseItemPayload,
      });
    }

    return mapCompactedCandidate({
      ...baseOptions,
      payload: payload as JsonValue,
    });
  };

  for (const line of pendingLines) {
    const parsedJsonLine = parseJsonlLine(
      file.absolute_path,
      line.line_number,
      line.raw_text,
    );

    if (!parsedJsonLine.ok) {
      continue;
    }

    const parsedTopLevel = parseTopLevelEvent(parsedJsonLine.value);

    if (!parsedTopLevel.ok || parsedTopLevel.event.kind !== "known") {
      continue;
    }

    if (
      parsedTopLevel.event.type === "session_meta" &&
      headerEndLineNumber !== null &&
      line.line_number <= headerEndLineNumber
    ) {
      continue;
    }

    if (parsedTopLevel.event.type === "turn_context") {
      if (!isJsonObject(parsedTopLevel.event.payload)) {
        continue;
      }

      const parsedTurnContext = parseTurnContext(parsedTopLevel.event.payload);

      if (!parsedTurnContext.ok) {
        continue;
      }

      if (!activeTurnId) {
        activeTurnId = parsedTurnContext.payload.turn_id;
      }

      continue;
    }

    if (parsedTopLevel.event.type === "session_meta") {
      continue;
    }

    let candidate: MappedEventCandidate | null = null;
    let payload:
      | RawEventMsgPayload
      | RawResponseItemPayload
      | Record<string, unknown>
      | null = null;

    if (parsedTopLevel.event.type === "event_msg") {
      if (!isJsonObject(parsedTopLevel.event.payload)) {
        continue;
      }

      const parsedEventMsg = parseEventMsg(parsedTopLevel.event.payload);

      if (!parsedEventMsg.ok) {
        continue;
      }

      payload = parsedEventMsg.payload;
      candidate = buildCandidate(
        line,
        parsedTopLevel.event.timestamp,
        parsedEventMsg.payload,
        "event_msg",
      );
    } else if (parsedTopLevel.event.type === "response_item") {
      if (!isJsonObject(parsedTopLevel.event.payload)) {
        continue;
      }

      const parsedResponseItem = parseResponseItem(parsedTopLevel.event.payload);

      if (!parsedResponseItem.ok) {
        continue;
      }

      payload = parsedResponseItem.payload;
      candidate = buildCandidate(
        line,
        parsedTopLevel.event.timestamp,
        parsedResponseItem.payload,
        "response_item",
      );
    } else if (parsedTopLevel.event.type === "compacted") {
      candidate = buildCandidate(
        line,
        parsedTopLevel.event.timestamp,
        parsedTopLevel.event.payload,
        "compacted",
      );
    }

    if (!candidate) {
      continue;
    }

    const resolvedTurnId = resolveTurnId({
      explicitTurnId: candidate.explicit_turn_id,
      callId: candidate.call_id,
      activeTurnId,
      callIdTurnMap,
      historicalTurnId:
        candidate.call_id === null
          ? null
          : historicalTurnIdForCallId(candidate.call_id),
    });

    if (resolvedTurnId) {
      stageEvent(finalizeMappedEvent(candidate, resolvedTurnId));
    } else {
      if (blockedLineNumber === null) {
        blockedLineNumber = line.line_number;
        blockedActiveTurnId = activeTurnId;
      }

      unresolvedEvents.push({
        lineNumber: line.line_number,
        candidate,
        activeTurnIdAtLine: activeTurnId,
      });
    }

    if (candidate.call_id && candidate.explicit_turn_id) {
      callIdTurnMap.set(candidate.call_id, candidate.explicit_turn_id);
      strengthenTurnIdForCallId(candidate.call_id, candidate.explicit_turn_id);
      tryFlushBlockedRegion();
    }

    if (parsedTopLevel.event.type === "event_msg") {
      activeTurnId = eventMsgStateTransition(
        payload as RawEventMsgPayload,
        activeTurnId,
      );
    }
  }

  for (const event of committedEvents) {
    upsertAbstractEvent(db, event);
  }

  for (const replacement of committedHistoricalReplacements.values()) {
    upsertAbstractEvent(db, replacement);
  }

  for (const turnId of new Set([...committedTurns, ...committedHistoricalTurns])) {
    upsertAbstractTurn(db, {
      id: turnId,
      first_seen_at: updatedAt,
      last_seen_at: updatedAt,
      updated_at: updatedAt,
    });
  }

  const lastProjectedLineNumber =
    blockedLineNumber === null ? endLineNumber : blockedLineNumber - 1;
  const persistedActiveTurnId =
    blockedLineNumber === null ? activeTurnId : blockedActiveTurnId;
  const updatedFile = advanceProjectionCursor(db, {
    fileId: file.id,
    lastProjectedLineNumber,
    headerEndLineNumber,
    activeTurnId: persistedActiveTurnId,
    updatedAt,
  });

  return {
    rawLogFileId: updatedFile.id,
    lastProjectedLineNumber: updatedFile.last_projected_line_number,
    headerEndLineNumber: updatedFile.header_end_line_number,
    activeTurnId: updatedFile.active_turn_id,
  };
}
