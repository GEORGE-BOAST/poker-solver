#!/bin/bash
# Build the web app and publish it, creating or updating the hosting (infra/main.tf).
#
#   aws/deploy_site.sh
#
# The hosted app lives in the account and address set in aws/local.env. Solving runs in the same
# account in Stockholm (aws/launch_solver.sh); this script publishes whatever is in
# library/solved.
set -euo pipefail
cd "$(dirname "$0")/.."
. "$(dirname "$0")/settings.sh"
: "${DOMAIN:?Set DOMAIN in aws/local.env}" "${ZONE:?Set ZONE in aws/local.env}"
export AWS_DEFAULT_REGION=${REGION:-${SITE_REGION:-eu-west-2}}
# Terraform cannot read a profile that signs in with "aws login" and then assumes a role, so
# hand it short-lived keys from the CLI instead.
eval "$(aws configure export-credentials --format env)"
unset AWS_PROFILE
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)

(cd web && pnpm install --frozen-lockfile && pnpm build)

cd infra
# Keeps the old project name: the live state is in this bucket.
STATE=poker-study-tfstate-$ACCOUNT
if ! aws s3api head-bucket --bucket "$STATE" 2>/dev/null; then
  aws s3api create-bucket --bucket "$STATE" --create-bucket-configuration "LocationConstraint=$AWS_DEFAULT_REGION" >/dev/null
  aws s3api put-bucket-versioning --bucket "$STATE" --versioning-configuration Status=Enabled
  aws s3api put-public-access-block --bucket "$STATE" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
fi
terraform init -input=false -reconfigure -backend-config="bucket=$STATE" -backend-config="region=$AWS_DEFAULT_REGION" >/dev/null
terraform apply -input=false -auto-approve -var "region=$AWS_DEFAULT_REGION" -var "domain=$DOMAIN" -var "zone=$ZONE"
out() { terraform output -raw "$1"; }
SITE=$(out site_bucket); DATA=$(out data_bucket); DIST=$(out distribution_id)
cd ..

# Spot names and solved flops for the data API, then the app: hashed assets can be cached for ever.
aws s3 cp library/spots.json "s3://$DATA/library/spots.json" --only-show-errors
[ -d library/preflop ] && aws s3 sync library/preflop "s3://$DATA/preflop" --delete --only-show-errors
aws s3 sync library/solved "s3://$DATA/solved" --exclude "*" --include "*.json.gz" --delete --only-show-errors
aws s3 sync web/dist/assets "s3://$SITE/assets" --delete --only-show-errors --cache-control "public, max-age=31536000, immutable"
aws s3 sync web/dist "s3://$SITE" --exclude "assets/*" --exclude config.json --only-show-errors --cache-control "no-cache"
printf '{"auth":{"region":"%s","clientId":"%s"},"hands":false}' "$AWS_DEFAULT_REGION" "$(cd infra && out client_id)" |
  aws s3 cp - "s3://$SITE/config.json" --content-type application/json --cache-control "no-cache" --only-show-errors
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query Invalidation.Status --output text
echo "live at $(cd infra && out url)"
