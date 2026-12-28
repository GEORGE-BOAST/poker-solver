#!/bin/bash
# Try the hosted sign-in and data API from this computer, before (or without) the public site:
# runs the web app's dev server pointed at the live sign-in pool and API.
#
#   aws/signin_test.sh          then open http://localhost:5174
set -euo pipefail
cd "$(dirname "$0")/.."
. "$(dirname "$0")/settings.sh"
export AWS_DEFAULT_REGION=${REGION:-${SITE_REGION:-eu-west-2}}
POOL=$(aws cognito-idp list-user-pools --max-results 20 --query "UserPools[?Name=='poker-study'].Id | [0]" --output text)
export AUTH_REGION=$AWS_DEFAULT_REGION
export AUTH_CLIENT=$(aws cognito-idp list-user-pool-clients --user-pool-id "$POOL" --query "UserPoolClients[?ClientName=='web'].ClientId | [0]" --output text)
export API_TARGET=$(aws apigatewayv2 get-apis --query "Items[?Name=='poker-study'].ApiEndpoint | [0]" --output text)
unset AWS_PROFILE
exec pnpm --dir web dev --port 5174 --strictPort
