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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(scriptDir, '..')
const publishDir = join(rootDir, 'publish')
const packageJsonPath = join(rootDir, 'package.json')
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

const REQUIRED = ['package.json', 'lib/index.js', 'lib/yaml-subset.js', 'presets/poteto/preset.yml', 'presets/poteto/agent.cordis.yml', 'presets/poteto/poteto-skills.mjs', 'skills/poteto-mode/SKILL.md', 'cordis.patch.yml', 'README.md', 'LICENSE']

function fail(msg) { console.error('[build-package] ERROR: ' + msg); process.exit(1) }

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

function main() {
  const options = parseArgs(process.argv.slice(2))
  const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
  if (!SEMVER.test(String(pkg.version))) fail('package.json has an invalid version: ' + pkg.version)
  if (options.version && !SEMVER.test(options.version)) fail('--version must be a semver (got ' + options.version + ')')
  for (const f of REQUIRED) if (!existsSync(join(rootDir, f))) fail('missing required source: ' + f)
  const version = options.version || pkg.version
  const expected = pkg.name + '-' + version + '.tgz'
  if (options.dryRun) {
    console.log('[build-package] dry run: would pack ' + pkg.name + '@' + version + ' -> publish/' + expected)
    console.log('[build-package] required sources present: ' + REQUIRED.length)
    return
  }
  const original = readFileSync(packageJsonPath, 'utf8')
  if (options.version) { pkg.version = options.version; writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8') }
  if (!existsSync(publishDir)) mkdirSync(publishDir, { recursive: true })
  const staging = mkdtempSync(join(publishDir, '.staging-'))
  try {
    execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['pack', '--pack-destination', staging, '--json'], { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' })
    const produced = readdirSync(staging).filter(f => f.endsWith('.tgz'))
    if (produced.length !== 1) fail('expected one tarball in staging, got ' + produced.length)
    const tarball = join(staging, produced[0])
    const list = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean)
    for (const need of ['package/package.json', 'package/lib/index.js', 'package/presets/poteto/preset.yml', 'package/skills/poteto-mode/SKILL.md']) {
      if (!list.includes(need)) fail('tarball missing ' + need)
    }
    if (list.some(x => x.startsWith('package/node_modules/') || x.endsWith('.git'))) fail('tarball contains node_modules or .git')
    const target = join(publishDir, expected)
    if (existsSync(target)) rmSync(target, { force: true })
    renameSync(tarball, target)
    console.log('[build-package] wrote ' + 'publish/' + expected + ' (' + list.length + ' entries)')
  } catch (e) {
    if (options.version) writeFileSync(packageJsonPath, original, 'utf8')
    fail((e && (e.stderr || e.message)) || String(e))
  } finally {
    try { rmSync(staging, { recursive: true, force: true }) } catch (err) { console.warn('[build-package] could not remove staging dir ' + staging + ': ' + (err && err.message)) }
  }
}

main()
