#!/bin/bash
# Copy solved flops from S3 into the local library (never deletes local files).
set -euo pipefail
cd "$(dirname "$0")/.."
. "$(dirname "$0")/settings.sh"
export AWS_DEFAULT_REGION=${REGION:-${SOLVER_REGION:-eu-north-1}}
BUCKET=poker-solver-$(aws sts get-caller-identity --query Account --output text)
aws s3 sync "s3://$BUCKET/solved" library/solved --exclude "*.tmp"
