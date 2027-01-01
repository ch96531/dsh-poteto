// SPDX-License-Identifier: MIT
// dsh-poteto host half: declares the `poteto` preset to DSH's agent-preset registry,
// then mounts the bundled pstack skills into the preset layer of the host skill registry.
// Host-half scaffolding follows dsh-octavia (Apache-2.0) and dsh-liangshen (Apache-2.0);
// see NOTICE. The bundled pstack content is MIT (backnotprop/pstack).
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { readPresetDefinition } from './yaml-subset.js'

export const name = 'dsh-poteto'
export const inject = ['skills', 'systemPrompt']

export const POTETO_PRESET_ID = 'poteto'
export const POTETO_AGENT_PRESET_ID = 'poteto-agent'
export const SKILLS_DIR = fileURLToPath(new URL('../skills/', import.meta.url))
export const PRESET_DIR = fileURLToPath(new URL('../presets/poteto/', import.meta.url))
export const AGENT_PRESET_DIR = fileURLToPath(new URL('../presets/poteto-agent/', import.meta.url))

const MOUNTED = Symbol.for('dsh-web.mounted-plugins')
const WAITERS = Symbol.for('dsh-web.mounted-plugins.waiters')

function mountedSet() {
  const g = globalThis
  if (g[MOUNTED] instanceof Set) return g[MOUNTED]
  g[MOUNTED] = new Set()
  return g[MOUNTED]
}

export function parseFrontmatter(text) {
  if (typeof text !== 'string' || !/^---\r?\n/.test(text)) return undefined
  const open = /^---\r?\n/.exec(text)[0]
  const rest = text.slice(open.length)
  const close = /\r?\n---(?:\r?\n|$)/.exec(rest)
  if (close === null) return undefined
  const meta = {}
  for (const line of rest.slice(0, close.index).split(/\r?\n/)) {
    const m = /^([a-zA-Z][a-zA-Z0-9-]*):\s*(.*)$/.exec(line)
    if (m !== null && m[2] !== '') meta[m[1]] = m[2].trim()
  }
  return { meta, content: rest.slice(close.index + close[0].length).replace(/^(?:\r?\n)+/, '') }
}

function stripQuotes(s) { return s.replace(/^[\"']|[\"']$/g, '') }

/** Read one skill directory into a registration; throws on malformed frontmatter. */
export function readSkill(dir, file = join(dir, 'SKILL.md')) {
  const raw = readFileSync(file, 'utf8')
  const parsed = parseFrontmatter(raw)
  if (parsed === undefined) throw new Error('skill without frontmatter: ' + file)
  const skillName = parsed.meta.name
  const description = stripQuotes(parsed.meta.description || '')
  if (typeof skillName !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skillName)) throw new Error('bad skill name in ' + file)
  if (!description) throw new Error('skill without description: ' + file)
  const modelInvocable = parsed.meta['disable-model-invocation'] !== 'true'
  const userInvocable = parsed.meta['user-invocable'] !== 'false'
  const reg = { name: skillName, description, content: parsed.content, source: 'bundled', path: file, invocation: { modelInvocable, userInvocable } }
  if (parsed.meta.whenToUse) reg.whenToUse = stripQuotes(parsed.meta.whenToUse)
  return reg
}

/** Every bundled pstack skill, read from ../skills/<name>/SKILL.md. */
export function allSkills(dir = SKILLS_DIR) {
  if (!existsSync(dir)) return []
  const out = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue
    const f = join(dir, e.name, 'SKILL.md')
    if (!existsSync(f)) continue
    out.push(readSkill(join(dir, e.name), f))
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

export function parsePresetYml(text) {
  const out = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^([a-zA-Z][a-zA-Z0-9-]*):\s*(.*)$/.exec(line)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

function mountOnce(packageName, fn) {
  const mount = (...args) => {
    const mounted = mountedSet()
    const ctx = args[0]
    if (mounted.has(packageName)) return
    mounted.add(packageName)
    let released = false
    const release = () => { if (released) return; released = true; mounted.delete(packageName) }
    try {
      ctx?.effect?.(() => release)
      return fn(...args)
    } catch (err) {
      release()
      throw err
    }
  }
  return mount
}

export const apply = mountOnce('dsh-poteto', applyImpl)

function applyImpl(ctx) {
  const registry = () => { try { return ctx.get('agentPresets') } catch { return undefined } }
  let releases = []
  let gen = 0
  let closed = false
  let queue = Promise.resolve()
  const warn = (m) => ctx.logger?.warn?.('dsh-poteto: ' + m)
  const undeclare = async () => { const ds = releases; releases = []; for (const d of ds) { try { await d() } catch {} } }
  const declare = () => {
    const target = ++gen
    queue = queue.then(async () => {
      if (closed || target !== gen) return
      await undeclare()
      const r = registry()
      if (r === undefined) { warn('agentPresets unavailable'); return }
      try {
        for (const [id, dir] of [[POTETO_PRESET_ID, PRESET_DIR], [POTETO_AGENT_PRESET_ID, AGENT_PRESET_DIR]]) {
          releases.push(await r.register(readPresetDefinition(id, dir)))
        }
      } catch (err) { warn('declaring preset failed: ' + (err?.message || err)) }
    }).catch((err) => warn('preset declaration failed: ' + (err?.message || err)))
  }
  ctx.on?.('loader/volatile-update', () => { declare() })
  ctx.effect?.(() => {
    declare()
    return async () => { closed = true; gen += 1; await queue; await undeclare() }
  }, 'dsh-poteto: preset declaration')
}
