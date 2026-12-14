# DSH Platform Adapter

Read this when running the team workflow on DeepSeek Harness (DSH), or when mapping its generic capability assumptions to actual tools. Facts below were verified against installed DSH `0.3.0-rc.2`; profiles and versions can expose different tools. Load `dsh-doc` when DSH behavior matters, and treat the tools actually offered as authoritative. Keep DSH names and limits in this file; keep policy in `SKILL.md`.

## Terms in DSH

- **Lead / root**: the root Session, named `lead`. Only the root can reassign tasks or arm Schedule timers.
- **Worker / teammate**: a local, continuable subagent. Task targets must be the root or a reachable continuable descendant, not external, one-shot, or historical agents.
- **`subagent` vs `subagent_fork`**: local continuable tools when offered. `subagent` starts fresh; `subagent_fork` inherits the parent's completed turns (not the current in-flight turn). Fork is not guaranteed to be mounted; check offered tools. External providers are one-shot and cannot take follow-ups.
- **Team task board**: `team_task_create`, `team_task_list`, `team_task_get`, `team_task_update`. `blockedBy` is a dependency on other task IDs. Your task owner is recorded by name/Session id.
- **`writeScopes`**: advisory workspace-relative file/directory prefixes for overlap warnings. They are not locks or permissions.
- **`continuable`**: a local child can accept later messages and cold-resume. **Steer** is a message delivered to a running agent at its next step.
- **Slots**: concurrent-subagent capacity. The top-level `running` field of `list_agents` is occupied child slots, not the count of active turns or task owners.

## Availability and fallback

- New root Sessions default to Team mode off. The root Session selects **Use Agent Teams** in its model/reasoning menu; the Lead cannot toggle it with a tool. Team tools appear only while the live root has Team mode enabled and the packages are mounted. If `team_task_*` are absent or report disabled, do not fake a board or claim Team is running: fall back to Solo or one-shot delegation.
- Only the `team_task_*` tools are Team-specific. `list_agents`, `send_message`, `wait_agent`, and `interrupt_agent` come from subagent-control tools and depend on the composition. `wait_agent` works without Team. `interrupt_agent` is disabled in built-in configurations by default. Do not assume a tool exists because it is described here.
- If task ownership/messaging is missing, do not run a concurrently writing team. If worktree isolation is unavailable, serialize writers. If scheduling is unavailable, follow the no-wait fallback in [wait-timer.md](wait-timer.md).

## Task board semantics

- `create` makes an unowned `pending` task at revision 1. Any live member may claim a ready, unowned task. The current owner or the Lead may mutate or complete it. Only the Lead/root may reassign.
- The Lead can reassign a `pending` or `in_progress` task to itself or any reachable continuable descendant when all blockers are completed; assigning an owner sets it `in_progress`. Omitting the owner unassigns a pending or in-progress task. Readiness for claims still requires `pending` plus all `blockedBy` dependencies `completed`.
- Every update is compare-and-set using the current revision. Read the task again on a stale-revision error; do not retry with the old revision. On an unconfirmed persistence error, read the task before retrying.
- Dependency completion does not start a dependent worker. Task changes send no inbox message and wake nobody. After creating, assigning, reassigning, unblocking, or asking for action, call `send_message`.
- **Workflow meaning (NLFramework policy, not DSH enforcement):** a task becomes `completed` only after the Lead accepts the slice into integration. DSH lets the owner or root complete a task, so this order is our discipline. Workers keep a task `in_progress` until the Lead accepts it. A reopened or unassigned task loses its owner and must be claimed again or reassigned.
- `list_agents` member rows use `status: running` while that member's turn is executing and `inactive` when no turn is executing. Neither proves success, failure, completion, or a healthy task. The top-level numeric `running` is occupied child slots including starting, idle-resident, stopping, and external children; it excludes the root and may exceed `limit` after a limit decrease.
- Capacity and depth are tree-wide platform limits. DSH currently defaults to 8 occupied child slots (root excluded) and delegation depth 1, so direct teammates cannot spawn further agents unless the depth/preset allows it. Capacity refusal does not queue. Check current tools/docs rather than treating these numbers as permanent.

## Messaging and interruption

- `send_message` needs a live same-tree root and a root or continuable-member target. A running target receives the message as Steer at its next step. An inactive resident already holds a slot; only an absent, cold-resumed target occupies an additional shared slot. Success is inbox acceptance, not a reply.
- `list_agents` returns the root and reachable descendants. Use returned names for messages and task owners.
- `wait_agent` waits only for a message in the exact caller's next-step inbox. It does not observe tasks, worker status, or task-board events. Do not use it as a task-completion primitive. When only waiting for notices, end the turn; the next input wakes the session.
- `interrupt_agent`, if offered, is ancestor-only and stops only the target's current turn; descendants keep running, queued messages remain, and task ownership is unchanged. It returns on acceptance, not necessarily after the target becomes quiet. Ownership is never auto-released by inactivity, interruption, process exit, or failure. Only an explicit release, reopen, or Lead reassign changes it.

## Shared filesystem and worktrees

- Team members normally share one working directory and see edits immediately. `writeScopes` overlap warnings never block claims; Bash, formatters, generators, and external writers can bypass them. Enforce the single-writer reservations in the core skill yourself.
- Worktrees are an optional, separate Session tool, not a Team feature. The Lead creates/owns the integration branch; Team will not create or assign worktrees automatically. `enter_worktree` / `exit_worktree`, when offered, move only the calling Session; entering an existing named worktree keeps it, otherwise the tool creates a branch/worktree from a local commit. It does not copy staged, unstaged, untracked, or ignored files, fetch other commits, or install dependencies.
- A new DSH subagent starts in the creator's working directory at creation; after that it has its own directory, and later Lead directory changes do not move existing subagents. Therefore the Lead should enter the integration worktree before spawning workers, and each worker must enter its assigned worktree itself before any read/write or command. Verify with `git rev-parse --show-toplevel`, `git rev-parse --abbrev-ref HEAD`, and `git status`; if the checkout cannot be entered and verified, serialize writers instead of sharing a checkout.
- Use the project's normal dependency setup in each worktree; do not assume packages are shared or copy a fixed install command into policy. On Windows under a `workspace-write` sandbox, linked-worktree Git metadata writes may not be permitted; verify that commits can be made in a linked worktree before relying on it.

## Timers and Schedule

DSH Schedule details, authorization requirements, one-shot `rrule` shape, cancellation, and delivery semantics live in [wait-timer.md](wait-timer.md). Only the top-level Lead Session can call Schedule; delegated Sessions are refused. Timer expiry is never user approval.

## Policy mapping checklist

- Is the root Session in Team mode, and are the task/control/delegation tools actually offered? If not, fall back and say which capability is missing.
- Is every writer in its own verified worktree/branch, with a single writer for each shared path? If not, serialize.
- After any task assignment or change, did you explicitly message the affected agent? Do not expect the board to wake it.
- Are you treating a member row's `inactive` as success, or using `wait_agent` as a task waiter? Both are wrong; require the handoff and verify the branch and evidence.
- Before reassigning, has the old owner stopped? On failure or takeover, follow [recovery.md](recovery.md).
