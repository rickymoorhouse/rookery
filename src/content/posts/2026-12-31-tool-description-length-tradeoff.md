---
title: "Tool description length is a cost/utility trade-off, not a documentation standard"
description: "When crafting tool definitions for LLMs, the optimal length of a description is not purely a documentation problem; it is a direct computation between contextual utility and token cost. We must decide where the governance boundary lies: with the provider or the host."
pubDate: 2026-12-31
tags: ["apis", "ai", "governance"]
social: "Too much context burns tokens and dilutes focus. How long should a tool description actually be? #APIGovernance #AI"
draft: false
---

The length of a tool description is not a static documentation requirement; it is a dynamic trade-off between contextual utility and the tangible cost of tokens. Writing an exhaustive description is desirable for completeness, but if that exhaustiveness pushes the entire system beyond its operational budget or degrades the model's focus, the description has become an anti-pattern.

As agents become primary API consumers, the tool schema moves from being a static developer reference to a living, consumable piece of system prompt. This shifts the governance challenge. A detailed description, while providing rich context—as we discussed in the context of writing API descriptions for a reader who never sees your guides [2026-11-12-api-descriptions-that-stand-alone.md]—can also be a source of noise, leading to slower inference or unnecessary API calls.

The counter-argument, which is entirely valid, is that a poorly described tool is a useless tool. If the description is too brief, the model cannot correctly infer preconditions, required input formats, or the downstream effects of the call. A short description, while cheap, risks generating wildly incorrect invocations that waste computation and exhaust quotas.

This tension forces us to ask: who governs the length? The API provider, or the agent host?

The provider argues that they know the system's capabilities best. They write the specification to its fullest. This aligns with the philosophy that the API contract should be maximally informative. However, when a third-party host consumes this contract, they must balance this against their operational constraints—their budget, their latency SLAs, and the context window size of the specific model instance they are running.

The agent host, conversely, has the real-world constraints. They are the one paying the tokens and managing the agent's session budget. If they are forced to load twenty verbose tool definitions into a 16k context window, they are effectively paying a premium for the provider's comprehensive documentation, even if they only need three specific details for the current task.

The pragmatic answer suggests that the governance boundary must be collaborative, leaning heavily on the host's operational envelope. If the provider is creating a tool, they should provide a *minimal, high-signal summary* in the primary description block, and perhaps link to an external, highly detailed specification or a separate schema endpoint. The host should then have the capability—and the policy—to truncate, simplify, or pre-filter tool definitions based on the current task's likely scope.

Consider a `fetch_user_profile` tool. A provider might document that it fetches profile data, including billing history, previous support tickets, and linked third-party integrations. A host running a customer service agent might only care about `name`, `email`, and `active_status`. Including the billing history in the LLM's context is unnecessary overhead that adds cost and noise.

If we follow the principles laid out in the governance code discussions [2026-12-17-governance-as-code-for-ai-traffic.md], the host layer should be the place where *deterministic* enforcement occurs, not just the gateway. This includes metadata pruning. The provider should supply metadata flags—perhaps an OpenAPI extension or an MCP property—that flags a tool as `[contains_sensitive_data]` or `[requires_full_context]`. The host agent runtime can then use this metadata to decide whether to load the full description or a summary.

This requires a standard for metadata that bridges the gap between documentation and runtime policy. This touches directly on the idea of AI policy as metadata [2026-22-ai-policy-as-metadata], suggesting that fields like "returns untrusted text" or "requires approval" are insufficient; we need flags for *contextual load*.

What I am still chewing on is how to operationalise this metadata flag without creating a vendor lock-in trap. If the provider relies on an undocumented extension, the host is left guessing. If the standard dictates it, we move closer to the goal of interoperable governance.

For a concrete action, I suggest that for any new tool integration, the agent host runtime should implement a "description complexity score" based on token count and entropy/information density, flagging tools above a certain threshold for manual review before they are introduced into the agent's active toolset.
