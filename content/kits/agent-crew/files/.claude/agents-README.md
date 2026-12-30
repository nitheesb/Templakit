# agent-crew

Three subagents. Ask for one by name: "use the k8s-debugger subagent on the
`web` deployment in `staging`".

A subagent starts with a fresh context and returns a summary. It does not see
your conversation, so put the namespace, files or change in the request.

## When one helps

- The work makes a lot of output you do not need to keep: cluster logs, test runs.
- You want tighter tool access than the main session has.
- The task is self-contained and a short answer is enough.

## When it does not

- A quick, targeted change. Starting fresh and gathering context costs time.
- You expect to go back and forth.
- The next step needs the details the subagent read, not only its summary.

## Limits

- `k8s-debugger` is read-only because a hook allows a short list of `kubectl`
  commands. Claude Code skips agent frontmatter hooks until you accept the trust
  dialog for this folder. `onFailure` needs 2.1.295 or later. For a real
  boundary, give it a kubeconfig bound to a read-only RBAC role.
- Pod specs, ConfigMaps and logs can hold secrets and go to the model.
- `test-writer` has `Bash` and runs your tests. "Test files only" is an
  instruction, not a restriction: check the diff.
- `docs-keeper` has no `Bash`, so tell it what changed.

Test the hook: `python3 .claude/hooks/test_kubectl_readonly.py`
