// SPDX-License-Identifier: MIT
// Registers the DSH-adapted skill tree into this preset's layer of the host skill registry.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'poteto-skills'
export const inject = ['skills']

export const SKILLS_DIR = fileURLToPath(new URL('../../dist/skills', import.meta.url)).replace(/\\/g, '/')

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

function unquote(s) {
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try { return JSON.parse(s) } catch { return s.slice(1, -1).replace(/\\"/g, '"') }
  }
  return s.replace(/^['"]|['"]$/g, '')
}

export function readSkill(dir, file = join(dir, 'SKILL.md')) {
  const raw = readFileSync(file, 'utf8')
  const parsed = parseFrontmatter(raw)
  if (parsed === undefined) throw new Error('skill without frontmatter: ' + file)
  const skillName = parsed.meta.name
  const description = unquote(parsed.meta.description || '')
  if (typeof skillName !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skillName)) throw new Error('bad skill name in ' + file)
  if (!description) throw new Error('skill without description: ' + file)
  const modelInvocable = parsed.meta['disable-model-invocation'] !== 'true'
  const userInvocable = parsed.meta['user-invocable'] !== 'false'
  const baseDir = dirname(file).replace(/\\/g, '/')
  const normalizedFile = file.replace(/\\/g, '/')
  return {
    name: skillName,
    description,
    content: parsed.content,
    source: 'bundled',
    provider: 'dsh-poteto',
    path: normalizedFile,
    resourceBase: { kind: 'directory', path: baseDir },
    invocation: { modelInvocable, userInvocable },
  }
}

export function allSkills(dir = SKILLS_DIR) {
  const normalized = dir.replace(/\\/g, '/')
  if (normalized === SKILLS_DIR && !existsSync(dir)) {
    throw new Error('dsh-poteto: built skills missing at ' + SKILLS_DIR + '; run `npm run build:skills` (or reinstall the package)')
  }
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

export function apply(ctx) {
  ctx.effect(() => {
    const disposers = []
    for (const s of allSkills()) {
      try { disposers.push(ctx.skills.register(s)) } catch (err) { ctx.logger?.warn?.('dsh-poteto: register ' + s.name + ' failed: ' + (err?.message || err)) }
    }
    return () => { for (const d of disposers) { try { d?.() } catch {} } }
  }, 'dsh-poteto: bundled skills')
}
