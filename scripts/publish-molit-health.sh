#!/usr/bin/env bash
set -euo pipefail
state="${1:?status required}"
dir="$(mktemp -d "$RUNNER_TEMP/molit-health-XXXXXX")"
rmdir "$dir"
git fetch origin refs/heads/molit-data:refs/remotes/origin/molit-data
git worktree add --detach "$dir" refs/remotes/origin/molit-data
trap 'git worktree remove --force "$dir" >/dev/null 2>&1 || true' EXIT
mkdir -p "$dir/data/live"
node scripts/molit-write-health.cjs "$state" staging/molit-capital/progress.json "$dir/data/live/health.json"
git -C "$dir" add data/live/health.json
if git -C "$dir" diff --cached --quiet; then exit 0; fi
git -C "$dir" -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -m "Update MOLIT collection health"
git -C "$dir" push origin HEAD:refs/heads/molit-data
