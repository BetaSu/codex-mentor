# Codex Raw Types Convergence Loop

This file is an execution runbook for a coding agent. Follow it directly. Do not rewrite it into a separate plan before acting.

## Goal

Reduce `unknownFields` in the real Codex corpus by directly updating this package's raw types, parser schemas, and tests until the scan converges for the current corpus.

Primary target:

- `unknownFields=0`

Secondary targets:

- do not regress `unknownEvents`
- do not regress `unknownSubtypes`
- do not regress `shapeVariants`
- steadily reduce over-broad raw fields such as `JsonValue`, `JsonObject`, and "allow unknown" object shells when real corpus evidence supports tighter typing
- keep `typecheck` and `test` passing

## Scope

Work only inside this package unless the scan artifacts are regenerated under the monorepo root.

Allowed code areas:

- `package.json`
- `src/raw-types/*.ts`
- `src/parsers/*.ts`
- `src/corpus/*.ts`
- `src/reports/*.ts`
- `src/cli/scan-corpus.ts`
- `test/**/*.test.ts`

Artifacts you may regenerate but should not hand-edit:

- `../../artifacts/coverage-summary.json`
- `../../artifacts/json-parse-errors.json`
- `../../artifacts/unknown-event-types.json`
- `../../artifacts/unknown-subtypes.json`
- `../../artifacts/unknown-field-paths.json`
- `../../artifacts/shape-variants.json`

Do not modify:

- `../runtime-contract`
- `../codex-adapter`
- `../cli`
- root design docs or plans unless explicitly requested

## Package Commands

Run all commands from this directory:

```bash
cd packages/codex-raw-types
```

Use only these package-owned entrypoints:

```bash
pnpm typecheck
pnpm test
pnpm scan:corpus
```

`pnpm scan:corpus` executes `src/cli/scan-corpus.ts`, which calls `src/corpus/run-corpus-scan.ts` and writes reports into `../../artifacts/`.

By default, `pnpm scan:corpus` scans the real local Codex corpus under:

```bash
~/.codex/sessions
```

You may pass an explicit root override only when intentionally scanning a different corpus:

```bash
pnpm scan:corpus ~/.codex/sessions
```

## Schema File Map

Map each unknown record to the matching raw type, parser, and test file:

- `session_meta`
  - `src/raw-types/session-meta.ts`
  - `src/parsers/parse-session-meta.ts`
  - `test/parsers/parse-session-meta.test.ts`
- `turn_context`
  - `src/raw-types/turn-context.ts`
  - `src/parsers/parse-turn-context.ts`
  - `test/parsers/parse-turn-context.test.ts`
- `event_msg`
  - `src/raw-types/event-msg.ts`
  - `src/parsers/parse-event-msg.ts`
  - `test/parsers/parse-event-msg.test.ts`
- `response_item`
  - `src/raw-types/response-item.ts`
  - `src/parsers/parse-response-item.ts`
  - `test/parsers/parse-response-item.test.ts`

Cross-cutting files:

- top-level event parsing: `src/parsers/parse-top-level-event.ts`
- schema inspection: `src/parsers/schema-inspector.ts`
- report writing: `src/reports/write-artifacts.ts`
- corpus integration test: `test/corpus/run-corpus-scan.test.ts`

## Hard Rules

- Preserve source-faithful raw modeling. Do not invent vendor-neutral abstractions.
- Add fields only when they are supported by current corpus evidence.
- Use the real corpus under `~/.codex/sessions` as the primary source of truth, not static fixtures.
- Use the artifact reports as the first signal, then inspect the referenced raw session lines if needed.
- Treat broad placeholder types as incomplete convergence work even when `unknownFields=0`.
- Update both the maintained raw type and the parser schema for every absorbed field.
- Add or adjust tests for every schema change.
- Keep Chinese comments on maintained raw type fields.
- Prefer the smallest correct schema widening.
- If a field is present but shape is unstable, model that explicitly with a narrow union instead of `any` when possible.
- Do not silence unknowns by enabling broad `allowUnknown`.
- Do not hand-edit generated artifact JSON files.

## Loop

### Step 1: Baseline

Run:

```bash
cd packages/codex-raw-types
pnpm typecheck
pnpm test
pnpm scan:corpus ~/.codex/sessions
```

Read:

- `../../artifacts/coverage-summary.json`
- `../../artifacts/unknown-field-paths.json`
- `../../artifacts/shape-variants.json`

Record:

- current `unknownFields`
- current `shapeVariants`
- which top-level families contain unknown fields

### Step 2: Triage Unknown Fields

Use `../../artifacts/unknown-field-paths.json` as the work queue.

Process unknown fields by:

1. grouping by `topLevelType`
2. then grouping by `subtype`
3. then deduplicating by `fieldPath`

If the same `fieldPath` appears many times, treat it as one schema task, not many independent tasks.

If the artifact sample is insufficient, inspect the referenced raw session file and line directly under `~/.codex/sessions` before changing schema.

### Step 3: Audit Opaque Fields

If `unknownFields=0`, do not stop automatically.

Instead, audit fields that are currently modeled too broadly, especially:

- `JsonValue`
- `JsonObject`
- arrays of broad objects with no maintained inner shape
- parser schemas that rely on `kind: "any"`
- object schemas that only use `allowUnknown: true` as a shell

Priority candidates usually include:

- token and rate-limit payloads
- tool input and output payloads
- command parse results
- patch change summaries
- review payloads
- collaboration status payloads
- message content parts

For each candidate:

1. inspect multiple real examples from `~/.codex/sessions`
2. identify the smallest stable structure supported by corpus evidence
3. tighten the raw type
4. tighten the parser schema
5. add or update focused tests

If the field still shows genuinely unstable shapes, keep a narrow union and document the observed variants in code comments or tests.

### Step 4: Absorb One Family At A Time

For each grouped field:

1. update the raw type file under `src/raw-types/`
2. update the parser schema in the matching `src/parsers/parse-*.ts`
3. update parser result construction if the field should be preserved in the typed payload
4. add or update focused parser tests under `test/parsers/`

Use these heuristics:

- optional field: when corpus shows the field on some records but not all
- required field: only when corpus and existing semantics strongly indicate it is always present
- union shape: when corpus shows more than one stable shape
- object shape: model nested fields only as far as current corpus evidence supports

This step applies both to unknown-field work from Step 2 and opaque-field tightening from Step 3.

### Step 5: Run Fast Verification

After each family-level edit, run:

```bash
cd packages/codex-raw-types
pnpm typecheck
pnpm test
```

Do not continue stacking edits on a failing package state.

### Step 6: Run Corpus Scan Again

Run:

```bash
cd packages/codex-raw-types
pnpm scan:corpus ~/.codex/sessions
```

Compare the new `../../artifacts/coverage-summary.json` against the previous iteration.

Expected outcome:

- `unknownFields` decreases

Preferred outcome:

- `unknownFields=0`
- `shapeVariants=0`
- `unknownEvents=0`
- `unknownSubtypes=0`

### Step 7: Continue Or Stop

Continue the loop if:

- `unknownFields` decreased but is still above zero
- the remaining unknown fields point to concrete missing schema
- `unknownFields=0` but meaningful opaque fields can still be tightened from real corpus evidence

Stop successfully when:

- `pnpm typecheck` passes
- `pnpm test` passes
- `pnpm scan:corpus` passes
- `unknownFields=0`
- the current priority opaque fields have been reviewed and either tightened or explicitly deferred with a reason
- no secondary counters regressed

Stop and report a blocker when:

- the remaining unknown field cannot be modeled without inventing semantics
- the field is clearly generated noise that should be intentionally excluded, but no exclusion rule exists yet
- the same field appears with incompatible shapes that need an explicit product decision
- fixing `unknownFields` would require changing packages outside `codex-raw-types`

## Required Final Output

When you finish, report:

1. the starting and ending values for `unknownFields`, `shapeVariants`, `unknownEvents`, and `unknownSubtypes`
2. which schema families you changed
3. which tests you added or updated
4. which opaque fields you tightened
5. any remaining blockers or intentionally deferred fields

## Default Execution Stance

Do not stop at diagnosis. By default, directly implement the next schema/test change and keep iterating until the package converges or a real blocker is reached.
