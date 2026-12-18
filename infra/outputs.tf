output "api_url" {
  description = "Public API base URL (Swagger at /docs)."
  value       = aws_apigatewayv2_stage.default.invoke_url
}

output "frontend_url" {
  description = "Public HTTPS URL of the store."
  value       = "https://${aws_cloudfront_distribution.web.domain_name}"
}

output "web_bucket" {
  description = "Bucket that holds the built frontend."
  value       = aws_s3_bucket.web.bucket
}

output "cloudfront_distribution_id" {
  description = "Distribution to invalidate after each frontend deploy."
  value       = aws_cloudfront_distribution.web.id
}

output "table_prefix" {
  description = "DynamoDB table prefix, used to seed products."
  value       = local.table_prefix
}
