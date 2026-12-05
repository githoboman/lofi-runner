import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { CHARACTERS, STORE_BOOSTERS, STORE_UPGRADES } from './game/config';
import { DEFAULT_BOOSTERS, DEFAULT_UPGRADES } from './game/storage';
import type {
  BoosterId,
  CharacterId,
  DailyLeaderboardEntry,
  DifficultyId,
  MintedYetiNft,
  OnChainReceipt,
  SaveData,
  SuiNetworkId,
  UpgradeId,
} from './game/types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);

// Force HTTP long-polling so Cloud Firestore connects reliably through sandboxed iframes,
// mobile networks, and strict proxies that stall WebChannel streaming connections.
export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
})();

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isMobileBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(navigator.userAgent) ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

export function isInEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface GoogleAccountProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export function toGoogleAccountProfile(user: User): GoogleAccountProfile {
  return {
    uid: user.uid,
    displayName: (user.displayName || user.email?.split('@')[0] || 'Yeti Runner').slice(0, 80),
    email: (user.email || '').slice(0, 160),
    photoURL: (user.photoURL || '').slice(0, 500),
  };
}

/**
 * Starts Google Sign-In using signInWithPopup directly (the supported flow in this hosting
 * environment, preserving user-activation gesture on mobile Safari/Chrome and desktop).
 */
export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

interface CloudProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  suiIdentifier: string;
  network: SuiNetworkId;
  lifetimeCoins: number;
  coinBalance: number;
  highScore: number;
  bestDistance: number;
  selectedCharacter: CharacterId;
  unlockedCharacters: string[];
  upgrades: Record<UpgradeId, number>;
  boosters: Record<BoosterId, number>;
  equippedBoosters: string[];
  claimedCoins: number;
  onChainBestScore: number;
  mintedYetiIds: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface CloudReceiptDoc {
  uid: string;
  kind: OnChainReceipt['kind'];
  summary: string;
  suiIdentifier: string;
  network: SuiNetworkId;
  digest: string;
  createdAt?: Timestamp;
}

function sanitizeUpgrades(upgrades: Record<UpgradeId, number>): Record<UpgradeId, number> {
  const clean: Record<UpgradeId, number> = { ...DEFAULT_UPGRADES };
  for (const u of STORE_UPGRADES) {
    const val = upgrades[u.id] ?? 0;
    clean[u.id] = Math.min(u.maxLevel, Math.max(0, Math.floor(Number.isFinite(val) ? val : 0)));
  }
  return clean;
}

function sanitizeBoosters(boosters: Record<BoosterId, number>): Record<BoosterId, number> {
  const clean: Record<BoosterId, number> = { ...DEFAULT_BOOSTERS };
  for (const b of STORE_BOOSTERS) {
    const val = boosters[b.id] ?? 0;
    clean[b.id] = Math.min(b.maxStack, Math.max(0, Math.floor(Number.isFinite(val) ? val : 0)));
  }
  return clean;
}

function toNonNegInt(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
}

function buildMutableProfilePayload(user: User, save: SaveData) {
  const acct = toGoogleAccountProfile(user);
  const validCharIds = new Set(CHARACTERS.map((c) => c.id));
  const selectedCharacter: CharacterId = validCharIds.has(save.selectedCharacter)
    ? save.selectedCharacter
    : 'og_lofi';

  const unlockedCharacters = Array.from(
    new Set(['og_lofi', ...save.unlockedCharacters.filter((c) => validCharIds.has(c))]),
  ).slice(0, 10);

  const validBoosterIds = new Set(STORE_BOOSTERS.map((b) => b.id));
  const boosters = sanitizeBoosters(save.boosters);
  const equippedBoosters = Array.from(
    new Set(save.equippedBoosters.filter((b) => validBoosterIds.has(b) && boosters[b] > 0)),
  ).slice(0, 10);

  const mintedYetiIds = Object.keys(save.blockchain.mintedNfts)
    .filter((id) => validCharIds.has(id as CharacterId))
    .slice(0, 10);

  return {
    displayName: acct.displayName,
    email: acct.email,
    photoURL: acct.photoURL,
    suiIdentifier: (save.blockchain.suiIdentifier || '').trim().slice(0, 100),
    network: (save.blockchain.network === 'mainnet' ? 'mainnet' : 'testnet') as SuiNetworkId,
    lifetimeCoins: toNonNegInt(save.lifetimeCoins),
    coinBalance: toNonNegInt(save.coinBalance),
    highScore: toNonNegInt(save.highScore),
    bestDistance: toNonNegInt(save.bestDistance),
    selectedCharacter,
    unlockedCharacters,
    upgrades: sanitizeUpgrades(save.upgrades),
    boosters,
    equippedBoosters,
    claimedCoins: toNonNegInt(save.blockchain.claimedCoins),
    onChainBestScore: toNonNegInt(save.blockchain.onChainBestScore),
    mintedYetiIds,
  };
}

/**
 * Loads the player's cloud save + recent Sui receipts and merges them cleanly with local progress
 * so switching between desktop and mobile preserves the best of both sessions.
 */
export async function loadAndMergeCloudProfile(
  user: User,
  localSave: SaveData,
): Promise<SaveData> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    const payload = buildMutableProfilePayload(user, localSave);
    try {
      await setDoc(userRef, {
        uid: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
    return localSave;
  }

  const remote = snap.data() as Partial<CloudProfileDoc>;

  // Fetch recent immutable on-chain receipts owned by this user (sorted client-side to avoid composite index requirements)
  const receiptsPath = `users/${user.uid}/receipts`;
  let remoteReceipts: OnChainReceipt[] = [];
  try {
    const q = query(
      collection(db, 'users', user.uid, 'receipts'),
      where('uid', '==', user.uid),
      limit(25),
    );
    const receiptSnap = await getDocs(q);
    remoteReceipts = receiptSnap.docs
      .map((d) => {
        const r = d.data() as CloudReceiptDoc;
        return {
          id: d.id,
          kind: r.kind,
          summary: r.summary,
          digest: r.digest,
          network: r.network,
          timestamp: r.createdAt ? r.createdAt.toMillis() : Date.now(),
          mode: 'account' as const,
          suiIdentifier: r.suiIdentifier,
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 20);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, receiptsPath);
  }

  const validCharIds = new Set(CHARACTERS.map((c) => c.id));
  const mergedUnlocked = new Set<CharacterId>(['og_lofi', ...localSave.unlockedCharacters]);
  if (Array.isArray(remote.unlockedCharacters)) {
    for (const c of remote.unlockedCharacters) {
      if (validCharIds.has(c as CharacterId)) mergedUnlocked.add(c as CharacterId);
    }
  }

  const mergedUpgrades: Record<UpgradeId, number> = { ...localSave.upgrades };
  if (remote.upgrades && typeof remote.upgrades === 'object') {
    for (const u of STORE_UPGRADES) {
      const rv = remote.upgrades[u.id];
      if (typeof rv === 'number' && Number.isFinite(rv)) {
        mergedUpgrades[u.id] = Math.min(u.maxLevel, Math.max(mergedUpgrades[u.id] ?? 0, Math.floor(rv)));
      }
    }
  }

  const mergedBoosters: Record<BoosterId, number> = { ...localSave.boosters };
  if (remote.boosters && typeof remote.boosters === 'object') {
    for (const b of STORE_BOOSTERS) {
      const rv = remote.boosters[b.id];
      if (typeof rv === 'number' && Number.isFinite(rv)) {
        mergedBoosters[b.id] = Math.min(b.maxStack, Math.max(mergedBoosters[b.id] ?? 0, Math.floor(rv)));
      }
    }
  }

  const mergedMinted: Partial<Record<CharacterId, MintedYetiNft>> = {
    ...localSave.blockchain.mintedNfts,
  };
  if (Array.isArray(remote.mintedYetiIds)) {
    for (const cid of remote.mintedYetiIds) {
      if (validCharIds.has(cid as CharacterId)) {
        const charId = cid as CharacterId;
        mergedUnlocked.add(charId);
        if (!mergedMinted[charId]) {
          const matchingReceipt = remoteReceipts.find(
            (r) => r.kind === 'mint_yeti' && r.summary.toLowerCase().includes(charId.replace('_', ' ')),
          );
          mergedMinted[charId] = {
            characterId: charId,
            objectId: matchingReceipt?.digest ?? `cloud_${charId}`,
            network: remote.network === 'mainnet' ? 'mainnet' : 'testnet',
            mintedAt: matchingReceipt?.timestamp ?? Date.now(),
            digest: matchingReceipt?.digest ?? `cloud_${charId}`,
          };
        }
      }
    }
  }

  const seenDigests = new Set<string>();
  const combinedReceipts: OnChainReceipt[] = [];
  for (const r of [...remoteReceipts, ...localSave.blockchain.receipts]) {
    if (!seenDigests.has(r.digest)) {
      seenDigests.add(r.digest);
      combinedReceipts.push(r);
    }
  }

  const mergedLifetime = Math.max(localSave.lifetimeCoins, Math.floor(remote.lifetimeCoins ?? 0));
  const mergedBalance = Math.max(localSave.coinBalance, Math.floor(remote.coinBalance ?? 0));
  const mergedHighScore = Math.max(localSave.highScore, Math.floor(remote.highScore ?? 0));
  const mergedBestDist = Math.max(localSave.bestDistance, Math.floor(remote.bestDistance ?? 0));
  const mergedSuiId =
    (remote.suiIdentifier && remote.suiIdentifier.trim()) ||
    localSave.blockchain.suiIdentifier ||
    '';

  const mergedSave: SaveData = {
    ...localSave,
    lifetimeCoins: mergedLifetime,
    coinBalance: mergedBalance,
    highScore: mergedHighScore,
    bestDistance: mergedBestDist,
    unlockedCharacters: Array.from(mergedUnlocked),
    upgrades: mergedUpgrades,
    boosters: mergedBoosters,
    blockchain: {
      ...localSave.blockchain,
      suiIdentifier: mergedSuiId,
      network: remote.network === 'mainnet' || remote.network === 'testnet'
        ? remote.network
        : localSave.blockchain.network,
      claimedCoins: Math.max(
        localSave.blockchain.claimedCoins,
        Math.floor(remote.claimedCoins ?? 0),
      ),
      onChainBestScore: Math.max(
        localSave.blockchain.onChainBestScore,
        Math.floor(remote.onChainBestScore ?? 0),
      ),
      mintedNfts: mergedMinted,
      receipts: combinedReceipts.slice(0, 20),
    },
  };

  // Push merged state back so cloud stays up-to-date
  await syncCloudProfile(user, mergedSave);
  return mergedSave;
}

/**
 * Syncs player progression & optional Sui address / .sui name to Firestore.
 */
export async function syncCloudProfile(user: User, save: SaveData): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const payload = buildMutableProfilePayload(user, save);

  let exists = false;
  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (!exists) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  } else {
    try {
      await updateDoc(userRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }
}

/**
 * Records an immutable Sui claim / mint / leaderboard receipt in /users/{uid}/receipts/{receiptId}.
 */
export async function recordCloudReceipt(
  user: User,
  save: SaveData,
  receipt: OnChainReceipt,
  suiIdentifier: string,
): Promise<void> {
  // Ensure parent profile doc exists (required by Master Gate in firestore.rules)
  await syncCloudProfile(user, save);

  const safeId = receipt.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const receiptPath = `users/${user.uid}/receipts/${safeId}`;
  const receiptRef = doc(db, 'users', user.uid, 'receipts', safeId);

  try {
    await setDoc(receiptRef, {
      uid: user.uid,
      kind: receipt.kind,
      summary: receipt.summary.slice(0, 160),
      suiIdentifier: suiIdentifier.trim().slice(0, 100),
      network: receipt.network,
      digest: receipt.digest.slice(0, 128),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, receiptPath);
  }
}

export const DAILY_LEADERBOARD_WINDOW_MS = 24 * 60 * 60 * 1000;

interface CloudDailyRunDoc {
  uid: string;
  displayName: string;
  photoURL: string;
  characterId: CharacterId;
  difficulty: DifficultyId;
  score: number;
  distance: number;
  runCoins: number;
  suiAddress?: string;
  createdAt?: Timestamp;
}

const VALID_CHARACTER_IDS = new Set<CharacterId>(CHARACTERS.map((c) => c.id));
const VALID_DIFFICULTIES = new Set<DifficultyId>(['easy', 'normal', 'hard']);

export function sanitizePublicSuiAddress(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim().slice(0, 100);
  if (!trimmed) return '';
  if (trimmed.startsWith('@') && trimmed.length > 1) {
    trimmed = `${trimmed.slice(1).toLowerCase()}.sui`;
  }
  if (/^0x[a-fA-F0-9]{1,64}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^[a-zA-Z0-9_\-]{1,64}\.sui$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return '';
}

/**
 * Records a PII-free community run score in /dailyRuns/{runId}
 * for the rolling 24-hour Top 20 Daily Runs leaderboard.
 */
export async function recordDailyRun(
  user: User,
  save: SaveData,
  run: {
    score: number;
    distance: number;
    runCoins: number;
    characterId: CharacterId;
    difficulty: DifficultyId;
  },
): Promise<DailyLeaderboardEntry | null> {
  const cleanScore = Math.min(100_000_000, Math.floor(Number.isFinite(run.score) ? run.score : 0));
  if (cleanScore < 1 || !user.emailVerified) {
    return null;
  }

  // Ensure parent user profile exists (required by Master Gate in firestore.rules)
  await syncCloudProfile(user, save);

  const safeUidPart = user.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'runner';
  const randPart = Math.random().toString(36).slice(2, 8);
  const runId = `run_${Date.now()}_${safeUidPart}_${randPart}`.slice(0, 120);
  const runPath = `dailyRuns/${runId}`;
  const runRef = doc(db, 'dailyRuns', runId);

  const displayName =
    (user.displayName || user.email?.split('@')[0] || 'Yeti Runner').trim().slice(0, 80) ||
    'Yeti Runner';
  const photoURL = (user.photoURL || '').slice(0, 500);
  const characterId: CharacterId = VALID_CHARACTER_IDS.has(run.characterId)
    ? run.characterId
    : 'og_lofi';
  const difficulty: DifficultyId = VALID_DIFFICULTIES.has(run.difficulty)
    ? run.difficulty
    : 'normal';
  const distance = Math.min(10_000_000, Math.max(0, Math.floor(Number.isFinite(run.distance) ? run.distance : 0)));
  const runCoins = Math.min(10_000_000, Math.max(0, Math.floor(Number.isFinite(run.runCoins) ? run.runCoins : 0)));
  const suiAddress = sanitizePublicSuiAddress(save.blockchain.suiIdentifier);

  try {
    await setDoc(runRef, {
      uid: user.uid,
      displayName,
      photoURL,
      characterId,
      difficulty,
      score: cleanScore,
      distance,
      runCoins,
      suiAddress,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, runPath);
  }

  return {
    id: runId,
    uid: user.uid,
    displayName,
    photoURL,
    characterId,
    difficulty,
    score: cleanScore,
    distance,
    runCoins,
    suiAddress,
    createdAtMs: Date.now(),
  };
}

function buildDailyLeaderboardFromDocs(
  docs: QueryDocumentSnapshot[],
  cutoffMs: number,
  maxEntries: number,
): DailyLeaderboardEntry[] {
  const bestByPlayer = new Map<string, DailyLeaderboardEntry>();
  const latestAddressByPlayer = new Map<string, string>();

  for (const d of docs) {
    const raw = d.data() as Partial<CloudDailyRunDoc>;
    if (!raw || typeof raw.uid !== 'string' || typeof raw.score !== 'number' || raw.score < 1) {
      continue;
    }
    const createdAtMs = raw.createdAt ? raw.createdAt.toMillis() : Date.now();
    if (createdAtMs < cutoffMs) continue;

    const cleanSui = sanitizePublicSuiAddress(raw.suiAddress);
    if (cleanSui && !latestAddressByPlayer.has(raw.uid)) {
      latestAddressByPlayer.set(raw.uid, cleanSui);
    }

    const entry: DailyLeaderboardEntry = {
      id: d.id,
      uid: raw.uid,
      displayName: (typeof raw.displayName === 'string' && raw.displayName.trim()) || 'Yeti Runner',
      photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : '',
      characterId: VALID_CHARACTER_IDS.has(raw.characterId as CharacterId)
        ? (raw.characterId as CharacterId)
        : 'og_lofi',
      difficulty: VALID_DIFFICULTIES.has(raw.difficulty as DifficultyId)
        ? (raw.difficulty as DifficultyId)
        : 'normal',
      score: Math.floor(raw.score),
      distance:
        typeof raw.distance === 'number' && Number.isFinite(raw.distance)
          ? Math.max(0, Math.floor(raw.distance))
          : 0,
      runCoins:
        typeof raw.runCoins === 'number' && Number.isFinite(raw.runCoins)
          ? Math.max(0, Math.floor(raw.runCoins))
          : 0,
      suiAddress: cleanSui,
      createdAtMs,
    };

    const existingBest = bestByPlayer.get(entry.uid);
    if (
      !existingBest ||
      entry.score > existingBest.score ||
      (entry.score === existingBest.score && entry.distance > existingBest.distance)
    ) {
      bestByPlayer.set(entry.uid, entry);
    }
  }

  for (const [uid, entry] of bestByPlayer.entries()) {
    if (!entry.suiAddress) {
      const addr = latestAddressByPlayer.get(uid);
      if (addr) {
        entry.suiAddress = addr;
      }
    }
  }

  return Array.from(bestByPlayer.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.distance !== a.distance) return b.distance - a.distance;
      return b.createdAtMs - a.createdAtMs;
    })
    .slice(0, maxEntries);
}

/**
 * Fetches the top community runs recorded within the rolling 24-hour window.
 * Uses a single-field createdAt range query (zero composite index required)
 * and ranks each player's highest 24-hour run client-side.
 */
export async function fetchDailyTopRuns(maxEntries = 20): Promise<DailyLeaderboardEntry[]> {
  const cutoffMs = Date.now() - DAILY_LEADERBOARD_WINDOW_MS;
  const cutoffTs = Timestamp.fromMillis(cutoffMs);

  let snap;
  try {
    const q = query(
      collection(db, 'dailyRuns'),
      where('createdAt', '>=', cutoffTs),
      orderBy('createdAt', 'desc'),
      limit(200),
    );
    snap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'dailyRuns');
  }

  return buildDailyLeaderboardFromDocs(snap.docs, cutoffMs, maxEntries);
}

/**
 * Subscribes in real-time via Firestore onSnapshot to the rolling 24-hour Top 20 Daily Runs.
 */
export function subscribeToDailyTopRuns(
  maxEntries: number,
  onData: (entries: DailyLeaderboardEntry[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const cutoffMs = Date.now() - DAILY_LEADERBOARD_WINDOW_MS;
  const cutoffTs = Timestamp.fromMillis(cutoffMs);
  const q = query(
    collection(db, 'dailyRuns'),
    where('createdAt', '>=', cutoffTs),
    orderBy('createdAt', 'desc'),
    limit(200),
  );

  return onSnapshot(
    q,
    (snap) => {
      const entries = buildDailyLeaderboardFromDocs(snap.docs, cutoffMs, maxEntries);
      onData(entries);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'dailyRuns');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(err)));
      }
    },
  );
}

/**
 * Updates the verified runner's public Sui gift address on their recent /dailyRuns documents
 * (within the 48h rule window) so the live leaderboard reflects it immediately.
 */
export async function updateUserDailyRunsSuiAddress(
  user: User,
  rawSuiAddress: string,
): Promise<number> {
  if (!user.emailVerified) return 0;
  const cleanAddr = sanitizePublicSuiAddress(rawSuiAddress);
  const cutoff46hTs = Timestamp.fromMillis(Date.now() - 46 * 60 * 60 * 1000);

  let snap;
  try {
    const q = query(
      collection(db, 'dailyRuns'),
      where('createdAt', '>=', cutoff46hTs),
      orderBy('createdAt', 'desc'),
      limit(200),
    );
    snap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'dailyRuns');
  }

  const myDocs = snap.docs.filter((d) => {
    const raw = d.data() as Partial<CloudDailyRunDoc>;
    return raw.uid === user.uid && sanitizePublicSuiAddress(raw.suiAddress) !== cleanAddr;
  });

  if (myDocs.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const d of myDocs.slice(0, 100)) {
      batch.update(d.ref, { suiAddress: cleanAddr });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `dailyRuns/${myDocs[0]?.id ?? 'batch'}`);
  }

  return myDocs.length;
}
