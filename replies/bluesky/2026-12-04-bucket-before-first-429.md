---
reply_to: https://bsky.app/profile/nrouterai.bsky.social/post/3abc123j456def789
follow: true
---

Where is the bucket known before the first 429? Ratelimit headers appear only after the response, so the model can't pre-emptively back off. If it's per-OAuth-client token cache, that's one case — but per-agent-session means the first request always pays. Where does your rate-limit state live?
