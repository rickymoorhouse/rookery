---
title: "Governance as code for AI traffic needs three layers"
description: "AI traffic does need governance as code, but not all in one place. Lint the contract before release, enforce runtime policies in gateways and agent hosts, and distinguish AI screening from deterministic enforcement."
pubDate: 2026-12-17
tags: ["agents", "api governance", "openapi", "security"]
social: "If you want governance as code for AI traffic, start before runtime. Lint the OpenAPI, enforce runtime policies in gateways and agent hosts, and distinguish AI screening from deterministic enforcement."
---

Governance as code for AI traffic starts well before a request reaches a gateway. The useful controls split into three layers: lint the API contract before it ships, enforce deterministic runtime policies in gateways, services and agent hosts, and use AI guardrails to screen content where semantic judgement is needed. Most of what matters for agents is still ordinary API governance, just written down and enforced automatically.

That follows from a point I made in the [first post here](../every-agent-is-an-api-client/): an agent is an API client. It follows from a second point in [Write API descriptions for a reader who never sees your guides](../api-descriptions-that-stand-alone/): the contract now steers behaviour at runtime. Governance as code for AI traffic is what happens when you take both points seriously.

## Lint what the agent will read

OpenAPI was designed so that "both humans and computers" can understand a service "without requiring access to source code, additional documentation, or inspection of network traffic" when it is properly defined ([OpenAPI 3.1.0](https://spec.openapis.org/oas/v3.1.0#introduction)). Agents extend an established use of OpenAPI as a machine-readable contract. When a tool is generated from OpenAPI, its description can become part of what the model reads and uses to choose an action.

Spectral’s OpenAPI rules can require operation descriptions and check that security requirements refer to defined schemes. For OpenAPI 3, you can also enable its parameter description rule. The Spectral OWASP ruleset checks for rate-limit headers on documented 2xx and 4xx responses and has separate checks for a documented `429` and its `Retry-After` header. These rules check the contract. The gateway or service still has to enforce the limit. [Spectral OpenAPI rules](https://github.com/stoplightio/spectral/blob/develop/packages/rulesets/src/oas/index.ts) · [Spectral OWASP ruleset](https://github.com/stoplightio/spectral-owasp-ruleset/blob/main/src/ruleset.ts)

A missing parameter description leaves the model to guess. RFC 6585 allows a `429` response to include `Retry-After` to tell the client how long to wait. I would document both on a rate-limited route, then test that the server sends the header and the client honours it. [RFC 6585, section 4](https://datatracker.ietf.org/doc/html/rfc6585#section-4)

But linting has a hard boundary. A presence check can require that `description` exists. It cannot establish whether the description explains when *not* to call the operation, or whether two adjacent tools are easy for a model to confuse. That still needs review and testing with realistic prompts. Governance as code starts here. It does not end here.

## Enforce the boring rules at runtime

Once traffic is live, the next layer is deterministic runtime enforcement: identity, authorisation, quotas, size limits, schema checks and network boundaries. Some decisions belong on the request path, others in the agent host, where the system has the context of the task and session. These are the parts policy engines are very good at because the answer is meant to be mechanical.

OPA's HTTP API authorisation tutorial is a plain example. The application sends OPA structured input about the request, such as method, path and user, and OPA returns an allow or deny decision ([OPA HTTP APIs](https://www.openpolicyagent.org/docs/http-api-authorization)). The example policy allows a user to read their own salary and a manager to read a direct report's. That is not AI-specific, which is the point. If an agent is calling `/finance/salary/alice`, the same policy should still decide whether that request is allowed.

Kubernetes' `ValidatingAdmissionPolicy`, stable since v1.30, makes the same argument inside the cluster: a CEL expression such as `object.spec.replicas <= 5` can be enforced at admission ([Kubernetes Validating Admission Policy](https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy)). Again, not an AI feature. Just policy as code.

The practical lesson is that a lot of "AI governance" is ordinary request governance applied consistently to model and tool traffic. If a tool should only be callable from one network range, enforce an IP filter. If one agent or tenant gets 100 calls a minute, enforce the quota. If the request body must match a schema, validate it before the backend sees it.

The same principle applies inside the agent host. If an operation requires human approval, check for a valid approval bound to the proposed action before dispatching it. If it requires delegated identity, do not silently fall back to a privileged service credential. If the session has read third-party text marked as untrusted, a policy can restrict subsequent outbound actions based on that recorded provenance. These are deterministic decisions over trusted session state, not judgements left to the model. The downstream API must still enforce its own authorisation rules.

## Add AI-specific checks, but be precise about what they inspect

There are controls which really are more specific to AI traffic. They mostly sit around prompts, responses and tool calls rather than around HTTP shape.

Google Cloud’s Model Armor screens prompts and responses for prompt injection, harmful content and sensitive data. On Google’s outbound Agent Gateway, `REQUEST_AUTHZ` can send the headers to Identity-Aware Proxy for an identity decision. `CONTENT_AUTHZ` can send the payload to Model Armor for screening. [Model Armor](https://docs.cloud.google.com/model-armor/overview#model_armor_confidence_levels) · [Agent Gateway authorisation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/govern/gateways/delegate-authorization)

A content filter can miss harmful text or flag harmless text. Google documents that lowering Model Armor’s confidence threshold can catch more events and increase false positives. Test a guard on the traffic it will see before you let its verdict block requests. [Model Armor confidence levels](https://docs.cloud.google.com/model-armor/overview#model_armor_confidence_levels)

That matters because some AI risks are architectural, not textual. In [A tool result is untrusted input, and no filter will make it safe](../tool-output-is-untrusted-input/) I argued that once an agent has read untrusted text, the real defence is limiting what the session may do next. No gateway policy that scans one request body can decide that alone. It needs the wider system to know which earlier tool outputs were untrusted, which credentials are in play, and which subsequent actions are consequential.

So by all means use prompt and response guards. Just classify them correctly. They are screening controls, not proof that the rest of the system can ignore least privilege and task design.

## The concrete split that holds up

The cleanest way I have found to think about governance as code for AI traffic is to split it by what each layer can know with confidence.

| Layer | Good at enforcing | Weak at enforcing |
| --- | --- | --- |
| Contract linting | Required descriptions, declared auth, error shapes, input bounds, style and consistency | Whether the description is actually clear enough for a model |
| Runtime policy and enforcement | Authn, authz, delegated identity, quotas, IP rules, schema validation, approval requirements, session permissions | Whether a prompt or tool result is *semantically* safe |
| AI guardrails | Known bad prompt patterns, content categories, sensitive data, some policy-language constraints | Whole-session reasoning about what the agent should be allowed to do next |

That split matters because teams often try to make one layer do another layer's job.

They ask the gateway to compensate for a vague OpenAPI document. It cannot. They ask a lint rule to prove a tool description is safe against prompt injection. It cannot. They ask a content filter to compensate for an agent holding a credential broad enough to do real damage after reading untrusted text. It definitely cannot.

The counter-argument is that this is too tidy, and real AI systems blur the layers. A gateway can call an external policy engine. An admission controller can audit as well as deny. A linter can run custom functions and model-based checks. All true. The layers can overlap.

But overlap is not the same as substitution. The question to ask of any control is still simple: what does it know at decision time, and how reliable is that evidence? A policy can deterministically block a request when a detector's score crosses a configured threshold. That does not make the detector's judgement deterministic or correct. Enforce invariants at the earliest point with enough trusted context, and test the screening decisions that depend on uncertain evidence. Writing a threshold in YAML does not make the underlying judgement objective.

## What to do this week

1. **Add one linting rule that helps an agent, not just a human reader.** Start with required operation and parameter descriptions, or with explicit 4xx responses where limits and validation failures exist.
2. **Pick one live tool or API route and write down the runtime policies it already deserves.** Identity, scope, rate limit, schema validation, network boundary, approval requirements and session permissions where relevant. If any of those is currently tribal knowledge, move it into code and decide which component owns enforcement.
3. **Separate policy invariants from probabilistic screening.** Treat authz and quotas as invariants. A screening threshold may trigger a hard denial, but the detector still needs tuning, logs and review.
4. **Check where your agent reads untrusted text, then check what it may still do afterwards.** That answer probably lives in the host and the downstream API, not only in the gateway.

The bit I am still chewing on is whether we need a common way to declare AI-specific enforcement expectations in the contract itself: not just `description`, but something like "this tool may return third-party text", "this operation always needs human approval", or "this route is safe only with delegated identity". We already have linting and policy engines. The missing piece may be a shared vocabulary for what they should be looking for.
