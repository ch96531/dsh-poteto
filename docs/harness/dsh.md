# pstack in DeepSeek Harness (DSH)

This package ships the DSH-adapted pstack bundle: `dist/skills/` is generated from the untouched upstream `skills/` mirror by `lib/dsh-skills-build.js` (overrides in `presets/dsh-overrides/`). The `poteto` and `poteto-agent` presets mount those skills, the DSH tool/model mapping, and the poteto personas.

## Install

```bash
npm test
npm run pack:build
dsh plugin --profile <profile> add ./publish/dsh-poteto-<version>.tgz
```

Select the `poteto` agent preset for the main session. `/poteto-mode` is a user-invocable skill (pick from the `/` menu or type it); all 60 bundled skills are also model-invocable through the `skill` tool.

## Tools

| Upstream (Cursor) | DSH |
| --- | --- |
| `Task` | `subagent` (fresh context) or `subagent_fork` (inherits conversation) |
| `subagent_type` | `agent_preset` (`"poteto-agent"` by default; omit only for the routed workflow skills that say so) |
| `run_in_background`, `readonly`, `environment`, `cloud_base_branch` | Not tool fields. Children run managed and async; put read-only instructions in `prompt`; workers run locally in their own worktrees |
| `AskQuestion` | `ask_user_question` (`multi_select: true` per question) |
| Todolist / `TodoWrite` | `todo_write` |
| `/deslop`, `control-ui`, `control-cli` | Not shipped. Reread diffs with `unslop`; drive UI with Playwright/CDP, browser/computer-use tools, or shell/PTY |
| `/loop` | Timed shell waits or watcher subagents in-turn; user-authorized `schedule_create` (`target: "this_session"`) across turns |
| `create-skill` | Agent Skills format at agentskills.io; project skills in `.dsh/skills/` or `.agents/skills/` |
| Cursor transcripts | `session_search`, `session_event_search`, `session_trace`, `session_event_read`; raw logs at `~/.dsh/sessions/<slug>/<session-id>/session.v4.jsonl.zstd` (Node `zlib.zstdDecompressSync`, filter by header `cwd`) |
| `~/.cursor/rules/pstack-models.mdc` | `~/.agents/pstack-models.md` |

## Subagent calls

`subagent` requires `description` (3-5 words) and `prompt`. Optional: `name` (unique lowercase kebab-case, never `lead`), `agent_preset`, and `provider` + `model` + `reasoning_effort` supplied together or all omitted.

- Default for every call: `agent_preset: "poteto-agent"`; kickoff first line `Read <path>/worker.md before anything else.` where `<path>` is the absolute `poteto-mode` skill folder.
- Routed workflow skills (`swarm`, `arena`, `interrogate`, `how`, `no-comments`, `recall`) say in their own text to omit `agent_preset` so the child inherits the caller's preset. Follow the skill text, not a judgement about whether the step counts as a "playbook step".
- `subagent_fork`: takes `description` and `prompt` only; no `agent_preset` or route fields.
- Parallel spawns go in one assistant message. Calls return a child name immediately; completion notices arrive from the runtime. Use `send_message`, `list_agents`, `interrupt_agent` to manage children.

## Models and settings

- Discover routes with `list_subagent_models`: no args lists providers, `provider` lists models, `provider` + `model` lists advertised reasoning efforts.
- `~/.agents/pstack-models.md` stores one role per line: `<role>: <provider>/<model> <effort>` (or a comma-separated list for panels), or `inherit-parent` / `auto`.
- Parse a value by taking the last space-separated token as `reasoning_effort`, then splitting the remaining route at its first `/` into `provider` and `model` (model ids may contain `/`). Example: `unigate/unigate/deepseek high` means provider `unigate`, model `unigate/deepseek`, effort `high`.
- `inherit-parent` or `auto` means omit `provider`, `model`, and `reasoning_effort` on the call.
- The Host `subagent-model-selection-settings` allowlist may reject explicit routes; fall back to the role line or omit route fields and say so.

## Presets

- `poteto` (`presets/poteto/agent.cordis.yml`): `poteto` persona, `poteto-skills` (60 skills), `poteto-mapping` (resolved skills path in the system prompt), native tools, `tool-web` with fetch, conditional `tool-session-query`, `tool-schedule`, `delegation` with `subagent` (`allowedAgentPresets: ["poteto-agent"]`, model discovery/selection) and `subagent_fork`, compaction group.
- `poteto-agent` (`presets/poteto-agent/agent.cordis.yml`): subagent persona, same skills and mapping rows via `../poteto/`, no `tool-ask-user` (worker rules forbid question tools), same remaining tools/delegation/compaction.
- Both use the native tool registry so `skill`, `subagent`, and `read` stay directly callable. `tool-registry-ptc` is not mounted.
- `make-bot-ui` depends on Cursor Automations tools (`update_state`, Routines panel, `SendToUser`); on DSH it only builds a local page and relay when the user already supplies an external webhook URL and key.

## Build and verification

- `node scripts/build-dsh-skills.mjs` regenerates `dist/skills/` and syncs each preset's inline `persona.prefix` from `persona.md`.
- The build validates all outputs in memory and fails closed before writing if any generated markdown still names Cursor-only tools, paths, or model slugs (`BANNED_PATTERNS` in `lib/dsh-skills-build.js`).
- `scripts/build-package.mjs` rebuilds before packing, rejects tarballs that ship the raw `skills/` mirror (`lib/package-entries.js`), restores `package.json` and cleans staging on failure, and leaves disk untouched in `--dry-run` mode.
- `npm run pack:all` (or `pack.cmd` on Windows) runs tests, builds, and packs in one step; add `-- --install` to install into the `desktop` profile (`--profile <name>` to choose another, `DSH_BIN` overrides the CLI path, `--skip-test` skips tests).
