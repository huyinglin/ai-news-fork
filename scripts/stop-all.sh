#!/bin/bash

echo "======================================"
echo "  GitHub Sentinel - Stopping Services"
echo "======================================"
echo ""

cd "$(dirname "$0")/.."

# 1. Stop PM2 services
echo "[1/2] Stopping PM2 services..."
if command -v pm2 >/dev/null 2>&1; then
  pm2 stop all 2>/dev/null || true
  pm2 delete all 2>/dev/null || true
  echo "  PM2 services stopped"
else
  echo "  PM2 not installed, skipping"
fi

# 2. Stop Docker services
echo ""
echo "[2/2] Stopping Docker services..."
docker-compose down

echo ""
echo "======================================"
echo "  All services stopped"
echo "======================================"
