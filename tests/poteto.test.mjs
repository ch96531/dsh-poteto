import { readFileSync } from 'node:fs'
import { renderMapping } from '../presets/poteto/poteto-mapping.mjs'
// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { readPresetDefinition } from '../lib/yaml-subset.js'
import { allSkills, parseFrontmatter } from '../presets/poteto/poteto-skills.mjs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))

test('preset definition parses with id, name, order and rows', () => {
  const d = readPresetDefinition('poteto', resolve(root, 'presets/poteto'))
  assert.equal(d.id, 'poteto')
  assert.equal(d.name, 'poteto')
  assert.equal(d.order, 7)
  assert.ok(Array.isArray(d.plugins) && d.plugins.length > 0)
})

test('preset carries the skill-bundling row and no octavia-local module rows', () => {
  const d = readPresetDefinition('poteto', resolve(root, 'presets/poteto'))
  assert.ok(d.plugins.some(r => r.id === 'poteto-skills'))
  const local = d.plugins.filter(r => typeof r.name === 'string' && /^\.\/(minimal-prompt|working-context|fact-ledger|tool-activate)\.mjs$/.test(r.name))
  assert.equal(local.length, 0)
})

test('every bundled pstack skill has valid frontmatter and a kebab-case name', () => {
  const skills = allSkills(resolve(root, 'skills'))
  assert.equal(skills.length, 60)
  for (const s of skills) {
    assert.match(s.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    assert.ok(s.description.length > 0, s.name)
    assert.ok(s.content.length > 0, s.name)
  }
})

test('verbatim persona carries upstream poteto-mode sections', () => {
  const d = readPresetDefinition('poteto', resolve(root, 'presets/poteto'))
  const p = d.plugins.find(r => r.id === 'persona')
  const prefix = p.config.prefix
  assert.ok(prefix.includes('## Non-negotiables'))
  assert.ok(prefix.includes('## Principles') === false || prefix.includes('Laziness Protocol'))
  assert.ok(prefix.includes('Read <path>/worker.md before anything else.'))
  assert.ok(prefix.includes('No is an acceptable answer'))
  assert.ok(prefix.includes('Write short declarative sentences'))
})

test('dsh mapping file exists and names DSH tools', () => {
  const m = readFileSync(resolve(root, 'presets/poteto/dsh-mapping.md'), 'utf8')
  assert.ok(m.includes('list_subagent_models'))
  assert.ok(m.includes('subagent_fork'))
  assert.ok(m.includes('worker.md'))
  assert.ok(m.includes('## Principles'), 'mapping points at the Principles index')
})

test('parseFrontmatter rejects text without a leading fence', () => {
  assert.equal(parseFrontmatter('no fence here'), undefined)
})

test('mapping placeholder resolves to the real skills dir', () => {
  const out = renderMapping('Read {{SKILLS_DIR}}/poteto-mode/worker.md', '/x/skills')
  assert.equal(out, 'Read /x/skills/poteto-mode/worker.md')
  assert.ok(!renderMapping(readFileSync(resolve(root, 'presets/poteto/dsh-mapping.md'), 'utf8')).includes('{{SKILLS_DIR}}'))
})
