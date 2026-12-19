set -e
echo "Starting Fleet Management deployment..."
cd /opt/fleet-management-system/deployment

# Login to Amazon ECR
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login \
      --username AWS \
      --password-stdin \
      "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"

# Pull latest application images
docker compose \
  --env-file .env.prod \
  -f docker-compose.prod.yml pull

# Apply Django database migrations
docker compose \
  --env-file .env.prod \
  -f docker-compose.prod.yml run --rm backend \
  python manage.py migrate --noinput

# Start application
docker compose \
  --env-file .env.prod \
  -f docker-compose.prod.yml up -d --remove-orphans

echo "Checking running containers..."
docker compose \
  --env-file .env.prod \
  -f docker-compose.prod.yml ps

echo "Deployment completed."