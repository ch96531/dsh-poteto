---
name: swarm
description: "Fan out N parallel workers, drain them, and return one report. Use for /swarm, 'swarm this', or parallel coverage, races, gauntlets, and exploration."
---

# Swarm

## Start

Open a `todo_write` list with one entry per phase before launching anything.

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the swarm must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. Pick the worker route from the `swarm workers` line in `~/.agents/pstack-models.md` (read it at task start if it exists). Each value is `<provider>/<model> <effort>` or `inherit-parent`/`auto`. If the file or line is missing, use `inherit-parent` (or an authorized low-cost route from `list_subagent_models` for large sweeps). If `subagent` rejects a route, fall back to `inherit-parent` and say so. For a model race, name each arm's route up front.
4. Give each worker its own writable output path when it writes. Workers run locally on DSH, so when several workers edit code give each its own git worktree and branch. When workers verify or measure commits, each brief names the exact SHAs. A measurement brief also names the method (sample count, what one sample is, order). The worker records both in its result.

## Phase B: Fan out

Call `subagent` for all N workers in one assistant message. Pass `description` (3-5 words, required) and a self-contained `prompt` for each worker. Omit `agent_preset` so workers inherit your preset (the brief already carries every rule they need). Pass `provider`, `model`, and `reasoning_effort` from step 3 together, or omit all three for `auto`/`inherit-parent`. Omit `subagent_fork` for independent workers so each starts from a clean context. Workers run managed in the background and return completion notices; continue useful work or end your turn while waiting, and do not poll.

When a worker must start from a non-default branch, name the exact branch or commit SHA in its `prompt` and have it check out that ref in its own worktree first.

Every brief stands alone. Include the goal, scope, exact slice or race arm, how to verify, and what to report. Reports use `PASS`, `ISSUES`, or `BLOCKED` with evidence. A worker that can prove a defect reports `ISSUES` and lists every issue it can prove, not only the first.

If a worker drops out, proceed with N-1 and note it.

## Phase C: Aggregate

Read the terminal completion notices. Drop a result that does not record the SHAs and method its brief names, and respawn that worker once. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front. Use first pass, rank all, or best-of. Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
