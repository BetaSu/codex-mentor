import { isJsonObject, type JsonObject, type JsonValue } from "../raw-types/common.js";
import type {
  ResponseItemFunctionCallOutput,
  RawResponseItemPayload,
  ResponseItemContentPart,
} from "../raw-types/response-item.js";
import type { ParserObservations } from "./parser-observations.js";
import { emptyParserObservations } from "./parser-observations.js";
import { inspectValueAgainstSchema, type SchemaDescriptor } from "./schema-inspector.js";

export type ParseResponseItemResult =
  | ({ ok: true; payload: RawResponseItemPayload } & ParserObservations)
  | ({ ok: false; error: { message: string } } & ParserObservations);

const MESSAGE_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    role: { schema: { kind: "string" } },
    content: {
      schema: {
        kind: "array",
        element: {
          kind: "union",
          options: [
            {
              kind: "object",
              fields: {
                type: { schema: { kind: "string" } },
                text: { schema: { kind: "string" } },
              },
              allowUnknown: true,
            },
            {
              kind: "object",
              fields: {
                type: { schema: { kind: "string" } },
              },
              allowUnknown: true,
            },
          ],
        },
      },
    },
    phase: { schema: { kind: "string" }, optional: true },
  },
};

const REASONING_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    summary: { schema: { kind: "array", element: { kind: "any" } } },
    content: { schema: { kind: "any" } },
    encrypted_content: { schema: { kind: "string" } },
  },
};

const FUNCTION_CALL_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    name: { schema: { kind: "string" } },
    arguments: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
  },
};

const FUNCTION_CALL_OUTPUT_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    output: {
      schema: {
        kind: "union",
        options: [
          { kind: "string" },
          {
            kind: "array",
            element: { kind: "string" },
          },
          {
            kind: "array",
            element: {
              kind: "object",
              fields: {
                type: { schema: { kind: "string" } },
                image_url: { schema: { kind: "string" } },
              },
            },
          },
        ],
      },
    },
  },
};

const WEB_SEARCH_CALL_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    status: { schema: { kind: "string" } },
    action: {
      schema: { kind: "object", fields: {}, allowUnknown: true },
      optional: true,
    },
  },
};

const CUSTOM_TOOL_CALL_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    status: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    name: { schema: { kind: "string" } },
    input: { schema: { kind: "string" } },
  },
};

const CUSTOM_TOOL_CALL_OUTPUT_SCHEMA: SchemaDescriptor = {
  kind: "object",
  fields: {
    type: { schema: { kind: "string" } },
    call_id: { schema: { kind: "string" } },
    output: { schema: { kind: "string" } },
  },
};

export function parseResponseItem(payload: JsonObject): ParseResponseItemResult {
  if (typeof payload.type !== "string") {
    return {
      ok: false,
      error: {
        message: "response_item payload is missing a string subtype discriminator",
      },
      ...emptyParserObservations(),
    };
  }

  switch (payload.type) {
    case "message":
      return parseKnownResponseItemPayload(payload, MESSAGE_SCHEMA, () => ({
        knownSubtype: true,
        type: "message",
        role: payload.role as string,
        content: Array.isArray(payload.content)
          ? payload.content
              .filter((part): part is JsonObject => isJsonObject(part))
              .map((part) => parseMessageContentPart(part))
          : [],
        ...(typeof payload.phase === "string" ? { phase: payload.phase } : {}),
      }));
    case "reasoning":
      return parseKnownResponseItemPayload(payload, REASONING_SCHEMA, () => ({
        knownSubtype: true,
        type: "reasoning",
        summary: (Array.isArray(payload.summary) ? payload.summary : []) as JsonValue[],
        content: ("content" in payload ? payload.content : null) as JsonValue,
        encrypted_content: payload.encrypted_content as string,
      }));
    case "function_call":
      return parseKnownResponseItemPayload(payload, FUNCTION_CALL_SCHEMA, () => ({
        knownSubtype: true,
        type: "function_call",
        name: payload.name as string,
        arguments: payload.arguments as string,
        call_id: payload.call_id as string,
      }));
    case "function_call_output":
      return parseKnownResponseItemPayload(
        payload,
        FUNCTION_CALL_OUTPUT_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "function_call_output",
          call_id: payload.call_id as string,
          output: parseFunctionCallOutput(
            ("output" in payload ? payload.output : "") as JsonValue,
          ),
        }),
      );
    case "web_search_call":
      return parseKnownResponseItemPayload(payload, WEB_SEARCH_CALL_SCHEMA, () => ({
        knownSubtype: true,
        type: "web_search_call",
        status: payload.status as string,
        ...(payload.action &&
        typeof payload.action === "object" &&
        !Array.isArray(payload.action)
          ? { action: payload.action as JsonObject }
          : {}),
      }));
    case "custom_tool_call":
      return parseKnownResponseItemPayload(payload, CUSTOM_TOOL_CALL_SCHEMA, () => ({
        knownSubtype: true,
        type: "custom_tool_call",
        status: payload.status as string,
        call_id: payload.call_id as string,
        name: payload.name as string,
        input: payload.input as string,
      }));
    case "custom_tool_call_output":
      return parseKnownResponseItemPayload(
        payload,
        CUSTOM_TOOL_CALL_OUTPUT_SCHEMA,
        () => ({
          knownSubtype: true,
          type: "custom_tool_call_output",
          call_id: payload.call_id as string,
          output: payload.output as string,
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

function parseKnownResponseItemPayload(
  payload: JsonObject,
  schema: SchemaDescriptor,
  buildPayload: () => Exclude<RawResponseItemPayload, { knownSubtype: false }>,
): ParseResponseItemResult {
  const observations = inspectValueAgainstSchema(payload, schema, "payload");

  if (observations.shapeVariants.length > 0) {
    return {
      ok: false,
      error: {
        message: "response_item payload did not match the maintained raw schema",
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

function parseMessageContentPart(part: JsonObject): ResponseItemContentPart {
  if (part.type === "input_text" && typeof part.text === "string") {
    return {
      type: "input_text",
      text: part.text,
    };
  }

  if (part.type === "output_text" && typeof part.text === "string") {
    return {
      type: "output_text",
      text: part.text,
    };
  }

  return {
    ...part,
    type: typeof part.type === "string" ? part.type : "unknown",
  };
}

function parseFunctionCallOutput(value: JsonValue): ResponseItemFunctionCallOutput {
  if (typeof value === "string") {
    return value;
  }

  if (!Array.isArray(value)) {
    return "";
  }

  if (value.every((item) => typeof item === "string")) {
    return value;
  }

  return value
    .filter((item): item is JsonObject => isJsonObject(item))
    .flatMap((item) => {
      if (item.type === "input_image" && typeof item.image_url === "string") {
        return [
          {
            type: "input_image" as const,
            image_url: item.image_url,
          },
        ];
      }

      return [];
    });
}
