import {
  isJsonObject,
  type JsonObject,
  type JsonValue,
} from "../raw-types/common.js";
import type {
  EventMsgCredits,
  EventMsgPatchChange,
  EventMsgParsedCommand,
  EventMsgRateLimitWindow,
  EventMsgTokenCountInfo,
  EventMsgTokenUsage,
  RawEventMsgPayload,
} from "../raw-types/event-msg.js";
import type { ParserObservations } from "./parser-observations.js";
import { emptyParserObservations } from "./parser-observations.js";
import { inspectValueAgainstSchema, type SchemaDescriptor } from "./schema-inspector.js";

export type ParseEventMsgResult =
  | ({ ok: true; payload: RawEventMsgPayload } & ParserObservations)
  | ({ ok: false; error: { message: string } } & ParserObservations);

const TASK_STARTED_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    turn_id: { schema: { kind: "string" } },
    model_context_window: { schema: { kind: "number" } },
    collaboration_mode_kind: { schema: { kind: "string" }, optional: true },
  },
};

const USER_MESSAGE_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    message: { schema: { kind: "string" } },
    images: { schema: { kind: "array", element: { kind: "any" } } },
    local_images: { schema: { kind: "array", element: { kind: "any" } } },
    text_elements: { schema: { kind: "array", element: { kind: "object", fields: {}, allowUnknown: true } } },
  },
};

const AGENT_MESSAGE_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    message: { schema: { kind: "string" } },
    phase: {
      schema: {
        kind: "union",
        options: [{ kind: "string" }, { kind: "null" }],
      },
    },
    memory_citation: { schema: { kind: "any" }, optional: true },
  },
};

const TOKEN_USAGE_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    input_tokens: { schema: { kind: "number" } },
    cached_input_tokens: { schema: { kind: "number" } },
    output_tokens: { schema: { kind: "number" } },
    reasoning_output_tokens: { schema: { kind: "number" } },
    total_tokens: { schema: { kind: "number" } },
  },
};

const RATE_LIMIT_WINDOW_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    used_percent: { schema: { kind: "number" } },
    window_minutes: { schema: { kind: "number" } },
    resets_at: { schema: { kind: "number" } },
  },
};

const CREDITS_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    has_credits: { schema: { kind: "boolean" } },
    unlimited: { schema: { kind: "boolean" } },
    balance: {
      schema: {
        kind: "union",
        options: [{ kind: "string" }, { kind: "null" }],
      },
    },
  },
};

const TOKEN_COUNT_INFO_SCHEMA: SchemaDescriptor = {
  kind: "union",
  options: [
    { kind: "null" },
    {
      kind: "object",
      fields: {
        total_token_usage: { schema: TOKEN_USAGE_SCHEMA },
        last_token_usage: { schema: TOKEN_USAGE_SCHEMA },
        model_context_window: { schema: { kind: "number" } },
      },
    },
  ],
};

const TOKEN_COUNT_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    info: { schema: TOKEN_COUNT_INFO_SCHEMA },
    rate_limits: {
      schema: {
        kind: "object",
        fields: {
          limit_id: {
            schema: {
              kind: "union",
              options: [{ kind: "string" }, { kind: "null" }],
            },
          },
          limit_name: {
            schema: {
              kind: "union",
              options: [{ kind: "string" }, { kind: "null" }],
            },
          },
          primary: {
            schema: {
              kind: "union",
              options: [{ kind: "null" }, RATE_LIMIT_WINDOW_SCHEMA],
            },
          },
          secondary: {
            schema: {
              kind: "union",
              options: [{ kind: "null" }, RATE_LIMIT_WINDOW_SCHEMA],
            },
          },
          credits: {
            schema: {
              kind: "union",
              options: [{ kind: "null" }, CREDITS_SCHEMA],
            },
          },
          plan_type: {
            schema: {
              kind: "union",
              options: [{ kind: "string" }, { kind: "null" }],
            },
          },
        },
      },
    },
  },
};

const TASK_COMPLETE_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    turn_id: { schema: { kind: "string" } },
    last_agent_message: {
      schema: {
        kind: "union",
        options: [{ kind: "string" }, { kind: "null" }],
      },
    },
  },
};

const EXEC_COMMAND_END_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    process_id: { schema: { kind: "string" } },
    turn_id: { schema: { kind: "string" } },
    command: {
      schema: {
        kind: "array",
        element: { kind: "string" },
      },
    },
    cwd: { schema: { kind: "string" } },
    parsed_cmd: {
      schema: {
        kind: "union",
        options: [
          { kind: "null" },
          {
            kind: "array",
            element: {
              kind: "union",
              options: [
                {
                  kind: "object",
                  fields: {
                    type: { schema: { kind: "string" } },
                    cmd: { schema: { kind: "string" } },
                    name: { schema: { kind: "string" } },
                    path: { schema: { kind: "string" } },
                  },
                },
                {
                  kind: "object",
                  fields: {
                    type: { schema: { kind: "string" } },
                    cmd: { schema: { kind: "string" } },
                    query: { schema: { kind: "string" } },
                    path: {
                      schema: {
                        kind: "union",
                        options: [{ kind: "string" }, { kind: "null" }],
                      },
                    },
                  },
                },
                {
                  kind: "object",
                  fields: {
                    type: { schema: { kind: "string" } },
                    cmd: { schema: { kind: "string" } },
                    path: {
                      schema: {
                        kind: "union",
                        options: [{ kind: "string" }, { kind: "null" }],
                      },
                    },
                  },
                },
                {
                  kind: "object",
                  fields: {
                    type: { schema: { kind: "string" } },
                    cmd: { schema: { kind: "string" } },
                  },
                },
              ],
            },
          },
        ],
      },
    },
    source: { schema: { kind: "string" } },
    stdout: { schema: { kind: "string" } },
    stderr: { schema: { kind: "string" } },
    aggregated_output: { schema: { kind: "string" } },
    exit_code: { schema: { kind: "number" } },
    duration: {
      schema: {
        kind: "object",
        fields: {
          secs: { schema: { kind: "number" } },
          nanos: { schema: { kind: "number" } },
        },
      },
    },
    formatted_output: { schema: { kind: "string" } },
    status: { schema: { kind: "string" } },
  },
};

const PATCH_APPLY_END_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    turn_id: { schema: { kind: "string" } },
    stdout: { schema: { kind: "string" } },
    stderr: { schema: { kind: "string" } },
    success: { schema: { kind: "boolean" } },
    changes: {
      schema: {
        kind: "object",
        fields: {},
        allowUnknown: true,
      },
    },
    status: { schema: { kind: "string" } },
  },
};

const TURN_ABORTED_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    turn_id: { schema: { kind: "string" } },
    reason: { schema: { kind: "string" } },
  },
};

const WEB_SEARCH_END_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    query: { schema: { kind: "string" } },
    action: {
      schema: {
        kind: "object",
        fields: {},
        allowUnknown: true,
      },
      optional: true,
    },
  },
};

const AGENT_REASONING_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    text: { schema: { kind: "string" } },
  },
};

const COLLAB_WAITING_END_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    sender_thread_id: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    statuses: {
      schema: { kind: "object", fields: {}, allowUnknown: true },
      optional: true,
    },
    agent_statuses: {
      schema: { kind: "array", element: { kind: "any" } },
      optional: true,
    },
  },
};

const CONTEXT_COMPACTED_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
  },
};

const COLLAB_AGENT_SPAWN_END_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    sender_thread_id: { schema: { kind: "string" } },
    new_thread_id: {
      schema: {
        kind: "union",
        options: [{ kind: "string" }, { kind: "null" }],
      },
    },
    new_agent_nickname: { schema: { kind: "string" }, optional: true },
    new_agent_role: { schema: { kind: "string" }, optional: true },
    prompt: { schema: { kind: "string" } },
    model: { schema: { kind: "string" } },
    reasoning_effort: { schema: { kind: "string" } },
    status: { schema: { kind: "string" } },
  },
};

const ERROR_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    message: { schema: { kind: "string" } },
    codex_error_info: { schema: { kind: "string" }, optional: true },
  },
};

const COLLAB_AGENT_INTERACTION_END_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    sender_thread_id: { schema: { kind: "string" } },
    receiver_thread_id: { schema: { kind: "string" } },
    receiver_agent_nickname: { schema: { kind: "string" } },
    receiver_agent_role: { schema: { kind: "string" } },
    prompt: { schema: { kind: "string" } },
    status: { schema: { kind: "any" } },
  },
};

const COLLAB_CLOSE_END_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    sender_thread_id: { schema: { kind: "string" } },
    receiver_thread_id: { schema: { kind: "string" } },
    receiver_agent_nickname: { schema: { kind: "string" } },
    receiver_agent_role: { schema: { kind: "string" } },
    status: { schema: { kind: "any" } },
  },
};

const VIEW_IMAGE_TOOL_CALL_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    path: { schema: { kind: "string" } },
  },
};

const ENTERED_REVIEW_MODE_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    target: {
      schema: { kind: "object", fields: {}, allowUnknown: true },
    },
    user_facing_hint: { schema: { kind: "string" } },
  },
};

const EXITED_REVIEW_MODE_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    review_output: { schema: { kind: "any" } },
  },
};

export function parseEventMsg(payload: JsonObject): ParseEventMsgResult {
  if (typeof payload.type !== "string") {
    return {
      ok: false,
      error: {
        message: "event_msg payload is missing a string subtype discriminator",
      },
      ...emptyParserObservations(),
    };
  }

  switch (payload.type) {
    case "task_started":
      return parseKnownEventMsgPayload(payload, TASK_STARTED_SCHEMA, () => ({
        knownSubtype: true,
        type: "task_started",
        turn_id: payload.turn_id as string,
        model_context_window: payload.model_context_window as number,
        ...(typeof payload.collaboration_mode_kind === "string"
          ? { collaboration_mode_kind: payload.collaboration_mode_kind }
          : {}),
      }));
    case "user_message":
      return parseKnownEventMsgPayload(payload, USER_MESSAGE_SCHEMA, () => ({
        knownSubtype: true,
        type: "user_message",
        message: payload.message as string,
        images: (Array.isArray(payload.images) ? payload.images : []) as JsonValue[],
        local_images: (Array.isArray(payload.local_images)
          ? payload.local_images
          : []) as JsonValue[],
        text_elements: payload.text_elements as JsonObject[],
      }));
    case "agent_message":
      return parseKnownEventMsgPayload(payload, AGENT_MESSAGE_SCHEMA, () => ({
        knownSubtype: true,
        type: "agent_message",
        message: payload.message as string,
        phase:
          typeof payload.phase === "string" || payload.phase === null
            ? payload.phase
            : null,
        ...("memory_citation" in payload
          ? { memory_citation: payload.memory_citation ?? null }
          : {}),
      }));
    case "token_count":
      return parseKnownEventMsgPayload(payload, TOKEN_COUNT_SCHEMA, () => {
        const rateLimits = payload.rate_limits as JsonObject;
        const info = parseTokenCountInfo(("info" in payload ? payload.info : null) as JsonValue);

        return {
          knownSubtype: true,
          type: "token_count",
          info,
          rate_limits: {
            limit_id:
              typeof rateLimits.limit_id === "string" || rateLimits.limit_id === null
                ? rateLimits.limit_id
                : null,
            limit_name:
              typeof rateLimits.limit_name === "string" ||
              rateLimits.limit_name === null
                ? rateLimits.limit_name
                : null,
            primary: parseRateLimitWindow(
              ("primary" in rateLimits ? rateLimits.primary : null) as JsonValue,
            ),
            secondary: parseRateLimitWindow(
              ("secondary" in rateLimits ? rateLimits.secondary : null) as JsonValue,
            ),
            credits: parseCredits(
              ("credits" in rateLimits ? rateLimits.credits : null) as JsonValue,
            ),
            plan_type:
              typeof rateLimits.plan_type === "string" ||
              rateLimits.plan_type === null
                ? rateLimits.plan_type
                : null,
          },
        };
      });
    case "task_complete":
      return parseKnownEventMsgPayload(payload, TASK_COMPLETE_SCHEMA, () => ({
        knownSubtype: true,
        type: "task_complete",
        turn_id: payload.turn_id as string,
        last_agent_message:
          typeof payload.last_agent_message === "string" ||
          payload.last_agent_message === null
            ? payload.last_agent_message
            : null,
      }));
    case "exec_command_end":
      return parseKnownEventMsgPayload(payload, EXEC_COMMAND_END_SCHEMA, () => ({
        knownSubtype: true,
        type: "exec_command_end",
        call_id: payload.call_id as string,
        process_id: payload.process_id as string,
        turn_id: payload.turn_id as string,
        command: payload.command as string[],
        cwd: payload.cwd as string,
        parsed_cmd: parseParsedCommands(
          ("parsed_cmd" in payload ? payload.parsed_cmd : null) as JsonValue,
        ),
        source: payload.source as string,
        stdout: payload.stdout as string,
        stderr: payload.stderr as string,
        aggregated_output: payload.aggregated_output as string,
        exit_code: payload.exit_code as number,
        duration: {
          secs: (payload.duration as JsonObject).secs as number,
          nanos: (payload.duration as JsonObject).nanos as number,
        },
        formatted_output: payload.formatted_output as string,
        status: payload.status as string,
      }));
    case "patch_apply_end":
      return parseKnownEventMsgPayload(payload, PATCH_APPLY_END_SCHEMA, () => ({
        knownSubtype: true,
        type: "patch_apply_end",
        call_id: payload.call_id as string,
        turn_id: payload.turn_id as string,
        stdout: payload.stdout as string,
        stderr: payload.stderr as string,
        success: payload.success as boolean,
        changes: parsePatchChanges(payload.changes),
        status: payload.status as string,
      }));
    case "turn_aborted":
      return parseKnownEventMsgPayload(payload, TURN_ABORTED_SCHEMA, () => ({
        knownSubtype: true,
        type: "turn_aborted",
        turn_id: payload.turn_id as string,
        reason: payload.reason as string,
      }));
    case "web_search_end":
      return parseKnownEventMsgPayload(payload, WEB_SEARCH_END_SCHEMA, () => ({
        knownSubtype: true,
        type: "web_search_end",
        call_id: payload.call_id as string,
        query: payload.query as string,
        ...(payload.action &&
        typeof payload.action === "object" &&
        !Array.isArray(payload.action)
          ? { action: payload.action as JsonObject }
          : {}),
      }));
    case "agent_reasoning":
      return parseKnownEventMsgPayload(payload, AGENT_REASONING_SCHEMA, () => ({
        knownSubtype: true,
        type: "agent_reasoning",
        text: payload.text as string,
      }));
    case "collab_waiting_end":
      return parseKnownEventMsgPayload(payload, COLLAB_WAITING_END_SCHEMA, () => ({
        knownSubtype: true,
        type: "collab_waiting_end",
        sender_thread_id: payload.sender_thread_id as string,
        call_id: payload.call_id as string,
        ...(payload.statuses &&
        typeof payload.statuses === "object" &&
        !Array.isArray(payload.statuses)
          ? { statuses: payload.statuses as JsonObject }
          : {}),
        ...(Array.isArray(payload.agent_statuses)
          ? { agent_statuses: payload.agent_statuses as JsonValue[] }
          : {}),
      }));
    case "context_compacted":
      return parseKnownEventMsgPayload(
        payload,
        CONTEXT_COMPACTED_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "context_compacted",
        }),
      );
    case "collab_agent_spawn_end":
      return parseKnownEventMsgPayload(
        payload,
        COLLAB_AGENT_SPAWN_END_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "collab_agent_spawn_end",
          call_id: payload.call_id as string,
          sender_thread_id: payload.sender_thread_id as string,
          new_thread_id:
            typeof payload.new_thread_id === "string" ||
            payload.new_thread_id === null
              ? payload.new_thread_id
              : null,
          ...(typeof payload.new_agent_nickname === "string"
            ? { new_agent_nickname: payload.new_agent_nickname }
            : {}),
          ...(typeof payload.new_agent_role === "string"
            ? { new_agent_role: payload.new_agent_role }
            : {}),
          prompt: payload.prompt as string,
          model: payload.model as string,
          reasoning_effort: payload.reasoning_effort as string,
          status: payload.status as string,
        }),
      );
    case "error":
      return parseKnownEventMsgPayload(payload, ERROR_SCHEMA, () => ({
        knownSubtype: true,
        type: "error",
        message: payload.message as string,
        ...(typeof payload.codex_error_info === "string"
          ? { codex_error_info: payload.codex_error_info }
          : {}),
      }));
    case "collab_agent_interaction_end":
      return parseKnownEventMsgPayload(
        payload,
        COLLAB_AGENT_INTERACTION_END_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "collab_agent_interaction_end",
          call_id: payload.call_id as string,
          sender_thread_id: payload.sender_thread_id as string,
          receiver_thread_id: payload.receiver_thread_id as string,
          receiver_agent_nickname: payload.receiver_agent_nickname as string,
          receiver_agent_role: payload.receiver_agent_role as string,
          prompt: payload.prompt as string,
          status: ("status" in payload ? payload.status : null) as JsonValue,
        }),
      );
    case "collab_close_end":
      return parseKnownEventMsgPayload(payload, COLLAB_CLOSE_END_SCHEMA, () => ({
        knownSubtype: true,
        type: "collab_close_end",
        call_id: payload.call_id as string,
        sender_thread_id: payload.sender_thread_id as string,
        receiver_thread_id: payload.receiver_thread_id as string,
        receiver_agent_nickname: payload.receiver_agent_nickname as string,
        receiver_agent_role: payload.receiver_agent_role as string,
        status: ("status" in payload ? payload.status : null) as JsonValue,
      }));
    case "view_image_tool_call":
      return parseKnownEventMsgPayload(
        payload,
        VIEW_IMAGE_TOOL_CALL_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "view_image_tool_call",
          call_id: payload.call_id as string,
          path: payload.path as string,
        }),
      );
    case "entered_review_mode":
      return parseKnownEventMsgPayload(
        payload,
        ENTERED_REVIEW_MODE_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "entered_review_mode",
          target: payload.target as JsonObject,
          user_facing_hint: payload.user_facing_hint as string,
        }),
      );
    case "exited_review_mode":
      return parseKnownEventMsgPayload(
        payload,
        EXITED_REVIEW_MODE_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "exited_review_mode",
          review_output: ("review_output" in payload
            ? payload.review_output
            : null) as JsonValue,
        }),
      );
    default:
      return {
        ok: true,
        payload: {
          knownSubtype: false,
          type: payload.type,
          rawPayload: payload,
        },
        ...emptyParserObservations(),
      };
  }
}

function parseParsedCommands(value: JsonValue): EventMsgParsedCommand[] | null {
  if (value === null) {
    return null;
  }

  if (!Array.isArray(value)) {
    return null;
  }

  return value
    .filter((item): item is JsonObject => isJsonObject(item))
    .flatMap((item) => {
      const parsedCommand = parseParsedCommand(item);
      return parsedCommand ? [parsedCommand] : [];
    });
}

function parseParsedCommand(value: JsonObject): EventMsgParsedCommand | null {
  if (value.type === "read" && typeof value.cmd === "string") {
    if (typeof value.name === "string" && typeof value.path === "string") {
      return {
        type: "read",
        cmd: value.cmd,
        name: value.name,
        path: value.path,
      };
    }
    return null;
  }

  if (value.type === "search" && typeof value.cmd === "string") {
    if (
      typeof value.query === "string" &&
      (typeof value.path === "string" || value.path === null)
    ) {
      return {
        type: "search",
        cmd: value.cmd,
        query: value.query,
        path: value.path,
      };
    }
    return null;
  }

  if (value.type === "list_files" && typeof value.cmd === "string") {
    if (typeof value.path === "string" || value.path === null) {
      return {
        type: "list_files",
        cmd: value.cmd,
        path: value.path,
      };
    }
    return null;
  }

  if (value.type === "unknown" && typeof value.cmd === "string") {
    return {
      type: "unknown",
      cmd: value.cmd,
    };
  }

  return null;
}

function parsePatchChanges(value: unknown): Record<string, EventMsgPatchChange> {
  if (!isJsonObject(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).flatMap(([path, changeValue]) => {
      if (!isJsonObject(changeValue)) {
        return [];
      }

      const change = parsePatchChange(changeValue);
      return change ? [[path, change]] : [];
    }),
  );
}

function parsePatchChange(value: JsonObject): EventMsgPatchChange | null {
  if (value.type === "add" && typeof value.content === "string") {
    return {
      type: "add",
      content: value.content,
    };
  }

  if (
    value.type === "update" &&
    typeof value.unified_diff === "string" &&
    (typeof value.move_path === "string" || value.move_path === null)
  ) {
    return {
      type: "update",
      unified_diff: value.unified_diff,
      move_path: value.move_path,
    };
  }

  return null;
}

function parseKnownEventMsgPayload(
  payload: JsonObject,
  schema: SchemaDescriptor,
  buildPayload: () => Exclude<RawEventMsgPayload, { knownSubtype: false }>,
): ParseEventMsgResult {
  const observations = inspectValueAgainstSchema(payload, schema, "payload");

  if (observations.shapeVariants.length > 0) {
    return {
      ok: false,
      error: {
        message: "event_msg payload did not match the maintained raw schema",
      },
      ...observations,
    };
  }

  return {
    ok: true,
    payload: buildPayload(),
    ...observations,
  };
}

function parseTokenCountInfo(value: JsonValue): EventMsgTokenCountInfo | null {
  if (value === null || !isJsonObject(value)) {
    return null;
  }

  return {
    total_token_usage: parseTokenUsage(value.total_token_usage as JsonValue),
    last_token_usage: parseTokenUsage(value.last_token_usage as JsonValue),
    model_context_window: value.model_context_window as number,
  };
}

function parseTokenUsage(value: JsonValue): EventMsgTokenUsage {
  const usage = value as JsonObject;

  return {
    input_tokens: usage.input_tokens as number,
    cached_input_tokens: usage.cached_input_tokens as number,
    output_tokens: usage.output_tokens as number,
    reasoning_output_tokens: usage.reasoning_output_tokens as number,
    total_tokens: usage.total_tokens as number,
  };
}

function parseRateLimitWindow(value: JsonValue): EventMsgRateLimitWindow | null {
  if (value === null || !isJsonObject(value)) {
    return null;
  }

  return {
    used_percent: value.used_percent as number,
    window_minutes: value.window_minutes as number,
    resets_at: value.resets_at as number,
  };
}

function parseCredits(value: JsonValue): EventMsgCredits | null {
  if (value === null || !isJsonObject(value)) {
    return null;
  }

  return {
    has_credits: value.has_credits as boolean,
    unlimited: value.unlimited as boolean,
    balance:
      typeof value.balance === "string" || value.balance === null
        ? value.balance
        : null,
  };
}
