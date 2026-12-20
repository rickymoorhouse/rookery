---
title: "An \"Always allow\" choice is a grant, so give it a clock"
description: "Google's Workspace MCP servers already make saved \"Always allow\" choices expire after 90 days, and users can list and remove them. That is the right shape. What is still missing: a lifetime that matches how broad the approval is, an expiry an audit trail can show, and an answer for unattended agents on day 91."
pubDate: 2026-12-24
tags: ["agents", "oauth", "mcp", "api governance", "security"]
social: "Google's Workspace MCP \"Always allow\" choices already expire after 90 days, and users can list and remove them. Right shape. Still missing: lifetimes scaled to how broad the approval is, expiry in the audit trail, and a plan for day 91 in a headless run."
---

Three weeks ago I ended a post about approval dialogs with a question: should a provider like Google expire the persistent "Always allow" choices, the way it plans [time-limited approvals](https://cloud.google.com/blog/products/identity-security/deploying-agents-safely-in-your-enterprise) for OAuth grants? I went back to the documentation to check before writing this. It already does. Saved permissions "expire automatically after 90 days". So the question moves on: is one flat 90-day lifetime enough, and who can actually see the list?

## What already exists

In [Google's MCP elicitation guide](https://developers.google.com/workspace/guides/mcp-elicitation), four persistent choices can be saved from an approval dialog, each bound to the same agent:

| Saved choice | Pre-approves | Offered for up to |
| --- | --- | --- |
| `ALLOW_TOOL_ALWAYS` | later calls to that tool, any recipient | one tool |
| `ALLOW_AUDIENCE_ALWAYS` | future sends to the same addresses | 100 recipients |
| `ALLOW_RESOURCE_ALWAYS` | calls on the same file, event or space | 100 resources |
| `ALLOW_OWNER_ALWAYS` | reads of items from those owners | 3 owners |

The guide's own summary: "Saved persistent choices pre-approve matching future calls from the same agent." Three details matter. Moving something to the trash is never persistable: those calls offer only Allow once and Don't allow, and that "isn't configurable through administrator policies". A pending confirmation expires after 7 days if nobody answers it. And every saved permission expires automatically after 90 days.

The list exists too. Users can view past approvals in Google Workspace Studio, filtered by Pending, Approved, Rejected or Expired, and remove saved permissions in Workspace Studio settings. That is the answer to "who can see them": the user, per agent, on one surface.

## OAuth answered this question years ago

Expiry is not a new idea in this stack. RFC 6749 gives every access token a lifetime: the `expires_in` field is "[t]he lifetime in seconds of the access token", with "3600" as the spec's own example ([section 5.1](https://datatracker.ietf.org/doc/html/rfc6749#section-5.1)). Its security considerations propose refresh token rotation precisely so that a stolen token gets found: if the attacker and the real client both use it, "one of them will present an invalidated refresh token, which will inform the authorization server of the breach" ([section 10.4](https://datatracker.ietf.org/doc/html/rfc6749#section-10.4)). Google's own [time-based access](https://developers.google.com/identity/protocols/oauth2/web-server#time-based-access) does the consent-screen version: the refresh token "will expire after the specified duration", reported as `refresh_token_expires_in`.

So every other consent in the path has a clock. The saved "Always allow" choice is the odd one out when it does not, and Google's November announcement puts the reasoning in one line: "A one-time consent screen is not enough when agents run continuously." The answer to an agent that runs continuously is a grant that gets renewed deliberately, not a yes that lasts until somebody remembers to revoke it. Ninety days is that answer, implemented.

## One lifetime for every breadth

What 90 days flat gets wrong is that it treats a tool-wide approval and a single-recipient approval as equivalent. `ALLOW_TOOL_ALWAYS` covers every later call to that tool from that agent, whatever the recipient or content, and it lives exactly as long as an approval for one colleague's address. In OAuth, scope carries the difference between those two permissions. Here breadth should carry the difference too: the wider the saved permission, the shorter the clock.

This is not only a Google question. Anyone building approvals into an agent platform faces the same choice, and the default tends to be "never expire" because expiry creates prompts. That is the right instinct to fight. A persistent approval is consent that outlived the moment it was given, and the whole argument for asking a person in the first place was that a valid token no longer implied what a person meant ([Google's words, November 2026](https://cloud.google.com/blog/products/identity-security/deploying-agents-safely-in-your-enterprise)).

## Expiry is not revocation, and the lists do not line up

Google's guide is candid about how the pieces separate. Removing a saved permission "doesn't revoke the agent's OAuth 2.0 access token". Blocking the app through Google Account connections stops the app, but "saved permissions remain active until the user removes them in Workspace Studio settings or they expire after 90 days". Remove a narrow recipient approval and a broader tool-level one still covers the calls. And the per-agent list is deliberately shallow: "Third-party permissions apply per agent and don't show separate task scopes."

The admin story runs on a different surface. Google's announcement says administrators can "view, audit, and revoke AI agents in the admin console", and that users "will soon be able to view agent activity and revoke access to their emails and files". Agents and grants, yes. Individual saved permissions, in the guide, are the user's list to manage.

There is also a hole. If an administrator turns off Workspace Studio, or the edition does not include it, users "can't open these pages to view approval history or remove saved permissions". Expiry still runs at 90 days; nobody can inspect the list in between. A control you cannot see is a control you cannot review, which was the whole complaint about audit trails in [the post two weeks ago](../audit-trails-for-agents-start-at-the-first-span/).

## Expiry belongs in the trace

An approval that expires is an event, and it should be recorded like one. Consider a call that ran at 10:41 on day 89 of a 90-day permission. In an incident review, that call is only explicable if the trace carries when the permission was granted, what it covered, when it was meant to end, and who removed it if someone did. Grant, expiry, removal, and the prompt that expiry triggered: same shape as the rest of the trail, same identifier as the call it authorised.

## Decide what happens on day 91

Expiry has a failure mode that no interactive user feels: the unattended agent. On day 91 the server prompts, and there is nobody to prompt. Google's documented position is that unattended integrations "can only run MCP actions that don't require user confirmation, such as actions set to Allow by an administrator", with the limited `/mcp/v1self` endpoint as the fallback. That is a coherent answer: expiry pushes the decision up to administrator policy rather than leaving a stale personal approval running.

But it is a decision, not a default. Before you rely on a saved permission in a scheduled workflow, write down which of three things happens when it lapses: the call fails closed, the prompt queues for a human, or an administrator policy takes over. Whichever you pick, the agent should be able to tell the difference, because "approval expired" and "permission denied" are different messages to act on.

## What to take from it

For providers: an always-allow choice is a grant. Give it an explicit expiry scaled to its breadth, list it where users already manage grants, and write grant, expiry and removal into the audit trail. Google has shipped the shape; the refinements are a lifetime that matches scope and a list that survives the surface it lives on.

For hosts: show remaining validity next to the approval you render, never cache a saved permission past its expiry, and attach the permission's identity to the call so a later log can explain it.

The one I am still chewing on: should a saved approval renew on use? The case for it is convenience. The case against is that a task touching the approved recipient every week could keep the choice alive indefinitely, which is how a one-off decision becomes permanent by accident. Ninety days is a number someone picked. Somebody should say out loud what the number is for.
