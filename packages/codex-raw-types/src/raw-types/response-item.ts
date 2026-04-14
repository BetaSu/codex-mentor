import type { JsonObject, JsonValue } from "./common.js";

/** 已建模的 `response_item.message.content[]` 输入文本片段。 */
export interface ResponseItemInputTextPart {
  /** 当前内容片段类型。 */
  type: "input_text";
  /** 当前文本内容。 */
  text: string;
}

/** 已建模的 `response_item.message.content[]` 输出文本片段。 */
export interface ResponseItemOutputTextPart {
  /** 当前内容片段类型。 */
  type: "output_text";
  /** 当前文本内容。 */
  text: string;
}

/** 尚未建模的 `response_item.message.content[]` 片段。 */
export interface UnknownResponseItemContentPart extends JsonObject {
  /** 当前未知内容片段类型字符串。 */
  type: string;
  /** 保留原始内容片段对象形状。 */
  [key: string]: JsonValue;
}

/** `response_item.message.content[]` 的当前建模集合。 */
export type ResponseItemContentPart =
  | ResponseItemInputTextPart
  | ResponseItemOutputTextPart
  | UnknownResponseItemContentPart;

/** 已建模的 `response_item.function_call_output.output[]` 输入图片项。 */
export interface ResponseItemFunctionCallOutputInputImage {
  /** 当前输出数组项类型。 */
  type: "input_image";
  /** 图片数据或远程 URL。 */
  image_url: string;
}

/** `response_item.function_call_output.output` 的当前建模集合。 */
export type ResponseItemFunctionCallOutput =
  | string
  | string[]
  | ResponseItemFunctionCallOutputInputImage[];

/** 已建模的 `response_item.message` payload。 */
export interface RawMessageResponseItem {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `response_item` 的 subtype。 */
  type: "message";
  /** 消息角色，例如 `user`、`assistant`、`developer`。 */
  role: string;
  /** 消息内容片段数组，当前阶段保持原始结构。 */
  content: ResponseItemContentPart[];
  /** 消息阶段，当前语料里仅部分消息携带。 */
  phase?: string;
}

/** 已建模的 `response_item.reasoning` payload。 */
export interface RawReasoningResponseItem {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `response_item` 的 subtype。 */
  type: "reasoning";
  /** 当前推理摘要列表，当前语料里通常为空数组。 */
  summary: JsonValue[];
  /** 当前推理内容，当前语料里观察到可能为 `null`。 */
  content: JsonValue;
  /** 加密后的推理内容。 */
  encrypted_content: string;
}

/** 已建模的 `response_item.function_call` payload。 */
export interface RawFunctionCallResponseItem {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `response_item` 的 subtype。 */
  type: "function_call";
  /** 被调用的函数名。 */
  name: string;
  /** 函数调用参数的原始字符串。 */
  arguments: string;
  /** 函数调用 id。 */
  call_id: string;
}

/** 已建模的 `response_item.function_call_output` payload。 */
export interface RawFunctionCallOutputResponseItem {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `response_item` 的 subtype。 */
  type: "function_call_output";
  /** 函数调用 id。 */
  call_id: string;
  /** 函数输出，当前语料里已观察到字符串和输入图片数组两种顶层形状。 */
  output: ResponseItemFunctionCallOutput;
}

/** 已建模的 `response_item.web_search_call` payload。 */
export interface RawWebSearchCallResponseItem {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `response_item` 的 subtype。 */
  type: "web_search_call";
  /** 当前 web search 调用状态。 */
  status: string;
  /** 当前 web search 的动作对象，部分语料里出现。 */
  action?: JsonObject;
}

/** 已建模的 `response_item.custom_tool_call` payload。 */
export interface RawCustomToolCallResponseItem {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `response_item` 的 subtype。 */
  type: "custom_tool_call";
  /** 当前自定义工具调用状态。 */
  status: string;
  /** 自定义工具调用 id。 */
  call_id: string;
  /** 自定义工具名称。 */
  name: string;
  /** 自定义工具输入，当前真实语料里稳定为字符串。 */
  input: string;
}

/** 已建模的 `response_item.custom_tool_call_output` payload。 */
export interface RawCustomToolCallOutputResponseItem {
  /** 标记当前 payload 属于已知 subtype。 */
  knownSubtype: true;
  /** `response_item` 的 subtype。 */
  type: "custom_tool_call_output";
  /** 自定义工具调用 id。 */
  call_id: string;
  /** 自定义工具输出，当前真实语料里稳定为字符串。 */
  output: string;
}

/** 尚未建模的 `response_item` subtype。 */
export interface UnknownResponseItemPayload {
  /** 标记当前 payload 尚未进入已知 subtype 集合。 */
  knownSubtype: false;
  /** 当前未知 subtype 的原始类型字符串。 */
  type: string;
  /** 保留原始 payload 形状以支持后续收敛。 */
  rawPayload: JsonObject;
}

/** `response_item` 原始 payload 的当前建模集合。 */
export type RawResponseItemPayload =
  | RawMessageResponseItem
  | RawReasoningResponseItem
  | RawFunctionCallResponseItem
  | RawFunctionCallOutputResponseItem
  | RawWebSearchCallResponseItem
  | RawCustomToolCallResponseItem
  | RawCustomToolCallOutputResponseItem
  | UnknownResponseItemPayload;
