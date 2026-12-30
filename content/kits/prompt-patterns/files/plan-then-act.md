# Plan, then act, with a stop condition

Use it when an agent will change things and you want to see the plan first and
know when it will stop.

## Prompt

```text
Goal: {{goal}}

Scope: you may change {{allowed_changes}}. Do not touch {{off_limits}}.

Done when: {{done_check}}

First, investigate without changing anything. Then give me a numbered plan:
each step, the files or systems it changes, how you will check it, and how to
undo it. Stop and wait for my approval.

After approval, do one step at a time and run its check before the next.

Stop and report, without improvising, if any of these happen:
- a check fails twice
- a step needs something outside the scope
- what you find does not match the plan
- {{extra_stop_condition}}

When you finish or stop, say what changed, what you verified with its output,
and what is left.
```

A prompt is not a permission system. Back the scope with tool permissions or
credentials that cannot go outside it.

## Example

- `{{goal}}`: move the CI pipeline for this repository from Node 20 to Node 22
- `{{allowed_changes}}`: `.github/workflows/`, `Dockerfile`, `.nvmrc`
- `{{off_limits}}`: application code, deployment workflows, repository settings
- `{{done_check}}`: `npm ci && npm test` passes on Node 22 and no file still pins 20
- `{{extra_stop_condition}}`: a dependency has no release that supports Node 22
