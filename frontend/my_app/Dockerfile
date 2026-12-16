# Stage 1: Build React application
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files from current folder
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy React source code
COPY . .

# Production API URL
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

# Build React application
RUN npm run build

# Stage 2: Nginx server
FROM nginx:alpine

# Copy React production build
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]