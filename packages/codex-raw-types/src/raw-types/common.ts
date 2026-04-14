/** JSON 标量值。 */
export type JsonPrimitive = string | number | boolean | null;

/** JSON 值。 */
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];

/** JSON 对象。 */
export interface JsonObject {
  [key: string]: JsonValue;
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
