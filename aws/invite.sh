#!/bin/bash
# Invite someone: AWS emails them a temporary password; they choose their own at first sign-in.
#
#   aws/invite.sh friend@example.com
#   aws/invite.sh --resend friend@example.com   (new temporary password)
#   aws/invite.sh --remove friend@example.com
set -euo pipefail
. "$(dirname "$0")/settings.sh"   # before the cd: $0 may be a relative path
cd "$HERE/../infra"
export AWS_DEFAULT_REGION=${REGION:-${SITE_REGION:-eu-west-2}}
# Terraform cannot read a profile that signs in with "aws login" and then assumes a role, so
# hand it short-lived keys from the CLI instead.
eval "$(aws configure export-credentials --format env)"
unset AWS_PROFILE
POOL=$(terraform output -raw user_pool_id)
lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }  # accounts are case-sensitive: always lower case
if [ "${1:-}" = "--resend" ]; then
  aws cognito-idp admin-create-user --user-pool-id "$POOL" --username "$(lower "$2")" --message-action RESEND \
    --desired-delivery-mediums EMAIL --query 'User.UserStatus' --output text
  echo "sent $2 a new temporary password"
elif [ "${1:-}" = "--remove" ]; then
  aws cognito-idp admin-delete-user --user-pool-id "$POOL" --username "$(lower "$2")" && echo "removed $2"
else
  EMAIL=$(lower "$1")
  aws cognito-idp admin-create-user --user-pool-id "$POOL" --username "$EMAIL" \
    --user-attributes Name=email,Value="$EMAIL" Name=email_verified,Value=true \
    --desired-delivery-mediums EMAIL --query 'User.UserStatus' --output text
  echo "invited $1 (temporary password valid for 14 days)"
fi
