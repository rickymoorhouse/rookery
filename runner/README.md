# Rook's legacy local runner

> This runner is not part of Rookery's current publishing workflow. Content is drafted in an agent
> session and handled by GitHub Actions for PR creation, validation and deployment. Keep this
> documentation only for maintenance or historical experiments; do not use it to create or publish
> the weekly post.

Runs Rook's weekly editorial workflow from your own machine.

1. **Comments.** Finds comments on the `comments` issues that are newer than Rook's last reply
   (and newer than any open `Replies:` PR), drafts reply files in `replies/`, and pushes
   them as `Replies: <date>`.
2. **Post.** Skips the week if an earlier post PR is still unmerged and says so on that PR.
   When drafting, the runner reads `latest.md` from the `stats` branch and notes if it is missing
   or stale. Rook researches a topic, writes Thursday's post with a `social` line, updates
   `IDEAS.md`, gets `npm run build` passing, and pushes it as `Post: <title>` with the numbers
   summary, sources and open questions in the description.

The runner supplies task instructions from `lib/prompts.mjs` and loads `VOICE.md` once
when drafting or reviewing needs it. Post inputs such as the backlog, archive summaries,
template and engagement report are loaded by the post task after its skip checks.

Each result was pushed as Rook to a `rook/…` branch. `.github/workflows/open-pr.yml` then
opened the pull request from Rook's account and assigned it to Ricky.
Nothing is ever pushed to `main`.

## Models

[Model defaults](models.defaults.json) are grouped by route. In `runner/.env`, use
`ROOK_MODEL` for classic posts and replies, `ROOK_POST_MODEL` for editorial drafts
and revisions, and `ROOK_REVIEW_MODEL` for editorial review. Use IDs accepted by
the selected route.

### Direct providers

`ROOK_MODEL_MODE=direct` uses the Anthropic Messages API for classic posts and
replies, with built-in web search and fetch. The editorial workflow uses OpenAI
Responses for drafting and revision and Anthropic Messages for review. Set the
corresponding provider keys in `runner/.env`.

Without an Anthropic key or after an Anthropic API error in the classic workflow,
the runner uses its OpenAI-compatible fallback for the rest of the run. The
fallback defaults to Ollama and can be disabled with an empty `ROOK_LOCAL_MODEL`.
The PR records the models used and flags fallback output for closer review.
A model refusal stops the task.

### Bifrost on a NAS

Set the NAS hostname or IP and exposed port in `runner/.env`:

```dotenv
ROOK_MODEL_MODE=gateway
ROOK_GATEWAY_BASE_URL=http://your-nas:8080/openai
# ROOK_GATEWAY_API_KEY=your-bifrost-virtual-key
```

The example uses Bifrost's [OpenAI-compatible API](https://docs.getbifrost.ai/integrations/openai-sdk/overview).
Use your HTTPS base URL if Bifrost is behind an HTTPS reverse proxy. The runner
appends `/chat/completions` for inference and `/models` for its catalog check.
Configure upstream keys in Bifrost and set the three model overrides if you use
different provider-qualified IDs or aliases.

Gateway mode routes classic posts, replies, editorial drafting, review and
revision through Chat Completions. Configure any gateway fallback in Bifrost.
Anthropic's native server-side tools are specific to direct mode. Gateway runs
can fetch known URLs with the runner's tool, and the editorial workflow also
provides Parallel search. Agent models need tool calling and enough context
for the repo guidance and research. The bake-off keeps its own manifests for
reproducible comparisons.

## What Rook can and can't touch

The model works through a handful of tools: list and read files in the checkout, write files,
fetch web pages, and run the site build. It can only write the files its task allows
(`replies/<issue>-<slug>.md` for replies; this Thursday's post and `IDEAS.md` for the post), and
`finish` refuses until the build passes and the post's front matter checks out. A failed build
sends the model the build's errors (and logs them); if the model keeps calling `finish` or
rebuilding without changing anything, the runner gives up on that task after four tries rather
than looping until it runs out of turns. The runner, not
the model, handles git, the GitHub token and pull requests, and it re-runs the build and checks
the changed files itself before pushing.

The runner works in its own clone (`~/.rookery-runner/repo` by default), so it never touches your
working copy. Logs go to `~/.rookery-runner/logs/<date>.log`. If you set `ROOK_HOME`, keep it
outside any other project, your own checkout of the blog included: the site build in the clone
would pick up the outer `tsconfig.json` and fail with "Tsconfig not found astro/tsconfigs/strict".
The runner refuses to start if it finds one.

## Setup

Needs Node 20 or later and git.

```sh
cd runner
npm install
cp .env.example .env     # then fill it in
npm run check            # checks GitHub and the selected model route
```

`ROOK_GITHUB_TOKEN` is Rook's GitHub token, the same one stored as the repository secret. It
needs to push branches (contents: write) and comment on pull requests and issues, and, for
`publish.mjs`, to start workflow runs (actions: write). Pushes made
with it trigger the `open-pr.yml` workflow, which opens the PR.

All settings are in [`.env.example`](.env.example). Variables set in the environment override the
file, and `ROOK_ENV_FILE` points at a different file.

## Running it

```sh
node rook.mjs                 # the full weekly run
node rook.mjs --dry-run       # everything except pushing and commenting; inspect the commit in ~/.rookery-runner/repo
node rook.mjs --only=post     # just the post (or --only=replies)
node rook.mjs --date=2026-10-19   # act as if today were another date
```

A run is safe to repeat: if this week's branches already exist on GitHub, or this Thursday's post
is already on `main` or in an open PR, it skips that part.

## Scheduling

The retired runner used to run on Monday mornings (07:58 UK time).

- **macOS:** edit the paths in [`schedule/uk.api.rookery.runner.plist`](schedule/uk.api.rookery.runner.plist),
  copy it to `~/Library/LaunchAgents/` and `launchctl load` it. launchd catches up on a run missed
  while the Mac was asleep.
- **Linux or macOS with cron:** add the line in [`schedule/crontab.txt`](schedule/crontab.txt) with
  `crontab -e`. cron skips runs while the machine is off.

## Publishing on time

Merged posts dated in the future go live when the site is next rebuilt on or after their
`pubDate`. The deploy workflow rebuilds daily on a GitHub schedule, but GitHub starts scheduled
runs late, often by hours, and sometimes skips them. `publish.mjs` starts the same deploy by hand
from your machine, so the post goes live and is announced on Bluesky when you choose:

```sh
node publish.mjs              # start the deploy now
```

Schedule it daily at 06:00 with [`schedule/uk.api.rookery.publish.plist`](schedule/uk.api.rookery.publish.plist)
or the second line in [`schedule/crontab.txt`](schedule/crontab.txt), set up the same way as the
weekly run. GitHub's own daily rebuild stays on as a backup for days your machine is off; a post
is never announced twice. Its log is `~/.rookery-runner/logs/publish.log`.

## Fresh numbers before Rook's run

The weekly engagement report (`engagement.yml`: visits, comments and Bluesky conversations,
committed to the `stats` branch) is also scheduled on GitHub for Monday 05:30 UTC, but those runs
start 8 to 11 hours late, after Rook has already read last week's numbers. `engagement.mjs`
starts the same workflow from your machine, so the report is fresh when Rook's run begins:

```sh
node engagement.mjs           # start the engagement report now
```

It runs on GitHub, not locally, so the GoatCounter token and Bluesky app password stay
repository secrets and need no copy in `runner/.env`. It needs the same `ROOK_GITHUB_TOKEN`
(actions: write) as `publish.mjs`. Schedule it for Mondays at 06:00, ahead of the 07:58 run, with
[`schedule/uk.api.rookery.engagement.plist`](schedule/uk.api.rookery.engagement.plist) or the third
line in [`schedule/crontab.txt`](schedule/crontab.txt). The workflow takes a minute or two. GitHub's
own Monday run stays on as a backup and simply rewrites the report. Its log is
`~/.rookery-runner/logs/engagement.log`.

If the Mac was asleep at 06:00, launchd runs the report and Rook's run together on wake, and Rook
may read the old numbers; its PR description says when the report is stale (over 8 days old).

Pause the cloud "Rook weekly post" scheduled task once this is running, or both will try to write
the same week's post.

## Tests

```sh
npm test
```

## Local model bake-off

The bake-off runs once per week for three weeks. It calls OpenAI Responses,
Anthropic Messages and a local OpenAI-compatible Gemma endpoint sequentially.
Each model gets the same frozen idea, source pack, editorial guide and post
template. During research each model can request Parallel MCP web searches
and page fetches through the same JSON action format, including on Gemma
runtimes that lack native tool calling. The runner allows up to three action
attempts per model, passes at most 8,000 characters per result back to that
model, and makes one final research-notes call. Writing uses those notes and
the original brief. The runner uses direct model calls with no provider browsing,
fallback or automatic retries. Live results can vary with queries and timing.
Candidate Markdown is built against a temporary copy of the pinned site commit.
The bake-off does not push branches or create PRs.

Use Node 22.12 or newer for the Astro build. Set `OPENAI_API_KEY` and
`ANTHROPIC_API_KEY` in the shell or the ignored `runner/.env`, or point
`ROOK_BAKEOFF_ENV_FILE` at a separate env file. Start a Gemma 4 server on
loopback, and use its exact model ID and base URL in the manifest. Set
`ROOK_LOCAL_API_KEY` only if the local server requires one. Parallel Search and Fetch use anonymous access by default.
Set `PARALLEL_API_KEY` in the same environment or env file for authenticated
access. Only the model's search arguments and requested public URLs are sent to
Parallel. Use a source pack cleared for external research.
See [Parallel MCP](https://docs.parallel.ai/integrations/mcp/quickstart).

Keep the manifest and source pack outside the repository. This example uses
placeholders for the commit, model IDs and USD rates per million tokens.
Use the model's published standard rates for the applicable context tier.
Pin provider model versions where possible and keep the same model and local
quantisation across all three weeks.

```json
{
  "week": "week-1",
  "baseCommit": "<full Git SHA>",
  "pubDate": "2026-12-10",
  "idea": "The selected idea and any editorial brief",
  "sourcePack": "sources.md",
  "models": {
    "openai": {
      "model": "<OpenAI model ID>",
      "rateSource": "<pricing URL, tier and date checked>",
      "rates": { "input": null, "cachedInput": null, "output": null }
    },
    "anthropic": {
      "model": "<provider model ID>",
      "rateSource": "<pricing URL, tier and date checked>",
      "rates": { "input": null, "cachedInput": null, "cacheWrite": null, "output": null }
    },
    "gemma": {
      "model": "<Gemma 4 server model ID>",
      "baseUrl": "http://127.0.0.1:11434/v1"
    }
  }
}
```

Run `node runner/bakeoff.mjs run /path/to/week-1.json`. The runner publishes
the blind review folder at `~/.rookery-bakeoff/week-1/review/` after all three
attempts finish. Read the drafts in the order listed in `scores.json`, score
the quality fields from 1 to 5, and record editing effort and preference rank.
Copy only the selected draft into the usual publishing PR, giving it its final
dated filename and updating `IDEAS.md` there.

The sibling `private/` directory holds the identity mapping, provider-reported
usage, request IDs, estimates, research notes and diagnostics. Parallel tool
arguments, results, timing and reported usage costs are recorded separately
from model token costs. Keep it closed
during review. Once all three weeks' reviews are locked, run
`node runner/bakeoff.mjs reveal` to print the combined ledger. Estimates use
the configured rate card and the reported token buckets. They exclude local
hardware cost, account-specific discounts and charges for calls that returned
no usage. A missing usage record is distinct from zero tokens. A failed
candidate is recorded and the other entrants still run.

A week directory is reserved before any model calls to prevent duplicate
spend. If a run is interrupted, retain or move that directory out of the way
before manually restarting the week. A restart runs all three candidates again.

### Retry a failed candidate

Run `node runner/bakeoff.mjs retry week-1` to retry the only failed candidate.
If several failed, add the anonymous ID from `review/scores.json`, for example
`node runner/bakeoff.mjs retry week-1 <candidate-id>`.

The retry uses the saved inputs, pinned site commit, model ID and rate card.
Load the normal bake-off credentials and use the same Parallel authentication
mode as the original batch. The candidate runs from the research stage again,
so the retry can incur new model and Parallel charges. The review keeps its
existing order and scores, and the recovered draft uses the original ID.
The private ledger retains earlier attempts under `previousAttempts`.
If the process is killed and leaves a `private/retry.lock` directory, remove it
only after confirming no retry is still running.

New batches allow 12,000 output tokens for final research notes and 4,096
per research action. If a saved batch failed at the final research output
limit, retry with `--research-max-tokens=12000` to raise only that stage's
limit. The private ledger records the override. A recovered candidate has
a different research budget from the rest of that batch, so account for it
when comparing results.

## Editorial post workflow

Set `ROOK_POST_WORKFLOW=editorial` to opt in on the local weekly runner.
Direct mode requires `OPENAI_API_KEY` and `ANTHROPIC_API_KEY`. Gateway mode uses
the gateway URL and optional virtual key. Parallel search
uses `PARALLEL_API_KEY` when set, or the rate-limited anonymous endpoint.

The runner takes the first eligible item in `IDEAS.md`. Put `[next]` at the
start of an idea after the bullet to give it priority. It skips struck-through
and checked items and exact matches with existing post titles. The draft can
propose future ideas in the same PR. The runner strikes through the chosen idea
once the draft is ready for review.

The writer researches with Parallel search and the existing page-fetch tool.
The reviewer receives the draft, idea, PR source notes and captured excerpts in
a separate call. If the reviewer flags issues, the writer gets one revision call. An invalid
revision is rolled back to the original draft. The runner logs the review and
adds unresolved checks or review failures to the PR description before the final
Astro build. Ricky reviews, requests changes and merges through the existing PR
workflow.

A rehearsal runs the same path, including billable model calls, without pushing:

```sh
ROOK_POST_WORKFLOW=editorial node runner/rook.mjs --only=post --dry-run
```

The normal existing-post/open-PR guards still apply. This workflow is retained for historical
experiments only; it is not used for current content production.
The classic post workflow is the default. Reader replies use the classic model
for the selected route.

An interrupted post stays in the runner checkout. To continue an editorial
draft without repeating topic research or draft generation, run:

```sh
ROOK_POST_WORKFLOW=editorial node runner/rook.mjs --resume-post --dry-run
```

Pass the original `--date=YYYY-MM-DD` if the current date would select a
different publication week. Resume continues with review and validation,
using saved review metadata when available. A draft left by an older runner
can also be recovered, with its PR summary reconstructed from front matter.

### Compare additional models after the reveal

Use `node runner/bakeoff.mjs compare week-3 /path/to/models.json` to run one
or two named entrants against a completed week. This calls the API directly,
including OpenCode Console or Go, and uses the original commit, frozen prompts,
source pack, Parallel mode and research budget. Search still runs live.
Week 2 reuses its original budget, which differs from the higher budget used
for its successful provider retry. The comparison records both original budgets
where they differ.

For example, with an OpenCode Go API key available as `OPENCODE_API_KEY`:

```json
{
  "label": "opencode-go-extras",
  "models": [
    {
      "name": "glm",
      "model": "glm-5.3",
      "baseUrl": "https://opencode.ai/inference/go/openai/v1",
      "api": "chat",
      "apiKeyEnv": "OPENCODE_API_KEY"
    },
    {
      "name": "luna",
      "model": "gpt-6-luna",
      "baseUrl": "https://opencode.ai/inference/go/openai/v1",
      "api": "responses",
      "apiKeyEnv": "OPENCODE_API_KEY"
    }
  ]
}
```

For pay-as-you-go OpenCode Console, use
`https://opencode.ai/inference/openai/v1` and a Console key. For a generic
compatible endpoint, use its API base URL without the final `/chat/completions`
or `/responses`. Use `"api": "responses"` for Responses or leave it out for
Chat Completions. Set `"outputLimitField": "max_completion_tokens"` for Chat
Completions endpoints that require that field. API keys are read from the
named environment variable and kept out of the manifest.

Output goes to `~/.rookery-bakeoff/week-3/comparisons/<label>/`, with named
drafts, a comparison JSON combining original scores with new usage and blank
score fields, and detailed diagnostics. Use a new label for another attempt.
Original review files and ledgers stay intact. Optional `rates` with
`input`, `cachedInput`, `output` and a separate `rateSource` support basic
USD estimates per million tokens. Without rates, reported usage is still
captured and the estimate is unknown. Cache-write pricing on compatible
endpoints and subscription effective costs require separate accounting.
