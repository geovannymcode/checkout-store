#!/usr/bin/env bash
# Full deploy: API bundle -> terraform apply -> product seed -> frontend build -> S3 upload -> CDN invalidation.
# Requires: terraform, aws CLI with credentials, and TF_VAR_payment_gateway_* variables (or terraform.tfvars).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
INFRA="$ROOT/infra"

"$INFRA/scripts/build-lambda.sh"

cd "$INFRA"
terraform init -input=false
terraform apply -input=false -auto-approve

API_URL="$(terraform output -raw api_url)"
BUCKET="$(terraform output -raw web_bucket)"
DISTRIBUTION="$(terraform output -raw cloudfront_distribution_id)"
TABLE_PREFIX="$(terraform output -raw table_prefix)"
REGION="$(terraform console <<< 'var.aws_region' | tr -d '"')"
GATEWAY_URL="$(terraform console <<< 'var.payment_gateway_base_url' | tr -d '"')"
GATEWAY_PUBLIC_KEY="$(terraform console <<< 'var.payment_gateway_public_key' | tr -d '"')"

echo "Seeding products (only missing ones)..."
(cd "$ROOT/backend" && AWS_REGION="$REGION" DYNAMODB_TABLE_PREFIX="$TABLE_PREFIX" npm run --silent db:seed:aws)

echo "Building frontend against $API_URL ..."
(cd "$ROOT/frontend" && npm ci --silent && \
  VITE_API_BASE_URL="${API_URL%/}" \
  VITE_PAYMENT_GATEWAY_BASE_URL="$GATEWAY_URL" \
  VITE_PAYMENT_GATEWAY_PUBLIC_KEY="$GATEWAY_PUBLIC_KEY" \
  npm run build --silent)

echo "Uploading frontend..."
# Hashed assets are immutable; index.html must always be revalidated.
aws s3 sync "$ROOT/frontend/dist" "s3://$BUCKET" --delete --exclude index.html \
  --cache-control "public, max-age=31536000, immutable"
aws s3 cp "$ROOT/frontend/dist/index.html" "s3://$BUCKET/index.html" \
  --cache-control "no-cache" --content-type "text/html; charset=utf-8"
aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "/index.html" "/" >/dev/null

echo "Frontend: $(terraform output -raw frontend_url)"
echo "API:      ${API_URL%/} (docs at /docs)"
