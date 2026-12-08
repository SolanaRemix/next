# Mega Gods Prompt NEXT — local BETA runbook (dev mode, testnet RPCs, no real funds)

Status (2026-12-08): stack runs locally and works; **NO public tunnel is up** (see "Tunnel").

## Why not Docker
`docker` socket is root:docker 0660 and user `box` isn't in the docker group (no sudo), so compose could not be used.
The same stack runs as native processes instead: Postgres 17 (system binaries, private data dir), Redis 7.2.7
(built from source into /workspace/next-beta-tools/redis-server — no `make` on box), NestJS API, and a tiny
Node server (beta-local/proxy.mjs) that serves apps/web/dist and proxies /api -> API (one origin, so the
SameSite=Strict refresh cookie and relative VITE_API_URL=/api work). Runs on Node 24 (repo CI uses Node 22).

## Layout / ports (all new; nothing existing touched)
| what | port | bind |
|---|---|---|
| web + /api proxy (public entry) | 18080 | 0.0.0.0 |
| NestJS API | 13001 | * |
| Postgres (private cluster /workspace/next-beta-data/pg) | 15440 | 127.0.0.1 |
| Redis (standalone, password) | 16390 | 127.0.0.1 |
Logs: /workspace/next-beta-data/logs/{api,proxy,pg,redis,migrate}.log

## Start / stop / restart
    /workspace/next-beta/beta-local/start.sh     # pg, redis, migrate, api, proxy (skips what's running)
    /workspace/next-beta/beta-local/stop.sh      # stops all of the above
Restart API only (after editing .env.beta):
    pkill -f next-beta/apps/api/dist/main.js; set -a; . /workspace/next-beta/.env.beta; set +a
    cd /workspace/next-beta/apps/api && setsid nohup node dist/main.js >> /workspace/next-beta-data/logs/api.log 2>&1 < /dev/null &
Rebuild after code change:
    set -a; . .env.beta; set +a
    npm run build --workspace @next/api; VITE_API_URL=/api npm run build --workspace @next/web
Migrations: `npm run db:migrate --workspace @next/api` (start.sh runs it).
NOTE: processes do not survive a box restart; run start.sh again.

## Tunnel (BLOCKED in this environment)
Tried cloudflared quick tunnel (binary at /workspace/next-beta-tools/cloudflared): QUIC times out; with
`--protocol http2` the URL is issued but the edge handshake fails (TLS EOF; edge host resolves to 198.18.0.1,
i.e. egress-proxied). localtunnel (installed at /workspace/next-beta-tools/lt) got an API response once, then
"503 Tunnel Unavailable" and finally the service itself was unreachable; pinggy over ssh:443 was also closed
by 198.18.0.1. So this box cannot currently open a public tunnel. Not circumvented.
To retry later (URL changes every time):
    cd /workspace/next-beta; setsid nohup /workspace/next-beta-tools/cloudflared tunnel --no-autoupdate --protocol http2 --url http://localhost:18080 > tunnel.log 2>&1 < /dev/null &
    rg -o 'https://[a-z0-9-]+\.trycloudflare\.com' tunnel.log
Then set WEB_ORIGIN in .env.beta to that exact origin and restart the API (CORS; same-origin calls work regardless).
Alternative that needs no tunnel from this box: run the same start.sh on a machine with open egress, or give the owner
local port forwarding to 18080.

## Env var names in .env.beta (chmod 600, git-ignored; values never printed)
NODE_ENV (=development), PORT, WEB_ORIGIN, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD, REDIS_PASSWORD,
JWT_ACCESS_SECRET (random 48 bytes hex), PG_PORT, REDIS_PORT, DATABASE_URL, REDIS_URL, VITE_API_URL (=/api),
SOLANA_RPC_URL (devnet), EVM_RPC_URL_{1,10,56,137,8453,42161,43114} (Sepolia, OP Sepolia, BSC testnet, Polygon Amoy,
Base Sepolia, Arbitrum Sepolia, Avalanche Fuji — publicnode.com), LIFI_API_KEY / JUPITER_API_KEY / ZEROX_API_KEY /
ONEINCH_API_KEY (all EMPTY). RPC_PRIVATE_HOSTS not set (only enforced when NODE_ENV=production).
Test account (local only): /workspace/next-beta/.beta-test-account (chmod 600): beta-admin@example.invalid, promoted
to SuperAdmin via apps/api/scripts/bootstrap-admin.ts so quotes could be tested. Public sign-ups get role Guest.

## Local code changes (tracked repo: 1 file; nothing committed/pushed)
1. apps/web/src/App.tsx: sticky top banner "BETA PREVIEW · development mode · testnet only · do not connect wallets holding real funds".
Untracked additions: beta-local/{proxy.mjs,start.sh,stop.sh}, .env.beta, .beta-test-account, tunnel.log, BETA_RUNBOOK.md.
Production fail-closed checks (apps/api/src/config/environment.ts) are untouched; we boot with NODE_ENV=development, where they
don't apply (prod needs Redis *cluster*, LIFI key, private-RPC allowlist, https RPCs).

## Known limitations
- NODE_ENV=development => cookies not Secure, Redis standalone client, no LI.FI key requirement.
- Provider quotes hit real provider APIs with MAINNET token addresses (read-only quotes); RPCs are testnet-only. Wallet
  execution against testnets is untested here (no wallet).
- 0x and 1inch unavailable (no keys): /swaps/quote returns ParaSwap only, unavailableProviders ["0x","1inch"].
- CoinGecko portfolio prices return 503 without a key (expected). LI.FI works keyless at public rate limits (prod requires key).
- trust proxy is hard-coded to 1: behind cloudflared -> proxy.mjs -> API, proxy.mjs does not append X-Forwarded-For, so the
  API sees the client IP added by the tunnel; adding another proxy hop would break rate-limit IP detection.
- No seed/demo data exists; none loaded.
- Guest accounts can't call quote endpoints (Viewer+ required); only SuperAdmin can promote. 
- Service worker only registers in prod build (it is the prod build).
