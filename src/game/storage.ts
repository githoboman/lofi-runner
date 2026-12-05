import {
  CHARACTERS,
  GRAFFITI_TAGS,
  MUSIC_BEATS,
  SKATEBOARDS,
  STORE_BOOSTERS,
  STORE_UPGRADES,
} from './config';
import type {
  BoosterId,
  CharacterId,
  DifficultyId,
  GhostSample,
  GraffitiTagId,
  MintedYetiNft,
  MusicBeatId,
  OnChainReceipt,
  SaveData,
  SkateboardId,
  SuiNetworkId,
  UpgradeId,
  WalrusYetiPin,
} from './types';

const STORAGE_KEY = 'lofi_yeti_runner_save_v4';
const LEGACY_KEYS = [
  'lofi_yeti_runner_save_v3',
  'lofi_yeti_runner_save_v2',
  'lofi_yeti_runner_save_v1',
];

export const DEFAULT_UPGRADES: Record<UpgradeId, number> = {
  magnet: 0,
  sword: 0,
  star: 0,
  shield: 0,
  yield: 0,
};

export const DEFAULT_BOOSTERS: Record<BoosterId, number> = {
  headstart: 0,
  starter_sword: 0,
  double_coins: 0,
};

export const DEFAULT_SAVE: SaveData = {
  lifetimeCoins: 0,
  coinBalance: 0,
  highScore: 0,
  bestDistance: 0,
  selectedCharacter: 'og_lofi',
  unlockedCharacters: ['og_lofi'],
  upgrades: { ...DEFAULT_UPGRADES },
  boosters: { ...DEFAULT_BOOSTERS },
  equippedBoosters: [],
  unlockedTags: ['lofi_classic'],
  equippedTag: 'lofi_classic',
  unlockedBoards: [],
  equippedBoard: 'none',
  bestRunPath: [],
  blockchain: {
    suiIdentifier: '',
    network: 'testnet',
    claimedCoins: 0,
    onChainBestScore: 0,
    mintedNfts: {},
    walrusPins: {},
    receipts: [],
  },
  settings: {
    sfxEnabled: true,
    musicEnabled: true,
    musicBeat: 'auto',
    showHints: true,
    difficulty: 'normal',
  },
};

function isValidDifficulty(val: unknown): val is DifficultyId {
  return val === 'easy' || val === 'normal' || val === 'hard';
}

function isValidCharacter(val: unknown): val is CharacterId {
  return CHARACTERS.some((c) => c.id === val);
}

function isValidBooster(val: unknown): val is BoosterId {
  return STORE_BOOSTERS.some((b) => b.id === val);
}

function isValidNetwork(val: unknown): val is SuiNetworkId {
  return val === 'testnet' || val === 'mainnet';
}

function isValidMusicBeat(val: unknown): val is MusicBeatId {
  return MUSIC_BEATS.some((b) => b.id === val);
}

function isValidTag(val: unknown): val is GraffitiTagId {
  return GRAFFITI_TAGS.some((t) => t.id === val);
}

function isValidBoard(val: unknown): val is SkateboardId {
  return SKATEBOARDS.some((b) => b.id === val);
}

export function isCharacterUnlocked(save: SaveData, charId: CharacterId): boolean {
  if (charId === 'og_lofi') return true;
  if (save.unlockedCharacters.includes(charId)) return true;
  if (save.blockchain.mintedNfts[charId]) return true;
  const cfg = CHARACTERS.find((c) => c.id === charId);
  return Boolean(cfg && save.lifetimeCoins >= cfg.unlockCoins);
}

export function loadSaveData(): SaveData {
  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    let fromLegacy = false;
    if (!raw) {
      for (const legacyKey of LEGACY_KEYS) {
        const hit = window.localStorage.getItem(legacyKey);
        if (hit) {
          raw = hit;
          fromLegacy = true;
          break;
        }
      }
    }
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;

    const lifetimeCoins =
      typeof parsed.lifetimeCoins === 'number' && Number.isFinite(parsed.lifetimeCoins)
        ? Math.max(0, Math.floor(parsed.lifetimeCoins))
        : 0;

    // Migrate v2 saves cleanly: if coinBalance didn't exist yet, initialize it to lifetimeCoins!
    const coinBalance =
      typeof parsed.coinBalance === 'number' && Number.isFinite(parsed.coinBalance)
        ? Math.max(0, Math.floor(parsed.coinBalance))
        : lifetimeCoins;

    const highScore =
      typeof parsed.highScore === 'number' && Number.isFinite(parsed.highScore)
        ? Math.max(0, Math.floor(parsed.highScore))
        : 0;

    const bestDistance =
      typeof parsed.bestDistance === 'number' && Number.isFinite(parsed.bestDistance)
        ? Math.max(0, Math.floor(parsed.bestDistance))
        : 0;

    const unlockedSet = new Set<CharacterId>(['og_lofi']);
    if (Array.isArray(parsed.unlockedCharacters)) {
      for (const c of parsed.unlockedCharacters) {
        if (isValidCharacter(c)) unlockedSet.add(c);
      }
    }
    for (const cfg of CHARACTERS) {
      if (lifetimeCoins >= cfg.unlockCoins) {
        unlockedSet.add(cfg.id);
      }
    }

    const upgrades: Record<UpgradeId, number> = { ...DEFAULT_UPGRADES };
    if (parsed.upgrades && typeof parsed.upgrades === 'object') {
      for (const u of STORE_UPGRADES) {
        const val = parsed.upgrades[u.id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          upgrades[u.id] = Math.min(u.maxLevel, Math.max(0, Math.floor(val)));
        }
      }
    }

    const boosters: Record<BoosterId, number> = { ...DEFAULT_BOOSTERS };
    if (parsed.boosters && typeof parsed.boosters === 'object') {
      for (const b of STORE_BOOSTERS) {
        const val = parsed.boosters[b.id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          boosters[b.id] = Math.min(b.maxStack, Math.max(0, Math.floor(val)));
        }
      }
    }

    const equippedBoosters: BoosterId[] = Array.isArray(parsed.equippedBoosters)
      ? Array.from(
          new Set(
            parsed.equippedBoosters.filter(
              (b): b is BoosterId => isValidBooster(b) && boosters[b] > 0,
            ),
          ),
        )
      : [];

    const mintedNfts: Partial<Record<CharacterId, MintedYetiNft>> = {};
    if (parsed.blockchain?.mintedNfts && typeof parsed.blockchain.mintedNfts === 'object') {
      for (const [k, v] of Object.entries(parsed.blockchain.mintedNfts)) {
        if (isValidCharacter(k) && v && typeof v.objectId === 'string') {
          mintedNfts[k] = v;
          unlockedSet.add(k);
        }
      }
    }

    const walrusPins: Partial<Record<CharacterId, WalrusYetiPin>> = {};
    if (parsed.blockchain?.walrusPins && typeof parsed.blockchain.walrusPins === 'object') {
      for (const [k, v] of Object.entries(parsed.blockchain.walrusPins)) {
        if (
          isValidCharacter(k) &&
          v &&
          typeof v.portraitBlobId === 'string' &&
          typeof v.metadataBlobId === 'string'
        ) {
          walrusPins[k] = v;
        }
      }
    }

    const receipts: OnChainReceipt[] = Array.isArray(parsed.blockchain?.receipts)
      ? parsed.blockchain.receipts
          .filter((r): r is OnChainReceipt => Boolean(r && typeof r.digest === 'string'))
          .slice(0, 20)
      : [];

    const blockchain = {
      suiIdentifier:
        typeof parsed.blockchain?.suiIdentifier === 'string'
          ? parsed.blockchain.suiIdentifier.trim().slice(0, 100)
          : '',
      network: isValidNetwork(parsed.blockchain?.network) ? parsed.blockchain.network : 'testnet',
      claimedCoins:
        typeof parsed.blockchain?.claimedCoins === 'number' &&
        Number.isFinite(parsed.blockchain.claimedCoins)
          ? Math.max(0, Math.floor(parsed.blockchain.claimedCoins))
          : 0,
      onChainBestScore:
        typeof parsed.blockchain?.onChainBestScore === 'number' &&
        Number.isFinite(parsed.blockchain.onChainBestScore)
          ? Math.max(0, Math.floor(parsed.blockchain.onChainBestScore))
          : 0,
      mintedNfts,
      walrusPins,
      receipts,
    };

    let selectedCharacter: CharacterId = isValidCharacter(parsed.selectedCharacter)
      ? parsed.selectedCharacter
      : 'og_lofi';
    if (!unlockedSet.has(selectedCharacter)) {
      selectedCharacter = 'og_lofi';
    }

    const sfxEnabled =
      typeof parsed.settings?.sfxEnabled === 'boolean' ? parsed.settings.sfxEnabled : true;
    const musicEnabled =
      typeof parsed.settings?.musicEnabled === 'boolean' ? parsed.settings.musicEnabled : true;
    const musicBeat: MusicBeatId = isValidMusicBeat(parsed.settings?.musicBeat)
      ? parsed.settings.musicBeat
      : 'auto';
    const showHints =
      typeof parsed.settings?.showHints === 'boolean' ? parsed.settings.showHints : true;
    const difficulty = isValidDifficulty(parsed.settings?.difficulty)
      ? parsed.settings.difficulty
      : 'normal';

    const unlockedTagSet = new Set<GraffitiTagId>(['lofi_classic']);
    if (Array.isArray(parsed.unlockedTags)) {
      for (const t of parsed.unlockedTags) {
        if (isValidTag(t)) unlockedTagSet.add(t);
      }
    }
    let equippedTag: GraffitiTagId = isValidTag(parsed.equippedTag)
      ? parsed.equippedTag
      : 'lofi_classic';
    if (!unlockedTagSet.has(equippedTag)) {
      equippedTag = 'lofi_classic';
    }

    const unlockedBoardSet = new Set<SkateboardId>();
    if (Array.isArray(parsed.unlockedBoards)) {
      for (const b of parsed.unlockedBoards) {
        if (isValidBoard(b)) {
          // Strip legacy free auto-granted starter board on v3->v4 migration so boards must be claimed
          if (fromLegacy && b === 'lofi_classic') continue;
          unlockedBoardSet.add(b);
        }
      }
    }
    let equippedBoard: SkateboardId | 'none' =
      parsed.equippedBoard === 'none'
        ? 'none'
        : isValidBoard(parsed.equippedBoard)
          ? parsed.equippedBoard
          : 'none';
    if (equippedBoard !== 'none' && !unlockedBoardSet.has(equippedBoard)) {
      equippedBoard = 'none';
    }

    const bestRunPath: GhostSample[] = Array.isArray(parsed.bestRunPath)
      ? parsed.bestRunPath
          .filter(
            (s): s is GhostSample =>
              Boolean(
                s &&
                  typeof s.d === 'number' &&
                  typeof s.x === 'number' &&
                  typeof s.y === 'number' &&
                  Number.isFinite(s.d) &&
                  Number.isFinite(s.x) &&
                  Number.isFinite(s.y),
              ),
          )
          .slice(0, 180)
      : [];

    return {
      lifetimeCoins,
      coinBalance,
      highScore,
      bestDistance,
      selectedCharacter,
      unlockedCharacters: Array.from(unlockedSet),
      upgrades,
      boosters,
      equippedBoosters,
      unlockedTags: Array.from(unlockedTagSet),
      equippedTag,
      unlockedBoards: Array.from(unlockedBoardSet),
      equippedBoard,
      bestRunPath,
      blockchain,
      settings: {
        sfxEnabled,
        musicEnabled,
        musicBeat,
        showHints,
        difficulty,
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

export function resetSaveData(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    for (const k of LEGACY_KEYS) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore errors
  }
  return fresh;
}
