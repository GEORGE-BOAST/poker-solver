#!/bin/bash
# Runs once on a fresh solver machine: build GTOpen at the pinned commit, solve the library,
# copy results to S3, then power off (which terminates the machine).
# __NAMES__ are filled in by launch_solver.sh.
set -uxo pipefail
exec > /var/log/solver.log 2>&1
BUCKET=__BUCKET__
RUN=__RUN__
export HOME=/root AWS_DEFAULT_REGION=__REGION__
shutdown -h +__MAX_MINUTES__          # hard stop, whatever happens below

finish() {
  aws s3 sync /opt/trainer/library/solved "s3://$BUCKET/solved" --only-show-errors || true
  aws s3 cp /var/log/solver.log "s3://$BUCKET/logs/$RUN.log" --only-show-errors || true
  shutdown -h now
}
trap finish EXIT
set -e

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q build-essential git curl unzip python3
curl -sS https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip -o /tmp/awscli.zip
unzip -q /tmp/awscli.zip -d /tmp && /tmp/aws/install
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
. /root/.cargo/env

# The whole tree at the pinned commit, without history (the build reads files from many folders).
mkdir -p /opt/GTOpen && cd /opt/GTOpen
git init -q
git remote add origin https://github.com/MatthewPDingle/GTOpen.git
git fetch -q --depth 1 origin __COMMIT__
git checkout -q FETCH_HEAD
FEATURES=""
if command -v nvidia-smi >/dev/null 2>&1; then FEATURES="--features gpu"; fi
cargo build --release -p server $FEATURES
aws s3 cp /var/log/solver.log "s3://$BUCKET/logs/$RUN.log" --only-show-errors

mkdir -p /opt/trainer && cd /opt/trainer
aws s3 cp "s3://$BUCKET/job/trainer.tgz" - | tar xz
mkdir -p library/solved
aws s3 sync "s3://$BUCKET/solved" library/solved --only-show-errors    # pick up where others left off

( while true; do
    sleep 120
    aws s3 sync library/solved "s3://$BUCKET/solved" --only-show-errors
    aws s3 cp /var/log/solver.log "s3://$BUCKET/logs/$RUN.log" --only-show-errors
  done ) &

python3 -u build_library.py --gtopen /opt/GTOpen --port 3747 __ARGS__
