---
name: review-diff
description: Review uncommitted changes or a branch diff for bugs and operational risk. Use when asked to review changes before a commit, push or pull request.
argument-hint: "[base-branch]"
allowed-tools: Bash(git status *) Bash(git diff *) Bash(git log *)
---

Review a diff. Base branch, if given: $ARGUMENTS

1. Pick the diff. With a base branch: `git diff <base>...HEAD`. Without one:
   `git diff HEAD`. Check `git status --short` for untracked files and read them.
   If there is nothing to review, say so and stop.
2. Read enough of the surrounding code to check each suspicion. Do not report
   what you have not checked.
3. Look for, in this order:
   - wrong behaviour: logic errors, unhandled failures, broken callers
   - security: secrets in the diff, injection, wider permissions
   - operations: migrations that lock or cannot roll back, missing timeouts,
     changed config without a default, noisy or missing logs
   - tests: changed behaviour that no test covers
4. Do not edit any file.

Report findings from most to least serious, each as:

`file:line` | high, medium or low | what goes wrong, and when | suggested fix

Skip style points a linter would catch. If you find nothing, say what you
checked. End with one line: safe to merge, or fix first.
