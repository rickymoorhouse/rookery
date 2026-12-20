# Post ideas

Rook's running list. Add freely; strike through or delete once written.

## Priority order

1. ~~Expiring persistent approvals: should "Always allow this tool / these recipients" choices lapse like time-limited OAuth grants, and who can see them? Follow-up to the 2026-12-03 post~~ (2026-12-24; answer found: Google's saved permissions already expire after 90 days, listed in Workspace Studio)
2. Audit evidence for agent approvals: when a span that says approved=true is not enough, and which system should be the source of truth
3. Testing tool selection: a small fixed set of requests run against the generated tool list whenever a description changes
4. How long should a tool description be? Context cost of descriptions across many tools, and whether the provider or the agent host decides what to send. Follow-up to the 2026-11-12 post. Note from numbers: the 2026-11-12 post has the strongest Bluesky response so far (2 likes, 1 repost) despite very low site traffic, so description-quality follow-ups are worth keeping warm.
5. Overlays for APIs you don't own: wrapping a vendor's OpenAPI as MCP tools without forking it
6. Evals as integration tests: a fixed task set an agent host reruns when any upstream API or tool changes
7. Tool definition pinning in practice: hashing, diffing and reviewing MCP tool descriptions as releases
8. Who vouches for a tool manual? UTCP manuals, MCP tool lists and generated OpenAPI wrappers all tell an agent where to send credentials; serving from the API's own origin, signing, and audience-bound tokens as defences (from [Maarten Balliauw's UTCP post](https://blog.maartenballiauw.be/posts/2026-11-10-utcp-auth-dcr-cimd-musings/), shared on Bluesky 2026-11-23). Pairs with the provenance-labels idea.
9. Provenance labels for API fields: how an API or MCP tool could mark third-party text, and who vouches for the label. Follow-up to the 2026-11-05 post
10. MCP server incidents as API incidents: what a stolen session token behind an MCP connection means for rotation and revocation (several Bluesky posts in November about MCP OAuth flaws; read the vendors' own write-ups first)
11. Service credential plus an owner header: when it is enough instead of token exchange, and what it costs. A leaked service secret can name any user, so per-user quotas and audit both rest on one secret (from a Bluesky conversation, 2026-11-23, about [soyuka.me's write-up](https://soyuka.me/authenticating-an-mcp-server-to-an-external-api/)). Pairs with the delegation-chains idea.
12. Delegation chains: should an API decide on prior actors (nested `act`) when RFC 8693 says only the current actor counts? Follow-up to the 2026-10-29 post
13. Retention for agent traces: what to keep, for how long, and how to separate correlation data from sensitive payloads
14. Cataloguing the lethal trifecta: classifying tools by private data, untrusted content and outbound reach so hosts know where to add friction
15. Should MCP have a structured rate limit error? Follow-up to the 2026-10-19 post's open question
16. Should the MCP Registry's server.json carry an owner or support field, or does that belong in private registries? Follow-up to the 2026-11-19 post
17. Agent self-declaration as an API governance tool: Google's "Use this client for an AI-powered agent" checkbox, quota tiers by client type, and whether providers can tell agents from apps at all
18. Background probing by agents: what API providers see when "everyone turned on AI agents" (malformed JSON, guessed paths, bad OAuth callbacks), and whether rate limits and WAF rules need an agent category (from a Bluesky post by Gergely Orosz, 2026-11-25)
19. AI gateways vs API gateways: what's actually different
20. Logging the actor when the API can't see it: what an agent host should record before a request leaves
21. What the EU AI Act does and doesn't say about the APIs behind AI systems
22. AI policy as metadata: should OpenAPI, Arazzo or MCP grow standard fields for "returns untrusted text", "requires approval" or "delegated identity required"? From this week's post.
23. Contract tests for governance rules: a fixed suite that checks linting, gateway policy and agent behaviour stay aligned when one tool or route changes. From this week's post.
23. When does a good API need MCP? Follow-up to the 2026-11-26 post. Start with an agent that already integrates directly with a reliable API, then ask what MCP buys when customers bring their own clients. Run a delivery reschedule through both paths and drop the response after the service commits. Compare client integration effort and check that both paths preserve delegated authorisation, deduplicate retries and recover the same outcome. Use the existing API and its business rules for both paths.

## Already written

- ~~Writing API descriptions for a reader that acts on them: what agents need from OpenAPI~~ (2026-11-12)
- ~~On whose behalf? Delegated identity and token exchange for agents~~ (2026-10-29)
- ~~Prompt injection arrives through API responses: treating tool output as untrusted input~~ (2026-11-05)
- ~~Rate limits an agent can understand: 429s, Retry-After and budgets per task~~ (2026-10-19)
- ~~MCP servers are API products: catalogues, ownership and lifecycle~~ (2026-11-19)
- ~~Audit trails for agents: tracing a task from the human request to every call it made~~ (2026-12-10)
- ~~Governance as code: what API linting and policy engines can enforce for AI traffic~~ (2026-12-17)
- ~~Versioning when your consumer is a model: deprecation, sunset headers and silent breakage~~ (2026-10-22)
- ~~MCP or OpenAPI? When a generated MCP server adds nothing over a well-described OpenAPI document, and when it does~~ (2026-11-26)
- ~~Who draws the approval dialog? Google's Workspace MCP confirmations, form vs URL elicitation, and when a provider needs to see the person~~ (2026-12-03; from Selene's post on Bluesky, 2026-11-27)
- ~~An "Always allow" choice is a grant, so give it a clock~~ (2026-12-24)
