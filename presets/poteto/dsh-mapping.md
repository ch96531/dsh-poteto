## DeepSeek Harness (DSH) mapping

Upstream poteto-mode is written for Cursor. On DSH, use these names and paths.

- Subagents: `subagent` starts a fresh child from its prompt alone. `subagent_fork` inherits this conversation. There is no `subagent_type` and no `environment: "cloud"`.
- Kickoff: the first line of every subagent prompt is `Read {{SKILLS_DIR}}/poteto-mode/worker.md before anything else.` Then the goal and task.
- Poteto agent: pass `agent_preset: poteto-agent` on `subagent`. That preset carries poteto-agent's persona and reads `{{SKILLS_DIR}}/poteto-mode/SKILL.md` in full before any work. Without it the child runs the default persona.
- Comment Sicko (no-comments): the prompt is the file `{{SKILLS_DIR}}/no-comments/references/comment-sicko.md` verbatim, then the scope.
- Models: call `list_subagent_models` first. Pass `provider` and `model` as separate fields, and the effort as `reasoning_effort`. Read `~/.agents/pstack-models.md` for the role line; it uses DSH routes such as `unigate/unigate/deepseek max`.
- Questions: `ask_user_question`. Todos: `todo_write`. Files: `read`, `grep`, `glob`, `edit`, `write`, `apply_patch`. Shell: `pwsh`.
- Skills: load a skill with the `skill` tool by its exact name when the catalog lists it. Skills with `disable-model-invocation: true` are not in the catalog; the user reaches them with `/name`, or you read their `SKILL.md` by its absolute path under `{{SKILLS_DIR}}/<name>/`.
- Principles: the index lives in the `## Principles` section of `{{SKILLS_DIR}}/poteto-mode/SKILL.md`. Read that section first, then each leaf `principle-<title>` SKILL.md in full before you apply it, and cite only principles you read this session.
