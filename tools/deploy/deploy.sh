#!/usr/bin/env bash
# Deploy Firestore rules + indexes and the Cloud Functions to chore-legends-cbc14.
# Works from Google Cloud Shell (signed in as Brad) or any machine with `firebase login`.
#   bash tools/deploy/deploy.sh            # everything except revenuecatWebhook
#   WITH_REVENUECAT=1 bash tools/deploy/deploy.sh   # after re-adding the export (see functions/src/http/revenuecat.ts)
set -euo pipefail
cd "$(dirname "$0")/../.."
PROJECT="${PROJECT:-chore-legends-cbc14}"
names=$(grep -oE '^export \{[^}]+\}' functions/src/index.ts | sed -E 's/export \{//; s/\}//' | tr ',' '\n' | tr -d ' ')
only="firestore"
for n in $names; do
  if [ "$n" = "revenuecatWebhook" ] && [ "${WITH_REVENUECAT:-0}" != "1" ]; then continue; fi
  only="$only,functions:$n"
done
echo "Deploying to $PROJECT: $only"
npx firebase deploy --project "$PROJECT" --non-interactive --force --only "$only"
