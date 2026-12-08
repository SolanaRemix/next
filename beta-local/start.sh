#!/usr/bin/env bash
# Starts the beta stack natively: Postgres 17, Redis 7 (standalone), NestJS API, single-origin web proxy.
# Paths are relative to this repo. Optional overrides: BETA_DATA_DIR, PG_BIN, REDIS_SERVER, PROXY_PORT.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
[ -f "$B/.env.beta" ] || { echo "Missing $B/.env.beta (see beta-local/env.beta.example)"; exit 1; }
set -a; . "$B/.env.beta"; set +a
[ -n "$PG_BIN" ] || { echo "Postgres binaries not found; set PG_BIN=/path/to/pg/bin"; exit 1; }
[ -n "$REDIS_SERVER" ] || { echo "redis-server not found; set REDIS_SERVER=/path/to/redis-server"; exit 1; }
mkdir -p "$D/redis" "$D/logs"
PROXY_PORT=${PROXY_PORT:-18080}

if [ ! -f "$D/pg/PG_VERSION" ]; then
  (umask 077; printf '%s' "$POSTGRES_PASSWORD" > "$D/pwfile")
  "$PG_BIN/initdb" -D "$D/pg" -U "$POSTGRES_USER" --pwfile="$D/pwfile" --auth=scram-sha-256 -E UTF8 >/dev/null
fi
if ! "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PG_PORT" -q; then
  "$PG_BIN/pg_ctl" -D "$D/pg" -o "-p $PG_PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=$D" -l "$D/logs/pg.log" -w start >/dev/null
fi
PGPASSWORD="$POSTGRES_PASSWORD" "$PG_BIN/psql" -h 127.0.0.1 -p "$PG_PORT" -U "$POSTGRES_USER" -d postgres -Atc \
  "select 1 from pg_database where datname='$POSTGRES_DB'" | grep -q 1 || \
  PGPASSWORD="$POSTGRES_PASSWORD" "$PG_BIN/createdb" -h 127.0.0.1 -p "$PG_PORT" -U "$POSTGRES_USER" "$POSTGRES_DB"

if ! (exec 3<>/dev/tcp/127.0.0.1/"$REDIS_PORT") 2>/dev/null; then
  (cd "$D/redis" && exec setsid nohup "$REDIS_SERVER" --port "$REDIS_PORT" --bind 127.0.0.1 --requirepass "$REDIS_PASSWORD" --appendonly yes --dir "$D/redis" > "$D/logs/redis.log" 2>&1 < /dev/null) & echo $! > "$D/redis.pid"
fi
sleep 2

cd "$B"
[ -d node_modules ] || { echo "Run 'npm ci' first"; exit 1; }
[ -f apps/api/dist/main.js ] || npm run build --workspace @next/api >> "$D/logs/build.log" 2>&1
[ -f apps/web/dist/index.html ] || VITE_API_URL=/api npm run build --workspace @next/web >> "$D/logs/build.log" 2>&1
npm run db:migrate --workspace @next/api >> "$D/logs/migrate.log" 2>&1

if ! { [ -f "$D/api.pid" ] && kill -0 "$(cat "$D/api.pid")" 2>/dev/null; }; then
  (cd "$B/apps/api" && exec setsid nohup node "$B/apps/api/dist/main.js" >> "$D/logs/api.log" 2>&1 < /dev/null) & echo $! > "$D/api.pid"
fi
if ! { [ -f "$D/proxy.pid" ] && kill -0 "$(cat "$D/proxy.pid")" 2>/dev/null; }; then
  (cd "$B" && PROXY_PORT=$PROXY_PORT exec setsid nohup node "$B/beta-local/proxy.mjs" >> "$D/logs/proxy.log" 2>&1 < /dev/null) & echo $! > "$D/proxy.pid"
fi
sleep 5
echo "started: http://localhost:$PROXY_PORT  (api port $PORT, data in $D)"
