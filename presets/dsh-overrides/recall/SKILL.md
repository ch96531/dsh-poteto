---
name: recall
description: "Reconstruct your recent working context from your own chat history, live state, and the shared record (user reports, prior fixes, incidents), then hand back a tight current-state brief. Use for 'recall my work on X', 'catch me up', 'what have I been working on', 'where did I leave off', before starting or resuming work."
---

# Recall

**Before you start or resume work, you rebuild the user's recent working context and hand back a tight capsule of where things stand now and what to do next.**

Keep it tight and on-topic. Read only what the in-scope threads need, then stop.

Your context lives in two records. Your own chat history holds what you did and decided. The shared record holds everything that happened around the same code under other names: the symptoms users keep reporting, the fixes that shipped and got reverted, the errors still firing in prod. That second record lives in source control, the issue tracker, chat and issue channels, long-form docs, and error tracking. A feature with a long bug tail keeps most of its story there, so don't reconstruct it from your transcripts alone.

On DSH, prefer the `session_search`, `session_event_search`, `session_trace`, and `session_event_read` tools when they are available. They search only the caller's workspace sessions natively. If those tools are not mounted, DSH persists JSONL transcripts as multi-frame zstd at `~/.dsh/sessions/<workspace-slug>/<session-id>/session.v4.jsonl.zstd`. A one-shot `zlib.zstdDecompressSync(file)` returns only the first frame (the header), so split frames at the 4-byte zstd magic before decoding, and filter by the session header's `cwd` so you read only the active workspace:

```text
node -e "const fs=require('fs'),z=require('node:zlib'),m=Buffer.from([0x28,0xb5,0x2f,0xfd]);const b=fs.readFileSync(process.argv[1]);let p=[],i=-1;while((i=b.indexOf(m,i+1))>=0)p.push(i);for(let k=0;k<p.length;k++)process.stdout.write(z.zstdDecompressSync(b.subarray(p[k],p[k+1]??b.length)))" path/to/session.v4.jsonl.zstd
```

1. Classify, then route. One specific prior chat to resume is the `session-pickup` playbook, not this. Turning habits into a durable skill is `automate-me`. A human-readable summary of your work is a different task. Recall loads working context across recent chats before you act. If the user already gave you a full state capsule (paths, branch, the change), use it and skip the mining.
2. Lock the scope before searching. Pin the window ("recent" is a real range, default the last 7 days), the topic if named, and the workspace (default the active one. Never read another project's transcripts without being asked). State the scope back. Never quietly turn "all" into "recent N".
3. Fan out across your chat history when there are more than a few sessions. Spawn parallel `subagent` workers (omit `agent_preset`, route from `swarm workers` in `~/.agents/pstack-models.md` or a low-cost route from `list_subagent_models`), each taking a slice of session ids. Give every worker only the matching `session_search` queries or decompressed files inside the workspace scope, and tell it to grep the topic first, read only relevant events, and skip the current session plus obvious noise (subagent, eval, and test chats). Each returns one block per session: topic, the user's goal, decisions, open threads, struggles and corrections, and artifacts (PRs, tickets, branches), citing the session id. The main thread gets only their findings. Pass `description` and `prompt` on `subagent`, and collect completion notices.
4. Sweep the shared record whenever the topic names a feature, file, subsystem, area, or bug. Spawn one investigator subagent per available source (git log/PRs via `gh`, issue tracker, chat/docs, error tracker via MCP tools you have). Run them in parallel with the chat-history mining, pass `description` and `prompt` on `subagent`, and ask each "what's the current state, what's been tried and didn't hold, and what are users still reporting". Null results are findings. Skip an unavailable source or MCP and say so.
5. Verify against live state. Take the PRs, branches, and tickets that the mining and the sweep surfaced and check them with `git` and `gh`. When the answer hinges on what an agent actually did (the tools it ran, files it read, errors it hit), read the full session events via `session_event_read` or the decompressed transcript, not just a search excerpt.
6. Write the brief to the contract below. Group by thread. Stay on the named topic.

## Output contract

Lead with the capsule, then the thread status, then the problems, then the next move. Deeper detail goes below or gets cut.

- **Capsule.** At most 5 bullets. What this work is and where it stands overall.
- **Threads.** One line each, prefixed with exactly one status tag: `[merged #N]`, `[open PR #N]`, `[in flight <branch>]`, `[verified, uncommitted]`, `[reverted #N]`, or `[planned, not started]`. A thread with no tag is not done yet, so tag it.
- **Problems.** At most 5, the recurring ones. Include the symptoms users keep reporting and any fix that shipped and was reverted, so the next attempt starts where the last one failed.
- **Next move.** The single most useful next action, concrete.

An adjacent feature or ticket stays out unless it blocks this one. When the capsule and thread lines outgrow a screen, cut detail before you cut threads. Write the brief through the **unslop** skill, cite session findings by session id and shared-record findings by their source (PR #, ticket ID, chat permalink, error-tracker issue), and sanitize private context before any public output.

**Reply:** the brief, to the contract above.
