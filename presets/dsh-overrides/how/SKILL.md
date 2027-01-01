---
name: how
description: "Use for \"how does X work\", code walkthroughs before changing something, and placement / ownership / layering questions (\"where should this live\", \"which package owns this\", \"is this the right layer\"). Explains subsystem architecture, runtime flow, onboarding mental models. Use why for motivation."
---

# How

Explore the codebase to answer "how does X work?" questions.

If the scope is ambiguous, state your interpretation and explore. The user can redirect.

## 1. Explain

Spawn one general subagent that explores and explains in one pass: call `subagent` with `description` (3-5 words, required) and omit `agent_preset` so it inherits your preset. DSH `subagent` has no `readonly` flag, so put "Read-only exploration: do not edit or write files or run mutating commands." at the top of the task. Give it the user's question and this brief:

> You are writing an architectural explanation for a senior engineer. Explore the codebase read-only and write an explanation that a senior engineer unfamiliar with this area could read and walk away with a solid mental model. They should understand the architecture well enough to start working in it confidently. Do not modify any files.

It runs in the background and delivers its final answer by completion notice. Check `git status --short` afterward to confirm it made no edits.

## 2. Present

Present the subagent's output. Light edits for clarity or context from the conversation are fine. Do not substantially rewrite it.
