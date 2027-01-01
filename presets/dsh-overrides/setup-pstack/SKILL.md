---
name: setup-pstack
description: Configure which DSH models pstack uses per role and at what reasoning budget. Detects authorized subagent routes with list_subagent_models and writes ~/.agents/pstack-models.md. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack (DSH)

Write pstack's per-role model settings to `~/.agents/pstack-models.md` (resolve `~` to the OS home directory). DSH skills read this file when they pick a model; it takes effect on the next spawn.

## Settings format

One role per line: `<role>: <value>` or `<role>: <value>, <value>` for panel lists. A real value is `<provider>/<model> <effort>`, such as `unigate/unigate/deepseek high`.

- Split rule: `reasoning_effort` is the last space-separated token. The remaining route splits at its first `/` into `provider` and `model` (`unigate` + `unigate/deepseek` above). Model ids on DSH can themselves contain `/`.
- Every route and effort must come from `list_subagent_models` for this session. Never write bare aliases such as `opus high` or single-part model names.
- `inherit-parent` or `auto` is a valid value: omit `provider`, `model`, and `reasoning_effort` on the `subagent` call so the child runs on the parent route. Alias entries count toward a panel list's fan-out.

## Steps

### 1. Detect authorized routes

Call `list_subagent_models` with no arguments to list authorized provider ids. For each provider, call `list_subagent_models` with `provider` to list authorized model ids, and for each model call it with `provider` and `model` to read its exact advertised `Reasoning efforts` list. Never invent a provider, model id, or effort.

If `list_subagent_models` is unavailable or returns no routes, tell the user and stop without writing a broken file. The aliases `inherit-parent` and `auto` remain valid even with no explicit routes.

### 2. Load current state

Read `~/.agents/pstack-models.md` if it exists and keep its role choices and `# budget` line as current choices. Drop retired role lines such as `hardest tasks`, `architect runners`, `reflect tooling`, or `why investigators`.

Replace legacy values that cannot run on DSH: single-part Cursor model names, `-fast` suffixed names, and bare family aliases such as `opus high`. Map one to a detected DSH route of the same vendor family at the closest effort, or to `inherit-parent` when no matching route is authorized. Tell the user which values you replaced.

### 3. Budget, map, and confirm

**(a) Ask for a budget** with `ask_user_question` over free text. Offer these three options and name the current budget when one is recorded:

- `large — top supported effort`
- `medium — one step below top`
- `small — two steps below top`

If `ask_user_question` is unavailable or fails (for example in non-interactive runs), keep the recorded budget or use `medium` and say which you used.

**(b) Apply it.** For each model, order its advertised efforts by the ladder `minimal` < `low` < `medium` < `high` < `xhigh` < `max` (for effort names outside that ladder, keep the order listed by `list_subagent_models`). Set its target effort to the top of that model's ladder for `large`, one step down for `medium`, and two steps down for `small`, clamped to the bottom.

- Keep any role whose value the user already customized by route, list, or alias (`inherit-parent`, `auto`) on a re-run.
- For a fresh setup, start roles from `inherit-parent` when only one route is authorized. When several routes from different providers are authorized, propose distinct providers for panel seats and a solid detected route for code and judgment.
- `arena cross-judge pool` is an ordered list: Arena tries entries from a provider other than the parent's in list order, and `inherit-parent` or `auto` never judges. Put the preferred non-parent provider routes first. `swarm workers` is the default route for workers unless a race assigns routes per arm.

**(c) Show and confirm.** Show every role with its mapped value, each line dropped or migrated in step 2, and ask whether to accept as-is or change specific roles with `ask_user_question`. Offer detected `<provider>/<model>` choices with their supported efforts plus `inherit-parent` and `auto`.

### 4. Validate

Every real value must split into a `provider` and `model` pair in the detected set, and its `reasoning_effort` must be one of that model's advertised efforts. `inherit-parent` and `auto` always pass. Fix or re-ask on any invalid value before writing.

### 5. Write the file

Overwrite `~/.agents/pstack-models.md` with no frontmatter. Use this exact shape:

```text
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# `inherit-parent` or `auto` as a value: omit provider, model, and reasoning_effort on subagent calls.
# DSH route form: <provider>/<model> <effort>. Split provider at the first `/`; effort is the last token.
# defaults: 3
# budget: large (high)
feature, refactoring: provider-a/model-one high
bug-fix: provider-a/model-one high
perf-issue: provider-a/model-one high
hillclimb: provider-a/model-one high
judgment and prose: provider-a/model-one high
arena runners: provider-b/model-two high, provider-a/model-one high
arena cross-judge pool: provider-c/model-three high, provider-b/model-two high
swarm workers: provider-a/model-one medium
interrogate reviewers: provider-b/model-two high, provider-c/model-three high
```

Replace the sample values in `provider-a/...` form with validated values from step 4. Keep `# defaults: 3` and write the chosen budget label and its top-model effort in `# budget: <label> (<effort>)`.

### 6. Confirm

Tell the user the file was written and that it applies on the next subagent spawn. Re-running `/setup-pstack` updates it.

### 7. Offer verification skills (optional)

If the project has no `verify-*` skill or scripted app driver, offer once to generate one with `/create-verification-skill` (load it with the `skill` tool when accepted). If the project lacks a formal verification skill for properties tests cannot reach, offer once with `/create-formal-verification-skill`. Move on without pushing when declined.
