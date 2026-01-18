#!/bin/bash

cd "$(dirname "$0")/.."

echo "======================================"
echo "  GitHub Sentinel - Health Check"
echo "======================================"
echo ""

failed=0

check_service() {
  local name=$1
  local check_cmd=$2

  printf "  %-20s" "$name"
  if eval "$check_cmd" > /dev/null 2>&1; then
    echo "[OK]"
  else
    echo "[FAILED]"
    failed=$((failed + 1))
  fi
}

# Infrastructure Services (by port connectivity)
echo "Infrastructure:"
echo "---------------"
check_service "PostgreSQL (5432)" "pg_isready -h localhost -p 5432 -U postgres"
check_service "Temporal (7233)" "nc -z localhost 7233"
check_service "Temporal UI (8233)" "curl -s --connect-timeout 2 http://localhost:8233"
check_service "Redis (6380)" "redis-cli -p 6380 ping"

echo ""

# PM2 Services
echo "PM2 Services:"
echo "-------------"
if command -v pm2 >/dev/null 2>&1; then
  check_service "Caffeinate" "pm2 show caffeinate 2>/dev/null | grep -q 'online'"
  check_service "Web (Next.js)" "pm2 show web 2>/dev/null | grep -q 'online'"
  check_service "Worker (Node)" "pm2 show worker-node 2>/dev/null | grep -q 'online'"
  check_service "Worker (Python)" "pm2 show worker-python 2>/dev/null | grep -q 'online'"
else
  echo "  PM2 not installed"
  failed=$((failed + 1))
fi

echo ""

# Application Health
echo "Application Health:"
echo "-------------------"
check_service "Web App (3000)" "curl -s --connect-timeout 2 http://localhost:3000"

echo ""

# System Status
echo "System Status:"
echo "--------------"
if pgrep -x "caffeinate" > /dev/null; then
  echo "  Sleep Prevention:   [ACTIVE]"
else
  echo "  Sleep Prevention:   [INACTIVE]"
fi

# Check power assertions
if command -v pmset >/dev/null 2>&1; then
  assertions=$(pmset -g assertions 2>/dev/null | grep -c "PreventUserIdleSystemSleep" || echo "0")
  if [ "$assertions" -gt "0" ]; then
    echo "  Power Assertions:   [PREVENTING SLEEP]"
  else
    echo "  Power Assertions:   [NORMAL]"
  fi
fi

echo ""
echo "======================================"
if [ $failed -eq 0 ]; then
  echo "  Status: ALL HEALTHY"
else
  echo "  Status: $failed SERVICE(S) FAILED"
fi
echo "======================================"

exit $failed
