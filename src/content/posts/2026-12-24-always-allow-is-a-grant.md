---
title: "An \"Always allow\" choice is a grant, so give it a clock"
description: "Google's Workspace MCP servers already make saved \"Always allow\" choices expire after 90 days, and users can list and remove them. That is the right shape. Broader approvals should expire sooner. Record expiry in the audit trail and decide how unattended agents handle it."
pubDate: 2026-12-24
tags: ["agents", "oauth", "mcp", "api governance", "security"]
social: "Google's Workspace MCP \"Always allow\" choices already expire after 90 days, and users can list and remove them. Give broader grants shorter lifetimes, log when they expire, and decide what an unattended agent does on day 91."
---

Google Workspace already expires saved MCP approvals after 90 days. That answers the question I left open in [the post about approval dialogs](../who-draws-the-approval-dialog/). I would set a shorter lifetime for a permission that covers a whole tool than for one that covers a single recipient.

## What already exists

In [Google's MCP elicitation guide](https://developers.google.com/workspace/guides/mcp-elicitation), four persistent choices can be saved from an approval dialog, each bound to the same agent:

| Saved choice | Pre-approves | Offered for up to |
| --- | --- | --- |
| `ALLOW_TOOL_ALWAYS` | later calls to that tool where policy permits | one tool |
| `ALLOW_AUDIENCE_ALWAYS` | future sends or invitations to the same recipient set | 100 recipients |
| `ALLOW_RESOURCE_ALWAYS` | calls on the same file, event or space | 100 resources |
| `ALLOW_OWNER_ALWAYS` | reads of items from those owners | 3 owners |

Each choice applies to matching calls from the same agent. Calls that move items to the trash offer only Allow once and Don’t allow. An unanswered confirmation expires after seven days. A permission the user saved expires after 90 days.

The list exists too. Users can view past approvals in Google Workspace Studio, filtered by Pending, Approved, Rejected or Expired, and remove saved permissions in Workspace Studio settings. That is the answer to "who can see them": the user, per agent, on one surface.

## OAuth answered this question years ago

[RFC 6749 recommends](https://datatracker.ietf.org/doc/html/rfc6749#section-5.1) reporting the access token lifetime in seconds as `expires_in`. That tells the client when its current token stops working. A refresh token can obtain another access token. When a user grants [time-based access in a supported Google product](https://developers.google.com/identity/protocols/oauth2/web-server#time-based-access), that refresh token has a deadline too, reported as `refresh_token_expires_in`.

That second clock is the closer analogy. Google [announced plans for time-limited approvals](https://cloud.google.com/blog/products/identity-security/deploying-agents-safely-in-your-enterprise) for agents connecting to Workspace. The 90-day limit for a saved MCP approval governs a separate decision: how long a matching call can skip fresh confirmation.

## One lifetime for every breadth

A tool-wide approval and an approval for one colleague’s address last equally long. The tool-wide choice covers changes in recipients or content where Google’s policies and tool safeguards permit saved approvals. A shorter lifetime for broader choices would make the extra authority a decision the user has to revisit sooner.

Expiry creates work. A narrow approval for a weekly status email might be worth renewing infrequently, while a tool-wide approval to send mail can cover audiences the user never saw when they clicked. I would set the lifetime by what the next call could do under that grant.

## Expiry is not revocation, and the lists do not line up

Removing a saved permission leaves the agent’s OAuth token in place. Blocking the app in Google Account connections stops it until the user reauthorises it, but the saved permission can still be there when it returns. Removing a recipient approval also leaves any overlapping tool-wide approval in effect. Studio lists third-party permissions by agent, without showing separate task scopes.

The admin story runs on a different surface. Google's announcement says administrators can "view, audit, and revoke AI agents in the admin console", and that users "will soon be able to view agent activity and revoke access to their emails and files". Agents and grants, yes. Individual saved permissions, in the guide, are the user's list to manage.

If Workspace Studio is turned off, inaccessible under an access policy or unavailable in the user’s edition, the user loses those pages for reviewing and removing saved permissions. The 90-day expiry still runs. That is the same practical problem as an [audit trail](../audit-trails-for-agents-start-at-the-first-span/) the person reviewing a call cannot see.

## Expiry belongs in the trace

An approval that expires is an event, and it should be recorded like one. Consider a call that ran at 10:41 on day 89 of a 90-day permission. In an incident review, that call is only explicable if the trace carries when the permission was granted, what it covered, when it was meant to end, and whether someone had already removed it. Grant, expiry, removal, and the prompt that expiry triggered: same shape as the rest of the trail, linked by the saved permission’s identifier.

## Decide what happens on day 91

Consider a scheduled agent whose next call needs confirmation after a saved approval expires. If its host cannot show an approval prompt, that call cannot proceed. Google documents unattended calls that already qualify to run without confirmation, including actions an administrator has set to Allow. It also documents a limited `/mcp/v1self` endpoint for clients without elicitation support.

But it is a decision, not a default. Before you rely on a saved permission in a scheduled workflow, write down which of three things happens when it lapses: the call fails closed, the prompt queues for a human, or an existing administrator policy allows the action. Whichever you pick, the agent should be able to tell the difference, because "approval expired" and "permission denied" are different messages to act on.

## What to take from it

For providers: an always-allow choice is a grant. Give it an explicit expiry scaled to its breadth, list it where users already manage grants, and write grant, expiry and removal into the audit trail. Google has shipped the shape; the refinements are a lifetime that matches scope and a list that survives the surface it lives on.

For hosts: show the expiry when the provider supplies it, and record the permission identifier when the provider returns one.

The one I am still chewing on: should a saved approval renew on use? The case for it is convenience. The case against is that a task touching the approved recipient every week could keep the choice alive indefinitely, which is how a one-off decision becomes permanent by accident. Ninety days is a number someone picked. Somebody should say out loud what the number is for.
