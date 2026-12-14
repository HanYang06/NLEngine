# User Wait and Timer

Read this only when a turn is about to end because a genuine user decision or approval is needed. The main rule is in `SKILL.md`: never leave work half-done behind a bare question. This file covers authorization, the DSH timer mechanics, and what happens when nobody answers.

## Authorization gate

Arm a scheduled timer only when the user has explicitly requested or authorized timed follow-up for this task. The project owner's standing authorization for Team work is in `AGENTS.md`; loading or selecting this skill alone is not authorization. If authorization is missing, or scheduling is unavailable or fails, do **not** call Schedule and do **not** leave an open wait: either continue safe, reversible, in-scope work now with the stated fallback, or deliver a standalone report immediately. Never promise a wake-up you cannot make.

A timer expiry is never approval to merge `main` or to make a reserved decision. Use one timer per wait cycle, containing all open questions.

## Before ending the turn

1. Ask one concrete question, choose the safest in-scope fallback, and state the fallback and wait deadline in the reply. Do not ask when the Goal Contract and repository rules let you decide.
2. Wait budget: default **300 seconds (5 minutes)**, unless the user set another window for this task.
3. Arm the timer before ending. Use ordinary reply text rather than a blocking question tool that would prevent the timer from firing.

## DSH Schedule implementation

Verified against DSH `0.3.0-rc.2`; check the current tools and docs if behavior matters.

- Only a top-level Session can use Schedule; a delegated Session is refused (`subagent_session`). Schedule tools may be absent depending on the composition, and the Host must stay running. The Host has no retry loop for failed delivery-time work (target-Session creation, restore, enqueue, or writes); it persists the task and warns. A stopped Host will not wake itself.
- Call `schedule_create` with `target: "this_session"`, a unique title, the prompt, and a one-shot `rrule`: exactly one DTSTART line for the future time using an explicit IANA `TZID` or UTC `Z` (floating local times and numeric offsets are rejected), plus `RRULE:FREQ=DAILY;COUNT=1`. Verify the returned `scheduledAt` is in the future and record the returned id. If `schedule_edit` is offered, update the prompt to include that id; otherwise rely on the unique title/marker.
- Start the prompt with `[TEAM TIMER - NOT A USER REPLY AND NOT APPROVAL]`. Name the goal, all open questions, the deadline, the fallback, and the timer id when available.
- DSH Schedule is persisted by the running Host, coalesces missed occurrences, and is at-least-once: delivery waits until the previous turn finishes and may be delayed or repeat after a crash. It is not an exact deadline or a guaranteed wake-up.

## Cancelling

If the user replies before the timer, follow the reply and delete that scheduled task with `schedule_edit` using its recorded id and `action: "delete"`. Ignore an already-delivered or not-found result. Do not leave a still-live timer armed. If a duplicate timer copy arrives after it was handled, ignore it; first delivery acts, later copies are idempotent no-ops.

## When the timer arrives

Identify it by the marker and recorded schedule id. A scheduled message appears in the conversation but is not a real user reply.

- **A real user reply exists:** follow it and cancel any still-active timer as above.
- **No real user reply:** treat the user as absent for this wait cycle. Do not ask the same question again. If safe, reversible, in-scope work remains, continue with the stated fallback, record assumptions, and complete as much of the original goal as allowed.
- **Only a user-gated step remains** (especially merging to `main`): never bypass it. Finish every non-gated step and deliver a complete standalone report: what is done, branch/PR/SHA, evidence actually run, gaps and risks, and the exact approval needed. This is the complete stop state, not a half-finished wait.
- **The goal is already complete:** deliver the final report; do not start new scope.

If the user answers after you have resumed, accept the new instruction and adjust. Timer expiry never turns a reserved decision into an autonomous one. Workers never arm user timers; the Lead owns this protocol.
