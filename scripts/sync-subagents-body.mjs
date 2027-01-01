// Regenerates DSH_SUBAGENTS_BODY in lib/dsh-skills-build.js from persona.md so the two stay byte-identical.
// Usage: node scripts/sync-subagents-body.mjs [--check]
//   --check  exit 1 when the constant and persona.md disagree, without writing
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const checkOnly = process.argv.includes('--check')

export function syncSubagentsBody(root = resolve(fileURLToPath(new URL('..', import.meta.url)))) {
  const persona = readFileSync(resolve(root, 'presets/poteto/persona.md'), 'utf8').replace(/\r\n/g, '\n')
  const m = persona.match(/## Subagents\n\n([\s\S]*?)\n\n## Writing the reply/)
  if (!m) throw new Error('Subagents section not found in presets/poteto/persona.md')
  const body = m[1]
  const escaped = body.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')

  const libPath = resolve(root, 'lib/dsh-skills-build.js')
  const lib = readFileSync(libPath, 'utf8').replace(/\r\n/g, '\n')
  const re = /export const DSH_SUBAGENTS_BODY = `((?:[^`\\]|\\.)*)`/
  const current = lib.match(re)
  if (current === null) throw new Error('DSH_SUBAGENTS_BODY literal not found in lib/dsh-skills-build.js')

  const next = lib.replace(re, 'export const DSH_SUBAGENTS_BODY = `' + escaped + '`')
  const inSync = next === lib
  if (!inSync && !checkOnly) writeFileSync(libPath, next, 'utf8')

  const written = next.match(re)
  if (written === null) throw new Error('DSH_SUBAGENTS_BODY literal not found after sync')
  const roundTrip = written[1].replace(/\\(`|\\|\$\{)/g, '$1')
  if (roundTrip !== body) {
    const detail = 'persona.md Subagents ' + body.length + ' chars, constant ' + roundTrip.length + ' chars'
    throw new Error(
      checkOnly
        ? 'DSH_SUBAGENTS_BODY is out of sync with presets/poteto/persona.md (' + detail + '). Run `npm run sync:subagents`.'
        : 'round-trip mismatch between persona.md and the constant (' + detail + ')',
    )
  }
  if (checkOnly && !inSync) {
    throw new Error('DSH_SUBAGENTS_BODY is out of sync with presets/poteto/persona.md. Run `npm run sync:subagents`.')
  }
  return { inSync, chars: body.length }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { inSync, chars } = syncSubagentsBody()
  if (checkOnly) console.log('in sync: ' + chars + ' chars')
  else console.log(inSync ? 'already in sync: ' + chars + ' chars' : 'synced: ' + chars + ' chars')
}
