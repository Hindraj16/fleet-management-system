resource "aws_ecr_repository" "backend" {
  name                 = "fleet-backend"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = merge(local.common_tags, {
    Name = "fleet-backend"
  })
}

resource "aws_ecr_repository" "frontend" {
  name                 = "fleet-frontend"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = merge(local.common_tags, {
    Name = "fleet-frontend"
  })
}