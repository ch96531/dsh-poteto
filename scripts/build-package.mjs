#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Build the npm tarball for dsh-poteto and drop it into publish/.
 *
 * Usage:
 *   node scripts/build-package.mjs                pack the current version
 *   node scripts/build-package.mjs --dry-run      report only, change nothing
 *   node scripts/build-package.mjs --version X    set the version first
 *
 * Modeled on dsh-octavia's scripts/build-package.mjs (Apache-2.0).
 * Zero third-party dependencies; needs the npm CLI for `npm pack`.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDshSkills } from '../lib/dsh-skills-build.js'
import { validatePackageEntries } from '../lib/package-entries.js'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(scriptDir, '..')
const publishDir = join(rootDir, 'publish')
const packageJsonPath = join(rootDir, 'package.json')
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

// Checked before any write in --dry-run mode; dist/ outputs are added after the real build.
const SOURCE_REQUIRED = [
  'package.json', 'lib/index.js', 'lib/yaml-subset.js', 'lib/dsh-skills-build.js', 'lib/package-entries.js',
  'presets/poteto/preset.yml', 'presets/poteto/agent.cordis.yml', 'presets/poteto/poteto-skills.mjs', 'presets/poteto/poteto-mapping.mjs', 'presets/poteto/dsh-mapping.md',
  'presets/poteto-agent/preset.yml', 'presets/poteto-agent/agent.cordis.yml',
  'skills/poteto-mode/SKILL.md', 'skills/poteto-mode/worker.md',
  'cordis.patch.yml', 'README.md', 'LICENSE',
]
const BUILT_REQUIRED = [
  'dist/skills/poteto-mode/SKILL.md', 'dist/skills/poteto-mode/worker.md', 'dist/skills/setup-pstack/SKILL.md',
]

function fail(msg) { throw new Error(msg) }

function parseArgs(argv) {
  const o = { dryRun: false, version: undefined }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dry-run') { o.dryRun = true; continue }
    if (a === '--version') { const v = argv[i + 1]; if (!v || v.startsWith('-')) fail('--version requires a value'); o.version = v; i++; continue }
    fail('unknown argument: ' + a)
  }
  return o
}

function removeTree(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name)
    if (e.isDirectory()) removeTree(full)
    else unlinkSync(full)
  }
  rmdirSync(dir)
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
  if (!SEMVER.test(String(pkg.version))) fail('package.json has an invalid version: ' + pkg.version)
  if (options.version && !SEMVER.test(options.version)) fail('--version must be a semver (got ' + options.version + ')')
  for (const f of SOURCE_REQUIRED) if (!existsSync(join(rootDir, f))) fail('missing required source: ' + f)
  const version = options.version || pkg.version
  const expected = pkg.name + '-' + version + '.tgz'
  if (options.dryRun) {
    console.log('[build-package] dry run: would build dist/skills and pack ' + pkg.name + '@' + version + ' -> publish/' + expected)
    console.log('[build-package] required sources present: ' + SOURCE_REQUIRED.length)
    return
  }
  buildDshSkills({ rootDir })
  for (const f of BUILT_REQUIRED) if (!existsSync(join(rootDir, f))) fail('missing built skill: ' + f)
  const original = readFileSync(packageJsonPath, 'utf8')
  if (options.version) {
    pkg.version = options.version
    writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
  }
  if (!existsSync(publishDir)) mkdirSync(publishDir, { recursive: true })
  const staging = mkdtempSync(join(publishDir, '.staging-'))
  let moved = false
  try {
    // Build already ran above; skip lifecycle scripts so stdout stays pure JSON for parsing.
    const packOut = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['pack', '--pack-destination', staging, '--json', '--ignore-scripts'], { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' })
    const produced = readdirSync(staging).filter(f => f.endsWith('.tgz'))
    if (produced.length !== 1) fail('expected one tarball in staging, got ' + produced.length)
    const tarball = join(staging, produced[0])
    let list
    try {
      const info = JSON.parse(packOut)[0]
      list = info.files.map(f => 'package/' + f.path.replace(/\\/g, '/'))
    } catch {
      const tarArgs = process.platform === 'win32' ? ['--force-local', '-tzf', tarball] : ['-tzf', tarball]
      list = execFileSync('tar', tarArgs, { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean)
    }
    const problems = validatePackageEntries(list)
    if (problems.length) fail(problems.join('; '))
    const target = join(publishDir, expected)
    if (existsSync(target)) unlinkSync(target)
    renameSync(tarball, target)
    moved = true
    console.log('[build-package] wrote ' + 'publish/' + expected + ' (' + list.length + ' entries)')
  } catch (e) {
    if (options.version) writeFileSync(packageJsonPath, original, 'utf8')
    throw e
  } finally {
    try { if (!moved) removeTree(staging); else rmdirSync(staging) } catch (err) {
      console.warn('[build-package] could not remove staging dir ' + staging + ': ' + (err && err.message))
    }
  }
}

try {
  main()
} catch (err) {
  console.error('[build-package] ERROR: ' + (err?.stderr || err?.message || err))
  process.exitCode = 1
}
