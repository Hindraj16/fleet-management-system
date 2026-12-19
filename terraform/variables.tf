
variable "aws_region" {
  description = "AWS deployment region"
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Project resource prefix"
  type        = string
  default     = "fleet-management"
}

variable "github_repository" {
  description = "GitHub repository allowed to deploy"
  type        = string
  default     = "Hindraj16/fleet-management-system"
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
}

variable "db_instance_class" {
  type    = string
  default = "db.t3.micro"
}

variable "db_username" {
  type    = string
  default = "fleetadmin"
}

variable "db_password" {
  description = "RDS master password"
  type        = string
  sensitive   = true
}