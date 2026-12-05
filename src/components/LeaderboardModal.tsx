import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Coins,
  Copy,
  Crown,
  Gift,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import {
  formatSuiIdentifier,
  isValidSuiIdentifier,
  normalizeSuiIdentifier,
} from '../blockchain/walletService';
import type { GoogleAccountProfile } from '../firebase';
import { getCharacterById } from '../game/config';
import type { DailyLeaderboardEntry, SaveData } from '../game/types';

interface LeaderboardModalProps {
  save: SaveData;
  account: GoogleAccountProfile | null;
  connectedWalletAddress: string | null;
  dailyRuns: DailyLeaderboardEntry[];
  loading: boolean;
  error: string | null;
  busyAction: string | null;
  onClose: () => void;
  onRefresh: () => void;
  onSignInGoogle: () => void;
  onPostMyBest: () => void;
  onSaveGiftAddress: (suiAddress: string) => Promise<{ ok: boolean; message: string }>;
  onGiftRunner: (recipientAddress: string, runnerName: string, rank: number) => void;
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
        className="h-9 w-9 shrink-0 rounded-lg border-2 border-[#040711] object-cover"
      />
    );
  }

  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#040711] font-[var(--font-display)] text-xs font-extrabold text-slate-950"
      style={{ backgroundColor: accentHex }}
    >
      {displayName.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function LeaderboardModal({
  save,
  account,
  connectedWalletAddress,
  dailyRuns,
  loading,
  error,
  busyAction,
  onClose,
  onRefresh,
  onSignInGoogle,
  onPostMyBest,
  onSaveGiftAddress,
  onGiftRunner,
}: LeaderboardModalProps) {
  const [walletInput, setWalletInput] = useState(
    () => save.blockchain.suiIdentifier || connectedWalletAddress || '',
  );
  const [walletNotice, setWalletNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingWallet, setSavingWallet] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setWalletInput((prev) => {
      if (save.blockchain.suiIdentifier) return save.blockchain.suiIdentifier;
      if (!prev && connectedWalletAddress) return connectedWalletAddress;
      return prev;
    });
  }, [save.blockchain.suiIdentifier, connectedWalletAddress]);

  const copyAddress = (key: string, value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 1500);
  };

  const handleWalletSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = walletInput.trim();
    if (!trimmed) {
      setWalletNotice({ ok: false, text: 'Enter a Sui address (0x...) or .sui name first.' });
      return;
    }
    if (!isValidSuiIdentifier(trimmed)) {
      setWalletNotice({
        ok: false,
        text: 'Enter a valid Sui address (0x...) or SuiNS name (e.g. yeti.sui).',
      });
      return;
    }

    const normalized = normalizeSuiIdentifier(trimmed);
    setSavingWallet(true);
    setWalletNotice(null);
    try {
      const res = await onSaveGiftAddress(normalized);
      setWalletInput(normalized);
      setWalletNotice({ ok: res.ok, text: res.message });
    } finally {
      setSavingWallet(false);
    }
  };

  const handleClearWallet = async () => {
    setSavingWallet(true);
    setWalletNotice(null);
    try {
      const res = await onSaveGiftAddress('');
      setWalletInput('');
      setWalletNotice({ ok: res.ok, text: res.message });
    } finally {
      setSavingWallet(false);
    }
  };

  const topEntry = dailyRuns[0] ?? null;
  const cutoffEntry = dailyRuns.length >= 20 ? dailyRuns[19] : null;
  const myIndex = account ? dailyRuns.findIndex((entry) => entry.uid === account.uid) : -1;
  const myEntry = myIndex >= 0 ? dailyRuns[myIndex] : null;
  const myBestCompareScore = Math.max(save.highScore, myEntry?.score ?? 0);

  let comparisonSummary = 'Complete a run to compare your score live with today’s Top 20.';
  if (myEntry) {
    if (myIndex === 0) {
      comparisonSummary = 'You hold #1 on today’s Top 20 Daily Board!';
    } else if (topEntry) {
      const gap = Math.max(1, topEntry.score - myEntry.score);
      comparisonSummary = `Live Rank #${myIndex + 1} of ${dailyRuns.length} · ${gap.toLocaleString()} pts behind #1`;
    }
  } else if (myBestCompareScore > 0) {
    if (dailyRuns.length < 20) {
      comparisonSummary = account
        ? `Your best ${myBestCompareScore.toLocaleString()} qualifies for Top ${dailyRuns.length + 1} — tap Post My Best!`
        : `Your best ${myBestCompareScore.toLocaleString()} qualifies for the Top 20 — Sign in to post!`;
    } else if (cutoffEntry && myBestCompareScore > cutoffEntry.score) {
      const wouldBeatRank =
        dailyRuns.findIndex((entry) => myBestCompareScore > entry.score) + 1;
      comparisonSummary = account
        ? `Your ${myBestCompareScore.toLocaleString()} beats #${wouldBeatRank} — tap Post My Best to enter!`
        : `Your ${myBestCompareScore.toLocaleString()} beats #${wouldBeatRank} — Sign in to claim it!`;
    } else if (cutoffEntry) {
      const needed = cutoffEntry.score - myBestCompareScore + 1;
      comparisonSummary = `Need +${needed.toLocaleString()} pts to break into today’s Top 20`;
    }
  }

  const savedGiftAddress = save.blockchain.suiIdentifier.trim();

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#040812]/86 p-3.5 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-leaderboard-title"
    >
      <div className="arcade-panel flex max-h-[86dvh] sm:max-h-[90dvh] w-full max-w-[364px] sm:max-w-3xl flex-col overflow-hidden rounded-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#040711] bg-[#131f38] px-3.5 py-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#040711] bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 shadow-[0_2px_0_#040711]">
              <Trophy className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="daily-leaderboard-title"
                className="arcade-title font-[var(--font-display)] text-sm sm:text-xl font-extrabold text-white leading-tight truncate"
              >
                Top 20 Daily Runs
              </h2>
              <p className="text-[11px] text-sky-200/85 truncate">
                Live rolling 24h community leaderboard · Real-time sync
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={onRefresh}
              aria-label="Refresh Daily Leaderboard"
              className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap min-h-[36px] touch-manipulation"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Top 20 Leaderboard"
              className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap min-h-[36px] touch-manipulation"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
          {/* 1. Community Score Comparison Card */}
          <section className="arcade-card rounded-xl p-3.5 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-[var(--font-display)] text-xs sm:text-sm font-extrabold text-white">
                    Your Score vs Community
                  </span>
                  {myIndex >= 0 && (
                    <span className="rounded-md border border-sky-400/45 bg-sky-950/70 px-2 py-0.5 font-[var(--font-mono)] text-[10px] font-extrabold text-sky-300">
                      Ranked #{myIndex + 1}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-300 leading-snug">{comparisonSummary}</p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {!account ? (
                  <button
                    type="button"
                    data-auth-trigger="true"
                    disabled={busyAction !== null}
                    onClick={onSignInGoogle}
                    className="arcade-btn-sm arcade-btn-white flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap min-h-[38px] touch-manipulation"
                  >
                    <LogIn className="h-3.5 w-3.5 text-sky-600" />
                    {busyAction === 'google_auth' ? 'Signing in...' : 'Sign in with Google'}
                  </button>
                ) : (
                  save.highScore > 0 && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={onPostMyBest}
                      className="arcade-btn-sm arcade-btn-gold flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap min-h-[38px] touch-manipulation"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      {busyAction === 'sync_board' ? 'Posting...' : 'Post My Best'}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="arcade-well mt-3 grid grid-cols-3 gap-2 rounded-xl p-2.5 sm:p-3 text-center tabular-nums">
              <div>
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-400">Your Best</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-sm sm:text-base font-extrabold text-sky-300">
                  {myBestCompareScore.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-400">
                  {Math.max(save.bestDistance, myEntry?.distance ?? 0).toLocaleString()}m
                </div>
              </div>
              <div>
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-400">#1 Today</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-sm sm:text-base font-extrabold text-amber-300">
                  {topEntry ? topEntry.score.toLocaleString() : '—'}
                </div>
                <div className="text-[10px] text-slate-400 truncate px-1">
                  {topEntry ? topEntry.displayName : 'No runs yet'}
                </div>
              </div>
              <div>
                <div className="text-[10px] sm:text-[11px] font-semibold text-slate-400">
                  {dailyRuns.length >= 20 ? '#20 Cutoff' : 'Top 20 Open'}
                </div>
                <div className="mt-0.5 font-[var(--font-mono)] text-sm sm:text-base font-extrabold text-white">
                  {cutoffEntry
                    ? cutoffEntry.score.toLocaleString()
                    : `${dailyRuns.length}/20`}
                </div>
                <div className="text-[10px] text-slate-400">
                  {cutoffEntry ? `${cutoffEntry.distance.toLocaleString()}m` : 'Spots active'}
                </div>
              </div>
            </div>
          </section>

          {/* 2. Sui Gift Wallet Address Editor */}
          <section className="arcade-card rounded-xl p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Wallet className="h-4 w-4 text-emerald-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-[var(--font-display)] text-xs sm:text-sm font-extrabold text-white">
                    Your Sui Gift Wallet
                  </h3>
                  <p className="text-[11px] text-slate-300/85">
                    Add your Sui address (`0x...` or `name.sui`) so other players can gift you SUI from the leaderboard.
                  </p>
                </div>
              </div>

              {savedGiftAddress && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-950/60 px-2 py-1 font-[var(--font-mono)] text-[10px] font-bold text-emerald-300 shrink-0">
                  <ShieldCheck className="h-3 w-3" />
                  {formatSuiIdentifier(savedGiftAddress)}
                </span>
              )}
            </div>

            <form onSubmit={handleWalletSubmit} className="mt-2.5 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={walletInput}
                onChange={(e) => {
                  setWalletInput(e.target.value);
                  if (walletNotice) setWalletNotice(null);
                }}
                placeholder="Enter 0x... Sui wallet or name.sui"
                autoComplete="off"
                spellCheck={false}
                maxLength={100}
                className="flex-1 rounded-xl border-2 border-[#040711] bg-[#0e172c] px-3 py-2 font-[var(--font-mono)] text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none min-h-[38px]"
              />

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {connectedWalletAddress && connectedWalletAddress !== walletInput.trim() && (
                  <button
                    type="button"
                    disabled={savingWallet}
                    onClick={() => {
                      setWalletInput(connectedWalletAddress);
                      setWalletNotice(null);
                    }}
                    className="arcade-btn-sm arcade-btn-slate rounded-xl px-2.5 py-2 text-[11px] font-bold text-sky-300 cursor-pointer whitespace-nowrap min-h-[38px]"
                  >
                    Use Connected
                  </button>
                )}

                <button
                  type="submit"
                  disabled={savingWallet || !walletInput.trim()}
                  className={`arcade-btn-sm flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap min-h-[38px] ${
                    !savingWallet && walletInput.trim() ? 'arcade-btn-emerald' : 'arcade-btn-slate'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  {savingWallet ? 'Saving...' : savedGiftAddress ? 'Update Wallet' : 'Save Wallet'}
                </button>

                {savedGiftAddress && (
                  <button
                    type="button"
                    disabled={savingWallet}
                    onClick={() => void handleClearWallet()}
                    aria-label="Remove saved Sui wallet address"
                    className="arcade-btn-sm arcade-btn-slate flex items-center justify-center rounded-xl px-2.5 py-2 text-rose-300 cursor-pointer min-h-[38px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </form>

            {walletNotice && (
              <p
                className={`mt-2 text-[11px] font-semibold ${
                  walletNotice.ok ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {walletNotice.text}
              </p>
            )}
            {!account && (
              <p className="mt-1.5 text-[10px] text-slate-400">
                Sign in with Google above to attach your saved Sui gift wallet to your public leaderboard runs.
              </p>
            )}
          </section>

          {/* 3. Live Top 20 Daily Runs Table */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-1.5">
                <Crown className="h-4 w-4 text-amber-300" />
                <h3 className="font-[var(--font-display)] text-xs sm:text-sm font-extrabold text-white">
                  Community Top 20 (Last 24h)
                </h3>
              </div>
              <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                {dailyRuns.length} {dailyRuns.length === 1 ? 'runner' : 'runners'} ranked
              </span>
            </div>

            {error ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/45 px-3.5 py-3 text-xs text-rose-200">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="arcade-btn-sm arcade-btn-rose rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Retry
                </button>
              </div>
            ) : loading && dailyRuns.length === 0 ? (
              <div className="space-y-2">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="arcade-well flex items-center justify-between rounded-xl px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-4 w-7 rounded bg-white/10" />
                      <div className="h-9 w-9 rounded-lg bg-white/10" />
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
              <div className="arcade-well rounded-xl px-4 py-4 text-xs text-slate-300">
                No runs posted in the last 24 hours yet.{' '}
                {account
                  ? save.highScore > 0
                    ? 'Tap "Post My Best" above or complete a run to take #1!'
                    : 'Play a run to set today’s #1 score.'
                  : 'Sign in with Google and complete a run to claim #1!'}
              </div>
            ) : (
              <div className="space-y-1.5">
                {dailyRuns.slice(0, 20).map((entry, idx) => {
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
                      className={`arcade-well flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 ${
                        isMe
                          ? 'ring-1 ring-sky-400/70'
                          : rank === 1
                            ? 'ring-1 ring-amber-400/50'
                            : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <span
                          className={`w-7 text-center font-[var(--font-mono)] text-xs font-extrabold tabular-nums shrink-0 ${rankColor}`}
                        >
                          #{rank}
                        </span>

                        <RunnerAvatar
                          photoURL={entry.photoURL}
                          displayName={entry.displayName}
                          accentHex={charCfg.accentHex}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                            <span className="text-xs sm:text-sm font-extrabold text-white truncate max-w-[160px] sm:max-w-[240px]">
                              {entry.displayName}
                            </span>
                            {rank <= 3 && (
                              <span className={`text-[10px] font-extrabold shrink-0 ${rankColor}`}>
                                · Prize Tier
                              </span>
                            )}
                            {isMe && (
                              <span className="text-[10px] font-extrabold text-sky-300 shrink-0">
                                · You
                              </span>
                            )}
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                            <span className="font-bold" style={{ color: charCfg.accentHex }}>
                              {charCfg.name}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{entry.difficulty}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeAge(entry.createdAtMs)}</span>
                            {entry.runCoins > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-0.5 text-amber-300/90 font-semibold tabular-nums">
                                  <Coins className="h-2.5 w-2.5" />
                                  {entry.runCoins}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-9 sm:pl-0 shrink-0">
                        {entry.suiAddress && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => copyAddress(`lb_${entry.id}`, entry.suiAddress || '')}
                              title={`Copy ${entry.suiAddress}`}
                              className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-lg px-2 py-1 font-[var(--font-mono)] text-[10px] font-bold text-slate-200 cursor-pointer whitespace-nowrap"
                            >
                              {copiedKey === `lb_${entry.id}` ? (
                                <Check className="h-2.5 w-2.5 text-emerald-300" />
                              ) : (
                                <Copy className="h-2.5 w-2.5 text-slate-400" />
                              )}
                              <span>{formatSuiIdentifier(entry.suiAddress)}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onGiftRunner(entry.suiAddress || '', entry.displayName, rank)
                              }
                              className="arcade-btn-sm arcade-btn-emerald flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
                            >
                              <Gift className="h-2.5 w-2.5" />
                              Gift SUI
                            </button>
                          </div>
                        )}

                        <div className="text-right font-[var(--font-mono)] tabular-nums shrink-0">
                          <div className="text-xs sm:text-sm font-extrabold text-white">
                            {entry.score.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {entry.distance.toLocaleString()}m
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
