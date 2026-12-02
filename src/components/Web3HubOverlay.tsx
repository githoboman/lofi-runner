import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Cloud,
  Coins,
  Copy,
  Crown,
  Database,
  Droplets,
  ExternalLink,
  FileJson,
  Image as ImageIcon,
  Link2,
  LogOut,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Unplug,
  UploadCloud,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import type { ConnectedSuiWallet, DetectedSuiWallet } from '../blockchain/suiWallet';
import {
  fetchSuiNetworkHealth,
  formatSuiIdentifier,
  getExplorerAddressUrl,
  getExplorerObjectUrl,
  getExplorerTxUrl,
  getMoveCallSnippet,
  getTestnetFaucetUrl,
  isSuiAddress,
  type MovePackageStatus,
  type OnChainAccountSummary,
  type SuiNetworkHealth,
} from '../blockchain/walletService';
import {
  fetchWalrusMetadataJson,
  getWalrusAggregatorUrl,
  getWalruscanBlobUrl,
  shortenBlobId,
} from '../blockchain/walrusService';
import { isInEmbeddedIframe, type GoogleAccountProfile } from '../firebase';
import { CHARACTERS, getCharacterById } from '../game/config';
import { isCharacterUnlocked } from '../game/storage';
import type {
  CharacterId,
  DailyLeaderboardEntry,
  SaveData,
  SuiNetworkId,
} from '../game/types';

interface Web3HubOverlayProps {
  save: SaveData;
  account: GoogleAccountProfile | null;
  detectedWallets: DetectedSuiWallet[];
  connectedWallet: ConnectedSuiWallet | null;
  onChainSummary: OnChainAccountSummary | null;
  onChainLoading: boolean;
  movePackageStatus: MovePackageStatus | null;
  busyAction: string | null;
  pinningCharId: CharacterId | null;
  walrusError: string | null;
  statusMessage: string | null;
  dailyRuns: DailyLeaderboardEntry[];
  dailyRunsLoading: boolean;
  dailyRunsError: string | null;
  onRefreshDailyRuns: () => void;
  onClose: () => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onSwitchNetwork: (network: SuiNetworkId) => void;
  onConnectWallet: (wallet: DetectedSuiWallet) => void;
  onDisconnectWallet: () => void;
  onRefreshOnChainState: () => void;
  onVerifyMovePackage: (packageId: string) => Promise<void>;
  onClearMovePackage: () => void;
  onCreateRunnerPass: () => void;
  onClaimCoins: () => void;
  onSubmitScore: () => void;
  onMintYetiNft: (charId: CharacterId) => void;
  onPinYetiWalrus: (charId: CharacterId) => void;
  onClearWalrusError: () => void;
}

function formatRelativeAge(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

function RunnerAvatar({
  photoURL,
  displayName,
  accentHex,
}: {
  photoURL: string;
  displayName: string;
  accentHex: string;
}) {
  const [failed, setFailed] = useState(false);

  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-8 w-8 shrink-0 rounded-lg border-2 border-[#040711] object-cover"
      />
    );
  }

  return (
    <div
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#040711] font-[var(--font-display)] text-[11px] font-extrabold text-slate-950"
      style={{ backgroundColor: accentHex }}
    >
      {displayName.slice(0, 2).toUpperCase()}
    </div>
  );
}

function GoogleLogo({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function Web3HubOverlay({
  save,
  account,
  detectedWallets,
  connectedWallet,
  onChainSummary,
  onChainLoading,
  movePackageStatus,
  busyAction,
  pinningCharId,
  walrusError,
  statusMessage,
  dailyRuns,
  dailyRunsLoading,
  dailyRunsError,
  onRefreshDailyRuns,
  onClose,
  onSignInGoogle,
  onSignOutGoogle,
  onSwitchNetwork,
  onConnectWallet,
  onDisconnectWallet,
  onRefreshOnChainState,
  onVerifyMovePackage,
  onClearMovePackage,
  onCreateRunnerPass,
  onClaimCoins,
  onSubmitScore,
  onMintYetiNft,
  onPinYetiWalrus,
  onClearWalrusError,
}: Web3HubOverlayProps) {
  const [health, setHealth] = useState<SuiNetworkHealth | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Move package configuration panel
  const [showPkgForm, setShowPkgForm] = useState(false);
  const [pkgInput, setPkgInput] = useState(movePackageStatus?.packageId || '');

  // Inline Walrus JSON Metadata Inspector state
  const [inspectedCharId, setInspectedCharId] = useState<CharacterId | null>(null);
  const [inspectedJson, setInspectedJson] = useState<Record<string, unknown> | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const network = save.blockchain.network;
  const walrusPins = save.blockchain.walrusPins ?? {};
  const pinnedCount = Object.keys(walrusPins).length;

  const verifiedPackageId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
  const runnerPass = onChainSummary?.runnerPass ?? null;
  const ownedNftsByChar = new Map(
    (onChainSummary?.ownedYetiNfts ?? []).map((n) => [n.characterId, n]),
  );

  const effectiveClaimedCoins = Math.max(
    save.blockchain.claimedCoins,
    runnerPass?.claimedLofiCoins ?? 0,
  );
  const claimableCoins = Math.max(0, save.lifetimeCoins - effectiveClaimedCoins);

  const effectiveOnChainBest = Math.max(
    save.blockchain.onChainBestScore,
    runnerPass?.bestScore ?? 0,
  );
  const canSubmitScore = save.highScore > 0 && save.highScore > effectiveOnChainBest;

  // Count only genuine wallet-signed Sui transactions or live owned on-chain NFTs
  const realOnChainReceipts = save.blockchain.receipts.filter((r) => r.mode === 'wallet');
  const mintedOnChainCount = CHARACTERS.filter((c) => {
    const owned = ownedNftsByChar.get(c.id);
    const localMinted = save.blockchain.mintedNfts[c.id];
    return Boolean(owned || (localMinted && localMinted.executionKind));
  }).length;

  useEffect(() => {
    setAvatarFailed(false);
  }, [account?.photoURL]);

  useEffect(() => {
    setPkgInput(movePackageStatus?.packageId || '');
  }, [movePackageStatus?.packageId, network]);

  useEffect(() => {
    let active = true;
    setHealth(null);
    fetchSuiNetworkHealth(network).then((res) => {
      if (active) setHealth(res);
    });
    return () => {
      active = false;
    };
  }, [network]);

  const copyText = (key: string, text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const handleToggleInspect = async (charId: CharacterId) => {
    if (inspectedCharId === charId) {
      setInspectedCharId(null);
      setInspectedJson(null);
      setInspectError(null);
      return;
    }

    const pin = walrusPins[charId];
    if (!pin) return;

    setInspectedCharId(charId);
    setInspectError(null);

    if (pin.metadata) {
      setInspectedJson(pin.metadata);
      return;
    }

    setInspectLoading(true);
    setInspectedJson(null);
    try {
      const liveJson = await fetchWalrusMetadataJson(pin.metadataBlobId);
      setInspectedJson(liveJson);
    } catch (err) {
      setInspectError(
        err instanceof Error ? err.message : 'Unable to fetch metadata from Walrus right now.',
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const handlePkgSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pkgInput.trim()) return;
    await onVerifyMovePackage(pkgInput.trim());
  };

  const inspectedPin = inspectedCharId ? walrusPins[inspectedCharId] : null;
  const inspectedChar = inspectedCharId ? getCharacterById(inspectedCharId) : null;
  const needsPassFirst = Boolean(verifiedPackageId && connectedWallet && !runnerPass);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#040812]/82 backdrop-blur-[2px] p-3.5 sm:p-6">
      <div className="arcade-panel flex max-h-[82dvh] sm:max-h-[90dvh] w-full max-w-[356px] sm:max-w-4xl flex-col overflow-hidden rounded-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#040711] bg-[#131f38] px-3 py-2.5 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation min-h-[36px]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <div className="min-w-0">
              <h2 className="arcade-title font-[var(--font-display)] text-sm sm:text-xl font-extrabold text-white leading-tight truncate">
                Sui &amp; Walrus On-Chain Vault
              </h2>
              <p className="hidden sm:block text-[11px] text-slate-300/80">
                Real Sui GraphQL transactions, Wallet Standard signing, and live Walrus Testnet storage
              </p>
            </div>
          </div>

          {/* Network Switcher */}
          <div className="arcade-well flex items-center gap-1 rounded-xl p-1 shrink-0">
            {(['testnet', 'mainnet'] as SuiNetworkId[]).map((net) => {
              const active = network === net;
              return (
                <button
                  key={net}
                  type="button"
                  onClick={() => onSwitchNetwork(net)}
                  className={`rounded-lg px-2.5 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs font-extrabold capitalize transition-all cursor-pointer whitespace-nowrap touch-manipulation ${
                    active
                      ? 'arcade-btn-sm arcade-btn-sky'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  Sui {net}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-6 space-y-3.5 sm:space-y-5">
          {/* ==================== 1. LIVE SUI WALLET & GRAPHQL CONNECTION ==================== */}
          <section className="arcade-card rounded-xl p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {connectedWallet?.walletIcon ? (
                  <img
                    src={connectedWallet.walletIcon}
                    alt={connectedWallet.walletName}
                    className="h-11 w-11 shrink-0 rounded-xl border-2 border-[#040711] bg-[#0a1222] p-1 object-contain"
                  />
                ) : (
                  <div className="arcade-well flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                    <Wallet className="h-5 w-5 text-sky-300" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <h3 className="font-[var(--font-display)] text-sm sm:text-base font-extrabold text-white truncate">
                      {connectedWallet
                        ? `${connectedWallet.walletName} Connected`
                        : 'Connect Sui Wallet'}
                    </h3>
                    {connectedWallet && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Live Signer
                      </span>
                    )}
                  </div>

                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-300/85 tabular-nums">
                    {connectedWallet ? (
                      <span className="font-[var(--font-mono)] font-bold text-sky-300">
                        {formatSuiIdentifier(connectedWallet.address)}
                      </span>
                    ) : (
                      <span>Sign real Sui transactions on {network} with zero mock fallbacks</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-[var(--font-mono)] text-[11px] text-slate-300">
                      {health === null
                        ? 'Connecting Sui GraphQL...'
                        : health.reachable && health.checkpoint
                          ? `Checkpoint #${Number(health.checkpoint).toLocaleString()}${health.epoch ? ` · Epoch ${health.epoch}` : ''}`
                          : 'Sui GraphQL unreachable'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Connected Wallet Controls */}
              {connectedWallet && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText('wallet_addr', connectedWallet.address)}
                    className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    {copiedKey === 'wallet_addr' ? (
                      <Check className="h-3 w-3 text-emerald-300" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-300" />
                    )}
                    {copiedKey === 'wallet_addr' ? 'Copied' : 'Copy'}
                  </button>

                  <a
                    href={getExplorerAddressUrl(network, connectedWallet.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-sky-300 whitespace-nowrap"
                  >
                    SuiScan
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  <button
                    type="button"
                    disabled={onChainLoading}
                    onClick={onRefreshOnChainState}
                    title="Refresh on-chain balance & owned objects"
                    className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    <RefreshCw className={`h-3 w-3 ${onChainLoading ? 'animate-spin' : ''}`} />
                    {onChainSummary?.suiBalanceFormatted ?? '0.0000 SUI'}
                  </button>

                  {network === 'testnet' && (
                    <a
                      href={getTestnetFaucetUrl(connectedWallet.address)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="arcade-btn-sm arcade-btn-walrus flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap"
                    >
                      <Droplets className="h-3 w-3" />
                      Get Testnet SUI
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={onDisconnectWallet}
                    className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-rose-300 cursor-pointer whitespace-nowrap"
                  >
                    <Unplug className="h-3 w-3" />
                    Disconnect
                  </button>
                </div>
              )}
            </div>

            {/* Wallet Picker (shown when no Sui wallet is connected) */}
            {!connectedWallet && (
              <div className="mt-3.5 border-t border-white/10 pt-3.5">
                {detectedWallets.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-300">
                      Detected Sui Wallets ({detectedWallets.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {detectedWallets.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => onConnectWallet(w)}
                          className="arcade-btn-sm arcade-btn-sky flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap min-h-[40px] touch-manipulation"
                        >
                          {w.icon ? (
                            <img
                              src={w.icon}
                              alt={w.name}
                              className="h-4 w-4 rounded object-contain"
                            />
                          ) : (
                            <Wallet className="h-4 w-4" />
                          )}
                          {busyAction === `connect_${w.id}` ? 'Connecting...' : `Connect ${w.name}`}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="arcade-well flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl p-3">
                    <div className="text-xs text-slate-300">
                      <span className="font-bold text-white">No Sui browser wallet detected.</span>{' '}
                      Install a Sui Wallet Standard extension to sign real on-chain transactions (Walrus Testnet pinning below still works with zero wallet).
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <a
                        href="https://slush.app/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="arcade-btn-sm arcade-btn-sky flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap"
                      >
                        Get Slush
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href="https://suiet.app/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                      >
                        Get Suiet
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Execution Mode & YetiRunnerPass Status Bar */}
            <div className="mt-3.5 border-t border-white/10 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-[11px] sm:text-xs text-slate-300 min-w-0">
                <span className="font-bold text-white">Execution Engine: </span>
                {verifiedPackageId ? (
                  <span className="text-emerald-300 font-bold">
                    Move Contract Live ({formatSuiIdentifier(verifiedPackageId)}::yeti_game)
                  </span>
                ) : (
                  <span className="text-teal-300 font-bold">
                    Live Sui PTB + Walrus Proof Anchoring
                  </span>
                )}
                {runnerPass && (
                  <span className="ml-1.5 text-slate-300 tabular-nums">
                    · Pass{' '}
                    <a
                      href={getExplorerObjectUrl(network, runnerPass.objectId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-[var(--font-mono)] text-sky-300 hover:underline"
                    >
                      {formatSuiIdentifier(runnerPass.objectId)}
                    </a>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {needsPassFirst && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={onCreateRunnerPass}
                    className="arcade-btn-sm arcade-btn-emerald flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="h-3 w-3" />
                    {busyAction === 'create_pass' ? 'Minting Pass...' : 'Create Runner Pass'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowPkgForm((v) => !v)}
                  className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  <Package className="h-3 w-3 text-sky-300" />
                  {verifiedPackageId ? 'Change Move Package' : 'Link Move Package'}
                </button>
              </div>
            </div>

            {/* Expandable Live Move Package Verifier */}
            {showPkgForm && (
              <form
                onSubmit={handlePkgSubmit}
                className="arcade-well mt-3 rounded-xl p-3 space-y-2.5"
              >
                <div className="text-xs font-extrabold text-white">
                  Verify Published <span className="font-[var(--font-mono)] text-sky-300">lofi_yeti_runner</span> Package on Sui {network}
                </div>
                <p className="text-[11px] text-slate-400">
                  Publish <span className="font-[var(--font-mono)]">contracts/lofi_yeti_runner</span> via{' '}
                  <span className="font-[var(--font-mono)] text-slate-200">sui client publish --gas-budget 100000000</span>, then paste the resulting Package ID below. We verify it live on Sui GraphQL before activating Move entry calls.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pkgInput}
                    onChange={(e) => setPkgInput(e.target.value)}
                    placeholder="0x... published Sui Move Package ID"
                    autoComplete="off"
                    spellCheck={false}
                    className="flex-1 rounded-xl border-2 border-[#040711] bg-[#0e172c] px-3 py-2 font-[var(--font-mono)] text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="submit"
                      disabled={busyAction !== null || !pkgInput.trim()}
                      className="arcade-btn-sm arcade-btn-sky rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      {busyAction === 'verify_pkg' ? 'Verifying...' : 'Verify On-Chain'}
                    </button>
                    {verifiedPackageId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClearMovePackage();
                          setPkgInput('');
                        }}
                        className="arcade-btn-sm arcade-btn-slate rounded-xl px-3 py-2 text-xs font-bold text-rose-300 cursor-pointer whitespace-nowrap"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                {movePackageStatus?.error && (
                  <p className="text-[11px] font-semibold text-rose-300">{movePackageStatus.error}</p>
                )}
              </form>
            )}

            {statusMessage && (
              <div className="arcade-well mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs text-sky-200">
                <span>{statusMessage}</span>
                {!account && isInEmbeddedIframe() && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="arcade-btn-sm arcade-btn-sky rounded-lg px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap touch-manipulation shrink-0"
                  >
                    Open in New Tab
                  </a>
                )}
              </div>
            )}
          </section>

          {/* ==================== 2. WALRUS VAULT & ON-CHAIN YETI NFT MINTING ==================== */}
          <section className="arcade-card rounded-xl p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <Database className="h-4 w-4 text-teal-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white leading-tight">
                    Lofi Mystic Yeti Vault · Walrus Testnet &amp; Sui Mint
                  </h3>
                  <p className="text-[11px] text-slate-300/80">
                    Pin portraits &amp; Sui Display JSON to Walrus (zero wallet) and mint verifiable Sui on-chain proofs / NFTs
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 tabular-nums shrink-0">
                <span className="text-teal-300 font-bold">{pinnedCount}/{CHARACTERS.length} Pinned</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300 font-bold">
                  {mintedOnChainCount}/{CHARACTERS.length} On-Chain
                </span>
              </div>
            </div>

            {walrusError && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/35 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
                <span>{walrusError}</span>
                <button
                  type="button"
                  onClick={onClearWalrusError}
                  className="arcade-btn-sm arcade-btn-slate rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              {CHARACTERS.map((char) => {
                const unlocked = isCharacterUnlocked(save, char.id);
                const ownedOnChainNft = ownedNftsByChar.get(char.id);
                const localMinted = save.blockchain.mintedNfts[char.id];
                const hasRealOnChainMint = Boolean(
                  ownedOnChainNft || (localMinted && localMinted.executionKind),
                );
                const pin = walrusPins[char.id];
                const isMinting = busyAction === `mint_${char.id}`;
                const isPinning = pinningCharId === char.id;
                const isInspecting = inspectedCharId === char.id;

                return (
                  <div
                    key={char.id}
                    className={`arcade-well flex flex-col justify-between rounded-xl p-3 text-center transition-colors ${
                      hasRealOnChainMint
                        ? 'ring-1 ring-emerald-400/60'
                        : pin
                          ? 'ring-1 ring-teal-400/55'
                          : ''
                    }`}
                  >
                    <div className="flex flex-col items-center">
                      <img
                        src={char.portraitUrl}
                        alt={char.name}
                        referrerPolicy="no-referrer"
                        className={`h-14 w-14 rounded-xl object-contain bg-[#0c1428] p-1 border-2 border-[#040711] ${
                          !unlocked ? 'opacity-50' : ''
                        }`}
                      />
                      <div className="mt-2 font-[var(--font-display)] text-xs font-extrabold text-white truncate max-w-full">
                        {char.name}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400 truncate max-w-full">
                        {char.tier}
                      </div>
                    </div>

                    <div className="mt-2.5 w-full space-y-1.5">
                      {unlocked ? (
                        <>
                          {pin ? (
                            <div className="space-y-1.5 text-left sm:text-center">
                              <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold text-teal-300">
                                <Check className="h-3 w-3 shrink-0" />
                                <span>Pinned · {pin.epochs} epochs</span>
                              </div>
                              <div className="flex items-center justify-center gap-1">
                                <span
                                  className="font-[var(--font-mono)] text-[10px] text-slate-300 truncate max-w-[106px]"
                                  title={pin.metadataBlobId}
                                >
                                  {shortenBlobId(pin.metadataBlobId)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyText(`blob_${char.id}`, pin.metadataBlobId)}
                                  aria-label={`Copy ${char.name} Walrus Blob ID`}
                                  className="rounded p-0.5 text-slate-400 hover:text-teal-300 cursor-pointer"
                                >
                                  {copiedKey === `blob_${char.id}` ? (
                                    <Check className="h-3 w-3 text-emerald-300" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-1">
                                <a
                                  href={pin.portraitUrl || getWalrusAggregatorUrl(pin.portraitBlobId)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="arcade-btn-sm arcade-btn-slate flex items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-bold text-teal-200 whitespace-nowrap"
                                >
                                  <ImageIcon className="h-2.5 w-2.5" />
                                  Art
                                </a>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleInspect(char.id)}
                                  className="arcade-btn-sm arcade-btn-slate flex items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-bold text-sky-200 cursor-pointer whitespace-nowrap"
                                >
                                  <FileJson className="h-2.5 w-2.5" />
                                  JSON
                                  {isInspecting ? (
                                    <ChevronUp className="h-2.5 w-2.5" />
                                  ) : (
                                    <ChevronDown className="h-2.5 w-2.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={pinningCharId !== null}
                              onClick={() => onPinYetiWalrus(char.id)}
                              className="arcade-btn-sm arcade-btn-walrus flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-extrabold whitespace-nowrap cursor-pointer touch-manipulation"
                            >
                              <UploadCloud className="h-3.5 w-3.5 shrink-0" />
                              {isPinning ? 'Pinning...' : 'Pin Walrus'}
                            </button>
                          )}

                          {ownedOnChainNft ? (
                            <a
                              href={getExplorerObjectUrl(network, ownedOnChainNft.objectId)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="arcade-btn-sm arcade-btn-emerald flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-extrabold whitespace-nowrap"
                            >
                              <Check className="h-3 w-3" />
                              View Sui NFT
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : hasRealOnChainMint && localMinted ? (
                            <a
                              href={
                                localMinted.executionKind === 'move_contract' &&
                                isSuiAddress(localMinted.objectId)
                                  ? getExplorerObjectUrl(localMinted.network, localMinted.objectId)
                                  : getExplorerTxUrl(localMinted.network, localMinted.digest)
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="arcade-btn-sm arcade-btn-emerald flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-extrabold whitespace-nowrap"
                            >
                              <Check className="h-3 w-3" />
                              SuiScan Tx
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled={!connectedWallet || busyAction !== null}
                              onClick={() => onMintYetiNft(char.id)}
                              title={
                                connectedWallet
                                  ? 'Sign a real Sui transaction linked to this Yeti’s Walrus metadata'
                                  : 'Connect a Sui wallet above to mint on-chain'
                              }
                              className={`arcade-btn-sm w-full rounded-xl py-1.5 text-[10px] font-extrabold whitespace-nowrap cursor-pointer touch-manipulation ${
                                connectedWallet && busyAction === null
                                  ? 'arcade-btn-sky'
                                  : 'arcade-btn-slate'
                              }`}
                            >
                              {isMinting
                                ? 'Signing Sui Tx...'
                                : !connectedWallet
                                  ? 'Connect Wallet'
                                  : verifiedPackageId
                                    ? 'Mint Sui NFT'
                                    : 'Mint on Sui'}
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="block py-1.5 text-[11px] font-semibold text-slate-500 tabular-nums">
                          Unlock at {char.unlockCoins} SUI
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Inline Walrus Metadata JSON Inspector Drawer */}
            {inspectedPin && inspectedChar && (
              <div className="arcade-well mt-3 rounded-xl p-3 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <div className="min-w-0">
                    <div className="font-[var(--font-display)] text-xs font-extrabold text-white">
                      {inspectedChar.name} · Walrus Testnet Metadata
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-[var(--font-mono)] text-[10px] text-slate-400">
                      <span>Blob: {shortenBlobId(inspectedPin.metadataBlobId)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Portrait: {shortenBlobId(inspectedPin.portraitBlobId)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <a
                      href={inspectedPin.metadataUrl || getWalrusAggregatorUrl(inspectedPin.metadataBlobId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="arcade-btn-sm arcade-btn-walrus flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-extrabold whitespace-nowrap"
                    >
                      Aggregator JSON
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                    <a
                      href={getWalruscanBlobUrl(inspectedPin.metadataBlobId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold text-sky-200 whitespace-nowrap"
                    >
                      Walruscan
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setInspectedCharId(null)}
                      className="arcade-btn-sm arcade-btn-slate rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>

                {inspectLoading ? (
                  <p className="text-xs text-slate-400">Loading JSON from Walrus Testnet aggregator...</p>
                ) : inspectError ? (
                  <p className="text-xs text-amber-300">{inspectError}</p>
                ) : inspectedJson ? (
                  <pre className="max-h-48 overflow-auto rounded-lg bg-[#050914] p-2.5 font-[var(--font-mono)] text-[10px] leading-relaxed text-teal-200/95">
                    {JSON.stringify(inspectedJson, null, 2)}
                  </pre>
                ) : null}
              </div>
            )}
          </section>

          {/* ==================== 3. ON-CHAIN REWARDS & HIGH SCORE TRANSACTIONS ==================== */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <section className="arcade-card flex flex-col justify-between rounded-xl p-3.5 sm:p-4">
              <div>
                <div className="flex items-center gap-2 text-amber-300">
                  <Coins className="h-4 w-4" />
                  <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white">
                    Claim Run Rewards On-Chain
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-300/80">
                  {verifiedPackageId
                    ? 'Executes claim_run_rewards on your Sui YetiRunnerPass.'
                    : 'Pins your reward proof on Walrus Testnet and signs a real Sui PTB on-chain.'}
                </p>

                <div className="arcade-well mt-3 grid grid-cols-2 gap-2 rounded-xl p-3 tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-400">Claimable Now</div>
                    <div className="mt-0.5 font-[var(--font-mono)] text-base font-extrabold text-amber-300">
                      {claimableCoins.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">On-Chain Claimed</div>
                    <div className="mt-0.5 font-[var(--font-mono)] text-base font-extrabold text-white">
                      {effectiveClaimedCoins.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!connectedWallet || claimableCoins <= 0 || busyAction !== null}
                onClick={needsPassFirst ? onCreateRunnerPass : onClaimCoins}
                className={`arcade-btn-sm mt-3.5 w-full rounded-xl py-2.5 text-xs font-extrabold whitespace-nowrap cursor-pointer touch-manipulation min-h-[42px] ${
                  connectedWallet && claimableCoins > 0 && busyAction === null
                    ? 'arcade-btn-gold'
                    : 'arcade-btn-slate'
                }`}
              >
                {busyAction === 'claim_coins'
                  ? 'Executing Sui Tx...'
                  : busyAction === 'create_pass'
                    ? 'Creating Runner Pass...'
                    : !connectedWallet
                      ? 'Connect Sui Wallet to Claim'
                      : claimableCoins <= 0
                        ? 'All Earned Coins Claimed'
                        : needsPassFirst
                          ? 'Step 1: Create On-Chain Pass'
                          : `Claim ${claimableCoins.toLocaleString()} Coins On-Chain`}
              </button>
            </section>

            <section className="arcade-card flex flex-col justify-between rounded-xl p-3.5 sm:p-4">
              <div>
                <div className="flex items-center gap-2 text-sky-300">
                  <Trophy className="h-4 w-4" />
                  <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white">
                    Verify High Score On-Chain
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-300/80">
                  {verifiedPackageId
                    ? 'Submits your best score & distance to your on-chain YetiRunnerPass.'
                    : 'Pins your high-score proof on Walrus Testnet and anchors it in a real Sui PTB.'}
                </p>

                <div className="arcade-well mt-3 grid grid-cols-2 gap-2 rounded-xl p-3 tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-400">Best Score</div>
                    <div className="mt-0.5 font-[var(--font-mono)] text-base font-extrabold text-sky-300">
                      {save.highScore.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">On-Chain Best</div>
                    <div className="mt-0.5 font-[var(--font-mono)] text-base font-extrabold text-white">
                      {effectiveOnChainBest.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!connectedWallet || !canSubmitScore || busyAction !== null}
                onClick={needsPassFirst ? onCreateRunnerPass : onSubmitScore}
                className={`arcade-btn-sm mt-3.5 w-full rounded-xl py-2.5 text-xs font-extrabold whitespace-nowrap cursor-pointer touch-manipulation min-h-[42px] ${
                  connectedWallet && canSubmitScore && busyAction === null
                    ? 'arcade-btn-sky'
                    : 'arcade-btn-slate'
                }`}
              >
                {busyAction === 'submit_score'
                  ? 'Executing Sui Tx...'
                  : busyAction === 'create_pass'
                    ? 'Creating Runner Pass...'
                    : !connectedWallet
                      ? 'Connect Sui Wallet to Submit'
                      : !canSubmitScore
                        ? save.highScore === 0
                          ? 'Complete a Run First'
                          : 'High Score Already On-Chain'
                        : needsPassFirst
                          ? 'Step 1: Create On-Chain Pass'
                          : `Submit ${save.highScore.toLocaleString()} On-Chain`}
              </button>
            </section>
          </div>

          {/* ==================== 4. LIVE ON-CHAIN TX LEDGER & MOVE SPEC ==================== */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
            <section className="arcade-card rounded-xl p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link2 className="h-3.5 w-3.5 text-emerald-300" />
                  <h3 className="font-[var(--font-display)] text-xs font-extrabold text-slate-200">
                    Verified Sui Transactions
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {realOnChainReceipts.length} finalized
                </span>
              </div>

              {realOnChainReceipts.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">
                  No Sui transactions signed yet. Connect a Sui wallet above and claim coins, submit your high score, or mint a Yeti to record a real transaction verifiable on SuiScan.
                </p>
              ) : (
                <div className="mt-2.5 space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {realOnChainReceipts.slice(0, 10).map((rcpt) => (
                    <div
                      key={rcpt.id}
                      className="arcade-well flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{rcpt.summary}</div>
                        <div className="font-[var(--font-mono)] text-[10px] text-slate-400 truncate">
                          {rcpt.digest.slice(0, 12)}... · {rcpt.network}
                          {rcpt.executionKind === 'move_contract' ? ' · Move' : ' · PTB+Walrus'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rcpt.walrusBlobId && (
                          <a
                            href={getWalruscanBlobUrl(rcpt.walrusBlobId)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-0.5 text-[10px] font-bold text-teal-300 hover:underline whitespace-nowrap"
                          >
                            Walrus
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                        <a
                          href={getExplorerTxUrl(rcpt.network, rcpt.digest)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-0.5 text-[11px] font-extrabold text-sky-300 hover:text-sky-200 whitespace-nowrap"
                        >
                          SuiScan
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="arcade-card rounded-xl p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  <h3 className="font-[var(--font-display)] text-xs font-extrabold text-slate-200">
                    Sui Move Contract &amp; GraphQL Endpoints
                  </h3>
                </div>
                <span
                  className={`text-[10px] font-extrabold ${
                    verifiedPackageId ? 'text-emerald-300' : 'text-teal-300'
                  }`}
                >
                  {verifiedPackageId ? 'Move Verified' : 'PTB Active'}
                </span>
              </div>
              <div className="mt-2.5 space-y-2 text-xs">
                <div className="arcade-well flex items-center justify-between gap-2 rounded-lg px-3 py-2">
                  <span className="text-slate-400">Module</span>
                  <span className="font-[var(--font-mono)] text-sky-300">
                    lofi_yeti_runner::yeti_game
                  </span>
                </div>
                <div className="arcade-well flex items-center justify-between gap-2 rounded-lg px-3 py-2">
                  <span className="text-slate-400">Package ID</span>
                  <span className="font-[var(--font-mono)] text-slate-200 truncate max-w-[62%]">
                    {verifiedPackageId ?? 'Not linked (using native Sui PTB)'}
                  </span>
                </div>
                <div className="arcade-well rounded-lg px-3 py-2 font-[var(--font-mono)] text-[11px] text-slate-300 break-all">
                  {getMoveCallSnippet(verifiedPackageId)}
                </div>
              </div>
            </section>
          </div>

          {/* ==================== 5. GOOGLE CLOUD SYNC & 24H DAILY TOP RUN ==================== */}
          <section className="arcade-card rounded-xl p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                {account && account.photoURL && !avatarFailed ? (
                  <img
                    src={account.photoURL}
                    alt={account.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-9 w-9 shrink-0 rounded-xl border-2 border-[#040711] object-cover"
                  />
                ) : (
                  <div className="arcade-well flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                    <UserIcon className="h-4 w-4 text-sky-300" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white truncate">
                      {account ? `${account.displayName} · Cloud Save` : 'Google Cloud Sync & Daily Board'}
                    </h3>
                    {account && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                        <Cloud className="h-3 w-3" />
                        Synced
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {account
                      ? account.email || 'Progress & runs synced across devices'
                      : 'Optional cross-device save & 24-hour community leaderboard'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {!account ? (
                  <button
                    type="button"
                    data-auth-trigger="true"
                    disabled={busyAction !== null}
                    onClick={onSignInGoogle}
                    className="arcade-btn-sm arcade-btn-white flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap min-h-[38px] touch-manipulation"
                  >
                    <GoogleLogo className="h-3.5 w-3.5" />
                    {busyAction === 'google_auth' ? 'Signing in...' : 'Sign in with Google'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={onSignOutGoogle}
                    className="arcade-btn-sm arcade-btn-slate flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap min-h-[36px] touch-manipulation"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                )}

                <button
                  type="button"
                  disabled={dailyRunsLoading}
                  onClick={onRefreshDailyRuns}
                  className="arcade-btn-sm arcade-btn-slate flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap min-h-[36px]"
                >
                  <RefreshCw className={`h-3 w-3 ${dailyRunsLoading ? 'animate-spin' : ''}`} />
                  {dailyRunsLoading ? 'Updating...' : 'Refresh Board'}
                </button>
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center gap-2 mb-2">
                <Crown className="h-4 w-4 text-amber-300 shrink-0" />
                <span className="font-[var(--font-display)] text-xs font-extrabold text-white">
                  Daily Top Run · Rolling 24h Leaderboard
                </span>
              </div>

              {dailyRunsError ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/45 px-3.5 py-3 text-xs text-rose-200">
                  <span>{dailyRunsError}</span>
                  <button
                    type="button"
                    onClick={onRefreshDailyRuns}
                    className="arcade-btn-sm arcade-btn-rose rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Try Again
                  </button>
                </div>
              ) : dailyRunsLoading && dailyRuns.length === 0 ? (
                <div className="space-y-2">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="arcade-well flex items-center justify-between rounded-xl px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-4 w-6 rounded bg-white/10" />
                        <div className="h-8 w-8 rounded-lg bg-white/10" />
                        <div className="space-y-1.5">
                          <div className="h-3 w-28 rounded bg-white/10" />
                          <div className="h-2.5 w-20 rounded bg-white/8" />
                        </div>
                      </div>
                      <div className="h-4 w-16 rounded bg-white/10" />
                    </div>
                  ))}
                </div>
              ) : dailyRuns.length === 0 ? (
                <div className="arcade-well rounded-xl px-4 py-3 text-xs text-slate-300">
                  No runs posted in the last 24 hours yet.{' '}
                  {account
                    ? 'Complete a run to claim #1 on today’s board.'
                    : 'Sign in with Google and complete a run to claim #1.'}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {dailyRuns.slice(0, 10).map((entry, idx) => {
                    const rank = idx + 1;
                    const isMe = account?.uid === entry.uid;
                    const charCfg = getCharacterById(entry.characterId);
                    const rankColor =
                      rank === 1
                        ? 'text-amber-300'
                        : rank === 2
                          ? 'text-slate-200'
                          : rank === 3
                            ? 'text-orange-300'
                            : 'text-slate-400';

                    return (
                      <div
                        key={entry.id}
                        className={`arcade-well flex items-center justify-between gap-3 rounded-xl px-3 py-2 ${
                          isMe
                            ? 'ring-1 ring-sky-400/60'
                            : rank === 1
                              ? 'ring-1 ring-amber-400/45'
                              : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <span
                            className={`w-6 text-center font-[var(--font-mono)] text-xs font-extrabold tabular-nums shrink-0 ${rankColor}`}
                          >
                            #{rank}
                          </span>

                          <RunnerAvatar
                            photoURL={entry.photoURL}
                            displayName={entry.displayName}
                            accentHex={charCfg.accentHex}
                          />

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-extrabold text-white truncate">
                                {entry.displayName}
                              </span>
                              {isMe && (
                                <span className="text-[10px] font-extrabold text-sky-300 shrink-0">
                                  · You
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                              <span className="font-bold" style={{ color: charCfg.accentHex }}>
                                {charCfg.name}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{entry.difficulty}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatRelativeAge(entry.createdAtMs)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right font-[var(--font-mono)] tabular-nums shrink-0">
                          <div className="text-xs sm:text-sm font-extrabold text-white">
                            {entry.score.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {entry.distance.toLocaleString()}m
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
