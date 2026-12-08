# sourced by start.sh / stop.sh. Sets B (repo root), D (data dir), PG_BIN, REDIS_SERVER.
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
B=$(cd "$HERE/.." && pwd)
D=${BETA_DATA_DIR:-$(cd "$B/.." && pwd)/next-beta-data}
PG_BIN=${PG_BIN:-}
if [ -z "$PG_BIN" ]; then
  if command -v pg_ctl >/dev/null 2>&1; then PG_BIN=$(dirname "$(command -v pg_ctl)")
  else for c in /usr/lib/postgresql/17/bin /usr/pgsql-17/bin /opt/homebrew/opt/postgresql@17/bin; do [ -x "$c/pg_ctl" ] && { PG_BIN=$c; break; }; done; fi
fi
REDIS_SERVER=${REDIS_SERVER:-$(command -v redis-server 2>/dev/null || true)}
[ -n "$REDIS_SERVER" ] || { [ -x "$B/../next-beta-tools/redis-server" ] && REDIS_SERVER=$(cd "$B/../next-beta-tools" && pwd)/redis-server; }
# stop_proc <pidfile> <cmdline-pattern> <cwd-suffix-regex>: kills only processes that match BOTH pattern and this repo's cwd
stop_proc() {
  local pf=$1 pat=$2 cwdre=$3 pid cwd
  if [ -f "$pf" ]; then pid=$(cat "$pf"); kill "$pid" 2>/dev/null && echo "stopped pid $pid ($pf)"; rm -f "$pf"; fi
  for pid in $(pgrep -f -- "$pat" 2>/dev/null); do
    cwd=$(readlink "/proc/$pid/cwd" 2>/dev/null) || continue
    if [[ "$cwd" =~ $cwdre ]]; then kill "$pid" 2>/dev/null && echo "stopped pid $pid ($pat)"; fi
  done
}
