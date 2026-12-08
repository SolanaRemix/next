import { lazy, Suspense, useMemo, useState } from "react";
import { GlassCard } from "@next/ui";
import { Onboarding } from "./onboarding/Onboarding";
import { backendOnboardingStore, localOnboardingStore } from "./onboarding/onboardingStore";
import { WalletPanel } from "./wallet/WalletPanel";
import { useWallet } from "./wallet/WalletContext";
import { AuthPanel } from "./auth/AuthPanel";
import { useAuth } from "./auth/AuthContext";

const PerpetualTradingPanel = lazy(() =>
  import("./perpetuals/PerpetualTradingPanel").then((module) => ({
    default: module.PerpetualTradingPanel,
  })),
);
const SwapPanel = lazy(() =>
  import("./swaps/SwapPanel").then((module) => ({ default: module.SwapPanel })),
);
const SolanaMarketPanel = lazy(() =>
  import("./solana-market/SolanaMarketPanel").then((module) => ({
    default: module.SolanaMarketPanel,
  })),
);
const TokenScreeningPanel = lazy(() =>
  import("./token-screening/TokenScreeningPanel").then((module) => ({
    default: module.TokenScreeningPanel,
  })),
);
const SolanaSwapPanel = lazy(() =>
  import("./swaps/SolanaSwapPanel").then((module) => ({
    default: module.SolanaSwapPanel,
  })),
);
const BridgeQuotePanel = lazy(() =>
  import("./bridges/BridgeQuotePanel").then((module) => ({
    default: module.BridgeQuotePanel,
  })),
);
const FinancialControlsPanel = lazy(() =>
  import("./admin/FinancialControlsPanel").then((module) => ({
    default: module.FinancialControlsPanel,
  })),
);
const AggregatorControlsPanel = lazy(() =>
  import("./admin/AggregatorControlsPanel").then((module) => ({
    default: module.AggregatorControlsPanel,
  })),
);
const UserManagementPanel = lazy(() =>
  import("./admin/UserManagementPanel").then((module) => ({
    default: module.UserManagementPanel,
  })),
);
const AuditLogPanel = lazy(() =>
  import("./admin/AuditLogPanel").then((module) => ({
    default: module.AuditLogPanel,
  })),
);

export function App() {
  const [replayOnboarding, setReplayOnboarding] = useState(false);
  const { account, connect } = useWallet();
  const { accessToken, user } = useAuth();
  const roleRank = { Guest: 0, Viewer: 1, Trader: 2, EnterpriseAdmin: 3, SuperAdmin: 4 } as const;
  const swapToken = user && roleRank[user.role] >= roleRank.Viewer ? accessToken : null;
  const marketToken = user && roleRank[user.role] >= roleRank.Viewer ? accessToken : null;
  const riskToken = user && roleRank[user.role] >= roleRank.Trader ? accessToken : null;
  const solanaSwapToken = user && roleRank[user.role] >= roleRank.Trader ? accessToken : null;
  const evmSwapExecutionToken = user && roleRank[user.role] >= roleRank.Trader ? accessToken : null;
  const apiUrl = import.meta.env.VITE_API_URL;
  const onboardingStore = useMemo(
    () => apiUrl ? backendOnboardingStore(apiUrl) : localOnboardingStore,
    [apiUrl],
  );
  const connectWallet = (chain: "evm" | "solana") => {
    void connect(chain).catch(() => undefined);
  };

  return (
    <main className="app-shell">
      {/* LOCAL BETA-ONLY CHANGE: not committed upstream. */}
      <div
        role="alert"
        data-testid="beta-banner"
        style={{ position: "sticky", top: 0, zIndex: 9999, background: "#b45309", color: "#fff", padding: "10px 16px", textAlign: "center", fontWeight: 700, fontSize: "14px", letterSpacing: "0.02em" }}
      >
        BETA PREVIEW · development mode · testnet only · do not connect wallets holding real funds
      </div>
      <header className="app-header">
        <a className="brand" href="/" aria-label="Mega Gods Prompt NEXT home"><span className="brand-mark">M</span> MEGA GODS <span>NEXT</span></a>
        <button className="text-button" type="button" onClick={() => setReplayOnboarding(true)}>Replay onboarding</button>
      </header>
      <section className="hero">
        <p className="eyebrow">MULTI-CHAIN · SELF-CUSTODY</p>
        <h1>Your portfolio, <span>in your control.</span></h1>
        <p className="muted">Connect a wallet to inspect native balances and initiate wallet-approved transfers.</p>
      </section>
      <AuthPanel />
      {user?.role === "SuperAdmin" && accessToken && (
        <>
          <Suspense fallback={<GlassCard className="feature-loading">Loading administrator controls…</GlassCard>}>
            <FinancialControlsPanel accessToken={accessToken} />
          </Suspense>
          <Suspense fallback={<GlassCard className="feature-loading">Loading provider controls…</GlassCard>}>
            <AggregatorControlsPanel accessToken={accessToken} />
          </Suspense>
          <Suspense fallback={<GlassCard className="feature-loading">Loading user management…</GlassCard>}>
            <UserManagementPanel accessToken={accessToken} />
          </Suspense>
          <Suspense fallback={<GlassCard className="feature-loading">Loading audit log…</GlassCard>}>
            <AuditLogPanel accessToken={accessToken} />
          </Suspense>
        </>
      )}
      <div className="dashboard-grid">
        <WalletPanel />
        <GlassCard className="security-card">
          <p className="eyebrow">SECURITY FIRST</p>
          <h2>Your keys never leave your wallet.</h2>
          <p className="muted">This client does not request, store, or transmit private keys or recovery phrases. All transfers require wallet approval.</p>
        </GlassCard>
      </div>
      <section className="perpetual-section" aria-label="Perpetual trading risk check">
        <Suspense fallback={<GlassCard className="feature-loading">Loading risk tools…</GlassCard>}>
          <PerpetualTradingPanel accessToken={riskToken} authenticated={user !== null} />
        </Suspense>
      </section>
      <section className="perpetual-section" aria-label="Multi-aggregator swap quote">
        <Suspense fallback={<GlassCard className="feature-loading">Loading swap quotes…</GlassCard>}>
          <SwapPanel
            accessToken={swapToken}
            executionToken={evmSwapExecutionToken}
            account={account}
            authenticated={user !== null}
          />
        </Suspense>
      </section>
      <section className="perpetual-section" aria-label="Solana on-chain swap execution">
        <Suspense fallback={<GlassCard className="feature-loading">Loading Solana swap tools…</GlassCard>}>
          <SolanaSwapPanel
            accessToken={solanaSwapToken}
            account={account}
            onConnectWallet={() => connectWallet("solana")}
          />
        </Suspense>
      </section>
      <section className="perpetual-section" aria-label="Cross-chain bridge quote">
        <Suspense fallback={<GlassCard className="feature-loading">Loading bridge quotes…</GlassCard>}>
          <BridgeQuotePanel accessToken={swapToken} authenticated={user !== null} />
        </Suspense>
      </section>
      <section className="perpetual-section" aria-label="Solana token markets">
        <Suspense fallback={<GlassCard className="feature-loading">Loading Solana market data…</GlassCard>}>
          <SolanaMarketPanel accessToken={marketToken} />
        </Suspense>
      </section>
      <section className="perpetual-section" aria-label="EVM token contract screening">
        <Suspense fallback={<GlassCard className="feature-loading">Loading token screening…</GlassCard>}>
          <TokenScreeningPanel accessToken={marketToken} />
        </Suspense>
      </section>
      <footer>Self-custody wallet access · Always verify transaction details</footer>
      <Onboarding
        store={onboardingStore}
        onConnectWallet={connectWallet}
        onComplete={() => setReplayOnboarding(false)}
      />
      {replayOnboarding && (
        <Onboarding
          store={onboardingStore}
          replay
          onComplete={() => setReplayOnboarding(false)}
          onConnectWallet={connectWallet}
        />
      )}
    </main>
  );
}
