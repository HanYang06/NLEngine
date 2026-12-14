# Recovery, Takeover, and Cancellation

Read this when a worker blocks, fails, disappears, or is interrupted; when ownership must be reassigned; when a goal is cancelled; or when the Lead may be unavailable. For DSH task transitions and tool behavior, also use [platform-dsh.md](platform-dsh.md).

## Invariants

- Ownership is explicit and is never released just because a member is idle, interrupted, failed, or gone. Only the authority named by the platform (the Lead/root in DSH) may reassign; use the platform's release/reopen/reassign operations.
- Confirm the old writer has stopped before assigning its task or branch to someone else. Never let two owners write the same task or worktree.
- Preserve branches and commits. Do not rewrite, squash, or delete integrated history, and do not delete task branches during recovery. Worktrees may be removed only under Cleanup below.
- Keep a Lead checkpoint current: goal and acceptance, integration SHA, tasks → owner → branch → worktree → last head SHA → next step, and any armed user timer id.

## Blocked worker

Keep the task in progress; never mark it complete while blocked. Send the Lead the exact question, what has been tried, and base/head SHA. The Lead decides within the approved Goal Contract or uses [wait-timer.md](wait-timer.md) for a user decision. Record the blocker in the task/plan if useful, then continue any independent work.

## Failed or interrupted worker

1. Establish the last known state: last committed SHA, branch/worktree, whether a turn is still running, uncommitted work if safely accessible, and current task owner. Do not infer failure or success from an idle status.
2. Tell the worker to stop if needed. If the platform offers an interrupt operation, it may stop only the current turn and does not change ownership; wait for or verify quiescence before handing off its branch.
3. Once it has stopped and will not write again, the Lead releases/reassigns the task through the platform's ownership transition. Record the previous owner's cutoff SHA, send the new owner a full brief, and use a new task branch from that SHA if the old checkout cannot be reused cleanly.
4. If the worker never responds and cannot be stopped, do not reuse its task branch or worktree. Preserve its SHA, create a replacement task branch from that SHA plus a **new pending task**, and assign that new task to another owner. Leave the original task in progress with its old owner and never merge its branch unless the old owner stops and the two paths are explicitly reconciled. Treat a late return from the old owner as superseded: tell it to stop and accept no further work on the replacement path.

## Worker idle or silent after apparent completion

An inactive/offline member is not proof of success. Read its handoff, verify the reported branch and head SHA, and inspect the code/evidence. If there is no handoff, ask it for status; if it is confirmed not running, recover it through the failed-worker path. Never reassign to a second writer while the first may still be writing.

## Lead unavailable or stopped

A worker must not wait indefinitely for the Lead. Finish safe, reversible, in-scope work already assigned; do not merge into integration or `main`; push your own branch; leave task ownership unchanged; and return a standalone report with branch/worktree, base/head SHA, commits, evidence actually run, gaps, and the exact blocker. Workers cannot reassign tasks or change Lead-owned files. On DSH the user must resume the existing Lead root to recover that Team tree; a new or forked Session is a different tree and does not inherit the task board or ownership.

## Cancelled goal or scope cut

Stop assigning new work, tell active workers to stop, preserve branches and commits, do not merge unfinished work, and leave a report. Change task state only through valid platform transitions and the Lead's authority. Recompute Team admission if some in-scope work remains; if fewer than two independent slices remain, finish Solo.

## Reassignment

The Lead may reassign a pending or in-progress task to itself or another eligible worker when its dependencies are satisfied, using the platform's rules. First ensure the old owner has stopped and will not write, record its cutoff SHA, then send the new owner a complete brief including the cutoff. Do not silently take over another owner's branch or worktree.

## Cleanup

Never delete a branch or commit automatically. A clean worktree may be removed by its owner, or by the Lead after confirming the owner is stopped, only when its branch is merged or explicitly abandoned by the Lead or user and nobody is using it. Removing a worktree must leave the branch ref and commits intact. Keep all merged task and integration branches.

## After recovery

Recheck the admission gates in `SKILL.md`. If the team no longer qualifies, stop adding tasks, let active slices reach safe handoff, and continue Solo. Record the takeover and cutoff SHA in the task/report so the next owner can reconstruct the state.
