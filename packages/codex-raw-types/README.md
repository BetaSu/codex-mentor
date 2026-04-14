# @codex-mentor/codex-raw-types

## 作用

`@codex-mentor/codex-raw-types` 用来描述和解析 Codex 原始会话 JSONL 数据。

它提供两类能力：

- 原始事件的 TypeScript 类型定义
- 面向原始 JSONL 的轻量解析函数与会话文件发现工具

## 用法

```ts
import { parseJsonlLine, parseTopLevelEvent } from "@codex-mentor/codex-raw-types";

const line = '{"timestamp":"2026-04-09T10:00:00Z","type":"session_meta","payload":{}}';

const parsed = parseJsonlLine("/tmp/session.jsonl", 1, line);

if (parsed.ok) {
  const event = parseTopLevelEvent(parsed.value);

  if (event.ok) {
    console.log(event.event.type);
  }
}
```

```ts
import { findSessionFiles, parseSessionFileMetadata } from "@codex-mentor/codex-raw-types";

const files = await findSessionFiles("/Users/you/.codex/sessions");
const metadata = parseSessionFileMetadata(files[0]);
```
