// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, inject, name } from '../lib/index.js'
import { apply as applySkills } from '../presets/poteto/poteto-skills.mjs'

test('host plugin declares the poteto and poteto-agent presets to agentPresets', async () => {
  const captured = {}
  const registry = { register: async (d) => { captured[d.id] = d; return () => {} } }
  const ctx = {
    get: (k) => (k === 'agentPresets' ? registry : undefined),
    effect: (fn) => { fn() },
    on: () => {},
    logger: { warn: () => {} },
  }
  apply(ctx)
  await new Promise(r => setTimeout(r, 20))
  assert.ok(captured.poteto, 'poteto preset registered')
  assert.equal(captured.poteto.name, 'poteto')
  assert.equal(captured.poteto.order, 7)
  assert.ok(captured.poteto.plugins.some(r => r.id === 'poteto-skills'))
  assert.ok(captured['poteto-agent'], 'poteto-agent preset registered')
  assert.equal(captured['poteto-agent'].name, 'poteto-agent')
  assert.equal(captured['poteto-agent'].order, 8)
  assert.ok(captured['poteto-agent'].plugins.some(r => r.id === 'persona'))
  assert.deepEqual(inject, ['skills', 'systemPrompt'])
  assert.equal(name, 'dsh-poteto')
})

test('skill row registers all 60 bundled skills', () => {
  const seen = []
  const ctx = {
    effect: (fn) => { fn() },
    skills: { register: (s) => { seen.push(s); return () => {} } },
    logger: { warn: () => {} },
  }
  applySkills(ctx)
  assert.equal(seen.length, 60)
  assert.ok(seen.some(s => s.name === 'poteto-mode' && s.invocation.modelInvocable === false))
  assert.ok(seen.some(s => s.name === 'setup-pstack' && s.invocation.modelInvocable === true))
})
