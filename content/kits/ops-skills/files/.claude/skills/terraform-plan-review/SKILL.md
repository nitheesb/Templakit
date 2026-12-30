---
name: terraform-plan-review
description: Review a Terraform plan for destructive or risky changes. Use when asked to check a plan, a plan file or plan output before apply.
argument-hint: "[plan-file]"
---

Review a Terraform plan. Plan file, if given: $ARGUMENTS

Never run `terraform apply`, `destroy`, `import` or `state` commands.

1. Get the plan. A `.json` file: read it. A binary plan file: run
   `terraform show -json <file>`. Text output: read it. If you have none, ask
   for one. Do not run `terraform plan` unless the user asks, because it needs
   credentials and reads state.
2. In JSON, use `resource_changes[].change.actions`. `["delete","create"]` or
   `["create","delete"]` means replace. `replace_paths` shows what forced it.
3. Check, in this order:
   - deletes and replaces, above all of stateful things: databases, disks,
     buckets, queues, DNS zones, KMS keys, clusters
   - exposure: `0.0.0.0/0`, public access, wildcard IAM actions or resources
   - protection removed: deletion protection, backups, encryption, logging
   - downtime: in-place changes that restart or resize
4. Plan output can hold secrets. Never repeat a sensitive value.

Report:

- Counts of create, update, replace, delete.
- A table of risky changes: address, action, what could go wrong, what to check.
- Verdict: apply, apply after checks (list them), or do not apply.

A value shown as known after apply is unknown. Say so instead of guessing.
