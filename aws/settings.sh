# Sourced by every script here. Your own settings go in aws/local.env (not in git):
# copy aws/local.env.example and fill it in.
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
[ -f "$HERE/local.env" ] && . "$HERE/local.env"
if [ -z "${AWS_PROFILE:-}" ]; then
  echo "Set AWS_PROFILE (in aws/local.env or the environment) to the AWS account to use." >&2
  exit 1
fi
export AWS_PROFILE
