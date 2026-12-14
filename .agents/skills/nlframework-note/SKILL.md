---
name: nlframework-note
description: Documentation, status, backlog, and handoff-note rules for NLFramework. Read before editing docs or README, changing docs/status.md or docs/backlog.md, recording a design decision or limitation, closing a backlog item, or writing a progress/handoff note. Use whenever a change creates a fact, evidence, gap, or decision that another agent will need.
---

# Documentation, Status, and Handoff Notes

The repository separates current truth, the work queue, and design rationale. Keep those roles separate, and write only what you can support with code or a real run.

## Where each kind of information lives

- `docs/status.md` is the **only** current capability table. Each row describes one capability with status, evidence, and remaining gap. Update the `最后核对` date when you re-verify the table.
- `docs/backlog.md` is the **only** current queue. Every row has an ID, problem, evidence, acceptance criteria, and one of three open states: `未做`, `进行`, `受阻`. When an item is accepted, move its row to `docs/history/backlog-archive.md`; completed records are history, not the queue.
- `docs/README.md` indexes every document under `docs/`, grouped by purpose: `reference/` (contracts), `design/` (rationale and trade-offs), `process/` (how to test, release, and write docs), `history/` (past records), plus the two single sources `status.md` and `backlog.md`. Every new doc must be registered under the right section. Writing rules live in `docs/process/writing.md`.
- `README.md` is the quickstart and repository map. It must not maintain its own status or "not done" list; link to `docs/status.md` and `docs/backlog.md` instead.
- Topic documents under `docs/` explain behavior, constraints, and rationale. Put future work only in the backlog; do not scatter "will do later" lists or backlog IDs through reference/design/process docs (history may keep IDs for provenance).
- Code comments explain non-obvious constraints or why a trade-off exists. Do not duplicate a whole topic document in comments.

Repository documentation is written in Simplified Chinese. Agent instruction files (`AGENTS.md` and `.agents/skills/*/SKILL.md`) are written in English. Commit messages follow [nlframework-git](../nlframework-git/SKILL.md). In Team work the Lead owns `docs/status.md` and `docs/backlog.md`; workers report evidence and gaps to the Lead instead of editing those shared files.

## Status marks and evidence

| Mark | Meaning | Required support |
| --- | --- | --- |
| ✅ | Implemented with automated verification | Name the test file or browser/e2e script and the relevant covered behavior. |
| 🟡 | Implemented but not automatically verified, or evidence is incomplete | State exactly what is missing. |
| ⬜ | Not implemented | Point to a real backlog ID. |
| 📐 | Design draft, not implemented | Point to the design document. |
| ⚠️ | Known defect: usable but wrong behavior | Include a backlog ID. |

Evidence means a real artifact: a test file and guarded behavior, a browser script, or an actual command result. If the only support is design intent, name the design doc and use the appropriate non-✅ status. If there is no evidence, write `—`; never fabricate a path.

Do not copy counts such as how many tests or e2e scripts exist. Counts drift; commands and links do not. `npm run check:docs` rejects hardcoded test counts, dead relative links, missing backticked paths, unregistered docs, missing acceptance criteria, missing or duplicate H1 headings, backlog IDs outside status/backlog/history, completed rows left in the active queue, and status rows that reference nonexistent backlog IDs.

## Updating after a change

1. Start from the backlog row and its acceptance criteria. Before coding, know which test or command will prove it.
2. Implement and run the evidence. A passing mental model, a type check, or an empty placeholder is not proof of behavior.
3. Update the matching `docs/status.md` row: set the correct mark, name the real evidence, and state any remaining gap. If behavior intentionally changed, update the topic document in the same change so the contract is not stale.
4. Update the backlog. When every acceptance criterion is met, move the row from `docs/backlog.md` to `docs/history/backlog-archive.md` and mark it `完成` there. If blocked, set `受阻` and write one concrete unresolved question. Keep exactly one item active at a time.
5. If a new doc or script was added, update `docs/README.md` or `README.md` as required. Run `npm run check:docs`; the docs gate is part of the normal full check.

Do not claim a capability is ✅ solely because the code path exists. Do not mark a backlog item complete while a promised browser, Python, or cross-language check was skipped; either run it, report the gap, or leave the state honest.

## Writing rules for docs and design notes

- Follow [docs/process/writing.md](../../../docs/process/writing.md) for structure, titles, length, and tone. Prefer concrete examples and plain headings over slogans.
- Lead with the current truth. Clearly distinguish implemented behavior from a design draft or known limitation.
- Explain the "why" and the trade-off, not just the final shape. State what was deliberately not done and where the boundary lies.
- Prefer extending the existing topic document over adding another overlapping file. Add a new doc only when it has a distinct job, then register it in the index.
- Use relative Markdown links that resolve. File paths in inline code that look like repository paths must exist.
- When code and docs disagree, fix the stale artifact or stop and ask which contract is intended. Do not silently work around drift.
- Do not present a performance number as a stable benchmark unless it came from the current benchmark command on the current machine; link the command and context instead of copying a table as fact.

## Handoff note template

Use a compact note like this in the final report or a task handoff:

```md
Changed: <behavior, not a file list>
Why: <problem or decision>
Verified: <commands run and actual outcomes>
Not verified: <missing browser/Python/gate and why>
Remaining risk / next: <gap, backlog ID, or none>
```

Reference a backlog ID such as `P4-03` when reporting queue work, but never invent an ID to make a note look complete. Keep handoff notes factual; the next agent should be able to reproduce the state from the files and commands.

## Common tasks

- **Closing a backlog item:** actual implementation → real evidence → status row updated → backlog row moved to `docs/history/backlog-archive.md` with state `完成` → docs gate → commit. All belong to the same change.
- **Adding a capability or doc:** register it in the index as soon as it exists, and update the status table before calling the work complete.
- **Recording a limitation:** put the behavior and gap in the relevant status row; if it needs action, give it a backlog ID. Do not bury it in a chat message.
- **Recording a design decision:** update or add a topic doc explaining the choice and trade-offs, then link it from the relevant code or status evidence if useful.

## References

- [docs/README.md](../../../docs/README.md) — document map and maintenance conventions.
- [docs/status.md](../../../docs/status.md) — the capability table you must update.
- [docs/backlog.md](../../../docs/backlog.md) — the current queue and acceptance contract.
- [docs/history/backlog-archive.md](../../../docs/history/backlog-archive.md) — completed items, kept as history.
- [docs/process/writing.md](../../../docs/process/writing.md) — internal documentation writing rules.
- [tools/check-docs.mjs](../../../tools/check-docs.mjs) — exact documentation checks.
