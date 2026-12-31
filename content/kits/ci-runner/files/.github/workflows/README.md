# Claude Code workflows

- `claude-review.yml`: reviews each pull request from a branch in this repository.
- `claude-mention.yml`: answers `@claude` in issue and pull request comments.

## Set up

1. Install the Claude GitHub App on the repository: https://github.com/apps/claude
2. Add a repository secret named `ANTHROPIC_API_KEY` (Settings, Secrets and
   variables, Actions). Never write the key in a file.
3. Commit both files to the default branch.

To use a Claude subscription instead, run `claude setup-token`, save the result
as `CLAUDE_CODE_OAUTH_TOKEN`, and replace the `anthropic_api_key` line with
`claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}`.

## What it can do

`permissions:` limits the workflow's `GITHUB_TOKEN`. It does not limit the
Claude GitHub App token that the action uses to comment and push, which has the
access the app was granted. So in a mention run Claude can edit files and push
commits. To stop pushes, add `--disallowedTools "Bash(git push:*)"` to
`claude_args`. Protect your main branch.

By default only users with write access can trigger a run, and pull requests
from forks are skipped. So are pull requests opened by bots such as Dependabot
and Renovate: the action refuses bots unless you list them in `allowed_bots`, and
the run would fail. To review them, add that input and remove the two bot lines
from the `if:` in `claude-review.yml`. Dependabot runs also need the key saved as
a Dependabot secret. Issue and comment text from anyone can still be read by
Claude, so treat it as untrusted.

One mention runs at a time on each issue or pull request, and GitHub keeps one more
waiting. If a third comes in, the waiting one is cancelled.

## Cost

Each run uses GitHub Actions minutes and API tokens (or your subscription
limits). Cost grows with the size of the change and the number of turns.
`--max-turns`, `timeout-minutes` and the concurrency groups cap a run. The
review runs again on every push to the pull request; remove `synchronize` to
review once. Set a spend limit in the Claude Console.
