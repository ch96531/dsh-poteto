// SPDX-License-Identifier: MIT
// Aggregator so `node --test tests/` works on Node 24+ (a bare directory argument is
// treated as a module entry). Importing each test file registers its cases in one process.
import './poteto.test.mjs'
import './apply.test.mjs'
import './dsh-skills.test.mjs'
