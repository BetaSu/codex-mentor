import { isJsonObject } from "../raw-types/common.js";
import {
  emptyParserObservations,
  mergeParserObservations,
  type ParserObservations,
  type ShapeVariantObservation,
  type UnknownFieldPathObservation,
} from "./parser-observations.js";

export type SchemaDescriptor =
  | { kind: "string" }
  | { kind: "number" }
  | { kind: "boolean" }
  | { kind: "null" }
  | { kind: "any" }
  | { kind: "array"; element: SchemaDescriptor }
  | {
      kind: "object";
      fields: Record<string, SchemaFieldDescriptor>;
      allowUnknown?: boolean;
    }
  | { kind: "union"; options: SchemaDescriptor[] };

export interface SchemaFieldDescriptor {
  schema: SchemaDescriptor;
  optional?: boolean;
}

export function inspectValueAgainstSchema(
  value: unknown,
  schema: SchemaDescriptor,
  path: string,
): ParserObservations {
  switch (schema.kind) {
    case "any":
      return emptyParserObservations();
    case "string":
      return typeof value === "string"
        ? emptyParserObservations()
        : shapeVariant(path, schema, value);
    case "number":
      return typeof value === "number"
        ? emptyParserObservations()
        : shapeVariant(path, schema, value);
    case "boolean":
      return typeof value === "boolean"
        ? emptyParserObservations()
        : shapeVariant(path, schema, value);
    case "null":
      return value === null ? emptyParserObservations() : shapeVariant(path, schema, value);
    case "array":
      if (!Array.isArray(value)) {
        return shapeVariant(path, schema, value);
      }

      return value.reduce<ParserObservations>(
        (merged, item) =>
          mergeParserObservations(
            merged,
            inspectValueAgainstSchema(item, schema.element, `${path}[]`),
          ),
        emptyParserObservations(),
      );
    case "object":
      return inspectObjectAgainstSchema(value, schema, path);
    case "union":
      return inspectUnionAgainstSchema(value, schema, path);
  }
}

function inspectObjectAgainstSchema(
  value: unknown,
  schema: Extract<SchemaDescriptor, { kind: "object" }>,
  path: string,
): ParserObservations {
  if (!isJsonObject(value)) {
    return shapeVariant(path, schema, value);
  }

  const observations: ParserObservations = emptyParserObservations();

  for (const [fieldName, fieldDescriptor] of Object.entries(schema.fields)) {
    if (!(fieldName in value)) {
      if (!fieldDescriptor.optional) {
        observations.shapeVariants.push({
          fieldPath: joinPath(path, fieldName),
          expectedShapeSummary: summarizeSchema(fieldDescriptor.schema),
          observedShapeSummary: "missing",
          sampleValuePreview: "missing",
        });
      }

      continue;
    }

    const childValue = value[fieldName];
    const childPath = joinPath(path, fieldName);
    const childObservations = inspectValueAgainstSchema(
      childValue,
      fieldDescriptor.schema,
      childPath,
    );

    observations.unknownFieldPaths.push(...childObservations.unknownFieldPaths);
    observations.shapeVariants.push(...childObservations.shapeVariants);
  }

  if (!schema.allowUnknown) {
    for (const [fieldName, fieldValue] of Object.entries(value)) {
      if (fieldName in schema.fields) {
        continue;
      }

      observations.unknownFieldPaths.push({
        fieldPath: joinPath(path, fieldName),
        observedValueKind: getValueKind(fieldValue),
        sampleValuePreview: previewValue(fieldValue),
      });
    }
  }

  return observations;
}

function inspectUnionAgainstSchema(
  value: unknown,
  schema: Extract<SchemaDescriptor, { kind: "union" }>,
  path: string,
): ParserObservations {
  const optionResults = schema.options.map((option) => ({
    option,
    observations: inspectValueAgainstSchema(value, option, path),
  }));

  const shapeCompatible = optionResults.filter(
    ({ observations }) => observations.shapeVariants.length === 0,
  );

  if (shapeCompatible.length > 0) {
    shapeCompatible.sort(
      (left, right) =>
        left.observations.unknownFieldPaths.length -
        right.observations.unknownFieldPaths.length,
    );

    return shapeCompatible[0]?.observations ?? emptyParserObservations();
  }

  return shapeVariant(path, schema, value);
}

function shapeVariant(
  path: string,
  schema: SchemaDescriptor,
  value: unknown,
): ParserObservations {
  const observation: ShapeVariantObservation = {
    fieldPath: path,
    expectedShapeSummary: summarizeSchema(schema),
    observedShapeSummary: getValueKind(value),
    sampleValuePreview: previewValue(value),
  };

  return {
    unknownFieldPaths: [],
    shapeVariants: [observation],
  };
}

function joinPath(basePath: string, fieldName: string): string {
  return `${basePath}.${fieldName}`;
}

function previewValue(value: unknown): string {
  if (typeof value === "string") {
    return value.slice(0, 200);
  }

  try {
    return JSON.stringify(value).slice(0, 200);
  } catch {
    return String(value).slice(0, 200);
  }
}

function summarizeSchema(schema: SchemaDescriptor): string {
  switch (schema.kind) {
    case "string":
    case "number":
    case "boolean":
    case "null":
    case "any":
      return schema.kind;
    case "array":
      return `array<${summarizeSchema(schema.element)}>`;
    case "object":
      return "object";
    case "union":
      return schema.options.map((option) => summarizeSchema(option)).join(" | ");
  }
}

function getValueKind(value: unknown): string {
  if (value === null) {
    return "null";
  }

  if (Array.isArray(value)) {
    return "array";
  }

  return typeof value;
}
