---
name: poteto-help
description: Guides users through pstack setup on DeepSeek Harness, /poteto-mode, and picking the skill, playbook, or principle for a task. Type /poteto-help with a question.
---

# Poteto help (DSH)

Answer the user's question about pstack on DeepSeek Harness (DSH), hand them a prompt they can send, and link the local file the answer came from (use its `file` path or base-directory path when you read it). For a help question, don't start the work: the user asked how, and a pstack run spends real tokens, so let them send the prompt.

A message that asks for work, such as "use pstack to fix this bug", is not a help question. Load the **poteto-mode** skill with the `skill` tool and do the work under it.

Read the skill file you route to before you quote its details; skills own the details and this map only routes. All bundled skills live under the `poteto-mode` skill's parent directory (`../<name>/SKILL.md` relative to `poteto-mode/`).

## Find out what they need

Infer the need from the message and the conversation. A named situation, such as "which skill reviews a PR?", goes straight to its section. If the need is still unclear, ask one multiple-choice question with `ask_user_question` with these options, then answer only the section they pick:

- Get set up
- Start a task with `/poteto-mode` or the `poteto` preset
- Pick a skill for a situation
- Fix a run that went wrong
- Make pstack my own

Check the state that changes the answer, and mention it only when it does:

- No `~/.agents/pstack-models.md` means `/setup-pstack` hasn't run for this user, so roles fall back to their defaults or parent model.
- No `verify-*` skill or other app harness in the project means agents have no scripted way to drive the app. Mention `/create-verification-skill` when the question is about proving a change works.
- No formal verification skill in the project means no property is checked past what tests reach. Mention `/create-formal-verification-skill` when the question is about a race, an invariant, or another case tests rarely hit.

When the model settings file is missing and it matters (new user, setup or cost question, or answer depends on which models run), offer once with `ask_user_question` to run `/setup-pstack` now or keep defaults. Ask at most once per chat.

## Get set up

1. Install the plugin into a DSH profile with `dsh plugin --profile <profile> add <dsh-poteto.tgz>` (or a package spec). In DSH Desktop, add it from the plugin manager and restart or reload when prompted.
2. Create a session using the **`poteto`** agent preset. Core persona rules and the DSH tool mapping are in its system prompt on every turn.
3. Optionally run `/setup-pstack` (pick it from the `/` menu or type `/setup-pstack`). It calls `list_subagent_models`, asks for a budget with `ask_user_question`, and writes `~/.agents/pstack-models.md`. It then offers once each to generate a verification skill and a formal verification skill.
4. Start a real task with `/poteto-mode` followed by a goal and a check that can pass or fail.

If cost is the worry, say where the tokens go and how to spend fewer. pstack spends extra tokens on subagents and review panels. Rerun `/setup-pstack` and pick a smaller budget or cheaper authorized routes. A role set to `auto` or `inherit-parent` runs on the chat's model. A shorter panel list runs fewer subagents, one for each entry. Save `/poteto-mode` for work that needs rigor.

## Start a task: `poteto` preset vs `/poteto-mode`

On DSH:

- Selecting the **`poteto` agent preset** keeps poteto's persona, autonomy rules, subagent defaults, and DSH tool mapping in the system prompt across turns.
- Typing **`/poteto-mode <task>`** (or picking `/poteto-mode` from the `/` menu) injects the full `poteto-mode` skill body once for that task: Principles index, triggers, and playbook routing. The main chat runs the playbook itself and copies its steps into `todo_write`. DSH has no separate "Custom Mode" toggle for skills because the `poteto` preset already carries the persistent persona.
- By default every `subagent` call uses `agent_preset: "poteto-agent"`, whether it runs inside a playbook step or not. That preset loads `poteto-mode` first and follows `worker.md`. Routed workflow skills (`swarm`, `arena`, `interrogate`, `how`, `no-comments`, `recall`) omit the preset so workers inherit yours. Start `prompt` with `Read <absolute path to poteto-mode/worker.md> before anything else.`

## Pick a skill

The default answer is `/poteto-mode`, which routes to most of the others with the `skill` tool as steps need them. All bundled skills are model-invocable on DSH and also user-invocable as `/<name>`. Name a skill directly when the user wants more or less of something than the playbook gives. Load or read the skill before you recommend it, and give one example prompt.

| The user wants to | Skill |
|---|---|
| Do any non-trivial task with rigor | `/poteto-mode` |
| Check that the agent understood their goal and the problem before it starts | `/in-your-own-words` |
| Get a prompt rewritten deeper, not bigger, before sending it | `/sharpen` |
| Learn the expert terms for what they're building, with sources checked | `/reframe` |
| Know how code works now, or where new code should live | `/how` |
| Know why code is shaped this way, or where a number came from | `/why` |
| Understand a change or subsystem, explained plainly | `/teach` |
| Catch up on their own recent work on a topic | `/recall` |
| Catch up on what changed in this chat since their last message | `/ketchup` |
| Catch up as a short subtitled video of slides | `/ketchup-video` |
| Know what a small diff could break outside itself | `/blast-radius` |
| Settle types and module shape before code that crosses a function boundary | `/architect` |
| Get several attempts at one brief, merged into the best one | `/arena` |
| Run parallel workers over slices or races, locally on DSH | `/swarm` |
| Have models review a diff and try to break it with runs | `/interrogate` |
| Fix a bug test-first when a cheap local test exists | `/tdd` |
| Apply TypeScript rules to `.ts` or `.tsx` work | `/typescript-best-practices` |
| Strip comments before review, using a fresh reviewer | `/no-comments` |
| Clean AI tells out of prose | `/unslop` |
| Write docs, an RFC, a README, a PR description, or a commit message to a standard | `/technical-writing` |
| Hear the last reply again in plain words | `/bro` |
| Give agents a scripted way to drive the app and prove behavior | `/create-verification-skill` |
| Bring a verification skill and its feature map back in line with the app | `/maintain-verification-skill` |
| Formally verify a race, invariant, or other property that tests rarely reach | `/create-formal-verification-skill` |
| Bring a formal verification back in line after code changes | `/maintain-formal-verification-skill` |
| Show a TLA+ model or a Lean 4 proof as Mermaid charts | `/statechart` |
| Vet a performance number before reporting or acting on it | `/benchmark-checklist` |
| Run a large or cross-cutting change, or one to review after stepping away | `/figure-it-out` |
| Keep a decision log during a run, and review it afterward | `/show-me-your-work` |
| Pick a model route for each role and a reasoning budget on DSH | `/setup-pstack` |
| Turn their own working habits into a personal mode skill | `/automate-me` |
| Turn what a finished task taught into skill edits | `/reflect` |
| Stop agents from repeating the same mistakes in this repo | `/correct` |
| Audit agent-facing prose and replace enforceable rules with checks | `/no-prose` |
| Find their way around pstack | `/poteto-help` |

If a skill directory next to `poteto-mode` is missing from the table, read its frontmatter and route by its description. `principle-*` directories are one-rule principles.

Close calls:

- `/how` explains what the code does. `/why` explains the reasons. `/teach` runs one or both and explains the result plainly.
- `/arena` gives every candidate the same brief and merges the best parts. `/swarm` splits work into slices or a race and returns one report.
- `/interrogate` reviews the diff. `/blast-radius` looks for breakage outside the diff and proves the one fact that makes the change safe.
- `/recall` rebuilds context across recent chats. `/ketchup` covers only this chat since the user's last message. Resuming one specific chat or branch is the Session pickup playbook.

Not bundled in DSH:

- A separate deslop plugin is not bundled. Before commit, reread the diff and cut AI slop yourself with **unslop**.
- Separate UI/CLI control plugins are not shipped. Drive web/Electron apps with Playwright or CDP, native desktop UI with installed computer-use/browser tools, and CLIs/TUIs with `pwsh` (or `bash` on POSIX) plus timed input or a PTY driver.
- There is no built-in recurring-loop slash command. For in-turn loops, iterate against the pass/fail predicate and use timed shell waits between checks; for user-authorized recurring checks across turns, use `schedule_create` with `target: "this_session"`.
- Follow the Agent Skills format at agentskills.io to author skills (or load `skill-creator` if another plugin provides it in the catalog). Project skills live in `.dsh/skills/` or `.agents/skills/`, user skills in `~/.dsh/skills/` or `~/.agents/skills/`.
- Cursor Automations (including the benny pack) are not available on DSH. Run work locally, in isolated worktrees for parallel writers.
- `make-bot-ui` needs Cursor Automations routines to create the bot and webhook. On DSH it is skipped unless the user already has an external webhook URL and sender key, in which case it only builds the local page and relay.

## Playbooks and principles

Playbooks are step files inside `poteto-mode/playbooks/<title>.md`, not skills, so they have no `/playbook-name` slash command. Inside `/poteto-mode`, describe the task and it matches a playbook. These phrases name one directly:

- "babysit this pr" or "check on pr 123" runs Babysit (merge-ready; it doesn't merge unless asked).
- "land the stack" runs Shipping.
- "take over this branch" runs Session pickup.
- "pause safely" runs Pause safely.
- "full autopilot on this queue" runs Autopilot-full. "autopilot, don't merge" runs Autopilot-stack.
- "run the eval playbook" runs Eval.

DSH has its own Plan Mode (`plan` command and `exit_plan_mode` tool when mounted by the profile). For work that spans phases or stacked PRs, asking `/poteto-mode` for a plan runs the Multi-phase plan playbook, which writes the plan and doesn't implement it. Principles are one-rule skills; `/poteto-mode` indexes them under `## Principles` and cites only leaf skills it loaded this session. Users rarely type `/principle-<name>` themselves.

## Fix a run that went wrong

| Symptom | Fix |
|---|---|
| The persona style stopped applying mid-chat | Run the session on the `poteto` agent preset so the persona lives in the system prompt. Re-run `/poteto-mode` when only a new task needs a playbook. |
| A question got treated as the next step of the last task | Say "new task" or state that this turn does not need a playbook. |
| A subagent used the wrong model or was rejected | Run `/setup-pstack` again and pick only routes shown by `list_subagent_models`. Settings apply to the next spawn; check the role line syntax `<provider>/<model> <effort>`. |
| A subagent route was rejected by policy | The Host `subagent-model-selection-settings` allowlist limits explicit routes. Pick from `list_subagent_models` or use `inherit-parent`. |
| Runs cost more than expected | Pick a smaller budget or fewer panel entries in `/setup-pstack`, or use `inherit-parent`. |
| Parallel agents overwrote each other | Give each writer its own git worktree and name exact file scopes and branches. |
| An unattended run moved but finished nothing | Give it a pass/fail predicate, not a duration, and use `show-me-your-work`. |

## Make pstack my own

- `/automate-me` drafts a personal mode skill from the user's own DSH session history.
- `/reflect` after a session turns its lessons into skill edits the user approves. Never edit skills inside an installed plugin's `node_modules` directly; write project skills to `.dsh/skills/` or user skills to `~/.dsh/skills/`.
- `/poteto-mode write a skill for <workflow>` runs the authoring playbook. The eval playbook tests a skill change blind.

## Reply

Lead with the answer. Give at most one example prompt in a code block, then the path to the local skill file it came from. Keep it short unless the user asked for the whole map.
