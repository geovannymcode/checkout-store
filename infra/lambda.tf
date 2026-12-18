data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "api" {
  name               = "${var.project_name}-api"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json
}

resource "aws_iam_role_policy_attachment" "api_logs" {
  role       = aws_iam_role.api.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# Least privilege: only the item operations the repositories use, only on this app's tables.
data "aws_iam_policy_document" "api_dynamodb" {
  statement {
    actions = [
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:ConditionCheckItem",
      "dynamodb:Query",
      "dynamodb:Scan",
    ]
    resources = flatten([
      for table in local.dynamodb_tables : [table.arn, "${table.arn}/index/*"]
    ])
  }
}

resource "aws_iam_role_policy" "api_dynamodb" {
  name   = "dynamodb-access"
  role   = aws_iam_role.api.id
  policy = data.aws_iam_policy_document.api_dynamodb.json
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${var.project_name}-api"
  retention_in_days = 14
}

resource "aws_lambda_function" "api" {
  function_name    = "${var.project_name}-api"
  role             = aws_iam_role.api.arn
  runtime          = "nodejs22.x"
  handler          = "dist/lambda.handler"
  filename         = var.lambda_zip_path
  source_code_hash = filebase64sha256(var.lambda_zip_path)
  memory_size      = 1024
  # API Gateway HTTP APIs time out at 30 s; the API polls the gateway for at most ~10 s.
  timeout       = 29
  architectures = ["arm64"]

  environment {
    variables = {
      NODE_ENV                         = "production"
      NODE_OPTIONS                     = "--enable-source-maps"
      CORS_ALLOWED_ORIGINS             = "https://${aws_cloudfront_distribution.web.domain_name}"
      DYNAMODB_TABLE_PREFIX            = local.table_prefix
      BASE_FEE_IN_CENTS                = tostring(var.base_fee_in_cents)
      DELIVERY_FEE_IN_CENTS            = tostring(var.delivery_fee_in_cents)
      PAYMENT_GATEWAY_BASE_URL         = var.payment_gateway_base_url
      PAYMENT_GATEWAY_PUBLIC_KEY       = var.payment_gateway_public_key
      PAYMENT_GATEWAY_PRIVATE_KEY      = var.payment_gateway_private_key
      PAYMENT_GATEWAY_EVENTS_SECRET    = var.payment_gateway_events_secret
      PAYMENT_GATEWAY_INTEGRITY_SECRET = var.payment_gateway_integrity_secret
    }
  }

  depends_on = [aws_cloudwatch_log_group.api, aws_iam_role_policy_attachment.api_logs]
}
