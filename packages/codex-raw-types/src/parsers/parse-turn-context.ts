import { isJsonObject, type JsonObject } from "../raw-types/common.js";
import type { RawTurnContextPayload } from "../raw-types/turn-context.js";
import type { ParserObservations } from "./parser-observations.js";
import { inspectValueAgainstSchema, type SchemaDescriptor } from "./schema-inspector.js";

export type ParseTurnContextResult =
  | ({ ok: true; payload: RawTurnContextPayload } & ParserObservations)
  | ({ ok: false; error: { message: string } } & ParserObservations);

const TURN_CONTEXT_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    turn_id: { schema: { kind: "string" } },
    trace_id: { schema: { kind: "string" }, optional: true },
    cwd: { schema: { kind: "string" } },
    current_date: { schema: { kind: "string" } },
    timezone: { schema: { kind: "string" } },
    approval_policy: { schema: { kind: "string" } },
    sandbox_policy: {
      schema: {
        kind: "union",
        options: [
          {
            kind: "object",
            fields: {
              type: { schema: { kind: "string" } },
            },
          },
          {
            kind: "object",
            fields: {
              type: { schema: { kind: "string" } },
              writable_roots: {
                schema: { kind: "array", element: { kind: "string" } },
              },
              network_access: { schema: { kind: "boolean" } },
              exclude_tmpdir_env_var: { schema: { kind: "boolean" } },
              exclude_slash_tmp: { schema: { kind: "boolean" } },
            },
          },
        ],
      },
    },
    model: { schema: { kind: "string" } },
    personality: { schema: { kind: "string" } },
    collaboration_mode: {
      schema: {
        kind: "object",
        fields: {
          mode: { schema: { kind: "string" } },
          settings: {
            schema: {
              kind: "object",
              fields: {
                model: { schema: { kind: "string" } },
                reasoning_effort: {
                  schema: {
                    kind: "union",
                    options: [{ kind: "string" }, { kind: "null" }],
                  },
                },
                developer_instructions: {
                  schema: {
                    kind: "union",
                    options: [{ kind: "string" }, { kind: "null" }],
                  },
                },
              },
            },
          },
        },
      },
    },
    realtime_active: { schema: { kind: "boolean" } },
    effort: { schema: { kind: "string" }, optional: true },
    summary: { schema: { kind: "string" } },
    user_instructions: { schema: { kind: "string" } },
    developer_instructions: { schema: { kind: "string" }, optional: true },
    final_output_json_schema: {
      schema: {
        kind: "object",
        fields: {},
        allowUnknown: true,
      },
      optional: true,
    },
    truncation_policy: {
      schema: {
        kind: "object",
        fields: {
          mode: { schema: { kind: "string" } },
          limit: { schema: { kind: "number" } },
        },
      },
    },
  },
};

export function parseTurnContext(payload: JsonObject): ParseTurnContextResult {
  const observations = inspectValueAgainstSchema(payload, TURN_CONTEXT_SCHEMA, "payload");

  if (observations.shapeVariants.length > 0) {
    return {
      ok: false,
      error: {
        message: "turn_context payload did not match the maintained raw schema",
      },
      ...observations,
    };
  }

  const sandboxPolicy = payload.sandbox_policy as JsonObject;
  const collaborationMode = payload.collaboration_mode as JsonObject;
  const collaborationSettings = collaborationMode.settings as JsonObject;
  const truncationPolicy = payload.truncation_policy as JsonObject;

  const result: RawTurnContextPayload = {
    turn_id: payload.turn_id as string,
    cwd: payload.cwd as string,
    current_date: payload.current_date as string,
    timezone: payload.timezone as string,
    approval_policy: payload.approval_policy as string,
    sandbox_policy:
      typeof sandboxPolicy.writable_roots === "undefined"
        ? {
            type: sandboxPolicy.type as "danger-full-access",
          }
        : {
            type: sandboxPolicy.type as "workspace-write",
            writable_roots: sandboxPolicy.writable_roots as string[],
            network_access: sandboxPolicy.network_access as boolean,
            exclude_tmpdir_env_var: sandboxPolicy.exclude_tmpdir_env_var as boolean,
            exclude_slash_tmp: sandboxPolicy.exclude_slash_tmp as boolean,
          },
    model: payload.model as string,
    personality: payload.personality as string,
    collaboration_mode: {
      mode: collaborationMode.mode as string,
      settings: {
        model: collaborationSettings.model as string,
        reasoning_effort:
          (typeof collaborationSettings.reasoning_effort === "string" ||
          collaborationSettings.reasoning_effort === null
            ? collaborationSettings.reasoning_effort
            : null) as string | null,
        developer_instructions:
          collaborationSettings.developer_instructions as string | null,
      },
    },
    realtime_active: payload.realtime_active as boolean,
    summary: payload.summary as string,
    user_instructions: payload.user_instructions as string,
    truncation_policy: {
      mode: truncationPolicy.mode as string,
      limit: truncationPolicy.limit as number,
    },
    ...(typeof payload.trace_id === "string" ? { trace_id: payload.trace_id } : {}),
    ...(typeof payload.effort === "string" ? { effort: payload.effort } : {}),
    ...(typeof payload.developer_instructions === "string"
      ? { developer_instructions: payload.developer_instructions }
      : {}),
    ...(isJsonObject(payload.final_output_json_schema)
      ? { final_output_json_schema: payload.final_output_json_schema }
      : {}),
  };

  return {
    ok: true,
    payload: result,
    ...observations,
  };
}
