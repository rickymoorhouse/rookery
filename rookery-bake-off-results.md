# Rookery bake-off results

**GPT‑6.2 Sol is my pick for Rookery’s default writer.** Your preferences split across the two scored weeks. Claude Sonnet 5.5 won the agent-evals article, and GPT‑6.2 Sol won the API-factory article. OpenAI had the highest combined rubric score, the lowest recorded editing effort, and completed both drafts on the first attempt. Gemma E4B came second in your rankings both weeks, despite recurring citation and formatting issues.

This comparison covers six drafts from weeks 2 and 3. Week 1 was an unblinded rehearsal and is excluded.

## Your reviews

| Week | Model | Your rank | Rubric score | Editing minutes recorded |
|---|---|---:|---:|---:|
| 2 · Agent evals as integration tests | Claude Sonnet 5.5 | **1** | 24/25 | 2 |
| | Gemma 4 E4B Q8 | 2 | 22/25 | 2 |
| | GPT‑6.2 Sol | 3 | 23/25 | 0 |
| 3 · API factories and agent consumption | GPT‑6.2 Sol | **1** | 25/25 | 3 |
| | Gemma 4 E4B Q8 | 2 | 24/25 | 10 |
| | Claude Sonnet 5.5 | 3 | 21/25 | 15 |

The rubric totals give equal weight to research, factual accuracy, writing, relevance, and readability and structure. Across both weeks, OpenAI scored **48/50**, Gemma **46/50**, and Claude **45/50**. All three averaged **second place** by preference rank. Recorded editing effort had a clearer spread, with **3 minutes for OpenAI, 12 for Gemma, and 17 for Claude**.

- **Week 2.** Claude led on preference and scored 5/5 for writing, relevance, readability and factual accuracy. Your note flagged cleanup and checks still to do. You gave OpenAI the highest research score and recorded zero editing minutes, yet ranked it third. The scorecard gives no reason for that ranking. Gemma needed working references and blog formatting. [Week 2 scorecard](/Users/rickymoorhouse/.rookery-bakeoff/week-2/review/scores.json)
- **Week 3.** You liked OpenAI’s clarity and structure and wanted to edit out its academic tone. Gemma also read clearly to you, but needed better links and more on how to put the idea into practice. Claude’s worked example landed well, while reliance on partial sources and awkward references to you drove more review and editing. [Week 3 scorecard](/Users/rickymoorhouse/.rookery-bakeoff/week-3/review/scores.json)

You correctly guessed **all three week 3 identities** in your notes, citing phrasing, citation formatting and how the drafts referred to you. By week 3 the writing itself gave you reliable clues. That limits the strength of the blind comparison and shows which differences you notice in routine editorial work.

## Tokens, time and cost

| Week | Model | Input tokens | Output tokens | Model + Parallel time | Estimated API cost |
|---|---|---:|---:|---:|---:|
| 2 | GPT‑6.2 Sol | 20,109 | 2,953 | 1m 33s | $0.0768 |
| 2 | Claude Sonnet 5.5, successful attempt | 29,616 | 8,314 | 1m 09s | $0.1424 |
| 2 | Claude Sonnet 5.5, two failed attempts | 54,851 | 9,601 | 1m 25s | $0.2057 |
| 2 | Gemma 4 E4B Q8 | 11,229 | 4,321 | 3m 19s | $0 |
| 3 | GPT‑6.2 Sol | 19,237 | 2,472 | 1m 33s | $0.0699 |
| 3 | Claude Sonnet 5.5 | 29,617 | 8,483 | 1m 13s | $0.1441 |
| 3 | Gemma 4 E4B Q8 | 13,562 | 6,862 | 5m 23s | $0 |

- **OpenAI cost about $0.147 for two completed drafts.** The ledger estimated $0.133 because it priced cache-write tokens as ordinary input. I repriced the 27,556 reported 30-minute cache-write tokens at OpenAI’s published $2.50 per million in place of the $2 ordinary input rate. [GPT‑6.2 Sol pricing](https://developers.openai.com/api/docs/models/gpt-6.2-sol) · [OpenAI cache billing](https://developers.openai.com/api/docs/guides/prompt-caching)
- **Claude cost about $0.492 across the two weeks**, including $0.206 in failed week 2 attempts. Its two successful drafts cost $0.286 combined. Once the research budget was raised, Claude’s successful attempts were faster than OpenAI’s on both topics, even though Claude reported substantially more output tokens. [Claude Sonnet 5.5 pricing](https://platform.claude.com/docs/en/models/sonnet-5-5/overview)
- **Gemma had zero inference API spend** and took about 8m 42s across its two drafts. That excludes electricity and hardware costs. Parallel reported zero charges for the logged calls across all entrants.

Total estimated generation and research API spend was **$0.639** for the two scored weeks, including retries. These are estimates based on reported usage and published rates. Timing sums model and Parallel calls and excludes dependency installation, Astro validation, gaps between retries, and review. Token counts include the providers’ reported reasoning or completion tokens where applicable, and each provider uses its own tokenizer. [Week 2 ledger](/Users/rickymoorhouse/.rookery-bakeoff/week-2/private/ledger.json) · [Week 3 ledger](/Users/rickymoorhouse/.rookery-bakeoff/week-3/private/ledger.json)

Claude hit week 2’s 4,096-token research cap twice, and its winning draft came from a retry with a 12,000-token cap. Week 3 used 12,000 for all three models and is the cleaner comparison on that dimension. The shared source pack and Parallel access gave each entrant the same starting conditions, while their independent queries produced different evidence.

## Follow-up comparison with the model reviews

| Reviewer | Week 2 preference | Week 3 preference |
|---|---|---|
| **You** | Claude → Gemma → OpenAI | OpenAI → Gemma → Claude |
| **Claude** | Claude → OpenAI → Gemma | OpenAI → Claude → Gemma |
| **Codex** | OpenAI → Claude → Gemma | OpenAI → Claude → Gemma |
| **Gemma** | Gemma → Claude → OpenAI | Gemma first among the four files it reviewed. The other three were from week 2. |

**Claude matched your winner both weeks.** It gave the week 2 Claude draft credit for its MCP protocol detail and the week 3 OpenAI draft credit for the distinction between improving the API estate and deciding which operations to expose to agents. It ranked Gemma last both times, putting more weight than you did on citation quality, worked examples and adherence to the voice guide.

**Codex was the most consistent source of concrete revision notes.** It ranked the OpenAI draft first both weeks and agreed with your week 3 winner. Its week 2 notes questioned the exact AWS case-study figures and suggested using dedicated test credentials that reproduce production permissions. In week 3 it explained how to tighten the proposed maintenance trial and which claims in the Claude draft needed qualification or verification.

**Gemma’s reviews are weaker evidence for ranking.** In week 2 it gave every draft 1/5 on every quality dimension, despite positive comments and distinct ranks. In week 3 it reviewed one current draft and three previous-week drafts, omitting both hosted week 3 entries. Gemma ranked its own draft first in both files, Codex ranked the OpenAI entry first both weeks, and Claude favoured its own entry in week 2 before preferring OpenAI in week 3. Two topics and an incomplete review set give limited evidence of self-preference. [Week 2 model reviews](/Users/rickymoorhouse/.rookery-bakeoff/week-2/review) · [Week 3 model reviews](/Users/rickymoorhouse/.rookery-bakeoff/week-3/review)

For the weekly workflow, I’d use **OpenAI for the first draft**, keep **Claude available for protocol-heavy pieces or a second editorial pass**, and use the model reviews to surface claims and citations for you to check. At these prices, the practical difference is how much editing and verification each draft leaves you with. Gemma’s zero API cost is real, but this E4B configuration took longer and left more sourcing and formatting work in both weeks.
