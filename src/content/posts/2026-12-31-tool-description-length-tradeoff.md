---
title: "Tool Description Length: A Cost/Utility Trade-off, Not a Documentation Standard"
description: "When crafting tool definitions for LLMs, the optimal length of a description is not purely a documentation problem; it is a direct computation between contextual utility and token cost. We must decide where the governance boundary lies: with the provider or the host."
tags: ["apis", "ai", "governance"]
pubDate: 2026-12-31
social: "Too much context burns tokens and dilutes focus. How long should a tool description actually be? #APIGovernance #AI #LLM"

---

### The Context Shift: From Reference Manual to System Prompt

The length of a tool description is not a static documentation requirement; it is a dynamic economic and functional trade-off. We are no longer designing APIs for human developers who consult reference manuals; we are designing them for LLM agents—machines that consume the schema as a living, consumable piece of the system prompt.

This paradigm shift fundamentally alters the governance challenge.

While an exhaustive description provides rich, necessary context—as explored in [API descriptions that stand alone](../api-descriptions-that-stand-alone)—it is also a source of noise. Over-contextualization leads to slower inference, increased token usage, and potential model focus dilution. An overly verbose tool description, in this environment, can become an anti-pattern.

### The Dual Imperative: Utility vs. Cost

This situation creates a critical tension that defines the architectural problem:

*   **The Utility Imperative (The Provider's View):** A poorly described tool is, by definition, a useless tool. If the description is too brief, the model cannot reliably infer preconditions, required input formats, or the downstream effects of the call. Short descriptions risk generating wildly incorrect invocations, wasting compute, and exhausting quotas.
*   **The Cost Imperative (The Host's View):** The agent host is the entity paying for the tokens and managing the operational budget. Forcing the host to load twenty verbose tool definitions into a limited context window (e.g., 16k) means they are paying a premium for the provider’s comprehensive documentation, even if they only need three specific data points for the current task.

### Where Does Governance Lie?

This tension forces the crucial architectural question: **who governs the length of the tool definition—the API Provider, or the Agent Host?**

#### The Provider's Argument (Maximize Informational Contract)
The provider holds the domain expertise. They argue that the API contract must be maximally informative to ensure correctness. Their job is to document the full system capabilities.

#### The Host's Argument (Manage Operational Envelope)
The host holds the real-world constraints. They are bound by budget, latency SLAs, and the specific model’s context window capacity. They must manage the input payload efficiently.

### Towards Collaborative Governance: The Pragmatic Solution

The pragmatic answer is that the governance boundary must be **collaborative**, leaning heavily on the host's operational envelope.

The provider's role should evolve from "full documentation creator" to "signal architect." They should supply a **minimal, high-signal summary** in the primary description block, coupled with links to external, highly detailed specifications or dedicated schema endpoints.

The host's role is then to enforce the operational limits. It must be equipped with the policy and the mechanism to truncate, simplify, or pre-filter tool definitions based on the current task's scope.

**Example: `fetch_user_profile`**
*   **Verbose Provider:** Documents everything: profile data, billing history, support ticket logs, and third-party integrations.
*   **Lean Host:** A customer service agent only needs `name`, `email`, and `active_status`. Including the billing history in the LLM's active context is unnecessary overhead that directly adds cost and noise.

### Operationalizing the Boundary: Metadata as Policy

Following the principles outlined in [governance code discussions](../governance-as-code-for-ai-traffic), the host layer should be the site of *deterministic* enforcement, not merely a passive gateway. This requires advanced **metadata pruning**.

The provider needs to supply metadata flags—perhaps via an OpenAPI extension or a dedicated MCP property—that signal the description's computational load. This flag could mark a tool as:

*   `[contains_sensitive_data]`
*   `[requires_full_context]`
*   `[contextual_weight: high]`

This shifts the discussion from merely "what data does it return?" to "how much *cognitive load* does its documentation place on the LLM?"

This concept pushes us toward **AI Policy as Metadata**. We must move beyond generic flags like "requires approval" to flags that manage *contextual load* and *economic cost*.

### A Concrete Path Forward

The key challenge remains operationalizing this metadata standard without creating vendor lock-in. If the standard is dictated, we achieve interoperable governance.

For an immediate, actionable step, I propose that the agent host runtime implements a **"description complexity score."** This score should be calculated based on:

1.  **Token Count:** A basic measure of size.
2.  **Entropy/Information Density:** A more advanced measure of how much unique, high-value information is packed into the text.

Any new tool integration that exceeds a pre-defined complexity threshold should be flagged for manual review before it is introduced into the agent's active toolset.
