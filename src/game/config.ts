import type {
  CharacterConfig,
  CharacterId,
  DailyMutatorConfig,
  DifficultyConfig,
  DifficultyId,
  GraffitiTagConfig,
  GraffitiTagId,
  MusicBeatConfig,
  MusicBeatId,
  SceneId,
  SkateboardConfig,
  SkateboardId,
  SoundKey,
  StoreBoosterConfig,
  StoreUpgradeConfig,
} from './types';

export const MUSIC_BEATS: MusicBeatConfig[] = [
  {
    id: 'auto',
    name: 'World Sync',
    genre: 'Matches each Yeti world',
    bpmLabel: 'Dynamic',
    worldHint: 'Switches beat automatically through portals',
  },
  {
    id: 'lofi_boombap',
    name: 'Lofi Boom-Bap',
    genre: 'Dusty Hip-Hop · Rhodes',
    bpmLabel: '92 BPM',
    worldHint: 'Frost Sanctuary',
  },
  {
    id: 'phonk_trap',
    name: 'Phonk 808 Trap',
    genre: '808 Slides · Cowbell',
    bpmLabel: '134 BPM',
    worldHint: 'Inferno Caldera',
  },
  {
    id: 'afro_amapiano',
    name: 'Afro Log-Drum',
    genre: 'Afrobeats · Amapiano',
    bpmLabel: '114 BPM',
    worldHint: 'Slime Catacombs',
  },
  {
    id: 'cyber_synthwave',
    name: 'Cyber Synthwave',
    genre: '80s Retrowave · Electro',
    bpmLabel: '124 BPM',
    worldHint: 'Cyber Foundry',
  },
  {
    id: 'liquid_dnb',
    name: 'Liquid DnB',
    genre: 'UK Breakbeat · Reese Bass',
    bpmLabel: '166 BPM',
    worldHint: 'Void Gallery',
  },
];

export const SCENE_MUSIC_BEATS: Record<SceneId, Exclude<MusicBeatId, 'auto'>> = {
  frost_sanctuary: 'lofi_boombap',
  inferno_caldera: 'phonk_trap',
  slime_catacombs: 'afro_amapiano',
  cyber_foundry: 'cyber_synthwave',
  void_gallery: 'liquid_dnb',
};

export function getMusicBeatLabel(beat: MusicBeatId, sceneId: SceneId): string {
  const resolved = beat === 'auto' ? SCENE_MUSIC_BEATS[sceneId] : beat;
  return MUSIC_BEATS.find((b) => b.id === resolved)?.name ?? 'Lofi Boom-Bap';
}

export const STORE_UPGRADES: StoreUpgradeConfig[] = [
  {
    id: 'magnet',
    name: 'SUI Coin Magnet',
    description: 'Pulls nearby SUI Coins automatically across lanes for every Yeti.',
    statLabel: '+1.1m pull radius per level',
    maxLevel: 5,
    baseCost: 80,
    costStep: 70,
  },
  {
    id: 'sword',
    name: 'Blade Overclock',
    description: 'Extends Signature Energy Sword duration and forward cleave reach.',
    statLabel: '+1.2s duration · +0.6m reach / lv',
    maxLevel: 5,
    baseCost: 90,
    costStep: 80,
  },
  {
    id: 'star',
    name: 'Star Thrusters',
    description: 'Extends Star Flight duration and amplifies all aerial stunt points.',
    statLabel: '+1.0s flight · +10% stunt score / lv',
    maxLevel: 5,
    baseCost: 100,
    costStep: 85,
  },
  {
    id: 'shield',
    name: 'Phase Recovery',
    description: 'Extends post-hit phase invulnerability so you recover safely through dense hazards.',
    statLabel: '+0.32s recovery phase per level',
    maxLevel: 5,
    baseCost: 120,
    costStep: 95,
  },
  {
    id: 'yield',
    name: 'SUI Yield Core',
    description: 'Boosts SUI Coin earnings and run score payout at the end of every run.',
    statLabel: '+15% SUI Coin payout per level',
    maxLevel: 5,
    baseCost: 110,
    costStep: 90,
  },
];

export const STORE_BOOSTERS: StoreBoosterConfig[] = [
  {
    id: 'headstart',
    name: 'Hyper Headstart',
    description: 'Launch into Star Flight for 4s with an instant 350m opening burst.',
    cost: 75,
    maxStack: 9,
  },
  {
    id: 'starter_sword',
    name: 'Ignited Blade',
    description: 'Start your run wielding your Yeti Signature 3D Sword immediately.',
    cost: 60,
    maxStack: 9,
  },
  {
    id: 'double_coins',
    name: '2x SUI Surge',
    description: 'Doubles every SUI Coin collected during your next run.',
    cost: 90,
    maxStack: 9,
  },
];

export function getUpgradeCost(cfg: StoreUpgradeConfig, currentLevel: number): number {
  return cfg.baseCost + currentLevel * cfg.costStep;
}

export const LANE_WIDTH = 2.6;
export const LANE_X = [-LANE_WIDTH, 0, LANE_WIDTH] as const;

export const SEGMENT_LENGTH = 30;
export const SEGMENT_COUNT = 7; // 210 units of active recycled road
export const SCENE_SWITCH_DISTANCE = 2400; // Longer run per world before portal warp
export const SLIDE_ZONE_START_RATIO = 0.42; // Mid-world slide / zero-G space float begins
export const SLIDE_ZONE_END_RATIO = 0.72; // Transitions cleanly back to road before portal
export const HUNTER_OUTRUN_DISTANCE = 320; // Hunter stops chasing once player runs cleanly this far

export const GRAVITY = 46;
export const JUMP_VELOCITY = 15.6;
export const DOUBLE_JUMP_VELOCITY = 14.2;
export const SLIDE_DURATION = 0.66;
export const SPIN_DURATION = 0.44;
export const SLASH_DURATION = 0.34;
export const STUMBLE_DURATION = 0.45;
export const INVULNERABLE_DURATION = 1.65;

export const SWORD_DURATION = 5.0;
export const STAR_DURATION = 5.0;
export const STAR_FLY_HEIGHT = 4.4;
export const BOARD_CLAIMED_DURATION = 15.0;

export const YETI_MODEL_URL = '/assets/yeti.glb';

export const SCENE_ORDER: SceneId[] = [
  'frost_sanctuary',
  'inferno_caldera',
  'slime_catacombs',
  'cyber_foundry',
  'void_gallery',
];

export const SCENE_NAMES: Record<SceneId, string> = {
  frost_sanctuary: 'Glacier Summit',
  inferno_caldera: 'Ember Caldera',
  slime_catacombs: 'Ectoplasm Lab',
  cyber_foundry: 'Mecha Foundry',
  void_gallery: 'Astral Gallery',
};

export const SCENE_SHORT_NAMES: Record<SceneId, string> = {
  frost_sanctuary: 'Glacier',
  inferno_caldera: 'Caldera',
  slime_catacombs: 'Slime Lab',
  cyber_foundry: 'Foundry',
  void_gallery: 'Astral',
};

export const SCENE_PORTAL_THEME: Record<
  SceneId,
  { primary: number; secondary: number; flashHex: string; crestHex: string }
> = {
  frost_sanctuary: {
    primary: 0x38bdf8,
    secondary: 0xffffff,
    flashHex: '#e0f2fe',
    crestHex: '#7dd3fc',
  },
  inferno_caldera: {
    primary: 0xf97316,
    secondary: 0xfef08a,
    flashHex: '#ffedd5',
    crestHex: '#fb923c',
  },
  slime_catacombs: {
    primary: 0x22c55e,
    secondary: 0xd9f99d,
    flashHex: '#dcfce7',
    crestHex: '#4ade80',
  },
  cyber_foundry: {
    primary: 0x06b6d4,
    secondary: 0xa855f7,
    flashHex: '#cffafe',
    crestHex: '#38bdf8',
  },
  void_gallery: {
    primary: 0x8b5cf6,
    secondary: 0xfde047,
    flashHex: '#ede9fe',
    crestHex: '#c4b5fd',
  },
};

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    description: '1 life · Relaxed chill pace',
    lives: 1,
    startSpeed: 16,
    maxSpeed: 38,
    speedRampPerUnit: 0.004,
    scoreMultiplier: 1.0,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    description: '1 life · Smooth balanced arcade',
    lives: 1,
    startSpeed: 19,
    maxSpeed: 46,
    speedRampPerUnit: 0.0055,
    scoreMultiplier: 1.25,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    description: '1 life · Fast & dense gauntlets',
    lives: 1,
    startSpeed: 23,
    maxSpeed: 54,
    speedRampPerUnit: 0.0072,
    scoreMultiplier: 1.6,
  },
};

/**
 * Progressive speed curve combining comfortable opening speed with clear
 * per-world level speed steps + smooth distance scaling & Loop 2+ overdrive.
 */
export function computeProgressiveSpeed(
  diff: DifficultyConfig,
  distance: number,
  worldLevel = 0,
): number {
  const d = Math.max(0, distance);
  const lvl = Math.max(0, worldLevel);
  const curveScale = diff.id === 'hard' ? 2400 : diff.id === 'normal' ? 3000 : 3600;
  const levelStep = diff.id === 'hard' ? 3.5 : diff.id === 'normal' ? 3.0 : 2.4;
  const overdriveScale = diff.id === 'hard' ? 4.2 : diff.id === 'normal' ? 3.2 : 2.4;
  const overdriveCap = diff.id === 'hard' ? 10 : diff.id === 'normal' ? 8 : 6;

  // Smooth distance ramp within and across levels + distinct step-up each time you enter a new world level
  const distanceProgress = 1 - Math.exp(-Math.pow(d / curveScale, 1.35));
  const levelBoost = Math.min(diff.maxSpeed - diff.startSpeed, lvl * levelStep);
  const blendedBase =
    diff.startSpeed + (diff.maxSpeed - diff.startSpeed) * distanceProgress * 0.58 + levelBoost * 0.48;
  const clampedCore = Math.min(diff.maxSpeed, Math.max(diff.startSpeed, blendedBase));

  const overdrive =
    d > SCENE_SWITCH_DISTANCE * 2
      ? Math.min(overdriveCap, overdriveScale * Math.log1p((d - SCENE_SWITCH_DISTANCE * 2) / 1800))
      : 0;

  return clampedCore + overdrive;
}

export const CHARACTERS: CharacterConfig[] = [
  {
    id: 'og_lofi',
    name: 'OG Lofi',
    tier: 'Tier 1 · OG Yeti',
    tagline: 'Shaggy snowy fur, glacier-blue face, sleepy eyes, and iced SUI medallion.',
    perkName: 'Glacier Style',
    perkDescription: 'Home World: Glacier Summit · Classic snowy fur, glacier-blue face & iced medallion.',
    homeWorldId: 'frost_sanctuary',
    unlockCoins: 0,
    portraitUrl: '/assets/aistudio/yetihead_-lofi_cutout_logo_9c1b1a23.png',
    primaryHex: '#f8fafc',
    secondaryHex: '#5c9ce6',
    accentHex: '#38bdf8',
    accentColor: 0x38bdf8,
    trailColor: 0x7dd3fc,
    slashColor: 0x38bdf8,
    perks: {
      stuntBonusMult: 1.0,
      spinHangBoost: 0,
      swordDurationBonus: 0,
      swordReachBonus: 0,
      jumpMult: 1.0,
      coinMagnetRadius: 0,
      startShields: 0,
      extraInvulnSeconds: 0,
    },
  },
  {
    id: 'inferno_blaze',
    name: 'Inferno Blaze',
    tier: 'Tier 2 · Mystic Flame',
    tagline: 'Blazing golden-crimson fire mane, roaring toothy grin, and ember claws.',
    perkName: 'Caldera Style',
    perkDescription: 'Home World: Ember Caldera · Blazing golden-crimson fire mane & ember claws.',
    homeWorldId: 'inferno_caldera',
    unlockCoins: 100,
    portraitUrl: '/assets/aistudio/LofiMysticYetis_tophero_cutout_0004_Layer-6_e5c2eaa6.png',
    primaryHex: '#fb923c',
    secondaryHex: '#facc15',
    accentHex: '#f97316',
    accentColor: 0xf97316,
    trailColor: 0xfb923c,
    slashColor: 0xf97316,
    perks: {
      stuntBonusMult: 1.0,
      spinHangBoost: 0,
      swordDurationBonus: 0,
      swordReachBonus: 0,
      jumpMult: 1.0,
      coinMagnetRadius: 0,
      startShields: 0,
      extraInvulnSeconds: 0,
    },
  },
  {
    id: 'neon_slime',
    name: 'Neon Slime',
    tier: 'Tier 3 · Ectoplasm',
    tagline: 'Translucent glowing emerald slime housing a luminous skull & ribcage.',
    perkName: 'Ectoplasm Style',
    perkDescription: 'Home World: Ectoplasm Lab · Translucent glowing emerald slime with luminous ribcage.',
    homeWorldId: 'slime_catacombs',
    unlockCoins: 220,
    portraitUrl: '/assets/aistudio/LofiMysticYetis_tophero_cutout_0002_Layer-3_70caaf95.png',
    primaryHex: '#4ade80',
    secondaryHex: '#16a34a',
    accentHex: '#22c55e',
    accentColor: 0x4ade80,
    trailColor: 0x4ade80,
    slashColor: 0x4ade80,
    perks: {
      stuntBonusMult: 1.0,
      spinHangBoost: 0,
      swordDurationBonus: 0,
      swordReachBonus: 0,
      jumpMult: 1.0,
      coinMagnetRadius: 0,
      startShields: 0,
      extraInvulnSeconds: 0,
    },
  },
  {
    id: 'half_cyborg',
    name: 'Half-Cyborg',
    tier: 'Tier 3 · Mecha Legend',
    tagline: 'Split organic Lofi & chrome-white clockwork endoskeleton with optic eye.',
    perkName: 'Mecha Style',
    perkDescription: 'Home World: Mecha Foundry · Split organic fur & chrome clockwork endoskeleton.',
    homeWorldId: 'cyber_foundry',
    unlockCoins: 360,
    portraitUrl: '/assets/aistudio/LofiMysticYetis_tophero_cutout_0000_Layer-2_67fe537c.png',
    primaryHex: '#e2e8f0',
    secondaryHex: '#475569',
    accentHex: '#60a5fa',
    accentColor: 0x60a5fa,
    trailColor: 0x93c5fd,
    slashColor: 0x60a5fa,
    perks: {
      stuntBonusMult: 1.0,
      spinHangBoost: 0,
      swordDurationBonus: 0,
      swordReachBonus: 0,
      jumpMult: 1.0,
      coinMagnetRadius: 0,
      startShields: 0,
      extraInvulnSeconds: 0,
    },
  },
  {
    id: 'void_shadow',
    name: 'Void Shadow',
    tier: 'Tier 4 · Mystic Shadow',
    tagline: 'Stitched obsidian & shadow yeti with cyan horns, crystal claws & twin crescents.',
    perkName: 'Astral Style',
    perkDescription: 'Home World: Astral Gallery · Stitched obsidian & shadow yeti with twin cyan crescents.',
    homeWorldId: 'void_gallery',
    unlockCoins: 500,
    portraitUrl: '/assets/aistudio/LofiMysticYetis_tophero_cutout_0006_Layer-4_c3afe048.png',
    primaryHex: '#1e1b2e',
    secondaryHex: '#38bdf8',
    accentHex: '#a78bfa',
    accentColor: 0xa78bfa,
    trailColor: 0x8b5cf6,
    slashColor: 0xa78bfa,
    perks: {
      stuntBonusMult: 1.0,
      spinHangBoost: 0,
      swordDurationBonus: 0,
      swordReachBonus: 0,
      jumpMult: 1.0,
      coinMagnetRadius: 0,
      startShields: 0,
      extraInvulnSeconds: 0,
    },
  },
];

export function getCharacterById(id: CharacterId): CharacterConfig {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

/**
 * Configurable artwork list used in Astral Gallery frames and Mecha Foundry billboards.
 * Automatically falls back to procedurally generated canvas art if any image fails to load.
 */
export const ART_URLS: string[] = [
  '/assets/aistudio/lofimeditate_V2final_e3a92044.jpg',
  '/assets/aistudio/imagescroll_v2_0005_Layer-5_d84db277.jpg',
  '/assets/aistudio/LOFI__PlushieToy_Final_e8c5253d.jpg',
  '/assets/aistudio/sailing_lofi_cutout_compressed_b4872870.png',
  '/assets/aistudio/LofiMysticYetis_tophero_cutout_0004_Layer-6_e5c2eaa6.png',
  '/assets/aistudio/LofiMysticYetis_tophero_cutout_0002_Layer-3_70caaf95.png',
  '/assets/aistudio/LofiMysticYetis_tophero_cutout_0000_Layer-2_67fe537c.png',
  '/assets/aistudio/LofiMysticYetis_tophero_cutout_0006_Layer-4_c3afe048.png',
  '/assets/aistudio/imagescroll_v2_0007_Layer-3_0363aea1.jpg',
];

export const MASCOT_LOGO_URL = '/assets/aistudio/yetihead_-lofi_cutout_logo_9c1b1a23.png';

/**
 * Placeholder file paths for audio assets.
 * Currently synthesized via Web Audio API; drop audio files here and wire decodeAudioData when ready.
 */
export const AUDIO_CONFIG: Record<SoundKey, { path: string; volume: number }> = {
  jump: { path: '/assets/audio/jump.wav', volume: 0.5 },
  flip: { path: '/assets/audio/flip.wav', volume: 0.55 },
  spin: { path: '/assets/audio/spin.wav', volume: 0.45 },
  land: { path: '/assets/audio/land.wav', volume: 0.35 },
  coin: { path: '/assets/audio/coin.wav', volume: 0.42 },
  sword: { path: '/assets/audio/sword_swing.wav', volume: 0.6 },
  star: { path: '/assets/audio/star_pickup.wav', volume: 0.65 },
  hit: { path: '/assets/audio/hit.wav', volume: 0.65 },
  gameOver: { path: '/assets/audio/game_over.wav', volume: 0.7 },
  sceneSwitch: { path: '/assets/audio/scene_switch.wav', volume: 0.5 },
  uiClick: { path: '/assets/audio/ui_click.wav', volume: 0.3 },
  sliceImpact: { path: '/assets/audio/slice_impact.wav', volume: 0.7 },
  flyStunt: { path: '/assets/audio/fly_stunt.wav', volume: 0.55 },
  villainSurge: { path: '/assets/audio/villain_surge.wav', volume: 0.62 },
  portalWarp: { path: '/assets/audio/portal_warp.wav', volume: 0.72 },
  spray: { path: '/assets/audio/spray.wav', volume: 0.45 },
};

export const DAILY_MUTATORS: DailyMutatorConfig[] = [
  {
    id: 'low_gravity',
    name: 'Moon-Bounce Gravity',
    tagline: 'Floaty 0.68x gravity jumps & extended aerial stunts',
    scoreBonusPct: 35,
    accentHex: '#38bdf8',
  },
  {
    id: 'blade_frenzy',
    name: 'Infinite Blade Frenzy',
    tagline: 'Signature Sword never expires · Slice everything in sight',
    scoreBonusPct: 40,
    accentHex: '#fb923c',
  },
  {
    id: 'sky_rails',
    name: 'Hyper Ramp Rush',
    tagline: 'Extra Launch Boost Ramps across every world',
    scoreBonusPct: 35,
    accentHex: '#22d3ee',
  },
  {
    id: 'coin_storm',
    name: '2x SUI Coin Storm',
    tagline: 'Double SUI coin drops across every lane',
    scoreBonusPct: 30,
    accentHex: '#facc15',
  },
  {
    id: 'turbo_rush',
    name: 'Overdrive Velocity',
    tagline: '1.22x turbo pace from step one for huge score multipliers',
    scoreBonusPct: 50,
    accentHex: '#c084fc',
  },
];

export function getTodayDailyMutator(date = new Date()): DailyMutatorConfig {
  const utcDays = Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000,
  );
  return DAILY_MUTATORS[Math.abs(utcDays) % DAILY_MUTATORS.length];
}

export const GRAFFITI_TAGS: GraffitiTagConfig[] = [
  {
    id: 'lofi_classic',
    name: 'LOFI Classic',
    headline: 'LOFI',
    subline: 'YETI WAS HERE',
    cost: 0,
    primaryHex: '#38bdf8',
    secondaryHex: '#fde047',
  },
  {
    id: 'sui_wave',
    name: 'SUI Wave',
    headline: 'SUI',
    subline: 'TESTNET SURFER',
    cost: 80,
    primaryHex: '#22d3ee',
    secondaryHex: '#ffffff',
  },
  {
    id: 'frost_bite',
    name: 'Frost Bite',
    headline: 'FROST',
    subline: 'ZERO CHILL',
    cost: 120,
    primaryHex: '#60a5fa',
    secondaryHex: '#e0f2fe',
  },
  {
    id: 'cyber_punk',
    name: 'Mecha Stencil',
    headline: 'MECHA',
    subline: 'OVERCLOCKED',
    cost: 180,
    primaryHex: '#f472b6',
    secondaryHex: '#22d3ee',
  },
  {
    id: 'void_walker',
    name: 'Astral Crown',
    headline: 'VOID',
    subline: 'CROWN RUNNER',
    cost: 240,
    primaryHex: '#a78bfa',
    secondaryHex: '#fde047',
  },
];

export function getGraffitiTagById(id: GraffitiTagId): GraffitiTagConfig {
  return GRAFFITI_TAGS.find((t) => t.id === id) ?? GRAFFITI_TAGS[0];
}

export const SKATEBOARDS: SkateboardConfig[] = [
  {
    id: 'lofi_classic',
    name: 'OG Lofi Street',
    tagline: 'Iced SUI nose medallion, snow-fur grip trim & glacier urethane wheels.',
    styleTag: 'Glacier Street',
    matchedYeti: 'OG Lofi · Glacier Summit',
    cost: 60,
    primaryHex: '#f8fafc',
    secondaryHex: '#5c9ce6',
    accentHex: '#38bdf8',
    boardType: 'wheeled',
  },
  {
    id: 'glacier_carver',
    name: 'Glacier Summit Carver',
    tagline: 'Translucent alpine sapphire ice swallowtail with twin snow-fin stabilizers.',
    styleTag: 'Sapphire Ice',
    matchedYeti: 'OG Lofi · Glacier Summit',
    cost: 110,
    primaryHex: '#bae6fd',
    secondaryHex: '#0369a1',
    accentHex: '#7dd3fc',
    boardType: 'wheeled',
  },
  {
    id: 'ember_shredder',
    name: 'Blaze Ember Shredder',
    tagline: 'Charred basalt flame deck with forged iron bash guards & molten brass pipes.',
    styleTag: 'Ember Twin-Tip',
    matchedYeti: 'Inferno Blaze · Ember Caldera',
    cost: 160,
    primaryHex: '#431407',
    secondaryHex: '#b45309',
    accentHex: '#f97316',
    boardType: 'wheeled',
  },
  {
    id: 'sui_wave_longboard',
    name: 'Caldera Magma Longboard',
    tagline: 'Volcanic obsidian pintail inlaid with glowing lava conduits & bronze rims.',
    styleTag: 'Volcanic Pintail',
    matchedYeti: 'Inferno Blaze · Ember Caldera',
    cost: 220,
    primaryHex: '#27120c',
    secondaryHex: '#ea580c',
    accentHex: '#fde047',
    boardType: 'wheeled',
  },
  {
    id: 'slime_hover',
    name: 'Ectoplasm Bone Hover',
    tagline: 'Translucent glowing slime shell housing a neon rib-spine & twin repulsor pods.',
    styleTag: 'Slime Hover',
    matchedYeti: 'Neon Slime · Ectoplasm Lab',
    cost: 280,
    primaryHex: '#052e16',
    secondaryHex: '#22c55e',
    accentHex: '#4ade80',
    boardType: 'hover',
  },
  {
    id: 'buzzsaw_rig',
    name: 'Lab Hazard Sawboard',
    tagline: 'Bio-vat steel deck armed with glowing toxic canisters & spinning saw wheels.',
    styleTag: 'Toxic Saw Rig',
    matchedYeti: 'Neon Slime · Ectoplasm Lab',
    cost: 340,
    primaryHex: '#14532d',
    secondaryHex: '#facc15',
    accentHex: '#4ade80',
    boardType: 'wheeled',
  },
  {
    id: 'cyber_blade',
    name: 'Half-Cyborg 50/50 Mech',
    tagline: 'Split-anatomy deck: half organic glacier wood, half chrome gears & cyan optic.',
    styleTag: '50/50 Split Mech',
    matchedYeti: 'Half-Cyborg · Mecha Foundry',
    cost: 410,
    primaryHex: '#0f172a',
    secondaryHex: '#60a5fa',
    accentHex: '#22d3ee',
    boardType: 'wheeled',
  },
  {
    id: 'plasma_splitboard',
    name: 'Foundry Reactor Split',
    tagline: 'Dual stealth carbon hydro-skis bridged by a spinning plasma core & thrusters.',
    styleTag: 'Plasma Split',
    matchedYeti: 'Half-Cyborg · Mecha Foundry',
    cost: 480,
    primaryHex: '#0f172a',
    secondaryHex: '#e879f9',
    accentHex: '#38bdf8',
    boardType: 'hover',
  },
  {
    id: 'void_crescent',
    name: 'Void Shadow Horned',
    tagline: 'Stitched obsidian deck with twin cyan void horns, gold plates & eclipse rings.',
    styleTag: 'Void Hover',
    matchedYeti: 'Void Shadow · Astral Gallery',
    cost: 560,
    primaryHex: '#1e1b2e',
    secondaryHex: '#38bdf8',
    accentHex: '#a78bfa',
    boardType: 'hover',
  },
  {
    id: 'gold_royale',
    name: 'Astral Sovereign 24K',
    tagline: '24K brushed gold gallery frame with obsidian marble & crimson astral ruby.',
    styleTag: '24K Astral Crown',
    matchedYeti: 'Void Shadow · Astral Gallery',
    cost: 650,
    primaryHex: '#facc15',
    secondaryHex: '#1e1b2e',
    accentHex: '#f43f5e',
    boardType: 'wheeled',
  },
];

export function getSkateboardById(id: SkateboardId): SkateboardConfig {
  return SKATEBOARDS.find((b) => b.id === id) ?? SKATEBOARDS[0];
}

