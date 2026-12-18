variable "project_name" {
  description = "Prefix for every resource name."
  type        = string
  default     = "checkout-store"
}

variable "aws_region" {
  description = "AWS region for all resources."
  type        = string
  default     = "us-east-2"
}

variable "lambda_zip_path" {
  description = "Path to the API bundle built by scripts/build-lambda.sh."
  type        = string
  default     = "build/lambda.zip"
}

variable "base_fee_in_cents" {
  description = "Fixed base fee added to every checkout, in COP cents."
  type        = number
  default     = 300000
}

variable "delivery_fee_in_cents" {
  description = "Delivery fee added to every checkout, in COP cents."
  type        = number
  default     = 1000000
}

variable "payment_gateway_base_url" {
  description = "Payment gateway sandbox API base URL."
  type        = string
}

variable "payment_gateway_public_key" {
  description = "Payment gateway public key."
  type        = string
}

variable "payment_gateway_private_key" {
  description = "Payment gateway private key."
  type        = string
  sensitive   = true
}

variable "payment_gateway_events_secret" {
  description = "Secret used to validate gateway event checksums."
  type        = string
  sensitive   = true
}

variable "payment_gateway_integrity_secret" {
  description = "Secret used to sign transactions (integrity signature)."
  type        = string
  sensitive   = true
}
