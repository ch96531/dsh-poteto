// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  allSkills as exportedSkills, apply, inject, name, parseFrontmatter, parsePresetYml,
  POTETO_AGENT_PRESET_ID, POTETO_PRESET_ID, readSkill, SKILLS_DIR,
} from '../lib/index.js'
import { apply as applySkills } from '../presets/poteto/poteto-skills.mjs'
import { apply as applyMapping, SKILLS_DIR as MAPPING_SKILLS_DIR } from '../presets/poteto/poteto-mapping.mjs'

const tick = () => new Promise((r) => setTimeout(r, 20))

test('host plugin declares both presets through agentPresets and disposes them', async () => {
  const registered = new Map()
  const registry = {
    register: async (d) => { registered.set(d.id, d); return async () => { registered.delete(d.id) } },
    list: async () => [...registered.keys()].map((id) => ({ id })),
  }
  let dispose
  const ctx = {
    agentPresets: registry,
    effect: (fn) => { dispose = fn() },
    logger: { warn: () => {} },
  }
  apply(ctx)
  await tick()
  assert.deepEqual(inject, ['agentPresets'])
  assert.equal(name, 'dsh-poteto')
  assert.ok(registered.has(POTETO_PRESET_ID))
  assert.ok(registered.has(POTETO_AGENT_PRESET_ID))
  assert.ok(registered.get('poteto').plugins.some((r) => r.id === 'poteto-skills'))
  assert.ok(registered.get('poteto-agent').plugins.some((r) => r.id === 'poteto-mapping'))
  for (const def of registered.values()) {
    for (const row of def.plugins) {
      if (typeof row.name === 'string' && row.name.startsWith('file://')) assert.ok(existsSync(fileURLToPath(row.name)), row.name)
    }
  }
  await dispose()
  assert.equal(registered.size, 0)
})

test('host plugin warns when the registry reports a broken preset', async () => {
  const warnings = []
  const ctx = {
    agentPresets: {
      register: async () => async () => {},
      list: async () => [{ id: 'poteto', broken: 'row 3 failed' }],
    },
    effect: (fn) => { fn() },
    logger: { warn: (m) => warnings.push(m) },
  }
  apply(ctx)
  await tick()
  assert.ok(warnings.some((w) => w.includes('poteto') && w.includes('broken')))
})

test('host plugin keeps its original helper exports and adds the new constants', () => {
  assert.equal(typeof parseFrontmatter, 'function')
  assert.equal(typeof readSkill, 'function')
  assert.equal(typeof exportedSkills, 'function')
  assert.equal(typeof parsePresetYml, 'function')
  assert.equal(typeof SKILLS_DIR, 'string')
  assert.equal(parseFrontmatter('---\nname: x\ndescription: "X"\n---\nbody').meta.name, 'x')
  assert.deepEqual(parsePresetYml('name: poteto\norder: 7\n'), { name: 'poteto', order: '7' })
  assert.equal(exportedSkills().length, 60)
})

test('preset diagnostic failures are reported separately from registration failures', async () => {
  const warnings = []
  const ctx = {
    agentPresets: {
      register: async () => async () => {},
      list: async () => { throw new Error('roster unavailable') },
    },
    effect: (fn) => { fn() },
    logger: { warn: (m) => warnings.push(m) },
  }
  apply(ctx)
  await tick()
  assert.ok(warnings.some((w) => w.includes('preset diagnostic failed') && w.includes('roster unavailable')))
  assert.equal(warnings.some((w) => w.includes('preset registration failed')), false)
})

test('skill row registers all 60 skills with resourceBase and model invocation enabled', () => {
  const seen = []
  const ctx = {
    effect: (fn) => { fn() },
    skills: { register: (s) => { seen.push(s); return () => {} } },
    logger: { warn: () => {} },
  }
  applySkills(ctx)
  assert.equal(seen.length, 60)
  const mode = seen.find((s) => s.name === 'poteto-mode')
  assert.ok(mode)
  assert.equal(mode.invocation.modelInvocable, true)
  assert.equal(mode.invocation.userInvocable, true)
  assert.equal(mode.resourceBase.kind, 'directory')
  assert.ok(mode.content.includes('## Principles'))
  assert.ok(seen.some((s) => s.name === 'setup-pstack' && s.invocation.modelInvocable === true))
  assert.ok(seen.every((s) => typeof s.description === 'string' && s.description.length > 0))
})

test('mapping row injects resolved skills path into the system prompt section', () => {
  const sections = []
  const ctx = {
    effect: (fn) => { fn() },
    systemPrompt: { section: (s) => { sections.push(s); return () => {} } },
  }
  applyMapping(ctx)
  assert.equal(sections.length, 1)
  assert.equal(sections[0].name, 'poteto:dsh-mapping')
  assert.equal(sections[0].text.includes('{{SKILLS_DIR}}'), false)
  assert.ok(sections[0].text.includes(MAPPING_SKILLS_DIR))
  assert.ok(sections[0].text.includes(MAPPING_SKILLS_DIR + '/poteto-mode/worker.md'))
  assert.equal(SKILLS_DIR, MAPPING_SKILLS_DIR)
})
