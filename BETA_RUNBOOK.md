# NEXT beta runbook (short). Long version: BETA_RUNBOOK.long.md
Dev mode, testnet RPCs, no real funds. Nothing is committed, pushed or published.

## 1. Prerequisites
Node 22 (CI version; tested here on Node 24), npm, Postgres 17 server binaries (`initdb`, `pg_ctl`, `psql`), Redis 7 (`redis-server`), git, openssl, bash.
Optional: Docker (not used; the box user can't access the Docker socket), cloudflared (only if you want a public URL).
Ports used: 18080 web+API proxy, 13001 API, 15440 Postgres, 16390 Redis. Data/logs: `<repo>/../next-beta-data`.

## 2. Get the code + local changes
The bundle `beta-handoff.tar.gz` holds `beta-banner.patch` (the banner in `apps/web/src/App.tsx`), `beta-local/` (start/stop/common scripts, proxy, `env.beta.example`) and the long runbook. It excludes `.env.beta` and `.beta-test-account`.
    git clone https://github.com/SolanaRemix/next next-beta && cd next-beta
    mkdir ../beta-handoff && tar xzf /path/to/beta-handoff.tar.gz -C ../beta-handoff
    git apply ../beta-handoff/beta-banner.patch
    cp -r ../beta-handoff/beta-local .
    npm ci            # if argon2/esbuild/prisma binaries are missing: npm rebuild argon2 esbuild @prisma/engines prisma @prisma/client

## 3. Create .env.beta (new random secrets on every machine)
    cp beta-local/env.beta.example .env.beta && chmod 600 .env.beta
    for k in POSTGRES_PASSWORD REDIS_PASSWORD; do sed -i "s|^$k=$|$k=$(openssl rand -hex 24)|" .env.beta; done
    sed -i "s|^JWT_ACCESS_SECRET=$|JWT_ACCESS_SECRET=$(openssl rand -hex 48)|" .env.beta
    set -a; . ./.env.beta; set +a
    echo "DATABASE_URL=postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@127.0.0.1:$PG_PORT/$POSTGRES_DB?schema=public" >> .env.beta
    echo "REDIS_URL=redis://:$REDIS_PASSWORD@127.0.0.1:$REDIS_PORT/0" >> .env.beta
Leave `NODE_ENV=development` and all provider keys empty. Never copy `.env.beta` from another machine.

## 4. Start / stop / health
    beta-local/start.sh        # initdb (first run), Postgres, Redis, Prisma migrate, API, proxy; builds if dist is missing
    beta-local/stop.sh         # stops all four; data kept
    curl -s -o /dev/null -w "page %{http_code}\n"  http://localhost:18080/
    curl -s -w " live %{http_code}\n"             http://localhost:18080/api/health/live
    curl -s -w " ready %{http_code}\n"            http://localhost:18080/api/health/ready     # 200 = Postgres+Redis ok
    curl -s -o /dev/null -w "register %{http_code}\n" -X POST http://localhost:18080/api/auth/register -H 'content-type: application/json' \
      -d "{\"email\":\"you-$RANDOM@example.invalid\",\"password\":\"Test-$(openssl rand -hex 10)\"}"   # 201; new accounts are Guest
Overrides: `BETA_DATA_DIR`, `PG_BIN`, `REDIS_SERVER` (e.g. `REDIS_SERVER=/workspace/next-beta-tools/redis-server` on this box).
Processes don't survive a machine restart: rerun start.sh.

## 5. Public URL (optional, only after section 6)
    cd <repo>; setsid nohup cloudflared tunnel --no-autoupdate --protocol http2 --url http://localhost:18080 > tunnel.log 2>&1 < /dev/null &
    rg -o 'https://[a-z0-9-]+\.trycloudflare\.com' tunnel.log
    sed -i "s#^WEB_ORIGIN=.*#WEB_ORIGIN=https://<that-host>#" .env.beta
    beta-local/stop.sh; beta-local/start.sh            # restart so the API picks up WEB_ORIGIN
    curl -s -o /dev/null -w "%{http_code}\n" https://<that-host>/ ; curl -s -w " %{http_code}\n" https://<that-host>/api/health/ready
The URL changes every tunnel restart. On this box cloudflared and localtunnel both fail (egress blocks tunnel endpoints), so no public URL exists yet.

## 6. BEFORE ANY EXPOSURE (mandatory)
The SuperAdmin test account `beta-admin@example.invalid` exists only in this box's DB (`/workspace/next-beta-data/pg`). A new machine starts with an empty DB, so it has no such account unless you copy the data dir. Check first:
    set -a; . ./.env.beta; set +a
    PGPASSWORD=$POSTGRES_PASSWORD psql -h 127.0.0.1 -p $PG_PORT -U $POSTGRES_USER -d $POSTGRES_DB \
      -c "select email, role, account_status, deleted_at from users order by created_at;"
Pick ONE:
- Delete (hard; cascades to its refresh tokens and swap orders, nulls audit-log actor):
    PGPASSWORD=$POSTGRES_PASSWORD psql -h 127.0.0.1 -p $PG_PORT -U $POSTGRES_USER -d $POSTGRES_DB \
      -c "delete from users where email = 'beta-admin@example.invalid';"
- Soft-delete + demote (login is refused because auth requires deleted_at null):
    PGPASSWORD=$POSTGRES_PASSWORD psql ... -c "update users set deleted_at = now(), role = 'Guest', auth_version = auth_version + 1 where email = 'beta-admin@example.invalid';"
- Rotate password (keeps the account; argon2id hash made with the repo's argon2, password read silently):
    read -rs NP; H=$(cd <repo> && NP="$NP" node -e "import('argon2').then(a=>a.default.hash(process.env.NP,{type:a.default.argon2id,memoryCost:19456,timeCost:2,parallelism:1})).then(console.log)"); unset NP
    PGPASSWORD=$POSTGRES_PASSWORD psql ... -c "update users set password_hash = '$H', auth_version = auth_version + 1 where email = 'beta-admin@example.invalid';"
Then revoke its sessions and confirm:
    PGPASSWORD=$POSTGRES_PASSWORD psql ... -c "update refresh_tokens set revoked_at = now() where revoked_at is null and user_id in (select id from users where email = 'beta-admin@example.invalid');"
    rm -f .beta-test-account        # the file that stored its password on this box
Also: do not reuse this box's `.env.beta` secrets; generate fresh ones (section 3). Old guest test accounts (`guest-*@example.invalid`) can be deleted the same way if unwanted.

## 7. Safety notes
- NODE_ENV=development: production fail-closed checks (Redis cluster, LI.FI key, private-RPC allowlist) are not active; they are untouched in code.
- Testnet RPCs only. Do not connect wallets holding real funds; the banner says so.
- Execution kill-switch `financial_operations_controls.global_execution` is off (false) and should stay off.
- A quick-tunnel URL is temporary and public to anyone who has the link.
- Publish / go-live stays with the owner.
