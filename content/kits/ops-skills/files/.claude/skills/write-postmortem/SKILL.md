---
name: write-postmortem
description: Write a blameless incident postmortem from notes, chat logs, alerts and commits. Use after an incident or when asked for a postmortem or incident review.
argument-hint: "[notes-file or incident summary]"
---

Write a blameless postmortem. Input, if given: $ARGUMENTS

1. Read the input and anything it points to. Read `template.md` in
   `${CLAUDE_SKILL_DIR}` and keep its headings.
2. Build the timeline first, with times and one time zone. Every entry comes
   from the input. Mark gaps as `UNKNOWN` and list them as open questions.
3. Do not invent impact figures, causes or times.
4. Keep it blameless:
   - name roles (on-call engineer), not people
   - describe what each person knew and saw at the time
   - never write "should have", "failed to" or "human error"
   - ask what in the system made the action reasonable and the harm possible
5. Contributing factors are usually several. Do not force one root cause.
6. Each action item changes a system or process, has an owner role and a way to
   check it is done. "Be more careful" is not an action.
7. Save as `postmortem-YYYY-MM-DD-short-title.md` (incident date), then list the
   open questions in your reply.
