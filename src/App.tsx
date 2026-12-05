import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Coins,
  Flame,
  Ghost,
  Heart,
  Lock,
  Music,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShoppingBag,
  Sparkles,
  SprayCan,
  Sword,
  Timer,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  connectInAppTestnetWallet,
  connectSuiWallet,
  disconnectSuiWallet,
  executeClaimCoinsTx,
  executeCreateRunnerPassTx,
  executeMintYetiNftTx,
  executeSendSuiRewardTx,
  executeSubmitScoreTx,
  resolveRecipientSuiAddress,
  subscribeSuiWallets,
  type ConnectedSuiWallet,
  type DetectedSuiWallet,
  type GeneratedTestnetWallet,
} from './blockchain/suiWallet';
import {
  fetchOnChainAccountSummary,
  fetchOnChainLeaderboardEntries,
  formatSuiIdentifier,
  getConfiguredMovePackageId,
  parseSuiAmountToMist,
  setConfiguredMovePackageId,
  verifyMovePackageOnChain,
  type MovePackageStatus,
  type OnChainAccountSummary,
} from './blockchain/walletService';
import { pinActionProofToWalrus, pinYetiToWalrus } from './blockchain/walrusService';
import { ArcadeToggle } from './components/ArcadeToggle';
import { LeaderboardModal } from './components/LeaderboardModal';
import { StoreOverlay } from './components/StoreOverlay';
import { Web3HubOverlay } from './components/Web3HubOverlay';
import {
  fetchDailyTopRuns,
  isInEmbeddedIframe,
  loadAndMergeCloudProfile,
  recordCloudReceipt,
  recordDailyRun,
  signInWithGoogle,
  signOutGoogle,
  subscribeToAuth,
  subscribeToDailyTopRuns,
  syncCloudProfile,
  toGoogleAccountProfile,
  updateUserDailyRunsSuiAddress,
  type GoogleAccountProfile,
} from './firebase';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  BOARD_CLAIMED_DURATION,
  CHARACTERS,
  DIFFICULTIES,
  MUSIC_BEATS,
  SCENE_NAMES,
  SCENE_ORDER,
  SCENE_SHORT_NAMES,
  STAR_DURATION,
  STORE_BOOSTERS,
  STORE_UPGRADES,
  SWORD_DURATION,
  getCharacterById,
  getGraffitiTagById,
  getMusicBeatLabel,
  getSkateboardById,
  getTodayDailyMutator,
  getUpgradeCost,
} from './game/config';
import { RunnerEngine } from './game/engine';
import {
  isCharacterUnlocked,
  loadSaveData,
  resetSaveData,
  writeSaveData,
} from './game/storage';
import type {
  BoosterId,
  CharacterId,
  DailyLeaderboardEntry,
  DifficultyId,
  GameScreen,
  GraffitiTagId,
  HudSnapshot,
  MusicBeatId,
  OnChainLeaderboardEntry,
  RunModeId,
  SaveData,
  SceneId,
  SkateboardId,
  SuiNetworkId,
  UpgradeId,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  distance: 0,
  runCoins: 0,
  lives: 1,
  maxLives: 1,
  speed: 19,
  characterId: 'og_lofi',
  sceneId: 'frost_sanctuary',
  sceneName: SCENE_NAMES.frost_sanctuary,
  sceneProgress: 0,
  swordRemaining: 0,
  swordDuration: SWORD_DURATION,
  starRemaining: 0,
  starDuration: STAR_DURATION,
  sceneFadeOpacity: 0,
  portalWarpColor: '#e0f2fe',
  portalSplitActive: false,
  villainThreat: 0,
  yetiSource: 'procedural',
  introActive: false,
  replayActive: false,
  replayStuntLabel: null,
  replayProgress: 0,
  replayRecordedSec: 0,
  replaySlowMo: false,
  comboCount: 0,
  comboMultiplier: 1,
  feverCharge: 0,
  feverRemaining: 0,
  feverDuration: 6.5,
  giantRemaining: 0,
  timeSlowRemaining: 0,
  chaosSurgeRemaining: 0,
  runMode: 'classic',
  activeMutatorName: null,
  beatPhase: 0,
  emoteCooldown: 0,
  ghostGapMeters: null,
  boardRemaining: 0,
  boardDuration: BOARD_CLAIMED_DURATION,
  boardName: null,
};

function CharacterAvatar({
  src,
  alt,
  accentHex,
  className = 'h-12 w-12',
}: {
  src: string;
  alt: string;
  accentHex: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border-2 border-[#040711] shadow-[0_3px_0_#040711,inset_0_1px_0_rgba(255,255,255,0.28)] font-[var(--font-display)] font-extrabold text-slate-950 shrink-0 ${className}`}
        style={{ backgroundColor: accentHex }}
      >
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-xl object-contain bg-[#0e172c] p-1 border-2 border-[#040711] shadow-[0_3px_0_#040711,inset_0_1px_0_rgba(255,255,255,0.16)] shrink-0 ${className}`}
    />
  );
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RunnerEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<GameScreen>('menu');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [previewCharId, setPreviewCharId] = useState<CharacterId>(() => loadSaveData().selectedCharacter);
  const [lastRun, setLastRun] = useState<{
    score: number;
    distance: number;
    runCoins: number;
    isNewBest: boolean;
  } | null>(null);
  const [previewSceneId, setPreviewSceneId] = useState<SceneId>(
    () => getCharacterById(loadSaveData().selectedCharacter).homeWorldId,
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [runMode, setRunMode] = useState<RunModeId>('classic');

  // Google Account Cloud Sync + Live Sui Wallet Standard state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [account, setAccount] = useState<GoogleAccountProfile | null>(null);
  const [detectedWallets, setDetectedWallets] = useState<DetectedSuiWallet[]>([]);
  const [connectedWallet, setConnectedWallet] = useState<ConnectedSuiWallet | null>(null);
  const [onChainSummary, setOnChainSummary] = useState<OnChainAccountSummary | null>(null);
  const [onChainLoading, setOnChainLoading] = useState(false);
  const [movePackageStatus, setMovePackageStatus] = useState<MovePackageStatus | null>(null);
  const [web3Busy, setWeb3Busy] = useState<string | null>(null);
  const [web3Status, setWeb3Status] = useState<string | null>(null);
  const [pinningCharId, setPinningCharId] = useState<CharacterId | null>(null);
  const [walrusError, setWalrusError] = useState<string | null>(null);
  const authInFlightRef = useRef(false);
  const [dailyRuns, setDailyRuns] = useState<DailyLeaderboardEntry[]>([]);
  const [dailyRunsLoading, setDailyRunsLoading] = useState(false);
  const [dailyRunsError, setDailyRunsError] = useState<string | null>(null);
  const [onChainLeaderboard, setOnChainLeaderboard] = useState<OnChainLeaderboardEntry[]>([]);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [prefilledGiftRecipient, setPrefilledGiftRecipient] = useState<{
    address: string;
    name?: string;
    rank?: number;
  } | null>(null);

  const saveRef = useRef(save);
  saveRef.current = save;

  const screenRef = useRef(screen);
  screenRef.current = screen;

  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  firebaseUserRef.current = firebaseUser;

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      writeSaveData(next);
      const user = firebaseUserRef.current;
      if (user) {
        syncCloudProfile(user, next).catch(() => {
          // Handled via handleFirestoreError logs; keep local save intact
        });
      }
      return next;
    });
  }, []);

  const refreshDailyRuns = useCallback(async () => {
    setDailyRunsLoading(true);
    setDailyRunsError(null);
    try {
      const entries = await fetchDailyTopRuns(20);
      setDailyRuns(entries);
    } catch {
      setDailyRunsError('Unable to load the 24-hour community leaderboard right now.');
    } finally {
      setDailyRunsLoading(false);
    }
  }, []);

  // Real-time Firestore listener for Top 20 Daily Runs whenever LeaderboardModal or Vault is open
  useEffect(() => {
    if (!leaderboardOpen && screen !== 'web3') return;
    setDailyRunsLoading(true);
    setDailyRunsError(null);
    const unsubscribe = subscribeToDailyTopRuns(
      20,
      (entries) => {
        setDailyRuns(entries);
        setDailyRunsLoading(false);
      },
      () => {
        setDailyRunsError('Unable to load the 24-hour Top 20 leaderboard right now.');
        setDailyRunsLoading(false);
      },
    );
    return unsubscribe;
  }, [leaderboardOpen, screen]);

  // Subscribe to Firebase Google Auth state across desktop & mobile sessions
  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      setFirebaseUser(user);
      setAccount(user ? toGoogleAccountProfile(user) : null);

      if (user) {
        loadAndMergeCloudProfile(user, saveRef.current)
          .then((merged) => {
            writeSaveData(merged);
            setSave(merged);
            engineRef.current?.setCharacter(merged.selectedCharacter, false);
            engineRef.current?.setSkateboard(merged.equippedBoard);
          })
          .catch(() => {
            // Keep local save if offline
          });
      }
    });
    return unsubscribe;
  }, []);

  // Auto-discover installed Sui Wallet Standard browser extensions (Slush, Suiet, Phantom, etc.)
  useEffect(() => {
    return subscribeSuiWallets((wallets) => {
      setDetectedWallets(wallets);
    });
  }, []);

  // Verify any configured Move package ID on live Sui GraphQL whenever the network changes
  useEffect(() => {
    let active = true;
    const configuredPkg = getConfiguredMovePackageId(save.blockchain.network);
    if (!configuredPkg) {
      setMovePackageStatus(null);
      return;
    }
    verifyMovePackageOnChain(save.blockchain.network, configuredPkg)
      .then((status) => {
        if (active) setMovePackageStatus(status);
      })
      .catch(() => {
        if (active) setMovePackageStatus(null);
      });
    return () => {
      active = false;
    };
  }, [save.blockchain.network]);

  const syncLiveOnChainState = useCallback(
    async (
      wallet: ConnectedSuiWallet | null,
      network: SuiNetworkId,
      verifiedPkgId: string | null,
    ) => {
      if (!wallet) {
        setOnChainSummary(null);
        return;
      }
      setOnChainLoading(true);
      try {
        const summary = await fetchOnChainAccountSummary(network, wallet.address, verifiedPkgId);
        setOnChainSummary(summary);
      } catch {
        setOnChainSummary(null);
      } finally {
        setOnChainLoading(false);
      }
    },
    [],
  );

  // Sync live SUI balance + owned YetiRunnerPass + owned YetiCharacterNFT objects via Sui GraphQL
  useEffect(() => {
    const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
    void syncLiveOnChainState(connectedWallet, save.blockchain.network, verifiedPkgId);
  }, [
    connectedWallet,
    save.blockchain.network,
    movePackageStatus?.verified,
    movePackageStatus?.packageId,
    syncLiveOnChainState,
  ]);

  // Sync on-chain Sui HighScoreSubmitted leaderboard whenever a verified Move package is active
  useEffect(() => {
    let active = true;
    const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
    if (!verifiedPkgId) {
      setOnChainLeaderboard([]);
      return;
    }
    fetchOnChainLeaderboardEntries(save.blockchain.network, verifiedPkgId)
      .then((entries) => {
        if (active) setOnChainLeaderboard(entries);
      })
      .catch(() => {
        if (active) setOnChainLeaderboard([]);
      });
    return () => {
      active = false;
    };
  }, [save.blockchain.network, movePackageStatus?.verified, movePackageStatus?.packageId]);

  // Mount WebGL RunnerEngine once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const initial = saveRef.current;
    const engine = new RunnerEngine(
      container,
      initial.selectedCharacter,
      initial.settings.difficulty,
      initial.settings.sfxEnabled,
      initial.settings.musicEnabled,
      initial.settings.musicBeat,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onGameOver: (result) => {
          const prev = saveRef.current;
          const isNewBest = result.score > prev.highScore;
          const isNewBestDistance = result.distance > prev.bestDistance;
          setLastRun({
            score: result.score,
            distance: result.distance,
            runCoins: result.runCoins,
            isNewBest,
          });
          setScreen('gameover');

          const nextLifetime = prev.lifetimeCoins + result.runCoins;
          const nextUnlocked = new Set<CharacterId>(prev.unlockedCharacters);
          for (const c of CHARACTERS) {
            if (nextLifetime >= c.unlockCoins) nextUnlocked.add(c.id);
          }
          const nextSave: SaveData = {
            ...prev,
            lifetimeCoins: nextLifetime,
            coinBalance: prev.coinBalance + result.runCoins,
            unlockedCharacters: Array.from(nextUnlocked),
            highScore: Math.max(prev.highScore, result.score),
            bestDistance: Math.max(prev.bestDistance, result.distance),
            bestRunPath:
              isNewBestDistance && result.ghostPath.length >= 2
                ? result.ghostPath
                : prev.bestRunPath,
          };

          updateSave(() => nextSave);

          const user = firebaseUserRef.current;
          if (user && result.score > 0) {
            recordDailyRun(user, nextSave, {
              score: result.score,
              distance: result.distance,
              runCoins: result.runCoins,
              characterId: prev.selectedCharacter,
              difficulty: prev.settings.difficulty,
            })
              .then(() => {
                if (screenRef.current === 'web3') {
                  void refreshDailyRuns();
                }
              })
              .catch(() => {
                // Keep gameplay uninterrupted if offline
              });
          }
        },
        onPauseRequest: () => {
          if (screenRef.current === 'playing') {
            engine.setScreen('paused');
            setScreen('paused');
          } else if (screenRef.current === 'paused') {
            engine.setScreen('playing');
            setScreen('playing');
          }
        },
        onContextLost: (lost) => {
          setContextLost(lost);
        },
      },
    );

    engine.setSkateboard(initial.equippedBoard);
    engineRef.current = engine;

    const unlockOnGesture = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('[data-auth-trigger="true"]')) {
        return;
      }
      engine.unlockAudio();
    };
    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
      engine.dispose();
      engineRef.current = null;
    };
  }, [updateSave, refreshDailyRuns]);

  const handleStartGame = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setLeaderboardOpen(false);
    setConfirmReset(false);

    const cur = saveRef.current;
    const activeBoosters = cur.equippedBoosters.filter((id) => (cur.boosters[id] ?? 0) > 0);
    const todayMutator = getTodayDailyMutator();
    const topRival = dailyRuns[0];
    engine.setLoadout({
      upgrades: cur.upgrades,
      activeBoosters,
      runMode,
      dailyMutatorId: todayMutator.id,
      graffitiTagId: cur.equippedTag,
      skateboardId: cur.equippedBoard,
      ghostBestDistance: cur.bestDistance > 0 ? cur.bestDistance : (topRival?.distance ?? 650),
      ghostPath: cur.bestRunPath,
      ghostLabel: cur.bestDistance > 0 ? 'YOUR BEST' : (topRival?.displayName ?? 'RIVAL'),
    });

    // Consume 1 charge of each armed booster for this run
    if (activeBoosters.length > 0) {
      updateSave((prev) => {
        const nextBoosters = { ...prev.boosters };
        for (const id of activeBoosters) {
          nextBoosters[id] = Math.max(0, (nextBoosters[id] ?? 0) - 1);
        }
        const nextEquipped = prev.equippedBoosters.filter((id) => (nextBoosters[id] ?? 0) > 0);
        return {
          ...prev,
          boosters: nextBoosters,
          equippedBoosters: nextEquipped,
        };
      });
    }

    engine.setCharacter(cur.selectedCharacter, false);
    setScreen('playing');
    engine.startRun();
  }, [dailyRuns, runMode, updateSave]);

  const handleGoMenu = useCallback(() => {
    const engine = engineRef.current;
    setLeaderboardOpen(false);
    setConfirmReset(false);
    setPreviewCharId(saveRef.current.selectedCharacter);
    setScreen('menu');
    if (engine) {
      engine.audio.play('uiClick');
      engine.setCharacter(saveRef.current.selectedCharacter, false);
      engine.setSkateboard(saveRef.current.equippedBoard);
      engine.setScreen('menu');
      engine.previewScene(previewSceneId);
    }
  }, [previewSceneId]);

  const handleOpenCharacter = useCallback(() => {
    const engine = engineRef.current;
    const selected = saveRef.current.selectedCharacter;
    const homeWorld = getCharacterById(selected).homeWorldId;
    setLeaderboardOpen(false);
    setPreviewCharId(selected);
    setPreviewSceneId(homeWorld);
    setScreen('character');
    if (engine) {
      engine.audio.play('uiClick');
      engine.setCharacter(selected, true);
      engine.previewScene(homeWorld);
      engine.setScreen('character');
    }
  }, []);

  const handleOpenStore = useCallback(() => {
    const engine = engineRef.current;
    setLeaderboardOpen(false);
    setConfirmReset(false);
    setScreen('store');
    if (engine) {
      engine.audio.play('uiClick');
      engine.setScreen('store');
    }
  }, []);

  const handleOpenWeb3 = useCallback(() => {
    const engine = engineRef.current;
    setLeaderboardOpen(false);
    setConfirmReset(false);
    setWeb3Status(null);
    setScreen('web3');
    void refreshDailyRuns();
    if (engine) {
      engine.audio.play('uiClick');
      engine.setScreen('web3');
    }
  }, [refreshDailyRuns]);

  const handleOpenLeaderboard = useCallback(() => {
    setConfirmReset(false);
    setLeaderboardOpen(true);
    engineRef.current?.audio.play('uiClick');
  }, []);

  const handleOpenSettings = useCallback(() => {
    const engine = engineRef.current;
    setLeaderboardOpen(false);
    setConfirmReset(false);
    setScreen('settings');
    if (engine) {
      engine.audio.play('uiClick');
      engine.setScreen('settings');
    }
  }, []);

  // Store purchase & loadout handlers
  const handleBuyUpgrade = useCallback(
    (upgradeId: UpgradeId) => {
      const cfg = STORE_UPGRADES.find((u) => u.id === upgradeId);
      if (!cfg) return;
      const cur = saveRef.current;
      const level = cur.upgrades[upgradeId] ?? 0;
      if (level >= cfg.maxLevel) return;
      const cost = getUpgradeCost(cfg, level);
      if (cur.coinBalance < cost) return;
      engineRef.current?.audio.play('coin');
      updateSave((prev) => ({
        ...prev,
        coinBalance: prev.coinBalance - cost,
        upgrades: { ...prev.upgrades, [upgradeId]: level + 1 },
      }));
    },
    [updateSave],
  );

  const handleBuyBooster = useCallback(
    (boosterId: BoosterId) => {
      const cfg = STORE_BOOSTERS.find((b) => b.id === boosterId);
      if (!cfg) return;
      const cur = saveRef.current;
      const owned = cur.boosters[boosterId] ?? 0;
      if (owned >= cfg.maxStack || cur.coinBalance < cfg.cost) return;
      engineRef.current?.audio.play('coin');
      updateSave((prev) => {
        const nextOwned = (prev.boosters[boosterId] ?? 0) + 1;
        const nextEquipped = prev.equippedBoosters.includes(boosterId)
          ? prev.equippedBoosters
          : [...prev.equippedBoosters, boosterId];
        return {
          ...prev,
          coinBalance: prev.coinBalance - cfg.cost,
          boosters: { ...prev.boosters, [boosterId]: nextOwned },
          equippedBoosters: nextEquipped,
        };
      });
    },
    [updateSave],
  );

  const handleToggleBooster = useCallback(
    (boosterId: BoosterId) => {
      const cur = saveRef.current;
      if ((cur.boosters[boosterId] ?? 0) <= 0) return;
      engineRef.current?.audio.play('uiClick');
      updateSave((prev) => {
        const armed = prev.equippedBoosters.includes(boosterId);
        return {
          ...prev,
          equippedBoosters: armed
            ? prev.equippedBoosters.filter((id) => id !== boosterId)
            : [...prev.equippedBoosters, boosterId],
        };
      });
    },
    [updateSave],
  );

  const handleUnlockCharacterInStore = useCallback(
    (charId: CharacterId) => {
      const cfg = getCharacterById(charId);
      const cur = saveRef.current;
      if (isCharacterUnlocked(cur, charId) || cur.coinBalance < cfg.unlockCoins) return;
      engineRef.current?.audio.play('star');
      engineRef.current?.setCharacter(charId, true);
      engineRef.current?.previewScene(cfg.homeWorldId);
      setPreviewCharId(charId);
      setPreviewSceneId(cfg.homeWorldId);
      updateSave((prev) => ({
        ...prev,
        coinBalance: prev.coinBalance - cfg.unlockCoins,
        selectedCharacter: charId,
        unlockedCharacters: Array.from(new Set([...prev.unlockedCharacters, charId])),
      }));
    },
    [updateSave],
  );

  const handleEquipCharacterFromStore = useCallback(
    (charId: CharacterId) => {
      const cfg = getCharacterById(charId);
      engineRef.current?.audio.play('uiClick');
      engineRef.current?.setCharacter(charId, true);
      engineRef.current?.previewScene(cfg.homeWorldId);
      setPreviewCharId(charId);
      setPreviewSceneId(cfg.homeWorldId);
      updateSave((prev) => ({ ...prev, selectedCharacter: charId }));
    },
    [updateSave],
  );

  const handleUnlockTag = useCallback(
    (tagId: GraffitiTagId) => {
      const cfg = getGraffitiTagById(tagId);
      const cur = saveRef.current;
      if (cur.unlockedTags.includes(tagId) || cur.coinBalance < cfg.cost) return;
      engineRef.current?.audio.play('spray');
      updateSave((prev) => ({
        ...prev,
        coinBalance: prev.coinBalance - cfg.cost,
        unlockedTags: Array.from(new Set([...prev.unlockedTags, tagId])),
        equippedTag: tagId,
      }));
    },
    [updateSave],
  );

  const handleEquipTag = useCallback(
    (tagId: GraffitiTagId) => {
      const cur = saveRef.current;
      const cfg = getGraffitiTagById(tagId);
      if (cfg.cost > 0 && !cur.unlockedTags.includes(tagId)) return;
      engineRef.current?.audio.play('uiClick');
      updateSave((prev) => ({ ...prev, equippedTag: tagId }));
    },
    [updateSave],
  );

  const handleUnlockBoard = useCallback(
    (boardId: SkateboardId) => {
      const cfg = getSkateboardById(boardId);
      const cur = saveRef.current;
      if (cur.unlockedBoards.includes(boardId) || cur.coinBalance < cfg.cost) return;
      engineRef.current?.audio.play('coin');
      engineRef.current?.setSkateboard(boardId);
      updateSave((prev) => ({
        ...prev,
        coinBalance: prev.coinBalance - cfg.cost,
        unlockedBoards: Array.from(new Set([...prev.unlockedBoards, boardId])),
        equippedBoard: boardId,
      }));
    },
    [updateSave],
  );

  const handleEquipBoard = useCallback(
    (boardId: SkateboardId | 'none') => {
      const cur = saveRef.current;
      if (boardId !== 'none' && !cur.unlockedBoards.includes(boardId)) {
        return;
      }
      engineRef.current?.audio.play('uiClick');
      engineRef.current?.setSkateboard(boardId);
      updateSave((prev) => ({ ...prev, equippedBoard: boardId }));
    },
    [updateSave],
  );

  // Google Sign-In handler (direct signInWithPopup with gesture preservation & lock-safe timeout)
  const handleSignInGoogle = useCallback(() => {
    if (authInFlightRef.current) return;
    authInFlightRef.current = true;
    setWeb3Busy('google_auth');
    setWeb3Status(null);

    // Safety timer prevents permanent button lockout if an embedded WebView silently drops the popup
    const safetyUnlockTimer = window.setTimeout(() => {
      if (authInFlightRef.current) {
        authInFlightRef.current = false;
        setWeb3Busy((cur) => (cur === 'google_auth' ? null : cur));
      }
    }, 35_000);

    // Call signInWithGoogle synchronously inside the click event stack so iOS Safari / Android Chrome
    // preserves the user-activation gesture required for the Google OAuth popup.
    signInWithGoogle()
      .then((user) => {
        setFirebaseUser(user);
        setAccount(toGoogleAccountProfile(user));
        setWeb3Status(
          `Signed in as ${user.displayName || user.email || 'Google Player'}. Progress synced.`,
        );
        engineRef.current?.audio.play('uiClick');
      })
      .catch((err) => {
        const code = (err as { code?: string })?.code ?? '';
        const inIframe = isInEmbeddedIframe();
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          setWeb3Status(
            inIframe
              ? 'Sign-in window closed. On phones, open the app in Chrome or Safari if pop-ups close inside the preview.'
              : 'Google sign-in window was closed. Tap Sign In again to retry.',
          );
        } else if (code === 'auth/popup-blocked') {
          setWeb3Status(
            inIframe
              ? 'Pop-up blocked inside this preview. Tap "Open in New Tab" or allow pop-ups in your browser.'
              : 'Pop-up was blocked by your browser. Allow pop-ups for this site and tap Sign In again.',
          );
        } else if (code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
          setWeb3Status(
            `Domain "${host}" is not authorized for Google Sign-In yet. Add it in Firebase Console -> Authentication -> Settings -> Authorized domains.`,
          );
        } else if (code === 'auth/operation-not-supported-in-this-environment') {
          setWeb3Status('Google Sign-In is blocked by this in-app browser or WebView. Open the link in Safari or Chrome.');
        } else if (code === 'auth/network-request-failed') {
          setWeb3Status('Network error during Google Sign-In. Check your connection and try again.');
        } else {
          const detail = code ? ` (${code})` : '';
          setWeb3Status(
            `${err instanceof Error ? err.message : 'Unable to sign in with Google right now.'}${detail}`,
          );
        }
      })
      .finally(() => {
        window.clearTimeout(safetyUnlockTimer);
        authInFlightRef.current = false;
        setWeb3Busy(null);
      });
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    setWeb3Busy('google_auth');
    try {
      await signOutGoogle();
      setWeb3Status('Signed out of Google. Local progress remains saved on this device.');
      engineRef.current?.audio.play('uiClick');
    } finally {
      setWeb3Busy(null);
    }
  }, []);

  const handleSwitchNetwork = useCallback(
    (network: SuiNetworkId) => {
      engineRef.current?.audio.play('uiClick');
      setWeb3Status(null);
      updateSave((prev) => ({
        ...prev,
        blockchain: { ...prev.blockchain, network },
      }));
    },
    [updateSave],
  );

  const handleConnectWallet = useCallback(
    async (wallet: DetectedSuiWallet) => {
      setWeb3Busy(`connect_${wallet.id}`);
      setWeb3Status(null);
      try {
        const connected = await connectSuiWallet(wallet);
        setConnectedWallet(connected);
        updateSave((prev) => ({
          ...prev,
          blockchain: { ...prev.blockchain, suiIdentifier: connected.address },
        }));
        setWeb3Status(
          `Connected ${connected.walletName} (${formatSuiIdentifier(connected.address)}) on Sui ${saveRef.current.blockchain.network}.`,
        );
        engineRef.current?.audio.play('uiClick');
      } catch (err) {
        setWeb3Status(
          err instanceof Error ? err.message : `Unable to connect ${wallet.name}.`,
        );
      } finally {
        setWeb3Busy(null);
      }
    },
    [updateSave],
  );

  const handleConnectInAppWallet = useCallback(
    (walletOverride?: GeneratedTestnetWallet) => {
      setWeb3Status(null);
      try {
        const connected = connectInAppTestnetWallet(walletOverride);
        setConnectedWallet(connected);
        updateSave((prev) => ({
          ...prev,
          blockchain: {
            ...prev.blockchain,
            network: 'testnet',
            suiIdentifier: connected.address,
          },
        }));
        setWeb3Status(
          `Connected In-App Sui Testnet Wallet (${formatSuiIdentifier(connected.address)}). Send Testnet SUI or tap 1-Click Faucet to sign transactions.`,
        );
        engineRef.current?.audio.play('uiClick');
      } catch (err) {
        setWeb3Status(
          err instanceof Error ? err.message : 'Unable to connect In-App Sui Testnet Wallet.',
        );
      }
    },
    [updateSave],
  );

  const handleDisconnectWallet = useCallback(async () => {
    setWeb3Busy('disconnect_wallet');
    try {
      await disconnectSuiWallet(connectedWallet);
      setConnectedWallet(null);
      setOnChainSummary(null);
      setWeb3Status('Disconnected Sui wallet.');
      engineRef.current?.audio.play('uiClick');
    } finally {
      setWeb3Busy(null);
    }
  }, [connectedWallet]);

  const handleRefreshOnChainState = useCallback(() => {
    if (!connectedWallet) return;
    engineRef.current?.audio.play('uiClick');
    const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
    void syncLiveOnChainState(connectedWallet, saveRef.current.blockchain.network, verifiedPkgId);
  }, [connectedWallet, movePackageStatus, syncLiveOnChainState]);

  const handleVerifyMovePackage = useCallback(
    async (packageId: string) => {
      const network = saveRef.current.blockchain.network;
      setWeb3Busy('verify_pkg');
      setWeb3Status(null);
      try {
        const status = await verifyMovePackageOnChain(network, packageId);
        setMovePackageStatus(status);
        if (status.verified) {
          setConfiguredMovePackageId(network, status.packageId);
          setWeb3Status(
            `Verified Move package ${formatSuiIdentifier(status.packageId)}::yeti_game live on Sui ${network}.`,
          );
          engineRef.current?.audio.play('star');
          if (connectedWallet) {
            await syncLiveOnChainState(connectedWallet, network, status.packageId);
          }
        } else {
          setWeb3Status(status.error || 'Move package could not be verified on-chain.');
        }
      } catch (err) {
        setWeb3Status(err instanceof Error ? err.message : 'Unable to verify Move package.');
      } finally {
        setWeb3Busy(null);
      }
    },
    [connectedWallet, syncLiveOnChainState],
  );

  const handleClearMovePackage = useCallback(() => {
    const network = saveRef.current.blockchain.network;
    setConfiguredMovePackageId(network, null);
    setMovePackageStatus(null);
    setWeb3Status(`Switched Sui ${network} to live Sui PTB + Walrus Proof Anchoring mode.`);
    engineRef.current?.audio.play('uiClick');
  }, []);

  const handleCreateRunnerPass = useCallback(async () => {
    if (!connectedWallet) {
      setWeb3Status('Connect a Sui wallet first to create your on-chain YetiRunnerPass.');
      return;
    }
    const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
    if (!verifiedPkgId) {
      setWeb3Status('Link and verify a published Move package ID before creating a Runner Pass.');
      return;
    }

    const network = saveRef.current.blockchain.network;
    setWeb3Busy('create_pass');
    setWeb3Status(null);
    try {
      const { digest, passObjectId } = await executeCreateRunnerPassTx({
        connected: connectedWallet,
        network,
        packageId: verifiedPkgId,
      });
      await syncLiveOnChainState(connectedWallet, network, verifiedPkgId);
      setWeb3Status(
        passObjectId
          ? `Created on-chain YetiRunnerPass ${formatSuiIdentifier(passObjectId)} (tx ${digest.slice(0, 10)}...).`
          : `Created on-chain YetiRunnerPass (tx ${digest.slice(0, 10)}...).`,
      );
      engineRef.current?.audio.play('portalWarp');
    } catch (err) {
      setWeb3Status(err instanceof Error ? err.message : 'Unable to create YetiRunnerPass on Sui.');
    } finally {
      setWeb3Busy(null);
    }
  }, [connectedWallet, movePackageStatus, syncLiveOnChainState]);

  const handleClaimCoins = useCallback(async () => {
    if (!connectedWallet) {
      setWeb3Status('Connect a Sui wallet first to claim coins on-chain.');
      return;
    }
    const cur = saveRef.current;
    const network = cur.blockchain.network;
    const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
    const passObjectId = onChainSummary?.runnerPass?.objectId ?? null;
    const effectiveClaimed = Math.max(
      cur.blockchain.claimedCoins,
      onChainSummary?.runnerPass?.claimedLofiCoins ?? 0,
    );
    const claimable = Math.max(0, cur.lifetimeCoins - effectiveClaimed);
    if (claimable <= 0) return;

    setWeb3Busy('claim_coins');
    setWeb3Status(null);
    try {
      // Step 1: Pin real reward claim proof JSON to Walrus Testnet
      const proofPin = await pinActionProofToWalrus({
        kind: 'claim_coins',
        network,
        walletAddress: connectedWallet.address,
        amount: claimable,
      });

      // Step 2: Sign & execute real Sui transaction on-chain via Wallet Standard + Sui GraphQL
      const txRes = await executeClaimCoinsTx({
        connected: connectedWallet,
        network,
        amount: claimable,
        walrusBlobId: proofPin.blobId,
        verifiedPackageId: verifiedPkgId,
        runnerPassObjectId: passObjectId,
      });

      const timestamp = Date.now();
      const receipt = {
        id: `claim_coins_${timestamp}`,
        kind: 'claim_coins' as const,
        summary: `Claimed ${claimable.toLocaleString()} SUI Runner Coins`,
        digest: txRes.digest,
        network,
        timestamp,
        mode: 'wallet' as const,
        suiIdentifier: connectedWallet.address,
        walrusBlobId: proofPin.blobId,
        executionKind: txRes.executionKind,
      };

      const nextSave: SaveData = {
        ...cur,
        blockchain: {
          ...cur.blockchain,
          suiIdentifier: connectedWallet.address,
          claimedCoins: effectiveClaimed + claimable,
          receipts: [receipt, ...cur.blockchain.receipts].slice(0, 20),
        },
      };
      writeSaveData(nextSave);
      setSave(nextSave);

      const user = firebaseUserRef.current;
      if (user) {
        await recordCloudReceipt(user, nextSave, receipt, connectedWallet.address).catch(() => {});
      }

      await syncLiveOnChainState(connectedWallet, network, verifiedPkgId);
      setWeb3Status(
        `Confirmed on Sui ${network}: claimed ${claimable.toLocaleString()} coins (tx ${txRes.digest.slice(0, 10)}...).`,
      );
      engineRef.current?.audio.play('coin');
    } catch (err) {
      setWeb3Status(
        err instanceof Error ? err.message : 'Unable to execute Sui reward claim transaction.',
      );
    } finally {
      setWeb3Busy(null);
    }
  }, [connectedWallet, movePackageStatus, onChainSummary, syncLiveOnChainState]);

  const handleSubmitScore = useCallback(async () => {
    if (!connectedWallet) {
      setWeb3Status('Connect a Sui wallet first to submit your high score on-chain.');
      return;
    }
    const cur = saveRef.current;
    const network = cur.blockchain.network;
    const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
    const passObjectId = onChainSummary?.runnerPass?.objectId ?? null;
    const effectiveBest = Math.max(
      cur.blockchain.onChainBestScore,
      onChainSummary?.runnerPass?.bestScore ?? 0,
    );
    if (cur.highScore <= 0 || cur.highScore <= effectiveBest) return;

    setWeb3Busy('submit_score');
    setWeb3Status(null);
    try {
      // Step 1: Pin real high-score proof JSON to Walrus Testnet
      const proofPin = await pinActionProofToWalrus({
        kind: 'submit_score',
        network,
        walletAddress: connectedWallet.address,
        score: cur.highScore,
        distance: cur.bestDistance,
        characterId: cur.selectedCharacter,
      });

      // Step 2: Sign & execute real Sui transaction on-chain
      const txRes = await executeSubmitScoreTx({
        connected: connectedWallet,
        network,
        score: cur.highScore,
        distance: cur.bestDistance,
        characterId: cur.selectedCharacter,
        walrusBlobId: proofPin.blobId,
        verifiedPackageId: verifiedPkgId,
        runnerPassObjectId: passObjectId,
      });

      const timestamp = Date.now();
      const receipt = {
        id: `submit_score_${timestamp}`,
        kind: 'submit_score' as const,
        summary: `Verified High Score ${cur.highScore.toLocaleString()} (${cur.bestDistance}m)`,
        digest: txRes.digest,
        network,
        timestamp,
        mode: 'wallet' as const,
        suiIdentifier: connectedWallet.address,
        walrusBlobId: proofPin.blobId,
        executionKind: txRes.executionKind,
      };

      const nextSave: SaveData = {
        ...cur,
        blockchain: {
          ...cur.blockchain,
          suiIdentifier: connectedWallet.address,
          onChainBestScore: Math.max(effectiveBest, cur.highScore),
          receipts: [receipt, ...cur.blockchain.receipts].slice(0, 20),
        },
      };
      writeSaveData(nextSave);
      setSave(nextSave);

      const user = firebaseUserRef.current;
      if (user) {
        await recordCloudReceipt(user, nextSave, receipt, connectedWallet.address).catch(() => {});
        await recordDailyRun(user, nextSave, {
          score: cur.highScore,
          distance: cur.bestDistance,
          runCoins: Math.min(10_000_000, cur.coinBalance),
          characterId: cur.selectedCharacter,
          difficulty: cur.settings.difficulty,
        }).catch(() => {});
        void refreshDailyRuns();
      }

      await syncLiveOnChainState(connectedWallet, network, verifiedPkgId);
      if (verifiedPkgId) {
        const entries = await fetchOnChainLeaderboardEntries(network, verifiedPkgId).catch(() => []);
        setOnChainLeaderboard(entries);
      }
      setWeb3Status(
        `Confirmed on Sui ${network}: high score ${cur.highScore.toLocaleString()} verified (tx ${txRes.digest.slice(0, 10)}...).`,
      );
      engineRef.current?.audio.play('star');
    } catch (err) {
      setWeb3Status(
        err instanceof Error ? err.message : 'Unable to execute Sui high-score transaction.',
      );
    } finally {
      setWeb3Busy(null);
    }
  }, [connectedWallet, movePackageStatus, onChainSummary, refreshDailyRuns, syncLiveOnChainState]);

  const handleSyncBestToDailyBoard = useCallback(async () => {
    const user = firebaseUserRef.current;
    const cur = saveRef.current;
    if (!user) {
      setWeb3Status('Sign in with Google to post your personal best to the 24h community leaderboard.');
      return;
    }
    if (cur.highScore <= 0) {
      setWeb3Status('Complete at least one run before posting to the leaderboard.');
      return;
    }
    setWeb3Busy('sync_board');
    setWeb3Status(null);
    try {
      await recordDailyRun(user, cur, {
        score: cur.highScore,
        distance: cur.bestDistance,
        runCoins: Math.min(10_000_000, cur.coinBalance),
        characterId: cur.selectedCharacter,
        difficulty: cur.settings.difficulty,
      });
      await refreshDailyRuns();
      setWeb3Status(`Posted your ${cur.highScore.toLocaleString()} best score to the 24h Daily Top Run board.`);
      engineRef.current?.audio.play('star');
    } catch (err) {
      setWeb3Status(
        err instanceof Error ? err.message : 'Unable to post your best score to the leaderboard right now.',
      );
    } finally {
      setWeb3Busy(null);
    }
  }, [refreshDailyRuns]);

  const handleSaveGiftSuiAddress = useCallback(
    async (suiAddress: string): Promise<{ ok: boolean; message: string }> => {
      updateSave((prev) => ({
        ...prev,
        blockchain: {
          ...prev.blockchain,
          suiIdentifier: suiAddress,
        },
      }));

      const user = firebaseUserRef.current;
      if (user) {
        try {
          const updatedCount = await updateUserDailyRunsSuiAddress(user, suiAddress);
          engineRef.current?.audio.play('uiClick');
          if (!suiAddress) {
            return {
              ok: true,
              message: 'Removed Sui gift address from your profile and leaderboard.',
            };
          }
          return {
            ok: true,
            message:
              updatedCount > 0
                ? 'Saved and synced live to your Top 20 leaderboard runs!'
                : 'Saved to your profile! Any runs you post will show this gift address.',
          };
        } catch {
          return {
            ok: false,
            message: 'Saved locally, but could not sync to leaderboard runs right now.',
          };
        }
      }

      engineRef.current?.audio.play('uiClick');
      return {
        ok: true,
        message: suiAddress
          ? 'Saved locally. Sign in with Google to attach it to your public runs.'
          : 'Cleared local gift address.',
      };
    },
    [updateSave],
  );

  const handleGiftRunner = useCallback(
    (recipientAddress: string, runnerName: string, rank: number) => {
      engineRef.current?.audio.play('uiClick');
      setPrefilledGiftRecipient({ address: recipientAddress, name: runnerName, rank });
      setLeaderboardOpen(false);
      setConfirmReset(false);
      setWeb3Status(`Gift SUI recipient prefilled: ${runnerName} (#${rank})`);
      setScreen('web3');
      engineRef.current?.setScreen('web3');
    },
    [],
  );

  const handleSendCampaignReward = useCallback(
    async (params: { recipient: string; amountSui: string; note: string }) => {
      if (!connectedWallet) {
        setWeb3Status('Connect a funded Sui wallet first to distribute campaign rewards.');
        return;
      }
      const network = saveRef.current.blockchain.network;
      const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;
      const amountMist = parseSuiAmountToMist(params.amountSui);
      if (!amountMist) {
        setWeb3Status('Enter a valid SUI reward amount greater than 0 (e.g. 0.1).');
        return;
      }

      setWeb3Busy('campaign_payout');
      setWeb3Status(null);
      try {
        const resolvedRecipient = await resolveRecipientSuiAddress(network, params.recipient);
        const numericSui = Number(params.amountSui.trim());
        const proofPin = await pinActionProofToWalrus({
          kind: 'campaign_payout',
          network,
          walletAddress: connectedWallet.address,
          recipientAddress: resolvedRecipient,
          amount: numericSui,
          note: params.note.trim() || 'Campaign Winner Payout',
        });

        const txRes = await executeSendSuiRewardTx({
          connected: connectedWallet,
          network,
          recipientAddress: resolvedRecipient,
          amountMist,
          walrusBlobId: proofPin.blobId,
          note: params.note,
        });

        const timestamp = Date.now();
        const receipt = {
          id: `campaign_payout_${timestamp}`,
          kind: 'campaign_payout' as const,
          summary: `Sent ${params.amountSui.trim()} SUI to ${formatSuiIdentifier(resolvedRecipient)}`,
          digest: txRes.digest,
          network,
          timestamp,
          mode: 'wallet' as const,
          suiIdentifier: resolvedRecipient,
          walrusBlobId: proofPin.blobId,
          executionKind: txRes.executionKind,
        };

        updateSave((prev) => ({
          ...prev,
          blockchain: {
            ...prev.blockchain,
            receipts: [receipt, ...prev.blockchain.receipts].slice(0, 20),
          },
        }));

        await syncLiveOnChainState(connectedWallet, network, verifiedPkgId);
        setWeb3Status(
          `Sent ${params.amountSui.trim()} SUI on Sui ${network} to ${formatSuiIdentifier(resolvedRecipient)} (tx ${txRes.digest.slice(0, 10)}...).`,
        );
        engineRef.current?.audio.play('coin');
      } catch (err) {
        setWeb3Status(
          err instanceof Error ? err.message : 'Unable to send Sui campaign reward transaction.',
        );
      } finally {
        setWeb3Busy(null);
      }
    },
    [connectedWallet, movePackageStatus, syncLiveOnChainState, updateSave],
  );

  const handleMintYetiNft = useCallback(
    async (charId: CharacterId) => {
      if (!connectedWallet) {
        setWeb3Status('Connect a Sui wallet first to mint this Yeti on-chain.');
        return;
      }
      const cur = saveRef.current;
      if (!isCharacterUnlocked(cur, charId)) return;

      const cfg = getCharacterById(charId);
      const network = cur.blockchain.network;
      const verifiedPkgId = movePackageStatus?.verified ? movePackageStatus.packageId : null;

      setWeb3Busy(`mint_${charId}`);
      setWeb3Status(null);
      try {
        // Step 1: Ensure portrait PNG & Sui Display NFT metadata JSON are pinned on Walrus Testnet
        let pin = cur.blockchain.walrusPins?.[charId];
        if (!pin) {
          const pinRes = await pinYetiToWalrus(charId, connectedWallet.address);
          pin = {
            characterId: pinRes.characterId,
            portraitBlobId: pinRes.portraitBlobId,
            portraitUrl: pinRes.portraitUrl,
            metadataBlobId: pinRes.metadataBlobId,
            metadataUrl: pinRes.metadataUrl,
            suiObjectId: pinRes.suiObjectId,
            epochs: pinRes.epochs,
            pinnedAt: pinRes.pinnedAt,
            metadata: pinRes.metadata,
          };
        }

        // Step 2: Sign & execute real Sui mint transaction referencing the real Walrus metadata Blob ID
        const txRes = await executeMintYetiNftTx({
          connected: connectedWallet,
          network,
          character: cfg,
          walrusMetadataBlobId: pin.metadataBlobId,
          verifiedPackageId: verifiedPkgId,
        });

        const timestamp = Date.now();
        const receipt = {
          id: `mint_yeti_${timestamp}`,
          kind: 'mint_yeti' as const,
          summary: `Minted ${cfg.name} Yeti on Sui`,
          digest: txRes.digest,
          network,
          timestamp,
          mode: 'wallet' as const,
          suiIdentifier: connectedWallet.address,
          walrusBlobId: pin.metadataBlobId,
          objectId: txRes.nftObjectId ?? undefined,
          executionKind: txRes.executionKind,
        };

        const latest = saveRef.current;
        const nextSave: SaveData = {
          ...latest,
          unlockedCharacters: Array.from(new Set([...latest.unlockedCharacters, charId])),
          blockchain: {
            ...latest.blockchain,
            suiIdentifier: connectedWallet.address,
            walrusPins: {
              ...(latest.blockchain.walrusPins ?? {}),
              [charId]: pin,
            },
            mintedNfts: {
              ...latest.blockchain.mintedNfts,
              [charId]: {
                characterId: charId,
                objectId: txRes.nftObjectId ?? txRes.digest,
                network,
                mintedAt: timestamp,
                digest: txRes.digest,
                walrusBlobId: pin.metadataBlobId,
                executionKind: txRes.executionKind,
              },
            },
            receipts: [receipt, ...latest.blockchain.receipts].slice(0, 20),
          },
        };
        writeSaveData(nextSave);
        setSave(nextSave);

        const user = firebaseUserRef.current;
        if (user) {
          await recordCloudReceipt(user, nextSave, receipt, connectedWallet.address).catch(() => {});
        }

        await syncLiveOnChainState(connectedWallet, network, verifiedPkgId);
        setWeb3Status(
          `Confirmed on Sui ${network}: minted ${cfg.name} linked to Walrus blob (tx ${txRes.digest.slice(0, 10)}...).`,
        );
        engineRef.current?.audio.play('portalWarp');
      } catch (err) {
        setWeb3Status(
          err instanceof Error ? err.message : 'Unable to execute Sui Yeti mint transaction.',
        );
      } finally {
        setWeb3Busy(null);
      }
    },
    [connectedWallet, movePackageStatus, syncLiveOnChainState],
  );

  const handlePinYetiWalrus = useCallback(
    async (charId: CharacterId) => {
      if (pinningCharId) return;
      const cur = saveRef.current;
      if (!isCharacterUnlocked(cur, charId)) {
        setWalrusError('Unlock this Yeti in the Roster or Store before pinning to Walrus.');
        return;
      }

      const cfg = getCharacterById(charId);
      setPinningCharId(charId);
      setWalrusError(null);
      try {
        const ownerHint =
          connectedWallet?.address || cur.blockchain.suiIdentifier || account?.displayName || undefined;
        const result = await pinYetiToWalrus(charId, ownerHint);
        updateSave((prev) => ({
          ...prev,
          blockchain: {
            ...prev.blockchain,
            walrusPins: {
              ...(prev.blockchain.walrusPins ?? {}),
              [charId]: {
                characterId: result.characterId,
                portraitBlobId: result.portraitBlobId,
                portraitUrl: result.portraitUrl,
                metadataBlobId: result.metadataBlobId,
                metadataUrl: result.metadataUrl,
                suiObjectId: result.suiObjectId,
                epochs: result.epochs,
                pinnedAt: result.pinnedAt,
                metadata: result.metadata,
              },
            },
          },
        }));
        engineRef.current?.audio.play('star');
        setWeb3Status(
          `Pinned ${cfg.name} portrait & NFT metadata on Walrus Testnet (${result.epochs} epochs).`,
        );
      } catch (err) {
        setWalrusError(
          err instanceof Error
            ? err.message
            : 'Unable to pin Yeti portrait & metadata to Walrus Testnet right now.',
        );
      } finally {
        setPinningCharId(null);
      }
    },
    [account, connectedWallet, pinningCharId, updateSave],
  );

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (screen === 'playing') {
      engine.setScreen('paused');
      setScreen('paused');
    } else if (screen === 'paused') {
      engine.setScreen('playing');
      setScreen('playing');
    }
  }, [screen]);

  const handleSelectCharacter = useCallback(
    (charId: CharacterId, unlocked: boolean) => {
      const engine = engineRef.current;
      const cfg = getCharacterById(charId);
      setPreviewCharId(charId);
      setPreviewSceneId(cfg.homeWorldId);
      engine?.audio.play('uiClick');
      engine?.setCharacter(charId, true);
      engine?.previewScene(cfg.homeWorldId);
      if (unlocked) {
        updateSave((prev) => ({ ...prev, selectedCharacter: charId }));
      }
    },
    [updateSave],
  );

  const handleSelectDifficulty = useCallback(
    (difficulty: DifficultyId) => {
      const engine = engineRef.current;
      engine?.audio.play('uiClick');
      engine?.setDifficulty(difficulty);
      updateSave((prev) => ({
        ...prev,
        settings: { ...prev.settings, difficulty },
      }));
    },
    [updateSave],
  );

  const handleToggleSfx = useCallback(() => {
    const nextVal = !saveRef.current.settings.sfxEnabled;
    engineRef.current?.setSfxEnabled(nextVal);
    if (nextVal) engineRef.current?.audio.play('uiClick');
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, sfxEnabled: nextVal },
    }));
  }, [updateSave]);

  const handleToggleMusic = useCallback(() => {
    const nextVal = !saveRef.current.settings.musicEnabled;
    engineRef.current?.setMusicEnabled(nextVal);
    engineRef.current?.audio.play('uiClick');
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, musicEnabled: nextVal },
    }));
  }, [updateSave]);

  const handleSelectMusicBeat = useCallback(
    (beat: MusicBeatId) => {
      engineRef.current?.audio.play('uiClick');
      engineRef.current?.setMusicBeat(beat);
      if (!saveRef.current.settings.musicEnabled) {
        engineRef.current?.setMusicEnabled(true);
      }
      updateSave((prev) => ({
        ...prev,
        settings: { ...prev.settings, musicEnabled: true, musicBeat: beat },
      }));
    },
    [updateSave],
  );

  const handleToggleHints = useCallback(() => {
    engineRef.current?.audio.play('uiClick');
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, showHints: !prev.settings.showHints },
    }));
  }, [updateSave]);

  const handleConfirmReset = useCallback(() => {
    const fresh = resetSaveData();
    const homeWorld = getCharacterById(fresh.selectedCharacter).homeWorldId;
    setSave(fresh);
    setPreviewCharId(fresh.selectedCharacter);
    setPreviewSceneId(homeWorld);
    setConfirmReset(false);
    engineRef.current?.setCharacter(fresh.selectedCharacter, false);
    engineRef.current?.setSkateboard(fresh.equippedBoard);
    engineRef.current?.previewScene(homeWorld);
    engineRef.current?.setDifficulty(fresh.settings.difficulty);
    engineRef.current?.setSfxEnabled(fresh.settings.sfxEnabled);
    engineRef.current?.setMusicEnabled(fresh.settings.musicEnabled);
    engineRef.current?.setMusicBeat(fresh.settings.musicBeat);
    engineRef.current?.audio.play('uiClick');
  }, []);

  const handleScenePreview = useCallback((sceneId: SceneId) => {
    setPreviewSceneId(sceneId);
    engineRef.current?.audio.play('uiClick');
    engineRef.current?.previewScene(sceneId);
  }, []);

  // Keyboard shortcuts for Menu, Leaderboard Modal, Submenus, and Game Over
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (leaderboardOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setLeaderboardOpen(false);
        }
        return;
      }
      if (screen === 'menu') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartGame();
        }
      } else if (screen === 'gameover') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartGame();
        } else if (e.code === 'Escape') {
          e.preventDefault();
          handleGoMenu();
        }
      } else if (
        screen === 'character' ||
        screen === 'store' ||
        screen === 'web3' ||
        screen === 'settings'
      ) {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleGoMenu();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, leaderboardOpen, handleStartGame, handleGoMenu]);

  const equippedChar = getCharacterById(save.selectedCharacter);
  const previewChar = getCharacterById(previewCharId);
  const activeRunChar = getCharacterById(hud.characterId);
  const todayMutator = getTodayDailyMutator();

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#090d16] text-slate-100 select-none">
      {/* Isolated full-viewport 3D WebGL canvas (touch-none scoped to gameplay canvas so overlays scroll freely) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full touch-none" />

      {/* Luminous chromatic 3D World Portal warp flash overlay */}
      {hud.sceneFadeOpacity > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            backgroundColor: hud.portalWarpColor,
            opacity: hud.sceneFadeOpacity,
          }}
        />
      )}

      {/* WebGL context-lost fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#060a14]/92 p-6 text-center">
          <div className="arcade-panel max-w-sm rounded-2xl p-6">
            <h2 className="arcade-title font-[var(--font-display)] text-xl font-extrabold text-white">
              Graphics Context Paused
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Restoring the 3D WebGL viewport. Refresh if rendering does not resume automatically.
            </p>
          </div>
        </div>
      )}

      {/* ==================== MAIN MENU ==================== */}
      {screen === 'menu' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between safe-area-hud">
          <header className="pointer-events-auto flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
            {/* Row 1: Brand + Compact Mobile Actions */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <CharacterAvatar
                  src={equippedChar.portraitUrl}
                  alt={equippedChar.name}
                  accentHex={equippedChar.accentHex}
                  className="h-11 w-11 sm:h-13 sm:w-13"
                />
                <div className="min-w-0">
                  <h1 className="arcade-title font-[var(--font-display)] text-lg sm:text-3xl font-extrabold tracking-tight text-white leading-none truncate">
                    Lofi Yeti Runner
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-200 tabular-nums drop-shadow-[0_1px_2px_rgba(4,7,17,0.85)]">
                    <span className="font-bold text-white truncate max-w-[96px] sm:max-w-none">
                      {equippedChar.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span>Best {save.highScore.toLocaleString()}</span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span className="text-amber-300 font-bold">
                      {save.coinBalance.toLocaleString()} SUI
                    </span>
                    <span aria-hidden="true" className="hidden sm:inline text-slate-400">·</span>
                    <span className="hidden sm:inline font-semibold text-sky-200">
                      {DIFFICULTIES[save.settings.difficulty].label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mobile-inline Top 20 + Music + Google Sign-In controls */}
              <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenLeaderboard}
                  aria-label="Open Top 20 Daily Runs Leaderboard"
                  className="arcade-btn-sm arcade-btn-gold flex h-10 items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap touch-manipulation"
                >
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  <span>Top 20</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleMusic}
                  aria-label={save.settings.musicEnabled ? 'Mute background beats' : 'Play background beats'}
                  className={`arcade-btn-sm flex h-10 w-10 items-center justify-center rounded-xl cursor-pointer touch-manipulation ${
                    save.settings.musicEnabled ? 'arcade-btn-emerald' : 'arcade-btn-slate text-slate-300'
                  }`}
                >
                  <Music className="h-4 w-4" />
                </button>

                {account ? (
                  <button
                    type="button"
                    onClick={handleOpenWeb3}
                    aria-label={`Account: ${account.displayName}`}
                    className="arcade-btn-sm arcade-btn-sky flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold cursor-pointer touch-manipulation"
                  >
                    {account.photoURL ? (
                      <img
                        src={account.photoURL}
                        alt={account.displayName}
                        referrerPolicy="no-referrer"
                        className="h-5 w-5 rounded-full object-cover border border-[#040711]"
                      />
                    ) : (
                      <User className="h-3.5 w-3.5" />
                    )}
                    <span className="max-w-[66px] truncate">{account.displayName}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-auth-trigger="true"
                    disabled={web3Busy === 'google_auth'}
                    onClick={handleSignInGoogle}
                    className="arcade-btn-sm arcade-btn-white flex h-10 items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap touch-manipulation"
                  >
                    <User className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                    {web3Busy === 'google_auth' ? '...' : 'Sign In'}
                  </button>
                )}
              </div>
            </div>

            {/* Row 2 (Desktop right cluster + Mobile compact 5-world bar) */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Desktop Top 20 Leaderboard Modal Trigger */}
              <button
                type="button"
                onClick={handleOpenLeaderboard}
                className="arcade-btn-sm arcade-btn-gold hidden sm:flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation min-h-[38px]"
              >
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                <span>Top 20</span>
              </button>

              {/* Desktop Music Toggle */}
              <button
                type="button"
                onClick={handleToggleMusic}
                aria-label={save.settings.musicEnabled ? 'Mute background beats' : 'Play background beats'}
                title={
                  save.settings.musicEnabled
                    ? `Beat: ${getMusicBeatLabel(save.settings.musicBeat, previewSceneId)}`
                    : 'Beats Muted'
                }
                className={`arcade-btn-sm hidden sm:flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation min-h-[38px] ${
                  save.settings.musicEnabled ? 'arcade-btn-emerald' : 'arcade-btn-slate text-slate-300'
                }`}
              >
                <Music className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {save.settings.musicEnabled
                    ? getMusicBeatLabel(save.settings.musicBeat, previewSceneId)
                    : 'Beats Off'}
                </span>
              </button>

              {/* Desktop Google Account Sign-In / Account Trigger */}
              {account ? (
                <button
                  type="button"
                  onClick={handleOpenWeb3}
                  className="arcade-btn-sm arcade-btn-sky hidden sm:flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
                >
                  {account.photoURL ? (
                    <img
                      src={account.photoURL}
                      alt={account.displayName}
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 rounded-full object-cover border border-[#040711]"
                    />
                  ) : (
                    <User className="h-3.5 w-3.5" />
                  )}
                  <span className="max-w-[110px] truncate">{account.displayName}</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-auth-trigger="true"
                  disabled={web3Busy === 'google_auth'}
                  onClick={handleSignInGoogle}
                  className="arcade-btn-sm arcade-btn-white hidden sm:flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation min-h-[38px]"
                >
                  <User className="h-3.5 w-3.5 text-sky-600" />
                  {web3Busy === 'google_auth' ? 'Signing in...' : 'Sign in with Google'}
                </button>
              )}

              {/* 5 Yeti Worlds Preview Selector: crisp toon-beveled strip */}
              <div className="arcade-hud grid w-full grid-cols-5 sm:flex sm:w-auto items-center gap-1 rounded-xl p-1">
                {SCENE_ORDER.map((sid) => {
                  const active = previewSceneId === sid;
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => handleScenePreview(sid)}
                      className={`rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs text-center transition-colors whitespace-nowrap truncate cursor-pointer touch-manipulation ${
                        active
                          ? 'bg-gradient-to-b from-sky-300 to-sky-500 text-slate-950 font-extrabold border-2 border-[#040711] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_0_#040711]'
                          : 'text-slate-300 font-semibold border-2 border-transparent hover:text-white hover:bg-white/6'
                      }`}
                    >
                      <span className="lg:hidden">{SCENE_SHORT_NAMES[sid]}</span>
                      <span className="hidden lg:inline">{SCENE_NAMES[sid]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </header>

          {/* Visible Status Banner on Menu Screen */}
          {web3Status && (
            <div className="arcade-panel pointer-events-auto mx-auto mt-2 flex w-full max-w-[344px] sm:max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 text-[11px] sm:text-xs text-sky-100">
              <span className="flex-1 min-w-[140px] font-medium leading-snug">{web3Status}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {!account && isInEmbeddedIframe() && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="arcade-btn-sm arcade-btn-sky rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer whitespace-nowrap touch-manipulation"
                  >
                    Open in New Tab
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setWeb3Status(null)}
                  className="arcade-btn-sm arcade-btn-slate rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap touch-manipulation"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Bottom Unified Action Dock */}
          <footer className="pointer-events-auto mx-auto w-full max-w-2xl">
            <div className="arcade-panel rounded-2xl p-3 sm:p-4">
              {/* Classic Run vs Daily Challenge Mutator Selector */}
              <div className="mb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div className="arcade-well grid grid-cols-2 gap-1 rounded-xl p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.audio.play('uiClick');
                      setRunMode('classic');
                    }}
                    className={`rounded-lg px-3 py-1.5 text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation ${
                      runMode === 'classic'
                        ? 'arcade-btn-sm arcade-btn-sky'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Classic Run
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.audio.play('uiClick');
                      setRunMode('daily');
                    }}
                    className={`rounded-lg px-3 py-1.5 text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation flex items-center justify-center gap-1 ${
                      runMode === 'daily'
                        ? 'arcade-btn-sm arcade-btn-gold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5 shrink-0" />
                    <span>Daily Challenge</span>
                  </button>
                </div>

                {runMode === 'daily' ? (
                  <div className="flex items-center justify-between sm:justify-end gap-2 text-[11px] min-w-0 px-0.5">
                    <span className="truncate font-bold" style={{ color: todayMutator.accentHex }}>
                      {todayMutator.name}
                    </span>
                    <span className="text-amber-300 font-extrabold shrink-0 tabular-nums">
                      +{todayMutator.scoreBonusPct}% Score
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between sm:justify-end gap-2 text-[11px] text-slate-300 min-w-0 px-0.5">
                    <span className="truncate">
                      Home: <strong className="text-white font-bold">{SCENE_NAMES[equippedChar.homeWorldId]}</strong>
                      {save.equippedBoard !== 'none' && (
                        <span className="ml-1.5 text-emerald-300 font-bold">
                          · {getSkateboardById(save.equippedBoard).name} (15s)
                        </span>
                      )}
                      {save.equippedBoosters.length > 0 && (
                        <span className="ml-1.5 text-amber-300 font-bold">
                          · {save.equippedBoosters.length} Armed
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </div>

              {runMode === 'daily' && (
                <div className="mb-2.5 text-[11px] text-slate-300 px-0.5 truncate">
                  {todayMutator.tagline}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="arcade-btn arcade-btn-sky w-full sm:flex-1 flex items-center justify-center gap-2 rounded-xl px-5 py-3 sm:py-3.5 font-[var(--font-display)] text-base sm:text-lg font-extrabold tracking-tight cursor-pointer whitespace-nowrap touch-manipulation min-h-[48px]"
                >
                  <Play className="h-5 w-5 fill-current" />
                  {runMode === 'daily' ? 'Play Daily Run' : 'Play Run'}
                </button>

                <div className="grid grid-cols-4 sm:flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={handleOpenStore}
                    className="arcade-btn-sm arcade-btn-gold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-2 sm:px-4 py-2 sm:py-3 text-[11px] sm:text-sm font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[46px]"
                  >
                    <ShoppingBag className="h-4 w-4 shrink-0" />
                    <span>Store</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenCharacter}
                    className="arcade-btn-sm arcade-btn-slate flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-2 sm:px-4 py-2 sm:py-3 text-[11px] sm:text-sm font-bold cursor-pointer whitespace-nowrap touch-manipulation min-h-[46px]"
                  >
                    <User className="h-4 w-4 text-sky-300 shrink-0" />
                    <span>
                      Yetis{' '}
                      <span className="hidden sm:inline text-sky-200">
                        ({CHARACTERS.filter((c) => isCharacterUnlocked(save, c.id)).length}/{CHARACTERS.length})
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenWeb3}
                    className="arcade-btn-sm arcade-btn-walrus flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-2 sm:px-4 py-2 sm:py-3 text-[11px] sm:text-sm font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[46px]"
                  >
                    <Wallet className="h-4 w-4 shrink-0" />
                    <span>Vault</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenSettings}
                    aria-label="Settings"
                    className="arcade-btn-sm arcade-btn-slate flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-2 sm:px-3.5 py-2 sm:py-3 text-[11px] sm:text-sm font-bold cursor-pointer whitespace-nowrap touch-manipulation min-h-[46px]"
                  >
                    <Settings className="h-4 w-4 text-slate-200 shrink-0" />
                    <span className="sm:hidden">Settings</span>
                  </button>
                </div>
              </div>

              {save.settings.showHints && (
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-400">
                  <span className="sm:hidden">Swipe to move, jump &amp; slide · Tap to spin</span>
                  <span className="hidden sm:inline">Enter / Space to start</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline">A/D or Arrows move</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline">Double Jump for Backflip</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span className="hidden sm:inline">X Spin · Z Slash · E Tag</span>
                </div>
              )}
            </div>
          </footer>
        </div>
      )}

      {/* ==================== 5-CHARACTER LOFI MYSTIC YETIS ROSTER ==================== */}
      {screen === 'character' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between safe-area-hud">
          <header className="pointer-events-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleGoMenu}
              className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-xl px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold cursor-pointer touch-manipulation min-h-[42px]"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={handleOpenStore}
                className="arcade-btn-sm arcade-btn-gold flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[42px]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Store
              </button>
              <div className="arcade-hud rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-amber-300 tabular-nums flex items-center gap-1.5 whitespace-nowrap min-h-[42px]">
                <Coins className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span>{save.coinBalance.toLocaleString()}</span>
                <span className="hidden sm:inline">SUI Coins</span>
              </div>
            </div>
          </header>

          {/* Bottom 5-Yeti Roster Dock */}
          <section className="arcade-panel pointer-events-auto mx-auto w-full max-w-4xl rounded-2xl p-3 sm:p-4">
            {/* Focused Yeti Details Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 pb-2.5 mb-2.5 sm:pb-3 sm:mb-3 border-b border-white/10">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="arcade-title font-[var(--font-display)] text-base sm:text-xl font-extrabold text-white truncate">
                    {previewChar.name}
                  </h2>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-400 shrink-0">
                    · {previewChar.tier}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 line-clamp-2 sm:line-clamp-none">
                  <span className="font-bold" style={{ color: previewChar.accentHex }}>
                    {SCENE_NAMES[previewChar.homeWorldId]}:
                  </span>{' '}
                  {previewChar.tagline}
                </p>
              </div>

              <div className="text-[11px] sm:text-xs tabular-nums shrink-0">
                {save.selectedCharacter === previewChar.id ? (
                  <span className="font-bold text-sky-300">Equipped for Next Run</span>
                ) : isCharacterUnlocked(save, previewChar.id) ? (
                  <span className="text-emerald-300 font-bold">Unlocked</span>
                ) : (
                  <span className="text-amber-300 font-bold">
                    Needs {Math.max(0, previewChar.unlockCoins - save.lifetimeCoins).toLocaleString()} more SUI
                  </span>
                )}
              </div>
            </div>

            {/* 5 Character Cards: smooth horizontal snap strip on mobile, 5-col grid on tablet/desktop */}
            <div className="flex sm:grid sm:grid-cols-5 gap-2 overflow-x-auto snap-x snap-mandatory touch-pan-x no-scrollbar pb-1">
              {CHARACTERS.map((char) => {
                const unlocked = isCharacterUnlocked(save, char.id);
                const equipped = save.selectedCharacter === char.id;
                const previewing = previewCharId === char.id;

                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => handleSelectCharacter(char.id, unlocked)}
                    className={`arcade-card min-w-[106px] sm:min-w-0 shrink-0 snap-start flex flex-col items-center rounded-xl p-2 sm:p-2.5 text-center transition-transform cursor-pointer touch-manipulation ${
                      previewing
                        ? 'ring-2 ring-sky-300 -translate-y-0.5'
                        : unlocked
                          ? 'hover:-translate-y-0.5'
                          : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    <div className="relative">
                      <CharacterAvatar
                        src={char.portraitUrl}
                        alt={char.name}
                        accentHex={char.accentHex}
                        className={`h-11 w-11 sm:h-14 sm:w-14 ${!unlocked ? 'opacity-65' : ''}`}
                      />
                      {!unlocked && (
                        <div className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#070d1b] border-2 border-[#040711] shadow-[0_2px_0_#040711]">
                          <Lock className="h-2.5 w-2.5 text-amber-300" />
                        </div>
                      )}
                    </div>

                    <div className="mt-1.5 sm:mt-2 font-[var(--font-display)] text-[11px] sm:text-xs font-extrabold text-white whitespace-nowrap truncate max-w-full">
                      {char.name}
                    </div>
                    <div className="mt-0.5 text-[10px] sm:text-[11px] tabular-nums">
                      {equipped ? (
                        <span className="font-bold text-sky-300">Equipped</span>
                      ) : unlocked ? (
                        <span className="font-semibold text-slate-300">Select</span>
                      ) : (
                        <span className="font-bold text-amber-300">{char.unlockCoins} SUI</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ==================== IN-GAME STORE ==================== */}
      {screen === 'store' && (
        <StoreOverlay
          save={save}
          onClose={handleGoMenu}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyBooster={handleBuyBooster}
          onToggleBooster={handleToggleBooster}
          onUnlockCharacter={handleUnlockCharacterInStore}
          onEquipCharacter={handleEquipCharacterFromStore}
          onUnlockTag={handleUnlockTag}
          onEquipTag={handleEquipTag}
          onUnlockBoard={handleUnlockBoard}
          onEquipBoard={handleEquipBoard}
        />
      )}

      {/* ==================== ACCOUNT, SUI REWARDS & WALRUS VAULT ==================== */}
      {screen === 'web3' && (
        <Web3HubOverlay
          save={save}
          account={account}
          detectedWallets={detectedWallets}
          connectedWallet={connectedWallet}
          onChainSummary={onChainSummary}
          onChainLoading={onChainLoading}
          movePackageStatus={movePackageStatus}
          busyAction={web3Busy}
          pinningCharId={pinningCharId}
          walrusError={walrusError}
          statusMessage={web3Status}
          dailyRuns={dailyRuns}
          dailyRunsLoading={dailyRunsLoading}
          dailyRunsError={dailyRunsError}
          onChainLeaderboard={onChainLeaderboard}
          onRefreshDailyRuns={refreshDailyRuns}
          onSyncBestToDailyBoard={handleSyncBestToDailyBoard}
          onClose={handleGoMenu}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
          onSwitchNetwork={handleSwitchNetwork}
          onConnectWallet={handleConnectWallet}
          onConnectInAppWallet={handleConnectInAppWallet}
          onDisconnectWallet={handleDisconnectWallet}
          onRefreshOnChainState={handleRefreshOnChainState}
          onVerifyMovePackage={handleVerifyMovePackage}
          onClearMovePackage={handleClearMovePackage}
          onCreateRunnerPass={handleCreateRunnerPass}
          onClaimCoins={handleClaimCoins}
          onSubmitScore={handleSubmitScore}
          onSendCampaignReward={handleSendCampaignReward}
          onMintYetiNft={handleMintYetiNft}
          onPinYetiWalrus={handlePinYetiWalrus}
          onClearWalrusError={() => setWalrusError(null)}
          prefilledGiftRecipient={prefilledGiftRecipient}
          onClearPrefilledGiftRecipient={() => setPrefilledGiftRecipient(null)}
          onOpenFullLeaderboard={() => {
            setScreen('menu');
            engineRef.current?.setScreen('menu');
            setLeaderboardOpen(true);
          }}
        />
      )}

      {/* ==================== TOP 20 DAILY RUNS MODAL ==================== */}
      {leaderboardOpen && (
        <LeaderboardModal
          save={save}
          account={account}
          connectedWalletAddress={connectedWallet?.address ?? null}
          dailyRuns={dailyRuns}
          loading={dailyRunsLoading}
          error={dailyRunsError}
          busyAction={web3Busy}
          onClose={() => setLeaderboardOpen(false)}
          onRefresh={() => void refreshDailyRuns()}
          onSignInGoogle={handleSignInGoogle}
          onPostMyBest={() => void handleSyncBestToDailyBoard()}
          onSaveGiftAddress={handleSaveGiftSuiAddress}
          onGiftRunner={handleGiftRunner}
        />
      )}

      {/* ==================== SETTINGS MODAL ==================== */}
      {screen === 'settings' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#040711]/78 p-3.5 sm:p-4">
          <div className="arcade-panel w-full max-w-[344px] sm:max-w-md max-h-[80dvh] sm:max-h-[88dvh] overflow-y-auto overscroll-contain touch-pan-y rounded-2xl p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#040711] bg-gradient-to-b from-sky-300 to-sky-500 text-slate-950 shadow-[0_2px_0_#040711]">
                  <Settings className="h-4 w-4" />
                </div>
                <h2 className="arcade-title font-[var(--font-display)] text-xl font-extrabold text-white">
                  Settings
                </h2>
              </div>
              <button
                type="button"
                onClick={handleGoMenu}
                className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer touch-manipulation min-h-[36px]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Audio & Interface Switch Board */}
              <div className="arcade-card rounded-2xl p-3 sm:p-3.5 divide-y divide-white/8">
                <div className="flex items-center justify-between gap-3 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#040711] bg-[#0c162b] text-emerald-300">
                      <Music className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white leading-tight">Background Beats</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        World-synced lofi groove
                      </div>
                    </div>
                  </div>
                  <ArcadeToggle
                    checked={save.settings.musicEnabled}
                    onChange={handleToggleMusic}
                    ariaLabel="Toggle background beats"
                    onLabel="On"
                    offLabel="Off"
                    accent="emerald"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#040711] bg-[#0c162b] text-sky-300">
                      {save.settings.sfxEnabled ? (
                        <Volume2 className="h-4 w-4" />
                      ) : (
                        <VolumeX className="h-4 w-4 text-slate-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white leading-tight">Sound Effects</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Jumps, coins &amp; slashes
                      </div>
                    </div>
                  </div>
                  <ArcadeToggle
                    checked={save.settings.sfxEnabled}
                    onChange={handleToggleSfx}
                    ariaLabel="Toggle sound effects"
                    onLabel="On"
                    offLabel="Off"
                    accent="sky"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#040711] bg-[#0c162b] text-amber-300">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white leading-tight">Control Hints</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Key &amp; swipe guide bar
                      </div>
                    </div>
                  </div>
                  <ArcadeToggle
                    checked={save.settings.showHints}
                    onChange={handleToggleHints}
                    ariaLabel="Toggle control hints"
                    onLabel="Shown"
                    offLabel="Hidden"
                    accent="sky"
                  />
                </div>
              </div>

              {/* Beat Style Pad Deck */}
              <div>
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="font-[var(--font-display)] text-sm font-extrabold text-white">
                    Beat Style Deck
                  </div>
                  <span className="text-[11px] font-bold text-emerald-300 truncate max-w-[58%]">
                    {save.settings.musicEnabled
                      ? getMusicBeatLabel(save.settings.musicBeat, previewSceneId)
                      : 'Muted'}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {MUSIC_BEATS.map((beat) => {
                    const active = save.settings.musicBeat === beat.id;
                    return (
                      <button
                        key={beat.id}
                        type="button"
                        onClick={() => handleSelectMusicBeat(beat.id)}
                        className={`arcade-btn-sm rounded-xl px-2.5 py-2 text-left cursor-pointer touch-manipulation ${
                          active
                            ? 'arcade-btn-emerald'
                            : 'arcade-btn-slate text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold truncate">{beat.name}</span>
                          <span
                            className={`text-[10px] font-[var(--font-mono)] font-bold shrink-0 ${
                              active ? 'text-emerald-950/80' : 'text-slate-400'
                            }`}
                          >
                            {beat.bpmLabel}
                          </span>
                        </div>
                        <div
                          className={`mt-0.5 text-[10px] font-semibold truncate ${
                            active ? 'text-emerald-950/85' : 'text-slate-400'
                          }`}
                        >
                          {beat.genre}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Difficulty Plaques */}
              <div>
                <div className="flex items-baseline justify-between gap-2 px-0.5">
                  <div className="font-[var(--font-display)] text-sm font-extrabold text-white">
                    Difficulty
                  </div>
                  <span className="text-[11px] font-semibold text-sky-300 tabular-nums">
                    {DIFFICULTIES[save.settings.difficulty].lives}{' '}
                    {DIFFICULTIES[save.settings.difficulty].lives === 1 ? 'life' : 'lives'} ·{' '}
                    {DIFFICULTIES[save.settings.difficulty].scoreMultiplier}x score
                  </span>
                </div>
                <div className="arcade-well mt-2 grid grid-cols-3 gap-1.5 rounded-xl p-1.5">
                  {(['easy', 'normal', 'hard'] as DifficultyId[]).map((diffId) => {
                    const cfg = DIFFICULTIES[diffId];
                    const active = save.settings.difficulty === diffId;
                    return (
                      <button
                        key={diffId}
                        type="button"
                        onClick={() => handleSelectDifficulty(diffId)}
                        className={`rounded-lg py-2 text-xs font-extrabold transition-colors cursor-pointer touch-manipulation ${
                          active
                            ? 'arcade-btn-sm arcade-btn-sky'
                            : 'text-slate-300 hover:text-white hover:bg-white/6'
                        }`}
                      >
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1.5 px-0.5 text-[11px] text-slate-300">
                  {DIFFICULTIES[save.settings.difficulty].description}
                </div>
              </div>

              {/* Danger Zone: Two-Step Reset Guard */}
              <div className="pt-3.5 border-t border-white/10">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="arcade-btn-sm arcade-btn-slate flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-rose-300 cursor-pointer touch-manipulation min-h-[42px]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Saved Progress
                  </button>
                ) : (
                  <div className="arcade-well rounded-xl border-rose-500/45 p-3">
                    <p className="text-xs font-semibold text-rose-200 text-center">
                      Clear lifetime SUI coins, high score, and unlocked Yetis?
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmReset}
                        className="arcade-btn-sm arcade-btn-rose flex-1 rounded-xl py-2 text-xs font-extrabold cursor-pointer touch-manipulation min-h-[38px]"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="arcade-btn-sm arcade-btn-slate flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer touch-manipulation min-h-[38px]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== IN-GAME HUD ==================== */}
      {(screen === 'playing' || screen === 'paused') && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between safe-area-hud">
          {/* Top HUD Row */}
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            {/* Left: Active Yeti Portrait + Score, Distance, SUI Coins, Combo/Fever & Beat Sync */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="arcade-hud flex items-center gap-2 sm:gap-2.5 rounded-2xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 min-w-0">
                <CharacterAvatar
                  src={activeRunChar.portraitUrl}
                  alt={activeRunChar.name}
                  accentHex={activeRunChar.accentHex}
                  className="h-10 w-10 hidden sm:block"
                />
                <div className="min-w-[88px] sm:min-w-[140px]">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="arcade-title font-[var(--font-mono)] text-lg sm:text-2xl font-extrabold leading-none text-white tabular-nums">
                      {hud.score.toLocaleString()}
                    </div>
                    {hud.comboMultiplier > 1 && (
                      <span className="font-[var(--font-mono)] text-[11px] sm:text-xs font-extrabold text-amber-300 tabular-nums">
                        {hud.comboMultiplier}x
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-300 tabular-nums font-semibold">
                    <span>{hud.distance.toLocaleString()}m</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="flex items-center gap-0.5 sm:gap-1 text-amber-300 font-bold">
                      <Coins className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      {hud.runCoins}
                    </span>
                  </div>
                  {save.settings.musicEnabled && (
                    <div className="arcade-meter-track mt-1 h-1 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-400 to-cyan-300 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0.08, 1 - Math.abs(hud.beatPhase - 0.5) * 2)})`,
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {(hud.feverRemaining > 0 || hud.feverCharge > 0.05) && (
                <div className="arcade-hud flex items-center gap-2 rounded-xl px-2.5 py-1 text-[10px] sm:text-[11px] font-extrabold tabular-nums">
                  <Flame
                    className={`h-3.5 w-3.5 shrink-0 ${
                      hud.feverRemaining > 0 ? 'text-orange-300' : 'text-amber-300'
                    }`}
                  />
                  <div className="w-24 sm:w-28">
                    <div className="flex justify-between text-amber-200 leading-none">
                      <span>{hud.feverRemaining > 0 ? 'FEVER 4x' : 'Fever'}</span>
                      <span>
                        {hud.feverRemaining > 0
                          ? `${hud.feverRemaining.toFixed(1)}s`
                          : `${Math.round(hud.feverCharge * 100)}%`}
                      </span>
                    </div>
                    <div className="arcade-meter-track mt-1 h-1.5 w-full overflow-hidden rounded-full">
                      <div
                        className={`h-full origin-left ${
                          hud.feverRemaining > 0
                            ? 'bg-gradient-to-r from-orange-400 to-amber-300'
                            : 'bg-gradient-to-r from-amber-500 to-yellow-300'
                        }`}
                        style={{
                          transform: `scaleX(${Math.max(
                            0.05,
                            hud.feverRemaining > 0
                              ? hud.feverRemaining / hud.feverDuration
                              : hud.feverCharge,
                          )})`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Center: Current Scene, Zone Progress, Daily Mutator & Ghost Gap (Desktop) */}
            <div className="arcade-hud hidden sm:flex flex-col items-center rounded-2xl px-4 py-2 min-w-[194px]">
              <span className="font-[var(--font-display)] text-xs font-extrabold tracking-wide text-white">
                {hud.sceneName}
              </span>
              <div className="arcade-meter-track mt-1.5 h-2 w-full overflow-hidden rounded-full">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.04, hud.sceneProgress)})` }}
                />
              </div>
              <div className="mt-1 flex items-center gap-2 text-[10px] font-bold tabular-nums">
                {hud.activeMutatorName && (
                  <span className="text-amber-300 truncate max-w-[120px]">
                    {hud.activeMutatorName}
                  </span>
                )}
                {hud.ghostGapMeters !== null && (
                  <span
                    className={`flex items-center gap-1 ${
                      hud.ghostGapMeters >= 0 ? 'text-cyan-300' : 'text-slate-300'
                    }`}
                  >
                    <Ghost className="h-3 w-3" />
                    {hud.ghostGapMeters >= 0
                      ? `+${hud.ghostGapMeters}m Ahead`
                      : `${hud.ghostGapMeters}m Ghost`}
                  </span>
                )}
              </div>
            </div>

            {/* Right: Lives, Music & Pause */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div
                className="arcade-hud flex items-center gap-1 sm:gap-1.5 rounded-xl px-2.5 py-2 sm:px-3 sm:py-2.5"
                aria-label={`${hud.lives} of ${hud.maxLives} lives remaining`}
              >
                {Array.from({ length: hud.maxLives }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                      idx < hud.lives
                        ? 'fill-rose-500 text-rose-300 drop-shadow-[0_1px_0_#040711]'
                        : 'fill-slate-800 text-slate-600'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleToggleMusic}
                aria-label={save.settings.musicEnabled ? 'Mute background beats' : 'Play background beats'}
                title={
                  save.settings.musicEnabled
                    ? `Beat: ${getMusicBeatLabel(save.settings.musicBeat, hud.sceneId)}`
                    : 'Beats Muted'
                }
                className={`arcade-btn-sm flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl cursor-pointer touch-manipulation ${
                  save.settings.musicEnabled ? 'arcade-btn-emerald' : 'arcade-btn-slate text-slate-400'
                }`}
              >
                <Music className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePause}
                aria-label={screen === 'paused' ? 'Resume game' : 'Pause game'}
                className="arcade-btn-sm arcade-btn-slate flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-white cursor-pointer touch-manipulation"
              >
                {screen === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Slim Mobile World, Ghost & Portal Progress Strip */}
          <div className="mt-1.5 flex sm:hidden items-center justify-center">
            <div className="arcade-hud flex items-center gap-2 rounded-xl px-2.5 py-1">
              <span className="font-[var(--font-display)] text-[10px] font-extrabold tracking-wide text-white whitespace-nowrap">
                {hud.sceneName}
              </span>
              <div className="arcade-meter-track h-1.5 w-16 overflow-hidden rounded-full">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.04, hud.sceneProgress)})` }}
                />
              </div>
              {hud.ghostGapMeters !== null && (
                <span className="text-[10px] font-bold text-cyan-300 tabular-nums">
                  {hud.ghostGapMeters >= 0 ? `+${hud.ghostGapMeters}m` : `${hud.ghostGapMeters}m`}
                </span>
              )}
            </div>
          </div>

          {/* Active Powerup Timers (Clean center-top meters with zero action popup clutter) */}
          <div className="flex flex-col items-center gap-1.5 sm:gap-2 mt-1.5 sm:mt-2">
            <div className="flex flex-wrap items-center justify-center gap-2">

              {hud.swordRemaining > 0 && (
                <div className="arcade-hud flex items-center gap-2 rounded-xl px-2.5 py-1.5 sm:px-3">
                  <Sword className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-sky-300" />
                  <div className="w-20 sm:w-24">
                    <div className="flex justify-between text-[10px] sm:text-[11px] font-bold text-sky-200 tabular-nums">
                      <span>Sword</span>
                      <span>{hud.swordRemaining.toFixed(1)}s</span>
                    </div>
                    <div className="arcade-meter-track mt-1 h-2 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full bg-gradient-to-r from-sky-400 to-cyan-300 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0, hud.swordRemaining / hud.swordDuration)})`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {hud.starRemaining > 0 && (
                <div className="arcade-hud flex items-center gap-2 rounded-xl px-2.5 py-1.5 sm:px-3">
                  <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300" />
                  <div className="w-20 sm:w-24">
                    <div className="flex justify-between text-[10px] sm:text-[11px] font-bold text-amber-200 tabular-nums">
                      <span>Star Flight</span>
                      <span>{hud.starRemaining.toFixed(1)}s</span>
                    </div>
                    <div className="arcade-meter-track mt-1 h-2 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0, hud.starRemaining / hud.starDuration)})`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {hud.giantRemaining > 0 && (
                <div className="arcade-hud flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold text-amber-200 tabular-nums">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>Giant {hud.giantRemaining.toFixed(1)}s</span>
                </div>
              )}

              {hud.timeSlowRemaining > 0 && (
                <div className="arcade-hud flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold text-cyan-200 tabular-nums">
                  <Timer className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Time Slow {hud.timeSlowRemaining.toFixed(1)}s</span>
                </div>
              )}

              {hud.chaosSurgeRemaining > 0 && (
                <div className="arcade-hud flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold text-fuchsia-200 tabular-nums">
                  <Flame className="h-3.5 w-3.5 text-fuchsia-300" />
                  <span>Chaos 2x SUI {hud.chaosSurgeRemaining.toFixed(1)}s</span>
                </div>
              )}

              {hud.boardRemaining > 0 && (
                <div
                  className={`arcade-hud flex items-center gap-2 rounded-xl px-2.5 py-1.5 sm:px-3 ${
                    hud.boardRemaining <= 2.5 ? 'ring-1 ring-amber-400/70' : ''
                  }`}
                >
                  <Zap
                    className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                      hud.boardRemaining <= 2.5 ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  />
                  <div className="w-24 sm:w-28">
                    <div
                      className={`flex justify-between gap-1.5 text-[10px] sm:text-[11px] font-bold tabular-nums ${
                        hud.boardRemaining <= 2.5 ? 'text-amber-200' : 'text-emerald-200'
                      }`}
                    >
                      <span className="truncate">{hud.boardName ?? 'Skateboard'}</span>
                      <span className="shrink-0">{hud.boardRemaining.toFixed(1)}s</span>
                    </div>
                    <div className="arcade-meter-track mt-1 h-2 w-full overflow-hidden rounded-full">
                      <div
                        className={`h-full origin-left ${
                          hud.boardRemaining <= 2.5
                            ? 'bg-gradient-to-r from-rose-400 to-amber-300'
                            : 'bg-gradient-to-r from-emerald-400 to-cyan-300'
                        }`}
                        style={{
                          transform: `scaleX(${Math.max(
                            0,
                            Math.min(1, hud.boardRemaining / Math.max(1, hud.boardDuration)),
                          )})`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1" />

          {/* Bottom Controls Hint Bar, Skip Intro Trigger & Action Triggers */}
          <div className="flex items-end justify-between gap-2 sm:gap-3">
            {hud.introActive && screen === 'playing' ? (
              <button
                type="button"
                onClick={() => engineRef.current?.skipIntro()}
                className="arcade-btn-sm arcade-btn-slate pointer-events-auto mx-auto rounded-xl px-4 py-2 text-[11px] sm:text-xs font-extrabold text-sky-200 cursor-pointer whitespace-nowrap touch-manipulation"
              >
                <span className="hidden sm:inline">Press Space or Click to Skip Intro</span>
                <span className="sm:hidden">Tap to Skip Intro</span>
              </button>
            ) : save.settings.showHints ? (
              <div
                className={`arcade-hud mx-auto rounded-xl px-3 py-1.5 text-[10px] sm:text-[11px] font-semibold text-center ${
                  hud.starRemaining > 0 ? 'text-amber-200' : 'text-slate-200'
                }`}
              >
                {hud.starRemaining > 0 ? (
                  <>
                    <span className="hidden sm:inline">
                      A/D Move Lanes · Space/W Sky Loop · S/↓ Sky Swoop · X Star Corkscrew · E Tag
                    </span>
                    <span className="sm:hidden">
                      Swipe Move / Loop / Swoop · Tap Corkscrew
                    </span>
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline">
                      A/D or ←/→ Move · Space/W Jump (2x Flip) · S/↓ Slide · X Spin · Z Slash · E Tag · Esc Pause
                    </span>
                    <span className="sm:hidden">
                      Swipe Move / Jump / Slide · Tap Jump or Spin
                    </span>
                  </>
                )}
              </div>
            ) : (
              <div />
            )}

            {!hud.introActive && screen === 'playing' && (
              <div className="pointer-events-auto flex items-center gap-2 shrink-0">

                <button
                  type="button"
                  disabled={hud.emoteCooldown > 0}
                  onClick={() => engineRef.current?.triggerEmote()}
                  aria-label="Flash Graffiti Emote"
                  className={`arcade-btn-sm flex items-center gap-1.5 rounded-xl px-3 py-3 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation min-h-[46px] tabular-nums ${
                    hud.emoteCooldown > 0 ? 'arcade-btn-slate text-slate-400' : 'arcade-btn-gold'
                  }`}
                >
                  <SprayCan className="h-4 w-4" />
                  <span>{hud.emoteCooldown > 0 ? `${Math.ceil(hud.emoteCooldown)}s` : 'Tag'}</span>
                  <span className="hidden sm:inline">(E)</span>
                </button>

                {hud.swordRemaining > 0 && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerSlash()}
                    className="arcade-btn arcade-btn-sky flex items-center gap-1.5 rounded-xl px-4 py-3 text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation min-h-[46px]"
                  >
                    <Sword className="h-4 w-4" />
                    <span>Slash</span>
                    <span className="hidden sm:inline">(Z)</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== PAUSE MODAL ==================== */}
      {screen === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040711]/78 p-4">
          <div className="arcade-panel w-full max-w-[276px] sm:max-w-xs max-h-[78dvh] sm:max-h-[88dvh] overflow-y-auto overscroll-contain touch-pan-y rounded-2xl p-4 sm:p-6 text-center">
            <h2 className="arcade-title font-[var(--font-display)] text-xl sm:text-2xl font-extrabold text-white">
              Paused
            </h2>
            <p className="mt-1 text-xs font-semibold text-slate-300 tabular-nums">
              {activeRunChar.name} · {hud.sceneName} · {hud.distance.toLocaleString()}m
            </p>
            <div className="mt-4 sm:mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="arcade-btn arcade-btn-sky rounded-xl py-2.5 sm:py-3 font-[var(--font-display)] text-sm font-extrabold cursor-pointer touch-manipulation min-h-[44px]"
              >
                Resume Run
              </button>
              <button
                type="button"
                onClick={handleStartGame}
                className="arcade-btn-sm arcade-btn-slate rounded-xl py-2.5 sm:py-3 text-sm font-bold cursor-pointer touch-manipulation min-h-[44px]"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={handleGoMenu}
                className="arcade-btn-sm arcade-btn-slate rounded-xl py-2 sm:py-2.5 text-xs font-bold text-slate-300 cursor-pointer touch-manipulation min-h-[40px]"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAME OVER MODAL ==================== */}
      {screen === 'gameover' && lastRun && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040711]/80 p-4">
          <div className="arcade-panel w-full max-w-[316px] sm:max-w-sm max-h-[80dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain touch-pan-y rounded-2xl p-4 sm:p-6">
            <div className="text-center">
              {lastRun.isNewBest && (
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300 mb-1">
                  <Trophy className="h-3.5 w-3.5" />
                  New High Score
                </div>
              )}
              <h2 className="arcade-title font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold text-white">
                Run Complete
              </h2>
              <p className="mt-1 text-xs font-semibold text-slate-300">
                {activeRunChar.name} · Reached {hud.sceneName}
              </p>
            </div>

            <div className="arcade-well mt-4 sm:mt-5 grid grid-cols-3 gap-2 rounded-xl p-3.5 text-center tabular-nums">
              <div>
                <div className="text-[11px] font-semibold text-slate-400">Score</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-base font-extrabold text-white">
                  {lastRun.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-400">Distance</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-base font-extrabold text-sky-300">
                  {lastRun.distance.toLocaleString()}m
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-400">SUI Coins</div>
                <div className="mt-0.5 font-[var(--font-mono)] text-base font-extrabold text-amber-300">
                  +{lastRun.runCoins}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs font-semibold text-slate-300 tabular-nums px-1">
              <span>Best: {save.highScore.toLocaleString()}</span>
              <span className="text-amber-300">Bank: {save.coinBalance.toLocaleString()} SUI</span>
            </div>

            <div className="mt-4 sm:mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleStartGame}
                className="arcade-btn arcade-btn-sky flex items-center justify-center gap-2 rounded-xl py-3 sm:py-3.5 font-[var(--font-display)] text-base font-extrabold cursor-pointer touch-manipulation min-h-[48px]"
              >
                <Play className="h-4 w-4 fill-current" />
                Play Again
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenStore}
                  className="arcade-btn-sm arcade-btn-gold flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[44px]"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Store
                </button>
                <button
                  type="button"
                  onClick={handleOpenWeb3}
                  className="arcade-btn-sm arcade-btn-walrus flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[44px]"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Vault &amp; Claim
                </button>
              </div>

              <button
                type="button"
                onClick={handleGoMenu}
                className="arcade-btn-sm arcade-btn-slate rounded-xl py-2.5 sm:py-3 text-sm font-bold cursor-pointer touch-manipulation min-h-[44px]"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
