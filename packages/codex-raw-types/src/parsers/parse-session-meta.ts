import { isJsonObject, type JsonObject } from "../raw-types/common.js";
import type {
  RawSessionMetaPayload,
  SessionMetaGit,
  SessionMetaObjectSource,
} from "../raw-types/session-meta.js";
import type { ParserObservations } from "./parser-observations.js";
import { inspectValueAgainstSchema, type SchemaDescriptor } from "./schema-inspector.js";

export type ParseSessionMetaResult =
  | ({ ok: true; payload: RawSessionMetaPayload } & ParserObservations)
  | ({ ok: false; error: { message: string } } & ParserObservations);

const SESSION_META_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    id: { schema: { kind: "string" } },
    forked_from_id: { schema: { kind: "string" }, optional: true },
    timestamp: { schema: { kind: "string" } },
    cwd: { schema: { kind: "string" } },
    originator: { schema: { kind: "string" } },
    cli_version: { schema: { kind: "string" } },
    source: {
      schema: {
        kind: "union",
        options: [
          { kind: "string" },
          {
            kind: "object",
            fields: {
              subagent: {
                schema: {
                  kind: "union",
                  options: [
                    { kind: "string" },
                    {
                      kind: "object",
                      fields: {
                        thread_spawn: { schema: { kind: "any" }, optional: true },
                        other: { schema: { kind: "string" }, optional: true },
                      },
                      allowUnknown: true,
                    },
                  ],
                },
                optional: true,
              },
            },
            allowUnknown: true,
          },
        ],
      },
    },
    agent_nickname: { schema: { kind: "string" }, optional: true },
    agent_role: { schema: { kind: "string" }, optional: true },
    model_provider: { schema: { kind: "string" }, optional: true },
    base_instructions: {
      schema: {
        kind: "object",
        fields: {
          text: { schema: { kind: "string" } },
        },
      },
      optional: true,
    },
    git: {
      schema: {
        kind: "object",
        fields: {
          commit_hash: { schema: { kind: "string" }, optional: true },
          branch: { schema: { kind: "string" }, optional: true },
          repository_url: { schema: { kind: "string" }, optional: true },
        },
      },
      optional: true,
    },
    dynamic_tools: {
      schema: {
        kind: "array",
        element: {
          kind: "object",
          fields: {},
          allowUnknown: true,
        },
      },
      optional: true,
    },
  },
};

export function parseSessionMeta(payload: JsonObject): ParseSessionMetaResult {
  const observations = inspectValueAgainstSchema(payload, SESSION_META_SCHEMA, "payload");

  if (observations.shapeVariants.length > 0) {
    return {
      ok: false,
      error: {
        message: "session_meta payload did not match the maintained raw schema",
      },
      ...observations,
    };
  }

  if (typeof payload.source !== "string" && !isJsonObject(payload.source)) {
    return {
      ok: false,
      error: {
        message: "session_meta source is neither string nor object",
      },
      ...observations,
    };
  }

  const sourceObject =
    typeof payload.source === "string" ? null : (payload.source as JsonObject);
  const subagentValue = sourceObject?.subagent;
  const subagentObject =
    subagentValue && typeof subagentValue === "object" && !Array.isArray(subagentValue)
      ? (subagentValue as JsonObject)
      : undefined;
  const threadSpawnObject = subagentObject?.thread_spawn as JsonObject | undefined;

  const result: RawSessionMetaPayload = {
    id: payload.id as string,
    timestamp: payload.timestamp as string,
    cwd: payload.cwd as string,
    originator: payload.originator as string,
    cli_version: payload.cli_version as string,
    source:
      typeof payload.source === "string"
        ? payload.source
        : ({
            ...(typeof subagentValue === "string"
              ? { subagent: subagentValue }
              : {}),
            ...(threadSpawnObject
              ? {
                  subagent: {
                    thread_spawn: {
                      parent_thread_id: threadSpawnObject.parent_thread_id as string,
                      depth: threadSpawnObject.depth as number,
                      ...optionalStringOrNullField(
                        threadSpawnObject.agent_path,
                        "agent_path",
                      ),
                      ...optionalStringField(
                        threadSpawnObject.agent_nickname,
                        "agent_nickname",
                      ),
                      ...optionalStringField(
                        threadSpawnObject.agent_role,
                        "agent_role",
                      ),
                    },
                  },
                }
              : {}),
            ...(!threadSpawnObject && typeof subagentObject?.other === "string"
              ? {
                  subagent: {
                    other: subagentObject.other,
                  },
                }
              : {}),
          } satisfies SessionMetaObjectSource),
    ...optionalStringField(payload.forked_from_id, "forked_from_id"),
    ...optionalStringField(payload.agent_nickname, "agent_nickname"),
    ...optionalStringField(payload.agent_role, "agent_role"),
    ...optionalStringField(payload.model_provider, "model_provider"),
    ...optionalBaseInstructions(payload.base_instructions),
    ...optionalGit(payload.git),
    ...optionalDynamicTools(payload.dynamic_tools),
  };

  return {
    ok: true,
    payload: result,
    ...observations,
  };
}

function optionalDynamicTools(
  value: unknown,
): Record<"dynamic_tools", JsonObject[]> | Record<string, never> {
  if (!Array.isArray(value)) {
    return {};
  }

  return {
    dynamic_tools: value.filter((item): item is JsonObject => isJsonObject(item)),
  };
}

function optionalStringField(value: unknown, key: string): Record<string, string> {
  return typeof value === "string" ? { [key]: value } : {};
}

function optionalStringOrNullField(
  value: unknown,
  key: string,
): Record<string, string | null> {
  return typeof value === "string" || value === null ? { [key]: value } : {};
}

function optionalBaseInstructions(
  value: unknown,
): Record<"base_instructions", { text: string }> | Record<string, never> {
  if (!isJsonObject(value) || typeof value.text !== "string") {
    return {};
  }

  return {
    base_instructions: {
      text: value.text,
    },
  };
}

function optionalGit(
  value: unknown,
): Record<"git", SessionMetaGit> | Record<string, never> {
  if (!isJsonObject(value)) {
    return {};
  }

  return {
    git: {
      ...optionalStringField(value.commit_hash, "commit_hash"),
      ...optionalStringField(value.branch, "branch"),
      ...optionalStringField(value.repository_url, "repository_url"),
    },
  };
}
