#!/bin/bash
# Launch one spot machine that solves the library and terminates itself.
#
#   aws/launch_solver.sh                 # 8-vCPU CPU machine
#   TYPE=g6.xlarge GPU=1 aws/launch_solver.sh
#
# Runs in the account set in aws/local.env, in SOLVER_REGION (default eu-north-1).
#
# Results land in s3://$BUCKET/solved; fetch them with aws/fetch_solved.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
. "$(dirname "$0")/settings.sh"
REGION=${REGION:-${SOLVER_REGION:-eu-north-1}}
TYPE=${TYPE:-c7i.2xlarge}
MAX_MINUTES=${MAX_MINUTES:-180}                 # the machine powers off after this, finished or not
ARGS=${ARGS:---reverse}                          # extra build_library.py arguments
COMMIT=${COMMIT:-a4a55cb680de3d03ee9d6e2459c15222976b796b}   # GTOpen commit we benchmarked
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET=poker-solver-$ACCOUNT
ROLE=poker-solver
RUN=$(date -u +%Y%m%d-%H%M%S)-$TYPE
export AWS_DEFAULT_REGION=$REGION

# Storage bucket (private) and a role that can only read and write that bucket.
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  aws s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration LocationConstraint="$REGION" >/dev/null
  aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  aws s3api put-bucket-tagging --bucket "$BUCKET" --tagging 'TagSet=[{Key=project,Value=poker}]'
fi
if ! aws iam get-role --role-name $ROLE >/dev/null 2>&1; then
  aws iam create-role --role-name $ROLE --tags Key=project,Value=poker --assume-role-policy-document \
    '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  aws iam put-role-policy --role-name $ROLE --policy-name bucket --policy-document \
    "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":[\"s3:GetObject\",\"s3:PutObject\"],\"Resource\":\"arn:aws:s3:::$BUCKET/*\"},{\"Effect\":\"Allow\",\"Action\":\"s3:ListBucket\",\"Resource\":\"arn:aws:s3:::$BUCKET\"}]}"
  aws iam create-instance-profile --instance-profile-name $ROLE >/dev/null
  aws iam add-role-to-instance-profile --instance-profile-name $ROLE --role-name $ROLE
  sleep 12   # new profiles take a moment to be usable
fi

# The code and inputs the machine needs (no solved files, no imported hands).
COPYFILE_DISABLE=1 tar --no-xattrs -czf /tmp/poker-trainer-job.tgz build_library.py engine library/spots.json library/flops.txt
aws s3 cp /tmp/poker-trainer-job.tgz "s3://$BUCKET/job/trainer.tgz" --only-show-errors

if [ "${GPU:-0}" = 1 ]; then
  AMI=$(aws ssm get-parameter --name /aws/service/deeplearning/ami/x86_64/base-oss-nvidia-driver-gpu-ubuntu-24.04/latest/ami-id --query Parameter.Value --output text)
else
  AMI=$(aws ssm get-parameter --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id --query Parameter.Value --output text)
fi
sed -e "s|__BUCKET__|$BUCKET|" -e "s|__RUN__|$RUN|" -e "s|__REGION__|$REGION|" -e "s|__MAX_MINUTES__|$MAX_MINUTES|" \
    -e "s|__COMMIT__|$COMMIT|" -e "s|__ARGS__|$ARGS|" aws/userdata.sh > /tmp/poker-userdata.sh

# No key pair and no inbound access: the machine only makes outbound connections.
aws ec2 run-instances --image-id "$AMI" --instance-type "$TYPE" --count 1 \
  --iam-instance-profile Name=$ROLE --user-data file:///tmp/poker-userdata.sh \
  --instance-market-options 'MarketType=spot,SpotOptions={SpotInstanceType=one-time,InstanceInterruptionBehavior=terminate}' \
  --instance-initiated-shutdown-behavior terminate \
  --metadata-options HttpTokens=required \
  --block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=40,VolumeType=gp3,DeleteOnTermination=true}' \
  --tag-specifications "ResourceType=instance,Tags=[{Key=project,Value=poker},{Key=Name,Value=poker-solver-$RUN}]" \
  --query 'Instances[0].[InstanceId,InstanceType,Placement.AvailabilityZone]' --output text
echo "run $RUN: log at s3://$BUCKET/logs/$RUN.log (updated every 2 minutes); powers off after $MAX_MINUTES minutes at most"
