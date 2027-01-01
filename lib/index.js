// SPDX-License-Identifier: MIT
// Declares the `poteto` and `poteto-agent` agent presets to DSH's preset registry.
import { fileURLToPath } from 'node:url'
import { readPresetDefinition } from './yaml-subset.js'
import { SKILLS_DIR, allSkills, parseFrontmatter, readSkill } from '../presets/poteto/poteto-skills.mjs'

export const name = 'dsh-poteto'
export const inject = ['agentPresets']

export const POTETO_PRESET_ID = 'poteto'
export const POTETO_AGENT_PRESET_ID = 'poteto-agent'
export const PRESET_DIR = fileURLToPath(new URL('../presets/poteto/', import.meta.url))
export const AGENT_PRESET_DIR = fileURLToPath(new URL('../presets/poteto-agent/', import.meta.url))
export { SKILLS_DIR, allSkills, parseFrontmatter, readSkill }

/** Top-level scalar keys of a preset.yml-style mapping (kept for API compatibility). */
export function parsePresetYml(text) {
  const out = {}
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^([a-zA-Z][a-zA-Z0-9-]*):\s*(.*)$/.exec(line)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

export function apply(ctx) {
  const defs = [
    readPresetDefinition(POTETO_PRESET_ID, PRESET_DIR),
    readPresetDefinition(POTETO_AGENT_PRESET_ID, AGENT_PRESET_DIR),
  ]
  ctx.effect(() => {
    let closed = false
    const disposers = []
    const warn = (m) => ctx.logger?.warn?.('dsh-poteto: ' + m)
    const ready = (async () => {
      try {
        for (const def of defs) {
          if (closed) break
          const dispose = await ctx.agentPresets.register(def)
          if (closed) { await dispose(); break }
          disposers.push(dispose)
        }
      } catch (err) {
        warn('preset registration failed: ' + (err?.message || err))
        return
      }
      if (closed || typeof ctx.agentPresets.list !== 'function') return
      try {
        for (const row of await ctx.agentPresets.list()) {
          if ((row.id === POTETO_PRESET_ID || row.id === POTETO_AGENT_PRESET_ID) && row.broken) {
            warn(`preset ${row.id} reported broken: ${row.broken}`)
          }
        }
      } catch (err) {
        warn('preset diagnostic failed: ' + (err?.message || err))
      }
    })()
    return async () => {
      closed = true
      await ready
      for (const dispose of disposers.splice(0).reverse()) {
        try { await dispose() } catch (err) { warn('preset dispose failed: ' + (err?.message || err)) }
      }
    }
  }, 'dsh-poteto: agent preset declaration')
}
