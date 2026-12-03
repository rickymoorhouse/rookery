#!/bin/sh
# Lists the non-merge commits in BEFORE..AFTER that no pull request contains and
# exits 1 if there are any. Needs GH_TOKEN and GITHUB_REPOSITORY (gh sets the
# repository from the checkout when it is unset).
set -eu
: "${BEFORE:?}" "${AFTER:?}"
range="$AFTER"
case "$BEFORE" in 0000000*) ;; *) range="$BEFORE..$AFTER" ;; esac
repo="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
bad=0
for sha in $(git rev-list --no-merges "$range"); do
  n=$(gh api "repos/$repo/commits/$sha/pulls" --jq length)
  if [ "$n" = "0" ]; then
    echo "::error::$sha is on main without a pull request: $(git log -1 --format=%s "$sha")"
    bad=1
  fi
done
exit $bad
