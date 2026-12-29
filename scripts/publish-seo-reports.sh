#!/usr/bin/env bash
set -euo pipefail
dir="$RUNNER_TEMP/seo-publish"
git fetch origin refs/heads/molit-data:refs/remotes/origin/molit-data
git worktree add --detach "$dir" refs/remotes/origin/molit-data
trap 'git worktree remove --force "$dir" >/dev/null 2>&1 || true' EXIT
node scripts/seo-live.cjs publish "$dir"
git -C "$dir" add data/seo data/journal.json
if git -C "$dir" diff --cached --quiet; then echo "SEO reports already current"; exit 0; fi
git -C "$dir" -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -m "Publish verified SEO report snapshot"
git -C "$dir" push origin HEAD:refs/heads/molit-data
