#!/usr/bin/env bash
set -euo pipefail
branch=molit-data
dir="$RUNNER_TEMP/molit-publish"
if git ls-remote --exit-code --heads origin "refs/heads/$branch" >/dev/null; then
  git fetch origin "refs/heads/$branch:refs/remotes/origin/$branch"
  git worktree add --detach "$dir" "refs/remotes/origin/$branch"
else
  git worktree add --detach "$dir" HEAD
  git -C "$dir" switch --orphan "$branch"
fi
python scripts/publish_molit.py --root "$GITHUB_WORKSPACE" --input staging/molit-capital --destination "$dir" --work "$RUNNER_TEMP/molit-verified"
printf '%s\n' '{"git":{"deploymentEnabled":{"molit-data":false}}}' > "$dir/vercel.json"
if node scripts/seo-live.cjs publish "$dir"; then
  git -C "$dir" add data/seo data/journal.json
else
  echo '::warning::Report generation failed; retaining last verified report snapshot and retrying after data publication.'
fi
git -C "$dir" add data/live vercel.json
if git -C "$dir" diff --cached --quiet; then echo "No changes"; exit 0; fi
git -C "$dir" -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -m "Publish verified MOLIT snapshot"
git -C "$dir" push origin "HEAD:refs/heads/$branch"
