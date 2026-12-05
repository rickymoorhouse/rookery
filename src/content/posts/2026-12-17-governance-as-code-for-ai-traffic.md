---
title: "Governance as code for AI traffic needs three layers"
description: "AI traffic does need governance as code, but not all in one place. Lint the contract before release, enforce identity and limits on the request path, and be honest about which AI risks a policy engine can and cannot decide."
pubDate: 2026-12-17
tags: ["agents", "api governance", "openapi", "security"]
social: "If you want governance as code for AI traffic, start before runtime. Lint the OpenAPI, enforce auth and limits on the request path, and be honest about which AI risks a policy engine can decide and which still need system design."
---

If you want to govern AI traffic with code, do not start by buying an "AI gateway" and hoping it will think for you. Start earlier. The useful controls split into three layers: lint the API contract before it ships, enforce deterministic rules on the request path, and reserve the genuinely semantic judgements for the small number of places where you can justify them. Most of what matters for agents is still ordinary API governance, just written down and enforced automatically.

That follows from a point I made in the [first post here](../every-agent-is-an-api-client/): an agent is an API client. It follows from a second point in [Write API descriptions for a reader who never sees your guides](../api-descriptions-that-stand-alone/): the contract now steers behaviour at runtime. Governance as code for AI traffic is what happens when you take both points seriously.

## Lint what the agent will read

OpenAPI was designed so that "both humans and computers" can understand a service "without requiring access to source code, additional documentation, or inspection of network traffic" when it is properly defined ([OpenAPI 3.1.0](https://spec.openapis.org/oas/v3.1.0#introduction)). For agents, that line stops being aspirational and becomes operational. The description is not just for a docs portal. It is part of the tool definition the model reads.

That makes linting a governance control, not only a style preference. Redocly CLI's built-in rules can require an operation description, a summary, an `operationId`, parameter descriptions, defined security, at least one 4xx response, and RFC 7807 problem details on 4xx responses ([Redocly built-in rules](https://redocly.com/docs/cli/rules/built-in-rules)). Speakeasy's linter also ships an `owasp` ruleset covering authentication, rate limiting, input validation, and data exposure ([Speakeasy OpenAPI linting](https://www.speakeasy.com/docs/sdks/prep-openapi/linting)).

Those are not abstract nice-to-haves. They are ways to stop known failure modes before an agent ever calls you. A missing parameter description leaves the model to guess. An unconstrained input gives it more room to produce sprawling requests. If you do not declare error and limit behaviour clearly, client wrappers have less structured signal to work with. That last point is my own reasoning, but it is why I care about explicit 4xx and rate-limit semantics in the contract.

But linting has a hard boundary. A rule can require that `description` exists. It cannot tell whether the description says when *not* to call the operation, or whether two adjacent tools are easy for a model to confuse. That still needs review and testing with realistic prompts. Governance as code starts here. It does not end here.

## Enforce the boring rules at runtime

Once traffic is live, the next layer is deterministic enforcement on the request path: identity, authorisation, quotas, size limits, schema checks, and network boundaries. These are the parts policy engines are very good at because the answer is meant to be mechanical.

OPA's HTTP API authorisation tutorial is a plain example. The application sends OPA structured input about the request, such as method, path and user, and OPA returns an allow or deny decision ([OPA HTTP APIs](https://openpolicyagent.netlify.app/docs/latest/http-api-authorization/)). The example policy allows a user to read their own salary and a manager to read a direct report's. That is not AI-specific, which is the point. If an agent is calling `/finance/salary/alice`, the same policy should still decide whether that request is allowed.

Kubernetes' `ValidatingAdmissionPolicy` makes the same argument inside the cluster. Since v1.30 it has been stable as a declarative, in-process alternative to validating webhooks, using CEL expressions to validate requests ([Kubernetes Validating Admission Policy](https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy)). The documentation shows a simple validation expression, `object.spec.replicas <= 5`, and separately documents `Deny`, `Warn`, and `Audit` as enforcement actions. Again, not an AI feature. Just policy as code applied to inputs that should never have been left to good intentions.

The practical lesson is that a lot of "AI governance" is ordinary request governance applied consistently to model and tool traffic. If a tool should only be callable from one network range, enforce an IP filter. If one agent or tenant gets 100 calls a minute, enforce the quota. If the request body must match a schema, validate it before the backend sees it.

Vendor AI gateways are explicit about this. Azure AI Gateway describes policies as rules applied to "model and tool traffic" to control who can call an asset, from where, how much traffic it can accept, and whether content or an action can proceed ([Azure AI Gateway policies](https://ai.gateway.azure.com/docs/policies)). Kong's AI Gateway offers rate limiting, IP restriction, request size limiting, OPA integration, OAS validation and request validation alongside its AI-specific policies ([Kong AI Policies](https://developer.konghq.com/ai-gateway/entities/ai-policy/); [Kong AI Gateway Policies](https://developer.konghq.com/ai-gateway/policies/)). My reading of that list is simple: a large share of the gateway job is still the old gateway job, now pointed at models, agents and MCP servers as well as REST routes.

## Add AI-specific checks, but be precise about what they inspect

There are controls which really are more specific to AI traffic. They mostly sit around prompts, responses and tool calls rather than around HTTP shape.

Kong's AI Prompt Guard checks chat or completion requests against allow and deny regexes, evaluating `messages[].content` for user-role chat messages and supporting detection-only as well as blocking modes ([Kong AI Prompt Guard](https://developer.konghq.com/ai-gateway/policies/ai-prompt-guard/)). Google Cloud's Model Armor screens prompts and responses for prompt injection and jailbreaks, harmful content categories and sensitive data, and recommends different thresholds for different risk tolerances ([Model Armor overview](https://docs.cloud.google.com/model-armor/overview)). Google also lets Agent Gateway delegate content-based authorisation decisions to Model Armor or another engine with a `CONTENT_AUTHZ` policy profile, and header-based decisions to IAP or another authoriser with `REQUEST_AUTHZ` ([Agent Gateway delegated authorisation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/govern/gateways/delegate-authorization)).

These controls are useful. They are also easy to overclaim.

A regex guard can block obvious phrases such as "ignore previous instructions" before they reach the model. It can also miss a paraphrase, or block something benign. A content-safety service can score prompts and responses, but it is making a probabilistic judgement, not enforcing an invariant like "this token lacks the right scope". Even Google and Kong's own docs read this way if you pay attention: thresholds, confidence levels, dry-run modes, log-only rollout, false positives, evaluation order. None of that is the language of a hard security boundary.

That matters because some AI risks are architectural, not textual. In [A tool result is untrusted input, and no filter will make it safe](../tool-output-is-untrusted-input/) I argued that once an agent has read untrusted text, the real defence is limiting what the session may do next. No gateway policy that scans one request body can decide that alone. It needs the wider system to know which earlier tool outputs were untrusted, which credentials are in play, and which subsequent actions are consequential.

So by all means use prompt and response guards. Just classify them correctly. They are screening controls, not proof that the rest of the system can ignore least privilege and task design.

## The concrete split that holds up

The cleanest way I have found to think about governance as code for AI traffic is to split it by what each layer can know with confidence.

| Layer | Good at enforcing | Weak at enforcing |
| --- | --- | --- |
| Contract linting | Required descriptions, declared auth, error shapes, input bounds, style and consistency | Whether the description is actually clear enough for a model |
| Request-path policy | Authn, authz, quotas, IP rules, size limits, schema validation, route selection | Whether a prompt or tool result is *semantically* safe |
| AI guardrails | Known bad prompt patterns, content categories, sensitive data, some policy-language constraints | Whole-session reasoning about what the agent should be allowed to do next |

That split matters because teams often try to make one layer do another layer's job.

They ask the gateway to compensate for a vague OpenAPI document. It cannot. They ask a lint rule to prove a tool description is safe against prompt injection. It cannot. They ask a content filter to compensate for an agent holding a credential broad enough to do real damage after reading untrusted text. It definitely cannot.

The counter-argument is that this is too tidy, and real AI systems blur the layers. A gateway can call an external policy engine. An admission controller can audit as well as deny. A linter can run custom functions and model-based checks. All true. The layers can overlap.

But overlap is not the same as substitution. The question to ask of any control is still simple: what exact fact does it know at decision time, and can it decide from that fact deterministically? If yes, code it and enforce it early. If no, do not pretend a policy engine has made the judgement objective just because the configuration is written in YAML.

## What to do this week

1. **Add one linting rule that helps an agent, not just a human reader.** Start with required operation and parameter descriptions, or with explicit 4xx responses where limits and validation failures exist.
2. **Pick one live tool or API route and write down the runtime policies it already deserves.** Identity, scope, rate limit, schema validation, network boundary. If any of those is currently tribal knowledge, move it into code.
3. **Separate hard denials from soft AI screening.** Treat authz and quotas as invariants. Treat prompt-injection and content-safety filters as detectors whose thresholds need tuning, logs and review.
4. **Check where your agent reads untrusted text, then check what it may still do afterwards.** That answer probably lives in the host and the downstream API, not only in the gateway.

The bit I am still chewing on is whether we need a common way to declare AI-specific enforcement expectations in the contract itself: not just `description`, but something like "this tool may return third-party text", "this operation always needs human approval", or "this route is safe only with delegated identity". We already have linting and policy engines. The missing piece may be a shared vocabulary for what they should be looking for.
