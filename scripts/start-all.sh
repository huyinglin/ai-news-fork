#!/bin/bash
set -e

echo "======================================"
echo "  GitHub Sentinel - Starting Services"
echo "======================================"
echo ""

# 1. Check prerequisites
echo "[1/4] Checking prerequisites..."
command -v docker >/dev/null 2>&1 || { echo "Error: docker is not installed"; exit 1; }
command -v pm2 >/dev/null 2>&1 || { echo "Error: pm2 is not installed. Run: npm install -g pm2"; exit 1; }
command -v bun >/dev/null 2>&1 || { echo "Error: bun is not installed"; exit 1; }
echo "  All prerequisites found"

# 2. Start Docker infrastructure
echo ""
echo "[2/4] Starting Docker infrastructure..."
cd "$(dirname "$0")/.."
docker-compose up -d

# 3. Wait for Temporal to be ready
echo ""
echo "[3/4] Waiting for Temporal to be ready..."
max_attempts=30
attempt=0
until curl -s http://localhost:8233 > /dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ $attempt -ge $max_attempts ]; then
    echo "  Error: Temporal UI not responding after ${max_attempts} attempts"
    exit 1
  fi
  echo "  Waiting... (attempt $attempt/$max_attempts)"
  sleep 2
done
echo "  Temporal is ready"

# 4. Start PM2 managed services
echo ""
echo "[4/4] Starting PM2 managed services..."
pm2 start ecosystem.config.cjs

# Show status
echo ""
echo "======================================"
echo "  All services started successfully!"
echo "======================================"
echo ""
pm2 status
echo ""
echo "Dashboards:"
echo "  Web App:     http://localhost:3000"
echo "  Temporal UI: http://localhost:8233"
echo ""
echo "Commands:"
echo "  pm2 monit    - Real-time monitoring"
echo "  pm2 logs     - View logs"
echo "  bun run health - Health check"
echo "  bun run stop:all - Stop all services"
