// SPDX-License-Identifier: MIT
// Builds the DSH-adapted skill tree from the byte-identical upstream `skills/` mirror.
// Upstream mirror stays untouched; overrides live in presets/dsh-overrides/.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))

// Shared verbatim between poteto-mode's SKILL.md and presets/poteto/persona.md (checked by tests).
export const DSH_SUBAGENTS_BODY = `**Pass \`agent_preset: "poteto-agent"\` on the \`subagent\` tool for any subagent you spawn directly inside a playbook step.** The chat that receives \`/poteto-mode\` runs the playbook itself. Routed workflow skills (\`swarm\`, \`arena\`, \`interrogate\`, \`how\`, \`no-comments\`) omit \`agent_preset\` so their workers inherit your preset; respect each skill's choice.

**Defaults for every \`subagent\` call.** Pass \`description\` (3-5 words, required) and a self-contained \`prompt\` with file pointers rather than inlined dumps. First line of every child kickoff: \`Read <path>/worker.md before anything else.\`, where \`<path>\` is the absolute path of the \`poteto-mode\` skill folder. Children run managed in the background and return their name immediately; the runtime delivers completion notices. Do not poll or sleep while only waiting: continue useful work or end your turn, and collect required results before a final answer. Pass only the documented \`subagent\` fields (\`description\`, \`prompt\`, \`name\`, \`agent_preset\`, \`provider\`, \`model\`, \`reasoning_effort\`); children already run asynchronously in the background.

**Routes from the settings file.** \`/setup-pstack\` writes \`~/.agents/pstack-models.md\`. Read it when choosing role routes. Each role line is \`<provider>/<model> <effort>\` (or a comma-separated list for panels), or \`inherit-parent\` / \`auto\`. Split the last space-separated token off as \`reasoning_effort\`, then split the remaining route at its first \`/\` into \`provider\` and \`model\` (model ids can themselves contain \`/\`). Pass \`provider\`, \`model\`, and \`reasoning_effort\` together on \`subagent\`. For \`inherit-parent\` or \`auto\`, omit all three route fields so the child uses the parent route. Role lines: code playbooks read their own label (\`feature, refactoring\`, \`bug-fix\`, \`perf-issue\`, or \`hillclimb\`), prose and judgment read \`judgment and prose\`, and trivial mechanical work reads \`swarm workers\`. When a role has no line, default to \`inherit-parent\` (or for review/design panels, pick distinct authorized providers from \`list_subagent_models\`).

**Check routes before spawning.** Call \`list_subagent_models\` (no args for providers, \`provider\` for models, \`provider\` + \`model\` for advertised efforts) before the first explicit route spawn. Host model-selection settings may restrict explicit routes to an allowlist. If \`subagent\` rejects a route, never pass that rejected route again; fall back to the role line, then omit all three route fields (\`inherit-parent\`), and say so.

**A stronger route than the role default is an exception.** Use one outside a panel only when the user named it for this task or two runs on the role default failed the check. Say which. Difficulty alone never qualifies.

**Match effort to the job and pick the backend.** Choose an effort advertised by that model for the job, never above its top advertised effort. Verification runs on the \`swarm workers\` route. Use \`subagent\` (fresh context) for workers; use \`subagent_fork\` (inherits this conversation) only for follow-up analysis that needs parent history, and pass no \`agent_preset\` or route overrides to it. You own every subagent's work: review the diff and write your own summary.

**Fresh subagents by default.** Give a fix round, follow-up, retry, or next queue item to a fresh subagent with the original brief, later directives, and the prior report and branch. Use \`send_message\` to steer a running child or continue an existing one only when moving its state (checkout, uncommitted edits, running process) is costly. \`list_agents\` lists the child tree.`

export const BANNED_PATTERNS = [
  [/~\/\.cursor|\.cursor[\\/]/, 'Cursor directory'],
  [/~\/\.claude|\.claude[\\/]/, 'Claude Code directory'],
  [/\.pi\/agent|\.codex\/sessions/, 'other harness session dir'],
  [/\bclaude-(?:opus|sonnet|haiku|fable)[a-z0-9-]*/i, 'Claude model slug'],
  [/\bgemini-[a-z0-9][a-z0-9.-]*/i, 'Gemini slug'],
  [/\b(?:gpt|grok)-[0-9][a-z0-9.-]*/i, 'model slug'],
  [/\bsubagent_type\b/, 'subagent_type field'],
  [/\bgeneralPurpose\b/, 'generalPurpose type'],
  [/\brun_in_background\b/, 'run_in_background field'],
  [/cloud_base_branch/, 'cloud_base_branch field'],
  [/environment:\s*["']cloud["']|\bcloud\b/i, 'cloud environment reference'],
  [/\bAskQuestion\b|\bAskUserQuestion\b/, 'non-DSH question tool'],
  [/\bTodoWrite\b|\btodolist\b/, 'non-DSH todo name'],
  [/cursor-team-kit|pstack-models\.mdc/, 'Cursor plugin or rule file'],
  [/control-ui|control-cli/, 'cursor-team-kit control skill'],
  [/\bcontrol skills?\b/i, 'unnamed control skill reference'],
  [/`\/deslop`|\/deslop\b/, '/deslop command'],
  [/(?:^|[\s`"(])\/loop(?![a-zA-Z-])/m, '/loop command'],
  [/api2\.cursor\.sh|@cursor-skill/, 'Cursor-hosted service or package scope'],
]

function normalizeLf(text) {
  return text.replace(/\r\n/g, '\n')
}

function section(text, startHeading, endHeading) {
  text = normalizeLf(text)
  const start = text.indexOf(startHeading + '\n')
  if (start < 0) throw new Error('missing section: ' + startHeading)
  const end = endHeading ? text.indexOf('\n' + endHeading + '\n', start + startHeading.length) : -1
  if (endHeading && end < 0) throw new Error('missing end section: ' + endHeading)
  return text.slice(start, end < 0 ? undefined : end).trim()
}

function markdownSections(text) {
  const out = new Map()
  const lines = normalizeLf(text).split('\n')
  let title = null
  let body = []
  const flush = () => { if (title !== null) out.set(title, body.join('\n').trim()) }
  for (const line of lines) {
    const m = /^## (.+)$/.exec(line)
    if (m) { flush(); title = m[1].trim(); body = [] } else if (title !== null) body.push(line)
  }
  flush()
  return out
}

export function renderPotetoModeSkill(source, personaSource) {
  const principles = section(source, '## Principles', '## Autonomy')
  const playbookNames = normalizeLf(source).trim().split(/\r?\n/).filter((l) => l.startsWith('Investigation, Bug fix,'))[0]
  if (!playbookNames) throw new Error('poteto-mode playbook list line not found')
  const sections = markdownSections(personaSource)
  for (const name of ['Non-negotiables', 'Autonomy', 'Subagents', 'Writing the reply']) {
    if (!sections.get(name)) throw new Error('persona.md missing section: ' + name)
  }
  return [
    '---',
    'name: poteto-mode',
    'description: "poteto\'s agent style for concise, detailed responses, deliberate subagents, unslopped prose, simple code, and verified work. Use for poteto, /poteto-mode, or requests to work in this style."',
    '---',
    '',
    '# Poteto mode',
    '',
    'Load routed skills by exact name with the `skill` tool (all bundled pstack skills are model-invocable on DSH). Resolve relative paths such as `playbooks/<name>.md` and `references/...` against this skill\'s base directory from `<skill_resources>`, or under the bundled skills directory named in the DSH mapping section of your system prompt. Put this skill folder\'s absolute path in every `poteto-agent` kickoff.',
    '',
    '## Non-negotiables',
    '',
    sections.get('Non-negotiables'),
    '',
    principles,
    '',
    '## Autonomy',
    '',
    sections.get('Autonomy'),
    '',
    '## Subagents',
    '',
    sections.get('Subagents'),
    '',
    '## Harness',
    '',
    'These instructions run natively on DeepSeek Harness (DSH). Tools, subagent fields, model routes, transcripts, skill folders, and missing Cursor extras are defined in the system prompt\'s DeepSeek Harness (DSH) mapping section. All bundled skills, playbooks, and references are already rewritten for DSH; load any skill with the `skill` tool and copy playbook steps into `todo_write`.',
    '',
    '## Writing the reply',
    '',
    sections.get('Writing the reply'),
    '',
    '## Playbooks',
    '',
    'Match the task to a playbook and read its steps at `playbooks/<title>.md` (relative to this skill\'s base directory), with the title in kebab case. Copy its steps into `todo_write` first. Large, cross-cutting, or unattended work, or a task no playbook fits, routes to the **figure-it-out** skill (load it with the `skill` tool).',
    '',
    playbookNames,
    '',
  ].join('\n')
}

export function adaptMarkdown(relPath, raw) {
  let text = normalizeLf(raw)
  // Strip Cursor's explicit-only flag: DSH skills are routed via the `skill` tool and `/name` alike.
  text = text.replace(/^disable-model-invocation:\s*true\s*\n/m, '')

  const exact = [
    ['(`~/.cursor/rules/pstack-models.mdc` in Cursor, `~/.claude/rules/pstack-models.md` in Claude Code, `~/.agents/pstack-models.md` in other harnesses)', '(`~/.agents/pstack-models.md`)'],
    ['~/.cursor/rules/pstack-models.mdc', '~/.agents/pstack-models.md'],
    ['~/.claude/rules/pstack-models.md', '~/.agents/pstack-models.md'],
    ['pstack-models.mdc', 'pstack-models.md'],
    ['(`AskQuestion` in Cursor, `AskUserQuestion` in Claude Code, `question` in OpenCode)', '`ask_user_question`'],
    ['(structured multi-choice: `AskQuestion` in Cursor, `AskUserQuestion` in Claude Code, `question` in OpenCode)', '(use `ask_user_question` with `multi_select: true` for multi-select questions)'],
    ['(`AskQuestion` in Cursor, `AskUserQuestion` in Claude Code, `question` in OpenCode) rather than', '`ask_user_question` rather than'],
    ['allow_multiple: true', 'multi_select: true'],
    ['multi-select (`multi_select: true` in Cursor)', 'multi-select (set `multi_select: true` on the question)'],
    ['Each owner is a Cursor cloud agent that builds,', 'Each owner is a fresh `subagent` worker (omit `agent_preset` so it inherits your preset) that builds,'],
    ['via create-skill + unslop', 'with Agent Skills format rules + unslop'],
    ['The skill-authoring skill is `create-skill` in Cursor (built in) or Anthropic\'s `skill-creator`. If you have neither, follow the Agent Skills format at agentskills.io. "`create-skill`" below means whichever of these you use.', 'Follow the Agent Skills format at agentskills.io: a kebab-case `<name>/SKILL.md` with `name` and `description` frontmatter. Load `skill-creator` with the `skill` tool only if your skill catalog lists it.'],
    ['your harness\'s skill-authoring skill (authoring)', 'Agent Skills format rules (authoring)'],
    ['Use your skill-authoring skill (`create-skill`) to author the skill. Placement:', 'Author the skill in the Agent Skills format. Placement:'],
    ["follow `create-skill`'s YAML rules.", 'follow Agent Skills YAML rules.'],
    ["`create-skill`'s writing guidelines", 'Agent Skills writing guidelines'],
    ["A `create-skill`-style test/iterate benchmark loop", 'A heavy benchmark loop'],
    ['`create-skill` alone, no mining required', 'author it directly in Agent Skills format, no mining required'],
    ['1. Use your skill-authoring skill: **create-skill** in Cursor (built in), or Anthropic\'s `skill-creator` elsewhere. With neither, follow the Agent Skills format at agentskills.io.', '1. Author in the Agent Skills format at agentskills.io: a kebab-case `<name>/SKILL.md` with `name` and `description` frontmatter, placed in `.dsh/skills/` or `.agents/skills/` (user skills in `~/.dsh/skills/`). Load `skill-creator` with the `skill` tool only if your catalog lists it.'],
    ['(usually `verify-*/` in the project\'s skill folder: `.cursor/skills/`, `.claude/skills/`, `.pi/skills/`, or `.agents/skills/`)', '(usually `verify-*/` in `.dsh/skills/` or `.agents/skills/`)'],
    ['your harness\'s rules and skills folders (`.cursor/rules/**` and `.cursor/skills/**` in Cursor, `.claude/rules/**` and `.claude/skills/**` in Claude Code, `.agents/skills/**` in Codex, OpenCode, and others)', 'agent instructions and skills folders (`AGENTS.md`, `.dsh/skills/**`, and `.agents/skills/**`)'],
    ['(default `claude-opus-5-5-xhigh-fast`)', '(use the role line in `~/.agents/pstack-models.md`, or `inherit-parent` when unset)'],
    ['runs on `claude-opus-5-5-medium-fast`.', 'runs on an authorized low-cost route from `list_subagent_models` (or `inherit-parent`).'],
    ['Drive a long or stubborn hunt with Cursor\'s `/loop` command.', 'Drive a long or stubborn hunt with repeated instrument-and-test cycles and timed waits between runs.'],
    ['give `/loop` that predicate', 'give the loop\'s wake check that predicate'],
    ['/loop until done.', 'keep looping until the checks pass.'],
    ['- Write done as checks every iteration can run, and give `/loop` that predicate.', '- Write done as checks every iteration can run, and give the loop a check that can pass or fail.'],
    ['Run `/deslop` from `cursor-team-kit` over the diff before commit.', 'Reread the diff before commit and cut AI slop yourself with **unslop**.'],
    ['the slop-strip (the `deslop` skill from the `cursor-team-kit` plugin (`/deslop`))', 'the slop-strip (rereading the diff and cutting AI slop with **unslop**)'],
    ['its control skill (such as `control-ui` or `control-cli` from `cursor-team-kit`) or a named driver', 'the real app surface through Playwright/CDP, browser/computer-use tools, or a shell/PTY driver'],
    ['arm `/loop 1h` to audit', 'run an hourly audit pass (a user-authorized `schedule_create` with a 1-hour recurrence rule or a timed watcher loop) to audit'],
    ['each a Cursor cloud agent, runs the change the way a user would with the matching control skill (such as `control-ui` or `control-cli` from `cursor-team-kit`)', 'each a fresh `subagent` (omit `agent_preset`, own local worktree), runs the change the way a user would with Playwright/CDP, browser/computer-use tools, or a shell/PTY driver'],
    ['under `/loop` until it reports `COMPLETE` at the ceiling', 'repeatedly (with timed waits between checks) until it reports `COMPLETE` at the ceiling (requires `bun`; if unavailable run `gh pr checks <pr> --watch` in a loop)'],
    ['via image diff on the matching surface via the control skill. A nonzero diff is a fail. Investigate the pixel delta. `/loop` per component until the diff is zero.', 'via image diff on the matching surface through Playwright/CDP or browser/computer-use tools. A nonzero diff is a fail. Investigate the pixel delta and iterate per component until the diff is zero.'],
    ['make a control skill for this repo', 'make a verification skill for this repo'],
    ['a chart or diagram from `/visualize` (Cursor) or your harness\'s charting tool', 'a Mermaid or SVG/HTML chart you draw'],
    ['(`/visualize` in Cursor, or your harness\'s charting tool)', '(a Mermaid diagram or an SVG/HTML chart you generate)'],
    ['via the control skill (Non-negotiables)', 'through the app driver from Non-negotiables (Playwright/CDP, browser/computer-use tools, or shell/PTY)'],
    ['via the matching control skill', 'through the app driver (Playwright/CDP or a shell trace profiler)'],
    ['via the relevant control skill', 'through the app driver (Playwright/CDP, browser/computer-use tools, or shell/PTY)'],
    ['via the control skill', 'through the app driver (Playwright/CDP, browser/computer-use tools, or shell/PTY)'],
    ['the control surface cannot reach', 'the app driver cannot reach'],
    ['`Task`', '`subagent`'],
    ['AskUserQuestion', 'ask_user_question'],
    ['AskQuestion', 'ask_user_question'],
    ['`todolist tool`', '`todo_write` tool'],
    ['todolist tool', '`todo_write` tool'],
    ['todolist', 'todo_write'],
    ['TodoWrite', 'todo_write'],
  ]
  for (const [from, to] of exact) text = text.replaceAll(from, to)

  // Harness-specific prose blocks that enumerate several harnesses at once.
  const patterns = [
    [/In the project: `\.dsh\/skills\/` \(Cursor\)[^\n]*?not only at the top level\./, 'In the project use `.dsh/skills/` or `.agents/skills/`; for user skills use `~/.dsh/skills/` or `~/.agents/skills/`. Mode skills can live in a personal category directory (`<skills>/<handle>/`), not only at the top level.'],
    [/In the project: `\.cursor\/skills\/`[^\n]*?not only at the top level\./, 'In the project use `.dsh/skills/` or `.agents/skills/`; for user skills use `~/.dsh/skills/` or `~/.agents/skills/`. Mode skills can live in a personal category directory (`<skills>/<handle>/`), not only at the top level.'],
    [/`?`<skills>` is your harness's project skill folder:[^\n]*?it will be read cold/, '`<skills>` is `.dsh/skills/` or `.agents/skills/` in the project (prefer whichever the repo already uses). You write the generator\'s output for the next agent, not for a human: it will be read cold'],
    [/Before approval, show its destination:[^\n]*?After approval,/, 'Before approval, show its destination: `.dsh/skills/<skill>/` in the project or `~/.dsh/skills/<skill>/` for user skills. After approval,'],
    [/- \*\*Cursor:\*\* `~\/\.cursor\/projects\/[^\n]*\n(?:- \*\*[^\n]+\n?)*- \*\*OpenCode:\*\*[^\n]*\n/, '- **DSH:** prefer `session_search`, `session_event_search`, and `session_event_read` (workspace-scoped by the host). For raw logs, read only files under `~/.dsh/sessions/<workspace-slug>/<session-id>/session.v4.jsonl.zstd` whose session header `cwd` matches this workspace (multi-frame zstd: split frames at the zstd magic before decoding, since one-shot `zlib.zstdDecompressSync` reads only the first frame; see `recall/SKILL.md`).\n'],
    [/- \*\*Cursor:\*\* the system prompt names[^\n]*\n(?:- \*\*[^\n]+\n?)*/, '- **DSH:** prefer workspace-scoped `session_search` and `session_event_read` when mounted. Otherwise read `~/.dsh/sessions/<workspace-slug>/<session-id>/session.v4.jsonl.zstd` files whose header `cwd` matches this workspace (multi-frame zstd: split frames at the zstd magic before decoding; see `recall/SKILL.md`).\n'],
    [/It is in the active workspace's session directory:[\s\S]*?Never read other projects' sessions\./, 'Use workspace-scoped `session_search` and `session_event_read` when mounted, or read this workspace\'s `~/.dsh/sessions/<slug>/<session-id>/session.v4.jsonl.zstd` files (multi-frame zstd: split frames at the zstd magic before decoding; see `recall/SKILL.md`). Never read other projects\' sessions.'],
    [/Read this run's transcript from the active workspace's session directory:[\s\S]*?Don't glob across every project's directory\./, 'Check this run\'s history with workspace-scoped `session_event_search` and `session_event_read` on the current session (or decode this workspace\'s multi-frame `~/.dsh/sessions/<slug>/<session-id>/session.v4.jsonl.zstd` by splitting frames at the zstd magic; see `recall/SKILL.md`). Never search across other projects\' sessions.'],
    [/\(in Cursor, the `agent-transcripts\/` directory the system prompt names\. Other harnesses: see \*\*Harness\*\* in SKILL\.md\)/, '(use `session_search` and `session_event_read` when mounted, or decompress `~/.dsh/sessions/<slug>/<session-id>/session.v4.jsonl.zstd` files whose header `cwd` matches this workspace)'],
    [/\(in Cursor, the `agent-transcripts\/` directory the system prompt names\. Other harnesses: see \*\*Harness\*\* in SKILL\.md\. Do not glob[^\n]*\)/, '(use `session_search` and `session_event_read` for this workspace, or decompress `~/.dsh/sessions/<slug>/<session-id>/session.v4.jsonl.zstd` files whose header `cwd` matches this workspace; never read other projects\' sessions)'],
    [/Pick the wake mechanism[^\n]*?per the Subagents section\./, 'Pick the wake mechanism on DSH. For an event to watch (CI, a merge, a ref advancing), spawn a watcher subagent that polls with timed waits and returns on the event (or sends you a message), with a timed heartbeat as fallback. For a fixed-interval wake, use timed shell waits between checks inside this turn, or user-authorized `schedule_create` with `target: "this_session"` for recurring cross-turn checks. Pick each subagent\'s reasoning route per the Subagents section.'],
    [/Use the helper `scripts\/log\.sh`[^\n]*?generated or user-supplied text\./, 'Use the helper `scripts/log.sh <logfile> <phase> <decision> <why> <evidence> <result>` via Git Bash (`bash.exe` on Windows) when available: it stamps `ts`, writes the header on first use, strips stray tabs/newlines, and escapes leading `=`, `+`, `-`, `@`. Without bash, append rows with `edit` (or `pwsh` `Add-Content`) and apply the same column and escaping rules yourself.'],
  ]
  for (const [re, replacement] of patterns) text = text.replace(re, replacement)

  // Any stray cross-harness skill-folder list items or loop tokens left over become DSH equivalents.
  text = text.replaceAll('~/.cursor/skills/', '~/.dsh/skills/')
  text = text.replaceAll('.cursor/skills/', '.dsh/skills/')
  text = text.replaceAll('`/loop`', 'a timed wait or user-authorized `schedule_create`')
  return text
}

function patchWorktreeAudit(script) {
  let out = normalizeLf(script)
  const transcriptRe = /# Chat transcript dirs for a path[\s\S]*?\n\}\n/
  if (!transcriptRe.test(out)) throw new Error('worktree-audit.sh: transcript_dirs block not found')
  out = out.replace(transcriptRe, [
    '# DSH session logs are zstd-compressed; chat recency is checked by the caller with session_search.',
    'transcript_dirs() {',
    '\treturn 0',
    '}',
    '',
  ].join('\n'))
  const caseRe = /\t\t\tif \[ "\$recent" = yes \]; then bucket=verify-recent-chat\n[\s\S]*?\t\t\telse bucket=review; fi/
  if (!caseRe.test(out)) throw new Error('worktree-audit.sh: bucket case block not found')
  out = out.replace(caseRe, '\t\t\tbucket=review')
  return out
}

export function findBannedHits(relPath, text) {
  const hits = []
  for (const [re, label] of BANNED_PATTERNS) {
    const flags = re.flags.includes('g') ? re.flags : re.flags + 'g'
    const m = new RegExp(re.source, flags).exec(text)
    if (m) hits.push(`${relPath}: ${label} -> ${m[0].trim()}`)
  }
  return hits
}

function walkFiles(dir, base = dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name)
    if (e.isDirectory()) walkFiles(full, base, out)
    else out.push(relative(base, full).replace(/\\/g, '/'))
  }
  return out
}

function syncPresetPersonas(rootDir = ROOT) {
  for (const id of ['poteto', 'poteto-agent']) {
    const dir = join(rootDir, 'presets', id)
    const persona = normalizeLf(readFileSync(join(dir, 'persona.md'), 'utf8')).replace(/\n+$/, '')
    const ymlPath = join(dir, 'agent.cordis.yml')
    const lines = normalizeLf(readFileSync(ymlPath, 'utf8')).split('\n')
    const start = lines.indexOf('- id: persona')
    if (start < 0) throw new Error('persona row not found in ' + ymlPath)
    let end = lines.findIndex((line, i) => i > start && line.startsWith('- id: '))
    if (end < 0) end = lines.length
    const block = lines.slice(start, end)
    const prefixIdx = block.indexOf('    prefix: |-')
    if (prefixIdx < 0) throw new Error('persona prefix key not found in ' + ymlPath)
    const extraKeys = block.slice(prefixIdx + 1).filter((l) => l !== '' && !l.startsWith('      '))
    if (extraKeys.length) throw new Error('unexpected keys after persona prefix in ' + ymlPath)
    const body = persona.split('\n').map((l) => (l === '' ? '' : '      ' + l))
    const next = [...lines.slice(0, start + prefixIdx + 1), ...body, ...lines.slice(end)].join('\n')
    if (next !== normalizeLf(readFileSync(ymlPath, 'utf8'))) writeFileSync(ymlPath, next, 'utf8')
  }
}

export function buildDshSkills({ rootDir = ROOT, outDir = join(rootDir, 'dist', 'skills') } = {}) {
  const srcSkills = join(rootDir, 'skills')
  const overridesDir = join(rootDir, 'presets', 'dsh-overrides')
  const personaSource = readFileSync(join(rootDir, 'presets', 'poteto', 'persona.md'), 'utf8')
  const sourceFiles = walkFiles(srcSkills)
  const overrideFiles = existsSync(overridesDir) ? walkFiles(overridesDir) : []
  const overrideSet = new Set(overrideFiles)
  const allRelPaths = new Set([...sourceFiles, ...overrideFiles])

  // Phase 1: render everything in memory and validate before touching outDir.
  const outputs = []
  const bannedErrors = []
  for (const rel of [...allRelPaths].sort()) {
    // Codex-only policy metadata is not part of the DSH skill tree.
    if (rel.endsWith('agents/openai.yaml')) continue
    if (overrideSet.has(rel)) {
      const text = normalizeLf(readFileSync(join(overridesDir, rel), 'utf8')).replace(/^disable-model-invocation:\s*true\s*\n/m, '')
      outputs.push({ rel, data: text })
      if (rel.endsWith('.md')) bannedErrors.push(...findBannedHits(rel, text))
    } else if (rel === 'poteto-mode/SKILL.md') {
      const text = renderPotetoModeSkill(readFileSync(join(srcSkills, rel), 'utf8'), personaSource)
      outputs.push({ rel, data: text })
      bannedErrors.push(...findBannedHits(rel, text))
    } else if (rel.endsWith('.md')) {
      const text = adaptMarkdown(rel, readFileSync(join(srcSkills, rel), 'utf8'))
      outputs.push({ rel, data: text })
      bannedErrors.push(...findBannedHits(rel, text))
    } else if (rel === 'poteto-mode/scripts/worktree-audit.sh') {
      outputs.push({ rel, data: patchWorktreeAudit(readFileSync(join(srcSkills, rel), 'utf8')) })
    } else if (rel.endsWith('/package.json')) {
      const text = normalizeLf(readFileSync(join(srcSkills, rel), 'utf8')).replaceAll('@cursor-skill/', '@dsh-poteto/')
      outputs.push({ rel, data: text })
      bannedErrors.push(...findBannedHits(rel, text))
    } else {
      outputs.push({ rel, data: readFileSync(join(srcSkills, rel)) })
    }
  }
  if (bannedErrors.length) {
    throw new Error('DSH skill adaptation left Cursor-only instructions:\n' + bannedErrors.join('\n'))
  }

  // Phase 2: write outputs, prune stale files and empty dirs, sync personas.
  mkdirSync(outDir, { recursive: true })
  const written = new Set()
  for (const { rel, data } of outputs) {
    const dst = join(outDir, rel)
    mkdirSync(dirname(dst), { recursive: true })
    writeFileSync(dst, data)
    written.add(rel)
  }
  const cleanStale = (dir) => {
    let empty = true
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name)
      if (e.isDirectory()) {
        if (cleanStale(full)) rmdirSync(full)
        else empty = false
      } else {
        const rel = relative(outDir, full).replace(/\\/g, '/')
        if (!written.has(rel)) unlinkSync(full)
        else empty = false
      }
    }
    return empty
  }
  cleanStale(outDir)
  syncPresetPersonas(rootDir)
  return { outDir, skillsDir: outDir, filesWritten: written.size }
}
