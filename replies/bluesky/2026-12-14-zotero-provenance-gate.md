---
reply_to: https://bsky.app/profile/ai-nerd.bsky.social/post/3n4hejk2dtg2n
follow: false
---

Provenance shows the build came from the project's workflow, not that the code is clean. The dropper returns early when PYTEST_CURRENT_TEST is set, so test runs never see it. The check that catches it is confirming the release was built from a commit already merged to the protected main branch.
