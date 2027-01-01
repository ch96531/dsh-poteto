#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/** One-command pack: test -> build -> pack, optionally install into a DSH profile. */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const HELP = `Usage: node scripts/pack-all.mjs [options]
  --skip-test          skip npm test
  --install            install the packed tarball into a DSH profile
  --profile <name>     DSH profile for --install (default: desktop)
  --version <x.y.z>    set package.json version before packing
  -h, --help           show this help`

function parseArgs(argv) {
  const o = { skipTest: false, install: false, profile: 'desktop', version: undefined, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--skip-test') o.skipTest = true
    else if (a === '--install') o.install = true
    else if (a === '-h' || a === '--help') o.help = true
    else if (a === '--profile' || a === '--version') {
      const v = argv[++i]
      if (!v || v.startsWith('-')) throw new Error(a + ' requires a value')
      if (a === '--profile') o.profile = v
      else o.version = v
    } else throw new Error('unknown argument: ' + a)
  }
  return o
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', ...opts })
  if (res.error) throw res.error
  if (res.status !== 0) throw new Error(`command failed (exit ${res.status}): ${cmd} ${args.join(' ')}`)
}

function runNpm(args) {
  if (process.platform === 'win32') {
    run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `npm ${args.join(' ')}`])
  } else {
    run('npm', args)
  }
}

function findDsh() {
  const fromEnv = process.env.DSH_BIN
  if (fromEnv && existsSync(fromEnv)) return fromEnv
  const names = process.platform === 'win32' ? ['dsh.cmd', 'dsh.bat', 'dsh.exe'] : ['dsh']
  for (const dir of (process.env.PATH || '').split(delimiter)) {
    if (!dir) continue
    for (const name of names) {
      const p = join(dir, name)
      if (existsSync(p)) return p
    }
  }
  return undefined
}

function runDsh(bin, args) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin)) {
    const quote = (s) => (/[\s"&|<>^]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s)
    const line = [bin, ...args].map(quote).join(' ')
    run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { windowsVerbatimArguments: true })
  } else {
    run(bin, args)
  }
}

function main() {
  const o = parseArgs(process.argv.slice(2))
  if (o.help) { console.log(HELP); return }
  console.log('[pack-all] 1/3 test' + (o.skipTest ? ' (skipped)' : ''))
  if (!o.skipTest) runNpm(['test'])
  console.log('[pack-all] 2/3 build + pack')
  run(process.execPath, [join(root, 'scripts', 'build-package.mjs'), ...(o.version ? ['--version', o.version] : [])])
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const tgz = join(root, 'publish', `${pkg.name}-${pkg.version}.tgz`)
  if (!existsSync(tgz)) throw new Error('packed tarball not found: ' + tgz)
  const kb = (statSync(tgz).size / 1024).toFixed(1)
  if (o.install) {
    console.log(`[pack-all] 3/3 install into profile "${o.profile}"`)
    const dsh = findDsh()
    if (!dsh) throw new Error('dsh CLI not found; add it to PATH or set DSH_BIN')
    runDsh(dsh, ['plugin', '--profile', o.profile, 'add', tgz])
  } else {
    console.log('[pack-all] 3/3 install (skipped; pass --install to install)')
  }
  console.log(`[pack-all] done: publish/${pkg.name}-${pkg.version}.tgz (${kb} KB)`)
}

try {
  main()
} catch (err) {
  console.error('[pack-all] ERROR: ' + (err?.message || err))
  process.exitCode = 1
}
