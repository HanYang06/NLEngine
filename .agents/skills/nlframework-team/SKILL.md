---
name: nlframework-team
description: Team coordination policy for NLFramework. Read when a task may need two or more concurrent workstreams or writers, when setting up an integration branch or reviewing/recovering multi-agent work, or when deciding whether to start or stop a team. Do not load for solo work, a single bounded subagent task, or a routine one-shot review.
---

# NLFramework Team Workflow

Team exists to shorten delivery through parallel work, not to look busy. The Lead starts a qualified team without asking the user to authorize it; the user remains the only authority for merging into `main` and for decisions `AGENTS.md` reserves to the user.

## Load only what the moment needs

This file is the daily workflow. Read a reference only when its trigger occurs:

- [references/platform-dsh.md](references/platform-dsh.md) — on DSH, when using its task board/subagent tools, or when mapping platform capabilities and limits.
- [references/recovery.md](references/recovery.md) — when a worker blocks, fails, or disappears; a cancellation, takeover, or reassignment is needed; or the Lead may be unavailable.
- [references/wait-timer.md](references/wait-timer.md) — before ending a turn to wait for a real user decision.

Do not load these for solo work or a single one-shot delegation. Core assumptions: task ownership/dependencies, messaging that can wake a worker, one isolated branch/worktree per writer, and a Lead-owned integration branch. If a capability is missing, use the matching reference's fallback; never pretend an unavailable facility exists.

## Terms

- **Lead**: root/coordinator; owns the goal, task split, integration, final verification, and report. **Worker**: an agent owning one assigned slice and its branch/worktree.
- **Slice**: one deliverable with one owner, an observable acceptance check, and at least one exclusive write path. **Independent**: can be implemented and tested without waiting for another slice's code.
- **Open interface**: an unresolved contract between slices (API, message/tree shape, data ownership, dependency direction). **Integration branch**: the non-main branch where the Lead merges accepted work.
- **Checkpoint**: the first task claim, each handoff or merge, and any scope or ownership change; re-run the admission check then.

## Frame the goal

Before delegating, derive a short Goal Contract from the user's original request: objective, acceptance checks, required delivery (branch, PR, main merge, report, etc.), constraints and out-of-scope work, and user-gated steps. Record it in the plan and share it with every worker. The Lead may refine technical details but must not silently change the goal.

## Choose a mode

Use the least coordination that can finish the goal.

- **Solo** by default: one coherent change, an unresolved design, or work where a writer would mostly wait.
- **One-shot delegation**: one bounded, self-contained piece such as research, a review, a small implementation, or a check. Use a plain subagent if offered; no Team task board, and this skill need not be loaded.
- **Team** only when all admission gates pass. The Lead decides from the facts; user authorization is not a gate.

### Admission gates

Evaluate the first wave that can be staffed now. Count facts, not file count or diff size.

1. **Independent slices.** Let `W` be ready slices sized **M or L** (below) in this wave; each must have one deliverable, an acceptance check, and an exclusive write path. Require `W >= 2`. S-sized slices do not count; do them Solo or later.
2. **No unknowns or collisions.** Open cross-slice decisions `O == 0`; no two writers need the same file or directory after reservation (`C == 0`). Resolve or serialize first.
3. **Coarse benefit check.** Use three size classes only:
   - **S** — one focused pass (tiny edit, docs fix, simple check).
   - **M** — cohesive behavior change needing multiple passes or files plus tests/docs.
   - **L** — cross-area, contract/dependency work, or long investigation.

   Let `H` be the Lead's expected integration overhead, taking the largest expected component: routine briefing/review/merge/check is **M**; multiple rounds or non-trivial conflict resolution is **L**; everything trivial is **S**. Start only if `H` is no larger than the smallest slice counted in `W`. No integer turn estimates.
4. **Capabilities available.** Required task ownership, wake-up messaging, isolated branches/worktrees, and integration are offered. Otherwise fall back to Solo or one-shot delegation and say why.

Do not start Team for many files, a large diff, or more opinions. A single bug, tightly coupled feature, unresolved design, docs-only pass, or dependent chain is Solo or one-shot work.

Recheck at the first task claim, each handoff or merge, and any scope/ownership change. Collapse to Solo when fewer than two independent M/L slices remain, a shared path/contract is contested, overhead is now above the smallest M/L slice, or two consecutive checkpoints yield no accepted slice and Lead-only work would have progressed. To collapse: stop creating tasks, let active slices reach a safe handoff, preserve branches, then continue Solo or one-shot.

## Size and reuse

Count the Lead. Keep the active team at **2–5 members including the Lead**. Start with Lead + 1 at `W = 2`; add one teammate per extra M/L slice through `W = 4` (Lead + 2, Lead + 3). For `W >= 5`, cap at Lead + 4 and queue extra slices for reuse in later waves. Every worker owns at least one ready slice; never create a role without a task. The Lead should carry a slice when integration load allows; otherwise use the spare slot while staying within five.

Before spawning, look up existing members. Reuse a member from the same write domain or related context: wake it and give it a ready task. Keep the team across waves. Spawn a new member only when none fits, reused context is actually stale, or isolation/model/preset requires it. A fresh agent still needs a full brief. Workers do not spawn agents unless the Lead budgets that.

## Authority and review

- **User**: owns the original goal and acceptance, scope changes, main merge approval, and root Stop-and-ask decisions. The user does not authorize Team startup or every push.
- **Lead**: owns the Goal Contract, admission, sizing, assignments, shared-file reservations, integration branch and its review, final verification, user waits, and final report. The Lead may carry a slice.
- **Worker**: owns its task branch/worktree; implements and self-reviews its own logic, runs checks, commits/pushes its branch, reports evidence, and fixes findings there. It does not edit Lead-reserved files, another owner's branch/worktree, or merge `main`.
- **Branch owner**: only the owner (or the Lead for integration) accepts changes into that branch.

There is no mandatory separate reviewer. Authors self-review their logic; the Lead reviews every branch before merging it into integration; the user is the final gate for `main`. If the user explicitly asks for independent review, use one-shot delegation from another agent. Within the approved goal and repository rules, the Lead decides execution, team composition, and non-main merges. Escalate only scope/acceptance changes, root contract/dependency exceptions, and the main merge.

## Shared files, branches, and history

**Single writer.** Task write scopes are advisory, not locks. The Lead reserves shared metadata: `AGENTS.md`, `.agents/skills/**`, `docs/status.md`, `docs/backlog.md`, `docs/README.md`, package manifests and lockfiles, and CI configuration. Workers report evidence/gaps instead of editing them. Give each contract surface (`schema/tree/**`, `packages/protocol/**`, generated outputs) one owner per change and freeze it before fan-out. Only that owner edits contract source and commits regenerated artifacts. Others may run normal build/test/check; inspect generated changes, do not overwrite another owner's work or commit unexplained drift.

**Branches.** Start a Lead-owned integration branch from clean mainline and one unique task branch/worktree per writer from the integration head. Use lowercase hyphen names such as `team-<slug>` and `task-<task-id>-<slug>`. Record task → owner → branch/worktree → base SHA. Each writer verifies its actual checkout, branch, and clean state before editing. If a writer cannot enter and verify an isolated checkout, serialize writers; never run concurrent writes in one checkout. Use the project's normal setup commands for that checkout.

**Push and merge.** Agents may push their own branches and merge into branches they own without asking. Workers may merge integration into their task branch; only the Lead merges accepted work into integration. Never push or merge to `main`; only the user approves that merge, and a timer expiry is never approval.

**History.** Keep integration and main history non-linear and append-only: use real merge commits, keep merged branches and commits, and never amend, rebase, squash, force-push, or delete integrated history.

Before merge, a task branch is private to its owner and may be cleaned up (amend/rebase/squash/force-with-lease), even after review. Approval is tied to a head SHA, so notify the Lead and re-review the new head after a rewrite; never rewrite a branch someone else builds on. After any merge, fix problems with new commits on the owner's branch or a history-preserving revert on integration; never edit the owner's worktree.

## Routine loop

1. **Lead prepares.** Finish the Goal Contract, admission, size, integration branch/worktree, reservations, and tasks. Push integration and record its head. Each task states acceptance checks, write scope, dependencies, base SHA, owner/claim policy, and required reading. After creating or changing a task, message its owner explicitly; task-board changes may not notify.
2. **Worker delivers.** Verify checkout/base, read current files/docs/skills, implement only its scope, self-review, run checks, commit, push, and send a handoff: task id, branch/worktree, base/head SHA, commits, behavior changed, each acceptance result, gaps, risks. Keep the task in progress until the Lead accepts it.
3. **Lead integrates.** Review the actual diff, acceptance, invariants, and Goal Contract; inspect reported checks and run missing ones. Send blocking findings to the owner with location, impact, evidence. Recheck the new head after fixes. Merge with a real merge commit, push, run integration checks, then accept/complete the task; if checks fail, keep/reopen it and fix by follow-up commit or history-preserving revert. Lead-authored integration changes are self-reviewed and verified.
4. **Sync and finish.** Merge new mainline into integration (never rebase) and rerun relevant gates; workers merge integration into their branches. When every Goal Contract item is met with evidence, the Lead updates shared docs/status/backlog, pushes, and opens/updates the PR to `main` when requested. The user approves and merges; do not wait idly.

## Waiting, failure, and completion

**Waiting for the user.** Never end a turn with a bare question and leave work half-done. Ask only for a genuine decision, give a concrete safe fallback, and state when you will resume. If the user explicitly authorized timed follow-up, read `references/wait-timer.md` and arm one timer before ending. Without authorization or scheduling capability, do not wait: continue safe in-scope work now with the stated fallback or deliver a standalone report. Silence and timer expiry never approve `main` or a reserved decision.

**Failure and takeover.** If a worker blocks, fails, or disappears, or the Lead may be unavailable, read `references/recovery.md` before acting. Ownership does not disappear because a worker is idle or interrupted; confirm the old writer stopped before reassigning, and preserve branches/commits. Never let two owners write the same task or worktree.

**Completion.** Done is defined by the original request, not a merged branch or task status. A code goal is done only when its acceptance checks pass with evidence, required docs/status/backlog are current, and the requested delivery exists (integrated branch, PR, or user-merged main). A research/review goal is done when the requested finding, evidence, and limits are delivered. If the request includes merging to `main`, report `ready for approval/merge` until the user actually merges.

Final reports state goal status, acceptance with evidence or gaps, tasks/branches and integration SHA, PR/main state, commands actually run with outcomes, unverified items, risks, and remaining user action. The report must stand alone when the user is absent.
