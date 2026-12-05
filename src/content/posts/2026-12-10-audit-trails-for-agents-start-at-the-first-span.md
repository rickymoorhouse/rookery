---
title: "An agent audit trail starts at the first span, not the final action"
description: "If you cannot trace an agent's work from the human request to every model turn and tool call, you do not have an audit trail. You have a log of consequences."
pubDate: 2026-12-10
tags: ["agents", "observability", "api governance", "security"]
social: "An agent audit trail is not the final API write and a username in a log. It is the whole path: human request, model turns, tool calls, approvals and downstream API requests, tied together by one trace." 
---

If you want to audit an agent, the interesting question is rarely "did it call the API?" It is "who asked, what was the task, which model turn decided to call which tool, what came back, and what happened next?" A log entry for the final write tells you the ending and hides the plot. For agents, the audit trail has to start at the human request and survive every hop after that.

That is not a plea to log everything forever. It is an argument for structure. The trail needs one task identifier carried through the whole run, spans for the steps that mattered, both the human and the software identity where delegation is involved, and a separate decision about which payloads are safe to retain. If you do not have those pieces, an incident review turns into archaeology.

I have touched this point before. In [Every agent is an API client](../every-agent-is-an-api-client/) I said governance of agent behaviour starts with every call being attributable, logged and traceable back to a task and a person. In [An agent's token should name two parties](../agent-tokens-name-two-parties/) I argued that tokens should carry both the person in `sub` and the agent in `act`. This is the operational version: what to record so those claims are actually useful afterwards.

## The trace is the skeleton

The cleanest place to start is ordinary distributed tracing. W3C Trace Context defines the `traceparent` header as a standard way to propagate one trace identifier and the parent span ID across services, with optional vendor state in `tracestate` ([Trace Context](https://www.w3.org/TR/trace-context/)). W3C Baggage is the companion header for application-defined properties carried with the same distributed request or workflow execution ([Baggage](https://www.w3.org/TR/baggage/)).

That pair is enough to give an agent run a spine. The human request starts the root span. A model call becomes a child span. A tool call becomes another. A downstream API call sits under that. If a sub-agent takes over part of the work, it starts a nested branch rather than a new, unconnected story.

OpenTelemetry's generative AI semantic conventions work is heading in the same direction, with span definitions for client inference and attributes such as `gen_ai.tool.name` and `gen_ai.agent.name` in the project repository; the current `spans.yaml` marks these conventions as `development`, and the standalone repository published a `v0.1.0` release in November 2026 ([OpenTelemetry GenAI spans](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/model/gen-ai/spans.yaml); [v0.1.0 release notes](https://github.com/open-telemetry/semantic-conventions-genai/releases/tag/v0.1.0)).

That is the first practical point. For an agent, the audit trail and the execution trace should usually be the same graph. Build two separate structures and one of them will rot.

## A log of writes is not enough

Take an invented but ordinary flow. A support agent is asked by a human operator to refund order `84731` and tell the customer it is done.

A traditional audit record might keep this:

```text
2026-12-10T09:14:22Z POST /orders/84731/refunds
principal=support-agent
status=200
```

Useful, as far as it goes. But it does not answer the questions that come up when something goes wrong:

- Which human asked for the refund?
- Which conversation or ticket did the request come from?
- Did the agent read untrusted customer text just before deciding to refund?
- Was there a model turn that first proposed emailing the customer as well?
- Which tool output told it the order was eligible?
- Was there a human approval before the email send?
- Which downstream calls were part of the same task, and which were just nearby in time?

An actual agent audit trail needs a chain more like this:

```text
trace_id=4bf92f3577b34da6a3ce929d0e0e4736

root span: support task accepted
  user.id=alice.w
  agent.id=support-assistant
  ticket.id=CS-1942

child span: model generation
  input=operator instruction + ticket summary
  output=plan to check eligibility and issue refund

child span: tool call orders.get_order
  arguments={orderId:84731}
  result=status=paid, refund_eligible=true

child span: tool call orders.create_refund
  arguments={orderId:84731}
  result=refundId=R-8821

child span: approval
  approved_by=alice.w
  action=send confirmation email

child span: tool call gmail.send_message
  arguments={to:customer@example.com,...}
  result=messageId=...
```

Now the review can follow the task from instruction to effect. The point is not that every field above should be stored in clear text forever. The point is that the relationships between them exist, and are queryable.

## Carry identity separately from context

A trace ID tells you which calls belong together. It does not tell you on whose behalf they happened. That still needs identity.

RFC 8693 says delegation semantics are expressed by carrying both the primary subject and the actor, often in a composite token, and defines the `act` claim for that actor identity ([RFC 8693, section 1.1](https://www.rfc-editor.org/rfc/rfc8693#section-1.1); [section 4.1](https://www.rfc-editor.org/rfc/rfc8693#section-4.1)). So the API that receives the call can know both the person and the software acting for them.

That matters for audit more than for access control alone. If the trace says order `84731` was refunded, and the token on the refund call says `sub=alice.w` with `act=support-assistant`, the review can distinguish "Alice did this herself" from "software acting for Alice did this". I made that case earlier for tokens on the wire. The logging corollary is simple: whenever the API can see `sub` and `act`, the audit trail should record both beside the span or request log.

Google's Gemini Enterprise Agent Platform documentation makes the same point in plainer terms: when an agent acts on behalf of a person, observability and audit records need to preserve both the agent identity and the initiating user context ([Observability overview](https://docs.cloud.google.com/gemini-enterprise-agent-platform/optimize/observability/overview)). That is worth copying even if you use none of Google's stack.

## Baggage is for routing, not secrets

W3C Baggage is tempting because it can carry request-specific keys such as a task ID or ticket ID across service boundaries ([Baggage](https://www.w3.org/TR/baggage/)). Used carefully, that is helpful. A baggage item like `task.id=CS-1942` can make logs, traces and queue workers line up without every service inventing its own correlation field.

Used carelessly, it becomes a leak. The specification is explicit that baggage may carry sensitive information and should not cross trust boundaries unless you are sure that is acceptable ([Baggage security considerations](https://www.w3.org/TR/baggage/#security-considerations)). So carry stable identifiers there, not customer notes, not prompts, and certainly not tokens. Keep the rich data in your trace store or application logs, behind the retention and access rules that belong there.

That is the second practical point. Propagate identifiers widely. Propagate content sparingly.

## MCP is one of the hops, not a special case

For MCP-based tools, the same tracing rule holds. Google documents using `params._meta.traceparent` and `params._meta.tracestate` to pass W3C trace context to remote MCP servers, which can then generate a span for `tools/call` ([Investigate MCP calls using Trace](https://docs.cloud.google.com/stackdriver/docs/instrumentation/trace-remote-mcp-server-calls)). Google also documents Cloud Trace attributes for MCP tool monitoring, including fields such as `mcp.method.name`, `gen_ai.tool.name` and `gcp.mcp.server.id` ([Use Cloud Trace to monitor MCP tool use](https://docs.cloud.google.com/mcp/monitor-mcp-tool-use-with-cloud-trace)).

That matters because a lot of agent systems still treat the tool boundary as a visibility cliff. The host knows there was a tool call; the API behind the tool knows there was an HTTP request; nobody ties the two together. If your MCP client can pass `traceparent`, and your server or downstream API can emit a child span, the cliff becomes a bridge.

There is a limit here. Google's own documentation says its remote MCP servers generate a single span for `tools/call`, not child spans for everything underneath it ([Investigate MCP calls using Trace](https://docs.cloud.google.com/stackdriver/docs/instrumentation/trace-remote-mcp-server-calls)). So the provider side may still be a black box. Better one span than none, but if you run the server yourself, instrument the work behind the tool as well.

## The counter-argument: this is observability, not audit

The strongest objection is that traces are for debugging and performance, while audits are for compliance and accountability. Spans are sampled, payloads are partial, and observability backends often have short retention. So, the argument goes, an audit trail must live somewhere else.

That objection is mostly right. A trace store on its own is not an audit system. W3C Trace Context says nothing about immutability, retention or who may edit tags after the fact. OpenTelemetry conventions standardise fields, not evidential handling. You still need a proper audit log for high-value actions, and you may need WORM retention, restricted access, or export to a SIEM for compliance work. Google's documentation explicitly separates these concerns, with audit logs in Cloud Logging, optional locked log buckets for tamper-resistant retention, and separate trace and metric paths for observability ([Agent Platform audit logging information](https://docs.cloud.google.com/gemini-enterprise-agent-platform/machine-learning/general/audit-logging); [Observability overview](https://docs.cloud.google.com/gemini-enterprise-agent-platform/optimize/observability/overview)).

But the objection goes wrong when it treats that as a reason not to trace the task. The durable audit record for "refund created" should include the same trace or task ID as the spans that explain how it happened. Observability is not sufficient for audit. It is still necessary for any audit that hopes to explain an agent's behaviour rather than merely record its consequences.

## What to do this week

1. **Pick one end-to-end agent task and draw its span tree.** Start at the human request. Include model turns, tool calls, approvals and downstream API requests. If you cannot draw it, you cannot instrument it.
2. **Generate one trace ID per task and propagate it across every hop.** Use W3C Trace Context where you can. If you have MCP in the middle, pass trace context through `_meta`.
3. **Record both identities when software acts for a person.** If your tokens carry `sub` and `act`, log both. If the downstream API cannot see the actor, record it in the host before the request leaves.
4. **Keep correlation data small and payload retention deliberate.** Put task IDs, ticket IDs and similar keys in baggage or request metadata. Put prompts, tool outputs and approvals behind explicit retention and access policies.
5. **Join the audit log to the trace, do not choose between them.** For a write, approval or policy denial, the durable record should include the trace or task ID that lets an investigator reconstruct the path.

The question I am still chewing on is where to keep approval evidence. A span saying `approved=true` is useful for sequence reconstruction, but thin as proof. A screenshot, signed event or provider-side approval record is stronger and much harder to fake. If per-call approvals become normal for agents, the next design fight will be less about whether to trace them than about which system gets to be the source of truth.
