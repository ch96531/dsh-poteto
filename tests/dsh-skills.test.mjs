// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readPresetDefinition } from '../lib/yaml-subset.js'
import {
  BANNED_PATTERNS, DSH_SUBAGENTS_BODY, buildDshSkills, findBannedHits,
} from '../lib/dsh-skills-build.js'
import { REQUIRED_PACKAGE_ENTRIES, validatePackageEntries } from '../lib/package-entries.js'
import { SKILLS_DIR, allSkills, readSkill } from '../presets/poteto/poteto-skills.mjs'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const dist = resolve(root, 'dist/skills')

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

function removeDir(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name)
    if (e.isDirectory()) removeDir(full)
    else unlinkSync(full)
  }
  rmdirSync(dir)
}

const FIXTURE_PERSONA = [
  '## Non-negotiables', '', 'Non-negotiables body.', '',
  '## Autonomy', '', 'Autonomy body.', '',
  '## Subagents', '', 'Subagents body.', '',
  '## Writing the reply', '', 'Writing body.', '',
].join('\n')

function makeFixture(skillBody) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-poteto-test-'))
  mkdirSync(join(dir, 'skills', 'demo'), { recursive: true })
  writeFileSync(join(dir, 'skills', 'demo', 'SKILL.md'), `---\nname: demo\ndescription: "Demo skill"\ndisable-model-invocation: true\n---\n\n# Demo\n\n${skillBody}\n`)
  for (const id of ['poteto', 'poteto-agent']) {
    mkdirSync(join(dir, 'presets', id), { recursive: true })
    writeFileSync(join(dir, 'presets', id, 'persona.md'), FIXTURE_PERSONA)
    writeFileSync(join(dir, 'presets', id, 'agent.cordis.yml'), "- id: persona\n  name: '@deepseek-ai/dsh-persona'\n  config:\n    prefix: |-\n      PLACEHOLDER\n- id: next\n  name: x\n")
  }
  return dir
}

test('generated DSH skill tree has all 60 skills and no raw Codex policy files', () => {
  const skills = allSkills()
  assert.equal(skills.length, 60)
  const files = walk(dist).map((p) => relative(dist, p).replace(/\\/g, '/'))
  assert.equal(files.some((f) => f.endsWith('agents/openai.yaml')), false)
  for (const s of skills) {
    assert.match(s.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    assert.ok(s.description.length > 0, s.name)
    assert.ok(s.content.length > 0, s.name)
    assert.equal(s.provider, 'dsh-poteto')
    assert.equal(s.invocation.modelInvocable, true, s.name + ' must be model-invocable on DSH')
    assert.equal(s.invocation.userInvocable, true, s.name)
    assert.equal(s.resourceBase.kind, 'directory')
    assert.equal(s.resourceBase.path, dirname(s.path).replace(/\\/g, '/'))
    assert.ok(existsSync(s.path), s.path)
    assert.ok(existsSync(join(s.resourceBase.path, 'SKILL.md')))
  }
  assert.equal(SKILLS_DIR, dist.replace(/\\/g, '/'))
  assert.ok(existsSync(SKILLS_DIR))
})

test('every generated markdown file is free of Cursor-only tools, paths, and model slugs', () => {
  const mdFiles = walk(dist).filter((f) => f.endsWith('.md'))
  assert.ok(mdFiles.length > 100)
  const hits = []
  for (const file of mdFiles) {
    const rel = relative(dist, file).replace(/\\/g, '/')
    hits.push(...findBannedHits(rel, readFileSync(file, 'utf8')))
  }
  assert.deepEqual(hits, [])
  const samples = [
    '~/.cursor/skills/x', '.claude/skills/x', 'claude-opus-5-5-xhigh-fast', 'gemini-4-neon-xhigh', 'gpt-5-codex',
    'subagent_type: "generalPurpose"', 'generalPurpose', 'run_in_background: true', 'cloud_base_branch: main',
    'environment: "cloud"', 'AskUserQuestion', 'TodoWrite', 'cursor-team-kit', 'control-ui', '`/deslop`',
    'run `/loop` now', 'https://api2.cursor.sh/automations/webhook/1', '"name": "@cursor-skill/x"',
  ]
  for (const sample of samples) assert.ok(findBannedHits('sample.md', sample).length > 0, 'pattern missed: ' + sample)
  assert.deepEqual(findBannedHits('clean.md', 'Use `subagent` with `agent_preset` and `todo_write`.'), [])
  assert.ok(BANNED_PATTERNS.length >= samples.length)
})

test('relative markdown links in generated skills resolve to shipped files', () => {
  const broken = []
  for (const file of walk(dist).filter((f) => f.endsWith('.md'))) {
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(/\]\(([^)]+)\)/g)) {
      const raw = m[1].trim().replace(/^<|>$/g, '')
      if (/^(https?:|mailto:|#)/.test(raw) || raw.includes('<') || raw.startsWith('{{')) continue
      const target = resolve(dirname(file), decodeURIComponent(raw.split('#')[0]))
      if (!existsSync(target)) broken.push(`${relative(dist, file)} -> ${raw}`)
    }
  }
  assert.deepEqual(broken, [])
})

test('DSH subagent contract is shared by poteto persona and poteto-mode SKILL.md', () => {
  const persona = readFileSync(resolve(root, 'presets/poteto/persona.md'), 'utf8').replace(/\r\n/g, '\n')
  assert.ok(persona.includes(DSH_SUBAGENTS_BODY), 'DSH_SUBAGENTS_BODY drifted from presets/poteto/persona.md; run `npm run sync:subagents`')
  assert.ok(!persona.includes('Never call a tool that shows a person a question'), 'worker-only rules stay in worker.md')
  const skill = readFileSync(join(dist, 'poteto-mode/SKILL.md'), 'utf8')
  assert.ok(skill.includes('## Subagents\n\n' + DSH_SUBAGENTS_BODY))
  assert.ok(skill.includes('## Principles'))
  assert.ok(skill.includes('todo_write'))
  assert.ok(skill.includes('DeepSeek Harness (DSH) mapping'))
  // SKILL.md reuses persona sections verbatim instead of maintaining a second copy of the triggers.
  const nonNegotiables = persona.match(/## Non-negotiables\n\n([\s\S]*?)\n\n## Autonomy/)[1]
  assert.ok(skill.includes(nonNegotiables))
})

test('subagents constant stays in sync with persona.md and the sync script reports no drift', () => {
  const res = spawnSync(process.execPath, ['scripts/sync-subagents-body.mjs', '--check'], { cwd: root, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /in sync/)
  const persona = readFileSync(resolve(root, 'presets/poteto/persona.md'), 'utf8').replace(/\r\n/g, '\n')
  const body = persona.match(/## Subagents\n\n([\s\S]*?)\n\n## Writing the reply/)[1]
  assert.equal(DSH_SUBAGENTS_BODY, body, 'constant must equal the persona Subagents section byte for byte')
})

test('subagents rule makes agent_preset the default for every subagent call', () => {
  const persona = readFileSync(resolve(root, 'presets/poteto/persona.md'), 'utf8').replace(/\r\n/g, '\n')
  const body = persona.match(/## Subagents\n\n([\s\S]*?)\n\n## Writing the reply/)[1]
  assert.match(body, /every `subagent` call by default/, 'rule must default to passing agent_preset')
  assert.match(body, /project-review/, 'rule must name a skill outside the routed list')
  assert.doesNotMatch(body, /for any subagent you spawn inside a playbook step/, 'rule must not gate agent_preset on playbook-step membership')
})

test('sync script writes a changed Subagents body without failing its round-trip check', async () => {
  const { syncSubagentsBody } = await import('../scripts/sync-subagents-body.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'dsh-poteto-sync-'))
  mkdirSync(join(dir, 'presets/poteto'), { recursive: true })
  mkdirSync(join(dir, 'lib'), { recursive: true })
  writeFileSync(join(dir, 'presets/poteto/persona.md'), FIXTURE_PERSONA)
  writeFileSync(join(dir, 'lib/dsh-skills-build.js'), 'export const DSH_SUBAGENTS_BODY = `old body`\n')
  const first = syncSubagentsBody(dir)
  assert.equal(first.inSync, false)
  assert.match(readFileSync(join(dir, 'lib/dsh-skills-build.js'), 'utf8'), /DSH_SUBAGENTS_BODY = `Subagents body\.`/)
  const second = syncSubagentsBody(dir)
  assert.equal(second.inSync, true)
  removeDir(dir)
})

test('--check exits non-zero on drift instead of reporting in sync', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-poteto-check-'))
  mkdirSync(join(dir, 'scripts'), { recursive: true })
  mkdirSync(join(dir, 'presets/poteto'), { recursive: true })
  mkdirSync(join(dir, 'lib'), { recursive: true })
  writeFileSync(join(dir, 'scripts/sync-subagents-body.mjs'), readFileSync(resolve(root, 'scripts/sync-subagents-body.mjs'), 'utf8'))
  writeFileSync(join(dir, 'presets/poteto/persona.md'), FIXTURE_PERSONA)
  writeFileSync(join(dir, 'lib/dsh-skills-build.js'), 'export const DSH_SUBAGENTS_BODY = `old body`\n')
  const res = spawnSync(process.execPath, ['scripts/sync-subagents-body.mjs', '--check'], { cwd: dir, encoding: 'utf8' })
  assert.notEqual(res.status, 0, 'drifted constant must fail --check')
  assert.doesNotMatch(res.stdout, /in sync/)
  assert.equal(readFileSync(join(dir, 'lib/dsh-skills-build.js'), 'utf8'), 'export const DSH_SUBAGENTS_BODY = `old body`\n', '--check must not write')
  removeDir(dir)
})

test('poteto-agent preset reads poteto-mode and worker rules before work', () => {
  const p = readFileSync(resolve(root, 'presets/poteto-agent/persona.md'), 'utf8')
  assert.ok(p.includes('poteto-mode'))
  assert.ok(p.includes('worker.md'))
  assert.ok(p.includes('`skill` tool'))
})

test('overrides for setup-pstack, swarm, arena, recall, poteto-help, make-bot-ui are DSH-native', () => {
  const setup = readFileSync(join(dist, 'setup-pstack/SKILL.md'), 'utf8')
  assert.ok(setup.includes('list_subagent_models'))
  assert.ok(setup.includes('~/.agents/pstack-models.md'))
  assert.ok(setup.includes('<provider>/<model> <effort>'))
  assert.ok(setup.includes('inherit-parent'))
  assert.ok(setup.includes('ask_user_question'))
  const recall = readFileSync(join(dist, 'recall/SKILL.md'), 'utf8')
  assert.ok(recall.includes('session_search'))
  assert.ok(recall.includes('session.v4.jsonl.zstd'))
  assert.ok(recall.includes('multi-frame'))
  assert.ok(recall.includes('0x28,0xb5,0x2f,0xfd'))
  const swarm = readFileSync(join(dist, 'swarm/SKILL.md'), 'utf8')
  assert.ok(swarm.includes('`subagent`'))
  assert.ok(swarm.includes('description'))
  assert.ok(swarm.includes('~/.agents/pstack-models.md'))
  const help = readFileSync(join(dist, 'poteto-help/SKILL.md'), 'utf8')
  assert.ok(help.includes('dsh plugin --profile'))
  assert.ok(help.includes('poteto-agent'))
  assert.equal(help.includes('`/make-bot-ui`'), false)
  const bot = readFileSync(join(dist, 'make-bot-ui/SKILL.md'), 'utf8')
  assert.ok(bot.includes('Skipped on DSH'))
  assert.equal(/cursor\.sh/i.test(bot), false)
})

test('worktree audit script does not trust compressed DSH sessions as inactive', () => {
  const script = readFileSync(join(dist, 'poteto-mode/scripts/worktree-audit.sh'), 'utf8')
  assert.equal(/\.cursor|\.claude|\.pi\/agent/.test(script), false)
  assert.equal(script.includes('bucket=safe'), false)
  assert.ok(script.includes('bucket=review'))
  assert.ok(script.includes('session_search'))
})

test('readSkill unescapes quoted descriptions and respects user-invocable: false', () => {
  const s = readSkill(join(dist, 'how'))
  assert.ok(s.description.includes('"how does X work"'))
  assert.equal(s.description.includes('\\"'), false)
  const dir = mkdtempSync(join(tmpdir(), 'dsh-poteto-skill-'))
  try {
    writeFileSync(join(dir, 'SKILL.md'), '---\nname: hidden-user\ndescription: "User-only skill"\nuser-invocable: false\n---\n\nBody.\n')
    const r = readSkill(dir)
    assert.equal(r.name, 'hidden-user')
    assert.deepEqual(r.invocation, { modelInvocable: true, userInvocable: false })
  } finally {
    removeDir(dir)
  }
})

test('generated script package names drop the Cursor scope', () => {
  for (const rel of ['poteto-mode/scripts/package.json', 'statechart/scripts/package.json']) {
    const pkg = JSON.parse(readFileSync(join(dist, rel), 'utf8'))
    assert.ok(pkg.name.startsWith('@dsh-poteto/'), rel)
  }
})

test('buildDshSkills fails closed before writing when a generated file still has Cursor tokens', () => {
  const dir = makeFixture('Use `subagent_type: generalPurpose` and ~/.cursor/skills/ here.')
  try {
    assert.throws(() => buildDshSkills({ rootDir: dir }), (err) => {
      assert.match(err.message, /Cursor-only instructions/)
      assert.match(err.message, /demo\/SKILL\.md/)
      return true
    })
    assert.equal(existsSync(join(dir, 'dist')), false, 'failed build must not write dist')
  } finally {
    removeDir(dir)
  }
})

test('buildDshSkills adapts a clean fixture and syncs persona prefixes', () => {
  const dir = makeFixture('Use `Task` with `AskQuestion`, read `~/.cursor/rules/pstack-models.mdc`, and run `/loop`.')
  try {
    const { outDir, filesWritten } = buildDshSkills({ rootDir: dir })
    assert.equal(filesWritten, 1)
    const text = readFileSync(join(outDir, 'demo/SKILL.md'), 'utf8')
    assert.equal(text.includes('disable-model-invocation'), false)
    assert.ok(text.includes('`subagent`'))
    assert.ok(text.includes('ask_user_question'))
    assert.ok(text.includes('~/.agents/pstack-models.md'))
    for (const id of ['poteto', 'poteto-agent']) {
      const yml = readFileSync(join(dir, 'presets', id, 'agent.cordis.yml'), 'utf8')
      assert.ok(yml.includes('      ## Non-negotiables'))
      assert.equal(yml.includes('PLACEHOLDER'), false)
    }
  } finally {
    removeDir(dir)
  }
})

test('generated tree rebuild is idempotent and matches dist/skills', () => {
  const before = readFileSync(join(dist, 'poteto-mode/SKILL.md'), 'utf8')
  const { outDir } = buildDshSkills({ rootDir: root })
  assert.equal(outDir, dist)
  assert.equal(readFileSync(join(dist, 'poteto-mode/SKILL.md'), 'utf8'), before)
  assert.equal(existsSync(join(dist, 'poteto-mode/worker.md')), true)
})

test('preset row modules resolve to real files (no broken relative rows)', () => {
  for (const id of ['poteto', 'poteto-agent']) {
    const def = readPresetDefinition(id, resolve(root, 'presets', id))
    const check = (rows) => {
      for (const row of rows) {
        if (typeof row.name === 'string' && row.name.startsWith('file://')) {
          assert.ok(existsSync(fileURLToPath(row.name)), `${id}: missing row module ${row.name}`)
        }
        if (row.group === true) check(row.config)
      }
    }
    check(def.plugins)
  }
})

test('poteto-agent rows stay in sync with poteto minus tool-ask-user', () => {
  const flatten = (rows) => {
    const map = new Map()
    const visit = (list) => {
      for (const row of list) {
        map.set(row.id, row)
        if (row.group === true) visit(row.config)
      }
    }
    visit(rows)
    return map
  }
  const poteto = flatten(readPresetDefinition('poteto', resolve(root, 'presets/poteto')).plugins)
  const agent = flatten(readPresetDefinition('poteto-agent', resolve(root, 'presets/poteto-agent')).plugins)
  assert.deepEqual([...agent.keys()].sort(), [...poteto.keys()].filter((id) => id !== 'tool-ask-user').sort())
  for (const [id, row] of agent) {
    if (id === 'persona') {
      assert.notEqual(row.config.prefix, poteto.get(id).config.prefix)
    } else if (id === 'poteto-skills' || id === 'poteto-mapping') {
      assert.equal(basename(fileURLToPath(row.name)), basename(fileURLToPath(poteto.get(id).name)))
    } else {
      assert.deepEqual(row, poteto.get(id), 'row drifted between presets: ' + id)
    }
  }
})

test('build-package --dry-run reports without touching disk', () => {
  const yml = join(root, 'presets/poteto/agent.cordis.yml')
  const built = join(root, 'dist/skills/poteto-mode/SKILL.md')
  const before = [statSync(yml).mtimeMs, statSync(built).mtimeMs]
  const publishDir = join(root, 'publish')
  const stagingBefore = existsSync(publishDir) ? readdirSync(publishDir).filter((f) => f.startsWith('.staging-')).length : 0
  const res = spawnSync(process.execPath, ['scripts/build-package.mjs', '--dry-run'], { cwd: root, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /dry run: would build dist\/skills and pack/)
  assert.deepEqual([statSync(yml).mtimeMs, statSync(built).mtimeMs], before)
  if (existsSync(publishDir)) {
    assert.equal(readdirSync(publishDir).filter((f) => f.startsWith('.staging-')).length, stagingBefore)
  }
})

test('pack-all exposes one-command options and rejects unknown flags', () => {
  const res = spawnSync(process.execPath, ['scripts/pack-all.mjs', '--help'], { cwd: root, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  for (const flag of ['--skip-test', '--install', '--profile', '--version', '--help']) assert.ok(res.stdout.includes(flag), 'help missing ' + flag)
  const bad = spawnSync(process.execPath, ['scripts/pack-all.mjs', '--bogus'], { cwd: root, encoding: 'utf8' })
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /unknown argument/)
})

test('tarball entry validation rejects raw skills/ mirror, node_modules, and missing files', () => {
  const valid = [...REQUIRED_PACKAGE_ENTRIES]
  assert.deepEqual(validatePackageEntries(valid), [])
  assert.ok(validatePackageEntries([...valid, 'package/skills/poteto-mode/SKILL.md']).some((e) => e.includes('raw upstream')))
  assert.ok(validatePackageEntries([...valid, 'package/node_modules/x/index.js']).some((e) => e.includes('node_modules')))
  assert.ok(validatePackageEntries(valid.filter((x) => !x.endsWith('lib/index.js'))).some((e) => e.includes('tarball missing')))
})
