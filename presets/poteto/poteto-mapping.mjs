// SPDX-License-Identifier: MIT
// Injects the DSH harness mapping into this preset's system prompt, with the bundled
// skills directory resolved at runtime so it stays correct wherever the package is installed.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'poteto-mapping'
export const inject = ['systemPrompt']

export const SKILLS_DIR = fileURLToPath(new URL('../../dist/skills', import.meta.url)).replace(/\\/g, '/')
export const MAPPING_FILE = fileURLToPath(new URL('./dsh-mapping.md', import.meta.url))

export function renderMapping(text, skillsDir = SKILLS_DIR) {
  return text.split('{{SKILLS_DIR}}').join(skillsDir)
}

export function apply(ctx) {
  const text = renderMapping(readFileSync(MAPPING_FILE, 'utf8'))
  ctx.effect(() => ctx.systemPrompt.section({ name: 'poteto:dsh-mapping', order: 151, text }), 'dsh-poteto: DSH mapping section')
}
