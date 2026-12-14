---
name: nlframework-git
description: Git staging and commit conventions for NLFramework. Read before staging or committing. It defines the Chinese conventional-commit format, backlog IDs, one-change-per-commit boundaries, generated artifacts, and pre-commit checks. Also use when checking whether generated files, API snapshots, pushes, or non-main merges belong in a commit.
---

# Git and Commit Conventions

Commits are the traceable record of backlog work. Make each one describe one real behavior change and include the evidence and documentation that make that change complete.

## Commit message format

Use a Chinese conventional commit subject. The type and optional scope stay in English; the summary after the colon is in Simplified Chinese.

```text
type(scope): 中文摘要（P4-03）
```

- `type` is required and lower-case. Use `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci`, `chore`, or `revert`.
- `scope` is optional. Common scopes are `engine`, `sdk`, `sdk-py`, `kinds`, `apps`, `tools`, `ci`, and `docs`; omit it for repo-wide documentation or maintenance.
- For backlog work, append the backlog ID at the end in full-width parentheses, immediately after the summary: `（P4-03）`. Use a real ID from `docs/backlog.md`; never invent one. If the commit closes multiple IDs, list only the IDs the change actually implements.
- Pure maintenance without a backlog row (for example agent guidance or dependency housekeeping) uses a Chinese conventional subject without an ID. Explain the maintenance reason in the body. Do not attach an unrelated backlog ID just to satisfy a pattern.
- Keep the subject specific about the behavior. No trailing sentence punctuation. Put rationale, consequences, and references in the body when they add information.

Good examples:

```text
fix(engine): 修复异步通道连发写操作时的版本推进（P1-05）
test(engine): 覆盖缺省 order 的树在重排后的顺序稳定（P1-01）
docs: 修正手机端导航位置描述
```

Bad examples:

```text
update stuff
fix: bug
fix(engine): 修复输入、调整主题并补 README（P4-01）
fix(engine): 修复异步更新（P9-99）
```

The last two fail for different reasons: one mixes unrelated changes, the other invents a backlog ID. English summaries such as `feat: add engine feature` do not follow this repository's Chinese commit convention.

## Commit boundaries

- Work on one backlog item at a time. Keep its implementation, tests, contract updates, status/evidence changes, and backlog row together when they are one change.
- A pure refactor or formatting pass stays separate from a behavior change. Do not mix unrelated cleanup into a fix.
- A commit should answer "what behavior changed?" in one sentence. If it cannot, split it.
- Stage deliberately. Review `git status --short` and `git diff`, then stage only the intended files. Never run a blind `git add .` over someone else's work.

## Generated files and snapshots

- After changing `schema/tree/kinds.json`, run `npm run gen` and include the regenerated files in the same commit as the contract change. Never hand-edit `packages/*/src/generated/`.
- `npm run check:generated` checks `git status` for `schema/**` and `packages/*/src/generated/**`. It intentionally fails while those files have uncommitted changes. Run it on a clean tree after the commit (or as part of `check:ci` in CI), not before staging.
- Public exports are recorded in `api/*.txt`. When exports change intentionally, update `docs/reference/api.md` for every new public value, run `npm run check:api -- --update`, review the snapshot diff, and include it with the same change.
- Dependency changes keep `package.json` and `package-lock.json` consistent. Do not hand-edit the lockfile. Keep runtime dependencies out of the zero-dependency engine.

## Before committing

1. Confirm the change is scoped to the intended backlog item or maintenance reason.
2. Run the verification the change requires: focused tests, `npm run check`, and the relevant real-browser `verify*` script for browser-visible behavior. Do not claim checks you did not run.
3. Update `docs/status.md` evidence/gaps and the relevant `docs/backlog.md` row. Follow [nlframework-note](../nlframework-note/SKILL.md). In Team work the Lead owns these shared files; workers send evidence and gaps to the Lead instead of editing them.
4. Inspect `git status --short` and `git diff`. Run `git diff --check` to catch whitespace errors. Confirm no secrets, local data, coverage output, `dist/`, or other ignored artifacts are staged.
5. Stage only the intended files. Review `git diff --cached --stat` and the cached diff. Commit with a message that follows the format above.
6. After the commit, confirm the working tree is clean and, when schema or generated files changed, run `npm run check:generated` to prove regeneration produces no drift.

## Branches, pushes, and main

Team branch topology, worktrees, integration, review, and user-wait rules live in [nlframework-team](../nlframework-team/SKILL.md).

- On an assigned task, commit, push your owned branch, and merge into branches you own without asking again. Workers may merge integration into their task branch; only the Lead merges accepted work into the integration branch. Pushing and owned non-main merges are normal execution, not an escalation.
- Never push directly to `main` or merge into `main`; that requires the user's explicit approval on the PR.
- Once merged into integration or `main`, history is append-only and immutable: use merge commits, preserve all merged branches and commits, and never amend, rebase, squash, force-push, or delete that history. Before merge, a task branch is private to its owner; the owner may clean it up (amend, rebase, squash, or force-with-lease), but approval applies to a specific head SHA—notify the Lead and have the new head re-reviewed. Never rewrite a branch someone else is building on.
- Solo work follows the user's delivery request and the same main-merge restriction. Do not treat a silent user or an expired timer as approval.

## Scope

This skill owns commit messages, staging, generated artifacts, and commit checks. It does not define team composition, worktree setup, integration topology, or review assignment; those live in [nlframework-team](../nlframework-team/SKILL.md).

## References

- [AGENTS.md](../../../AGENTS.md) — root working rules and command list.
- [docs/backlog.md](../../../docs/backlog.md) — real backlog IDs and acceptance criteria.
- [tools/check-generated.mjs](../../../tools/check-generated.mjs) — exact generated-file drift check.
- [docs/process/testing.md](../../../docs/process/testing.md) — what must be verified before delivery.
- [nlframework-team](../nlframework-team/SKILL.md) — branch, worktree, integration, review, and user-wait policy.
