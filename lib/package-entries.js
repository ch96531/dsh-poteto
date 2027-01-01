// SPDX-License-Identifier: MIT
export const REQUIRED_PACKAGE_ENTRIES = [
  'package/package.json',
  'package/lib/index.js',
  'package/presets/poteto/preset.yml',
  'package/presets/poteto-agent/agent.cordis.yml',
  'package/dist/skills/poteto-mode/SKILL.md',
  'package/dist/skills/poteto-mode/worker.md',
]

/** Returns human-readable errors for an npm pack entry list; empty means valid. */
export function validatePackageEntries(list) {
  const errors = []
  for (const need of REQUIRED_PACKAGE_ENTRIES) {
    if (!list.includes(need)) errors.push('tarball missing ' + need)
  }
  if (list.some((x) => x.startsWith('package/skills/'))) errors.push('tarball contains raw upstream skills/ mirror')
  if (list.some((x) => x.startsWith('package/node_modules/') || x.endsWith('.git'))) errors.push('tarball contains node_modules or .git')
  return errors
}
