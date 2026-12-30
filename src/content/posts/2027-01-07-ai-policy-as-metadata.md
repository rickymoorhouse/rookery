---
title: "AI Policy as Metadata: Should Contracts Carry Safety Requirements?"
description: "As agents become more complex, externalizing security and risk policies into API contracts—not just documentation—is necessary for automated governance."
pubDate: 2027-01-07
tags: ["apis", "ai", "governance"]
social: "We are moving beyond simple schemas. Should OpenAPI, MCP, and Arazzo carry built-in policy flags like 'returns untrusted text' or 'requires approval' directly in the contract? #AI #APIGovernance"
draft: false
---

As agents consume APIs, the burden of risk management shifts from runtime enforcement to contract definition. The argument here is that key policy concerns—such as whether an API returns untrusted text, requires human approval for execution, or necessitates delegated identity—should become first-class, machine-readable metadata within the API definition itself, rather than being left to external gateways or documentation.

The current model is insufficient because it treats policy as an afterthought. An API specification (OpenAPI, MCP, etc.) describes *what* the service does. It currently fails to describe *how* the service's data or operations should be treated by a sophisticated consumer like an agent.

Consider an API that retrieves a summary from a public forum. The data is technically valid JSON, but it is text scraped from user comments—it is untrusted input. An agent might use this output to construct a follow-up prompt, potentially leading to prompt injection if the text is hostile or malformed. In the current system, the API provider documents this risk in prose, and the agent host must implement a complex heuristic filter. If that filter is missed or bypassed, the risk materialises.

If the contract itself contained a field, say `risk: { untrustedContent: true }`, the agent runtime, the gateway, or the policy engine could immediately know to treat the payload as untrusted input, triggering defensive measures like sandboxing or sanitisation *before* the LLM processes it. This shifts the responsibility for safety from a brittle runtime guardrail to a declarative property of the service being consumed.

This idea extends beyond content safety. Imagine an operation that performs a critical business action, like initiating a funds transfer. The operation might succeed technically, but policy demands human sign-off. Instead of relying on the agent's implementation knowing to poll a secondary approval service, the API definition could declare `policy: { requiresApproval: true, requiredRole: "FinanceManager" }`. This declarative signal allows the gateway to intercept the call and present the correct approval dialogue, regardless of the calling agent's specific code. This mirrors the principle seen in services like Google Workspace where explicit per-call approval is required, but makes that requirement part of the published service contract.

Of course, this introduces significant complexity. The primary counter-argument is that injecting policy into schemas risks bloating definitions and creating a "policy spaghetti" where every API is burdened with every possible governance constraint. Furthermore, who owns the metadata? The API provider might know the service is high-risk, but the consuming agent host might have a different risk tolerance or regulatory domain. If we mandate fields, we risk making standards prescriptive rather than descriptive.

The solution, I think, lies in distinguishing between *system policy* and *operational policy*. System policy (like schema shape or authentication method) belongs in the contract. Operational policy (like "this data is likely adversarial," or "this action requires an approval from a user in the calling context's domain") should be introduced as optional, extensible metadata blocks, perhaps using an agreed-upon extension mechanism like OpenAPI extensions (`x-`). This allows providers to declare risks they know about, while allowing hosts to interpret those risks based on their own local compliance needs.

If we move policy into the metadata, we move governance from reactive detection to proactive constraint. The question I'm still chewing on is this: when a contract *claims* it requires approval, who is the definitive source of truth for that claim—the API provider, or the consuming agent host that ultimately enforces it?

</src/content/posts/2027-01-07-ai-policy-as-metadata.md>
