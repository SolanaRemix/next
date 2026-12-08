#!/usr/bin/env bash
# Stops the beta stack (web proxy, API, Redis, Postgres). Data is kept.
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
set -a; . "$B/.env.beta"; set +a
stop_proc "$D/proxy.pid" "proxy\.mjs" "^$B$"
stop_proc "$D/api.pid" "dist/main\.js" "^$B/apps/api$"
stop_proc "$D/redis.pid" "redis-server.*(--port |:)$REDIS_PORT" ".*"
"$PG_BIN/pg_ctl" -D "$D/pg" stop -m fast
echo stopped
