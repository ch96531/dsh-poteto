#!/usr/bin/env node
// SPDX-License-Identifier: MIT
import { buildDshSkills } from '../lib/dsh-skills-build.js'

try {
  const { outDir, filesWritten } = buildDshSkills()
  console.log(`[dsh-skills] built ${outDir} (${filesWritten} source entries)`)
} catch (err) {
  console.error('[dsh-skills] ERROR: ' + (err?.message || err))
  process.exit(1)
}
