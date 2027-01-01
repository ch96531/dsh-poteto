#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/** Thin wrapper: pack the current version (or --version X) into publish/. */
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
try {
  execFileSync(process.execPath, [join(scriptDir, 'build-package.mjs'), ...args], { stdio: 'inherit' })
} catch (e) { process.exit(e.status || 1) }
