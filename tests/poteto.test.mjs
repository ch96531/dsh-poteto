// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readPresetDefinition } from '../lib/yaml-subset.js'
import { renderMapping } from '../presets/poteto/poteto-mapping.mjs'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))

test('preset definitions parse with ids, names, orders and rows', () => {
  const d = readPresetDefinition('poteto', resolve(root, 'presets/poteto'))
  assert.equal(d.id, 'poteto')
  assert.equal(d.name, 'poteto')
  assert.equal(d.order, 7)
  assert.ok(d.plugins.length > 10)
  const a = readPresetDefinition('poteto-agent', resolve(root, 'presets/poteto-agent'))
  assert.equal(a.id, 'poteto-agent')
  assert.equal(a.name, 'poteto-agent')
  assert.equal(a.order, 8)
})

test('poteto preset mounts DSH-native rows and no native/PTC conflict', () => {
  const d = readPresetDefinition('poteto', resolve(root, 'presets/poteto'))
  const ids = d.plugins.map((r) => r.id)
  for (const id of ['persona', 'agent-instructions', 'skill-filesystem', 'tool-skill', 'poteto-skills', 'poteto-mapping', 'tool-session-query', 'tool-schedule', 'delegation', 'compaction']) {
    assert.ok(ids.includes(id), 'missing row ' + id)
  }
  assert.equal(ids.includes('tool-registry-ptc'), false, 'native tools must stay directly callable')
  assert.equal(d.plugins.find((r) => r.id === 'tool-web').config.fetch, true)
  const delegation = d.plugins.find((r) => r.id === 'delegation')
  const sub = delegation.config.find((r) => r.id === 'tool-subagent')
  assert.deepEqual(sub.config.allowedAgentPresets, ['poteto-agent'])
  assert.equal(sub.config.modelSelection, true)
  assert.equal(sub.config.modelDiscovery, true)
})

test('poteto-agent preset mounts skills + mapping, keeps tool parity, and omits the question tool', () => {
  const d = readPresetDefinition('poteto-agent', resolve(root, 'presets/poteto-agent'))
  const ids = d.plugins.map((r) => r.id)
  assert.ok(ids.includes('poteto-skills'))
  assert.ok(ids.includes('poteto-mapping'))
  assert.ok(ids.includes('tool-schedule'))
  assert.equal(ids.includes('tool-ask-user'), false)
  assert.equal(ids.includes('tool-registry-ptc'), false)
  assert.equal(d.plugins.find((r) => r.id === 'tool-web').config.fetch, true)
  const sub = d.plugins.find((r) => r.id === 'delegation').config.find((r) => r.id === 'tool-subagent')
  assert.deepEqual(sub.config.allowedAgentPresets, ['poteto-agent'])
})

test('preset rows match the host registry shape (named maps; group config is a list)', () => {
  const check = (rows, at) => {
    assert.ok(Array.isArray(rows), at + ' must be a list')
    for (const row of rows) {
      assert.ok(row !== null && typeof row === 'object' && !Array.isArray(row), at + ' row must be a map')
      assert.ok(typeof row.name === 'string' && row.name !== '', at + ' row needs a name')
      if (row.group === true) check(row.config, row.name)
    }
  }
  for (const [id, dir] of [['poteto', 'presets/poteto'], ['poteto-agent', 'presets/poteto-agent']]) {
    check(readPresetDefinition(id, resolve(root, dir)).plugins, id)
  }
})

test('inline persona prefix matches persona.md byte for byte, per preset', () => {
  for (const dir of ['presets/poteto', 'presets/poteto-agent']) {
    const persona = readFileSync(resolve(root, dir, 'persona.md'), 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '')
    const d = readPresetDefinition(dir.split('/')[1], resolve(root, dir))
    const prefix = d.plugins.find((r) => r.id === 'persona').config.prefix.replace(/\r\n/g, '\n').replace(/\n+$/, '')
    assert.equal(prefix, persona, dir + ' prefix drifted from persona.md')
  }
})

test('DSH-loaded preset text names no Cursor-only tool, path, or model slug', () => {
  const banned = [/~\/\.cursor\//, /cursor-team-kit/, /generalPurpose/, /run_in_background/, /claude-opus-5-5-/, /pstack-models\.mdc/, /subagent_type/]
  for (const f of ['presets/poteto/persona.md', 'presets/poteto-agent/persona.md', 'presets/poteto/dsh-mapping.md']) {
    const text = readFileSync(resolve(root, f), 'utf8')
    for (const re of banned) assert.equal(re.test(text), false, f + ' still mentions ' + re)
  }
})

test('dsh mapping file names DSH tools and placeholders resolve to the built skills dir', () => {
  const m = readFileSync(resolve(root, 'presets/poteto/dsh-mapping.md'), 'utf8')
  for (const needle of ['list_subagent_models', 'subagent_fork', 'worker.md', 'send_message', 'description', 'agent_preset', 'session_search', 'ask_user_question', 'multi_select', 'schedule_create']) {
    assert.ok(m.includes(needle), 'mapping missing ' + needle)
  }
  const out = renderMapping('Read {{SKILLS_DIR}}/poteto-mode/worker.md', '/x/skills')
  assert.equal(out, 'Read /x/skills/poteto-mode/worker.md')
  const rendered = renderMapping(m)
  assert.equal(rendered.includes('{{SKILLS_DIR}}'), false)
  assert.ok(rendered.includes('/dist/skills'))
})
