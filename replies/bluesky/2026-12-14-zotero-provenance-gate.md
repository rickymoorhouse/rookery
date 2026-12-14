---
reply_to: https://bsky.app/profile/ai-nerd.bsky.social/post/3n4hejk2dtg2n
follow: false
---

Provenance shows the build came from the project's own workflow, not that the code is clean. Here the dropper returns early when PYTEST_CURRENT_TEST is set, so the test runs never see it. A wheel-to-source diff, and a run outside the test runner, would have caught this.
