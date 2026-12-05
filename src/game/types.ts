export type GameScreen =
  | 'menu'
  | 'character'
  | 'store'
  | 'web3'
  | 'settings'
  | 'playing'
  | 'paused'
  | 'gameover';

export type DifficultyId = 'easy' | 'normal' | 'hard';

export type CharacterId =
  | 'og_lofi'
  | 'inferno_blaze'
  | 'neon_slime'
  | 'half_cyborg'
  | 'void_shadow';

export type SceneId =
  | 'frost_sanctuary'
  | 'inferno_caldera'
  | 'slime_catacombs'
  | 'cyber_foundry'
  | 'void_gallery';

export type ObstacleKind = 'crate' | 'overhead' | 'special' | 'mystery';

export type PowerupKind = 'sword' | 'star';

export type RunModeId = 'classic' | 'daily';

export type DailyMutatorId =
  | 'low_gravity'
  | 'blade_frenzy'
  | 'sky_rails'
  | 'coin_storm'
  | 'turbo_rush';

export interface DailyMutatorConfig {
  id: DailyMutatorId;
  name: string;
  tagline: string;
  scoreBonusPct: number;
  accentHex: string;
}

export type GraffitiTagId =
  | 'lofi_classic'
  | 'sui_wave'
  | 'frost_bite'
  | 'cyber_punk'
  | 'void_walker';

export interface GraffitiTagConfig {
  id: GraffitiTagId;
  name: string;
  headline: string;
  subline: string;
  cost: number;
  primaryHex: string;
  secondaryHex: string;
}

export type SkateboardId =
  | 'lofi_classic'
  | 'glacier_carver'
  | 'ember_shredder'
  | 'slime_hover'
  | 'cyber_blade'
  | 'void_crescent'
  | 'sui_wave_longboard'
  | 'gold_royale'
  | 'buzzsaw_rig'
  | 'plasma_splitboard';

export interface SkateboardConfig {
  id: SkateboardId;
  name: string;
  tagline: string;
  styleTag: string;
  matchedYeti: string;
  cost: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  boardType: 'wheeled' | 'hover';
}

export interface GhostSample {
  d: number; // distance in meters
  x: number;
  y: number;
}

export interface InRunBounty {
  id: string;
  label: string;
  progress: number;
  target: number;
  rewardCoins: number;
  completed: boolean;
}

export type UpgradeId = 'magnet' | 'sword' | 'star' | 'shield' | 'yield';

export type BoosterId = 'headstart' | 'starter_sword' | 'double_coins';

export type SuiNetworkId = 'testnet' | 'mainnet';

export interface StoreUpgradeConfig {
  id: UpgradeId;
  name: string;
  description: string;
  statLabel: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
}

export interface StoreBoosterConfig {
  id: BoosterId;
  name: string;
  description: string;
  cost: number;
  maxStack: number;
}

export interface ActiveRunLoadout {
  upgrades: Record<UpgradeId, number>;
  activeBoosters: BoosterId[];
  runMode?: RunModeId;
  dailyMutatorId?: DailyMutatorId;
  graffitiTagId?: GraffitiTagId;
  skateboardId?: SkateboardId | 'none';
  ghostBestDistance?: number;
  ghostPath?: GhostSample[];
  ghostLabel?: string;
}

export interface OnChainReceipt {
  id: string;
  kind: 'claim_coins' | 'mint_yeti' | 'submit_score' | 'campaign_payout';
  summary: string;
  digest: string;
  network: SuiNetworkId;
  timestamp: number;
  mode: 'account' | 'wallet' | 'sandbox';
  suiIdentifier?: string;
  walrusBlobId?: string;
  objectId?: string;
  executionKind?: 'move_contract' | 'sui_ptb_walrus';
}

export interface MintedYetiNft {
  characterId: CharacterId;
  objectId: string;
  network: SuiNetworkId;
  mintedAt: number;
  digest: string;
  walrusBlobId?: string;
  executionKind?: 'move_contract' | 'sui_ptb_walrus';
}

export interface OnChainRunnerPassState {
  objectId: string;
  claimedLofiCoins: number;
  bestScore: number;
  bestDistanceM: number;
  totalRunsVerified: number;
}

export interface OnChainYetiNftObject {
  objectId: string;
  characterId: string;
  name: string;
  tier: string;
  walrusMetadataBlobId: string;
}

export interface DailyLeaderboardEntry {
  id: string;
  uid: string;
  displayName: string;
  photoURL: string;
  characterId: CharacterId;
  difficulty: DifficultyId;
  score: number;
  distance: number;
  runCoins: number;
  suiAddress?: string;
  createdAtMs: number;
}

export interface OnChainLeaderboardEntry {
  player: string;
  characterId: string;
  score: number;
  distanceM: number;
  txDigest: string;
}

export interface WalrusYetiPin {
  characterId: CharacterId;
  portraitBlobId: string;
  portraitUrl: string;
  metadataBlobId: string;
  metadataUrl: string;
  suiObjectId?: string;
  epochs: number;
  pinnedAt: number;
  metadata?: Record<string, unknown>;
}

export interface BlockchainSaveState {
  suiIdentifier: string;
  network: SuiNetworkId;
  claimedCoins: number;
  onChainBestScore: number;
  mintedNfts: Partial<Record<CharacterId, MintedYetiNft>>;
  walrusPins: Partial<Record<CharacterId, WalrusYetiPin>>;
  receipts: OnChainReceipt[];
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  description: string;
  lives: number;
  startSpeed: number;
  maxSpeed: number;
  speedRampPerUnit: number;
  scoreMultiplier: number;
}

export interface CharacterPerks {
  stuntBonusMult: number;
  spinHangBoost: number;
  swordDurationBonus: number;
  swordReachBonus: number;
  jumpMult: number;
  coinMagnetRadius: number;
  startShields: number;
  extraInvulnSeconds: number;
}

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  tier: string;
  tagline: string;
  perkName: string;
  perkDescription: string;
  homeWorldId: SceneId;
  unlockCoins: number;
  portraitUrl: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  accentColor: number;
  trailColor: number;
  slashColor: number;
  perks: CharacterPerks;
}

export type MusicBeatId =
  | 'auto'
  | 'lofi_boombap'
  | 'phonk_trap'
  | 'afro_amapiano'
  | 'cyber_synthwave'
  | 'liquid_dnb';

export interface MusicBeatConfig {
  id: MusicBeatId;
  name: string;
  genre: string;
  bpmLabel: string;
  worldHint: string;
}

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  musicBeat: MusicBeatId;
  showHints: boolean;
  difficulty: DifficultyId;
}

export interface SaveData {
  lifetimeCoins: number;
  coinBalance: number;
  highScore: number;
  bestDistance: number;
  selectedCharacter: CharacterId;
  unlockedCharacters: CharacterId[];
  upgrades: Record<UpgradeId, number>;
  boosters: Record<BoosterId, number>;
  equippedBoosters: BoosterId[];
  unlockedTags: GraffitiTagId[];
  equippedTag: GraffitiTagId;
  unlockedBoards: SkateboardId[];
  equippedBoard: SkateboardId | 'none';
  bestRunPath: GhostSample[];
  blockchain: BlockchainSaveState;
  settings: GameSettings;
}

export interface HudSnapshot {
  score: number;
  distance: number;
  runCoins: number;
  lives: number;
  maxLives: number;
  speed: number;
  characterId: CharacterId;
  sceneId: SceneId;
  sceneName: string;
  sceneProgress: number; // 0..1 within current zone
  swordRemaining: number; // seconds
  swordDuration: number;
  starRemaining: number; // seconds
  starDuration: number;
  boardRemaining: number; // seconds remaining on current skateboard ride
  boardDuration: number;
  boardName: string | null;
  villainThreat: number; // 0..1 proximity of chasing villain
  sceneFadeOpacity: number; // 0..1 luminous portal warp flash intensity
  portalWarpColor: string; // Hex tint for portal warp flash
  portalSplitActive: boolean;
  yetiSource: 'procedural' | 'glb';
  introActive: boolean;
  replayActive: boolean;
  replayStuntLabel: string | null;
  replayProgress: number; // 0..1 playback progress across captured highlight
  replayRecordedSec: number; // seconds captured (up to 5.0s)
  replaySlowMo: boolean;
  // Gameplay Telemetry
  comboCount: number;
  comboMultiplier: number; // 1..4
  feverCharge: number; // 0..1
  feverRemaining: number; // seconds
  feverDuration: number;
  giantRemaining: number;
  timeSlowRemaining: number;
  chaosSurgeRemaining: number;
  runMode: RunModeId;
  activeMutatorName: string | null;
  beatPhase: number; // 0..1 pulse for rhythmic HUD accent
  emoteCooldown: number; // seconds remaining before next graffiti emote
  ghostGapMeters: number | null; // +ahead or -behind rival ghost
}

export type SoundKey =
  | 'jump'
  | 'flip'
  | 'spin'
  | 'land'
  | 'coin'
  | 'sword'
  | 'star'
  | 'hit'
  | 'gameOver'
  | 'sceneSwitch'
  | 'uiClick'
  | 'sliceImpact'
  | 'flyStunt'
  | 'villainSurge'
  | 'portalWarp'
  | 'spray';
