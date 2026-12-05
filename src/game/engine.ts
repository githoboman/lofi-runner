import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundManager } from './audio';
import {
  BOARD_CLAIMED_DURATION,
  DIFFICULTIES,
  DOUBLE_JUMP_VELOCITY,
  GRAVITY,
  HUNTER_OUTRUN_DISTANCE,
  INVULNERABLE_DURATION,
  JUMP_VELOCITY,
  LANE_X,
  SCENE_NAMES,
  SCENE_ORDER,
  SCENE_PORTAL_THEME,
  SCENE_SWITCH_DISTANCE,
  SLASH_DURATION,
  SLIDE_DURATION,
  SLIDE_ZONE_END_RATIO,
  SLIDE_ZONE_START_RATIO,
  SPIN_DURATION,
  STAR_DURATION,
  STAR_FLY_HEIGHT,
  STUMBLE_DURATION,
  SWORD_DURATION,
  computeProgressiveSpeed,
  getCharacterById,
  getGraffitiTagById,
  getSkateboardById,
  getTodayDailyMutator,
} from './config';
import { GhostRivalController } from './ghostRival';
import { MusicBeatEngine } from './musicEngine';
import { EntityPoolManager } from './pools';
import { RunReplayRecorder, type PoolReplayEntities } from './replayRecorder';
import { WorldManager } from './scenes';
import { SpatialWorldAudioManager } from './spatialAudio';
import type {
  ActiveRunLoadout,
  CharacterId,
  DifficultyId,
  GameScreen,
  GhostSample,
  HudSnapshot,
  InRunBounty,
  MusicBeatId,
  ObstacleKind,
  RunModeId,
  SceneId,
  SkateboardId,
} from './types';
import { VillainChaserController } from './villainChaser';
import { WorldPortalController } from './worldPortal';
import {
  YetiController,
  type JumpStuntStyle,
  type SlideStuntStyle,
  type YetiAnimState,
} from './yetiRig';
import { IntroGraffitiWall } from './introProp';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (result: {
    score: number;
    distance: number;
    runCoins: number;
    ghostPath: GhostSample[];
  }) => void;
  onPauseRequest: () => void;
  onContextLost?: (lost: boolean) => void;
}

const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();

const FLY_BARREL_DURATION = 0.36;
const FLY_LOOP_DURATION = 0.62;
const FLY_SWOOP_DURATION = 0.68;

const INTRO_SPRAY_END = 0.42;
const INTRO_SHOCK_END = 1.18;
const INTRO_TOTAL_DURATION = 1.82;

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class RunnerEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private world: WorldManager;
  private portal: WorldPortalController;
  private ghostRival: GhostRivalController;
  private introWall: IntroGraffitiWall;
  private yeti: YetiController;
  private villain: VillainChaserController;
  private pools: EntityPoolManager;
  public readonly audio: SoundManager;
  public readonly music: MusicBeatEngine;
  private spatialAudio: SpatialWorldAudioManager;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private lastTimestamp = 0;
  private elapsed = 0;
  private hudSyncAccum = 0;
  private trailAccum = 0;
  private hitStopTimer = 0;

  // Game mode & settings
  private screen: GameScreen = 'menu';
  private difficultyId: DifficultyId = 'normal';
  private characterId: CharacterId = 'og_lofi';

  // Run state
  private score = 0;
  private distance = 0;
  private runCoins = 0;
  private lives = 1;
  private maxLives = 1;
  private speed = 19;

  // Player kinematics
  private lane = 1;
  private playerX = 0;
  private prevPlayerX = 0;
  private playerY = 0;
  private prevPlayerY = 0;
  private velocityY = 0;
  private isGrounded = true;
  private jumpsUsed = 0;
  private isOnRamp = false;
  private jumpStuntStyle: JumpStuntStyle = 'clean';
  private singleJumpStuntCounter = 0;
  private slideStuntStyle: SlideStuntStyle = 'power_slide';
  private slideStuntCounter = 0;

  // Action & stunt timers
  private slideTimer = 0;
  private flipTimer = 0;
  private flipDuration = 0.56;
  private spinTimer = 0;
  private slashTimer = 0;
  private slashComboIndex = 0;
  private stumbleTimer = 0;
  private invulnTimer = 0;

  // Aerial Star-Flight Stunt timers
  private flyBarrelTimer = 0;
  private flyBarrelDir = 1;
  private flyLoopTimer = 0;
  private flySwoopTimer = 0;

  // Power-ups, Timed Skateboards & Store Loadout
  private swordTimer = 0;
  private activeSwordDuration = SWORD_DURATION;
  private starTimer = 0;
  private activeStarDuration = STAR_DURATION;
  private equippedBoardId: SkateboardId | 'none' = 'none';
  private activeBoardId: SkateboardId | 'none' = 'none';
  private boardTimer = 0;
  private activeBoardDuration = BOARD_CLAIMED_DURATION;
  private doubleCoinsActive = false;
  private loadout: ActiveRunLoadout = {
    upgrades: { magnet: 0, sword: 0, star: 0, shield: 0, yield: 0 },
    activeBoosters: [],
  };

  // Scene progression, Hunter outrun & World Slide / Space Float state
  private sceneIndex = 0;
  private worldLevel = 0;
  private nextPortalDistance = SCENE_SWITCH_DISTANCE;
  private nextSpeedSurgeDistance = 1500;
  private cleanRunDistance = 0;
  private hunterActive = true;
  private worldSlideActive = false;
  private fadeOpacity = 0;
  private portalWarpColor = '#e0f2fe';

  // Camera juice
  private cameraShake = 0;
  private cameraFovKick = 0;
  private yetiSource: 'procedural' | 'glb' = 'procedural';

  // Live 3D In-Game Spray-Paint & Ambush Intro state
  private introActive = false;
  private introTimer = 0;
  private introSpraySfx1 = false;
  private introSpraySfx2 = false;
  private introAmbushSfx = false;
  private introBurstStarted = false;
  private introPendingHeadstart = false;
  private introPendingStarterSword = false;
  private introParticleAccum = 0;
  private waitingRoomSprayAccum = 0;

  // 5-second rolling Perfect Stunt 3D Replay Recorder & Playback state
  private replayRecorder = new RunReplayRecorder();
  private replayActive = false;
  private replayStuntLabel: string | null = null;
  private replayProgress = 0;
  private replayRecordedSec = 0;
  private replaySlowMo = false;
  private replayCooldown = 0;
  private replayCameraSide: -1 | 1 = 1;
  private replayVisualElapsed = 0;
  private replaySceneId: SceneId = 'frost_sanctuary';
  private replaySlideMode = false;
  private pendingPerfectReplayTimer = 0;
  private pendingPerfectStuntLabel: string | null = null;
  private liveReplayRestore: {
    sceneId: SceneId;
    worldSlideActive: boolean;
    playerX: number;
    playerY: number;
    entities: PoolReplayEntities;
  } | null = null;
  private closeSlideAwardedObs = new WeakSet<object>();

  // Expanded Features: Combo Fever, Launch Ramps, Mystery Crates, Bounties, Beat-Sync, Mutators, Ghost & Emotes
  private comboCount = 0;
  private comboMultiplier = 1;
  private comboDecayTimer = 0;
  private feverCharge = 0;
  private feverTimer = 0;
  private readonly feverDuration = 6.5;

  private giantTimer = 0;
  private timeSlowTimer = 0;
  private chaosSurgeTimer = 0;

  private nearMissObs = new WeakSet<object>();

  private beatPhase = 0;
  private beatSyncCooldown = 0;

  private activeBounty: InRunBounty | null = null;
  private bountyCooldown = 0;
  private bountyIndex = 0;
  private bountyCleanDist = 0;

  private runMode: RunModeId = 'classic';
  private activeMutatorName: string | null = null;
  private mutatorScoreMult = 1.0;
  private lowGravityActive = false;
  private bladeFrenzyActive = false;
  private skyRailsActive = false;
  private coinStormActive = false;
  private turboRushActive = false;
  private emoteCooldown = 0;

  private recordedPath: GhostSample[] = [];
  private nextGhostSampleDist = 0;
  private ghostGapMeters: number | null = null;

  // Touch gesture state
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;
  private touchHandledSwipe = false;

  constructor(
    container: HTMLElement,
    initialCharacter: CharacterId,
    initialDifficulty: DifficultyId,
    sfxEnabled: boolean,
    musicEnabled: boolean,
    musicBeat: MusicBeatId,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.characterId = initialCharacter;
    this.difficultyId = initialDifficulty;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.audio = new SoundManager();
    this.audio.setEnabled(sfxEnabled);
    this.music = new MusicBeatEngine();
    this.music.setEnabled(musicEnabled);
    this.music.setBeatSelection(musicBeat);
    this.spatialAudio = new SpatialWorldAudioManager();
    this.spatialAudio.setEnabled(sfxEnabled);

    this.scene = new THREE.Scene();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x1e1b4b, 0.8);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe4b5, 1.6);
    this.keyLight.position.set(12, 22, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 70;
    this.keyLight.shadow.camera.left = -16;
    this.keyLight.shadow.camera.right = 16;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -16;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    this.rimLight.position.set(-10, 12, -16);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.world = new WorldManager(this.scene, this.hemiLight, this.keyLight, this.rimLight, maxAniso);
    this.portal = new WorldPortalController(maxAniso);
    this.scene.add(this.portal.root);
    this.ghostRival = new GhostRivalController(maxAniso);
    this.scene.add(this.ghostRival.root);
    this.introWall = new IntroGraffitiWall(maxAniso);
    this.scene.add(this.introWall.root);
    this.yeti = new YetiController(
      initialCharacter,
      (src) => {
        this.yetiSource = src;
        this.emitHud();
      },
      maxAniso,
    );
    this.scene.add(this.yeti.root);
    this.scene.add(this.yeti.swordTrailMesh);
    this.villain = new VillainChaserController();
    this.scene.add(this.villain.root);
    this.pools = new EntityPoolManager(this.scene, maxAniso);
    this.pools.setDifficulty(initialDifficulty);

    // Open showcase in the equipped Yeti's dedicated home world
    const initialHome = getCharacterById(initialCharacter).homeWorldId;
    const homeIdx = Math.max(0, SCENE_ORDER.indexOf(initialHome));
    this.sceneIndex = homeIdx;
    const startWorld = SCENE_ORDER[homeIdx];
    this.world.activateScene(startWorld);
    this.pools.setScene(startWorld);
    this.spatialAudio.setWorld(startWorld);
    this.music.setWorld(startWorld);
    this.music.setState('menu', 0, false, false);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: false });
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.handleResize();
    this.syncWaitingRoomShowcase(true);
    this.emitHud();

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private syncWaitingRoomShowcase(forceShow = false): void {
    if (this.screen === 'menu') {
      this.playerX = -1.65;
      this.yeti.root.position.set(-1.65, 0, 0);
      const charCfg = getCharacterById(this.characterId);
      const equippedTag = getGraffitiTagById(this.loadout.graffitiTagId ?? 'lofi_classic');
      if (forceShow || !this.introWall.root.visible) {
        this.introWall.showAtStart(charCfg.accentHex, equippedTag);
      }
    } else if (
      this.screen === 'character' ||
      this.screen === 'store' ||
      this.screen === 'web3' ||
      this.screen === 'settings'
    ) {
      this.playerX = 0;
      this.yeti.root.position.set(0, 0, 0);
      this.introWall.hide();
    }
  }

  public setScreen(screen: GameScreen): void {
    this.screen = screen;
    if (
      screen === 'menu' ||
      screen === 'character' ||
      screen === 'store' ||
      screen === 'web3' ||
      screen === 'settings'
    ) {
      this.lane = 1;
      this.playerY = 0;
      this.boardTimer = 0;
      this.activeBoardId = 'none';
      this.yeti.setSkateboard(screen === 'store' ? this.equippedBoardId : 'none');
      this.yeti.clearSwordTrail();
      this.villain.hide();
      this.portal.hide();
      this.ghostRival.hide();
      this.introActive = false;
      this.fadeOpacity = 0;
      this.hitStopTimer = 0;
      this.cleanRunDistance = 0;
      this.hunterActive = true;
      this.worldSlideActive = false;
      this.world.setSlideMode(false);
      this.pools.setSlideMode(false);
      this.yeti.root.scale.setScalar(1);
      this.replayActive = false;
      this.replayStuntLabel = null;
      this.replayProgress = 0;
      this.replayRecordedSec = 0;
      this.replaySlowMo = false;
      this.pendingPerfectReplayTimer = 0;
      this.pendingPerfectStuntLabel = null;
      this.liveReplayRestore = null;
      this.replayRecorder.reset();
      this.syncWaitingRoomShowcase(true);
    }
    this.spatialAudio.setActivity(screen === 'playing' && !this.introActive, 0, this.playerX);
    if (screen === 'playing') {
      this.music.unlock();
      this.music.setState(this.replayActive ? 'replay' : 'playing', 0, this.starTimer > 0, this.replaySlowMo);
    } else if (screen === 'paused') {
      this.music.setState('paused', 0, false, false);
    } else if (screen === 'gameover') {
      this.music.setState('gameover', 0, false, false);
    } else {
      this.music.setState('menu', 0, false, false);
    }
    this.emitHud();
  }

  public skipIntro(): void {
    if (!this.introActive) return;
    this.finishIntro();
  }

  public skipReplay(): void {
    if (!this.replayActive) return;
    this.finishReplay();
  }

  public setLoadout(loadout: ActiveRunLoadout): void {
    this.equippedBoardId = loadout.skateboardId ?? 'none';
    this.loadout = {
      upgrades: { ...loadout.upgrades },
      activeBoosters: [...loadout.activeBoosters],
      runMode: loadout.runMode ?? 'classic',
      dailyMutatorId: loadout.dailyMutatorId,
      graffitiTagId: loadout.graffitiTagId ?? 'lofi_classic',
      skateboardId: this.equippedBoardId,
      ghostBestDistance: loadout.ghostBestDistance,
      ghostPath: loadout.ghostPath,
      ghostLabel: loadout.ghostLabel,
    };
    this.yeti.setSkateboard(
      this.screen === 'store'
        ? this.equippedBoardId
        : this.boardTimer > 0
          ? this.activeBoardId
          : 'none',
    );
    if (this.screen === 'menu') {
      this.syncWaitingRoomShowcase(true);
    }
    this.emitHud();
  }

  public setSkateboard(boardId: SkateboardId | 'none'): void {
    this.equippedBoardId = boardId;
    this.loadout.skateboardId = boardId;
    this.yeti.setSkateboard(
      this.screen === 'store'
        ? boardId
        : this.boardTimer > 0
          ? this.activeBoardId
          : 'none',
    );
    this.emitHud();
  }

  public setCharacter(charId: CharacterId, playEmote = false): void {
    this.characterId = charId;
    this.yeti.setCharacter(charId, playEmote);
    if (this.screen === 'menu') {
      this.syncWaitingRoomShowcase(true);
    }
    this.emitHud();
  }

  public setDifficulty(diff: DifficultyId): void {
    this.difficultyId = diff;
    this.pools.setDifficulty(diff);
  }

  public setSfxEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
    this.spatialAudio.setEnabled(enabled);
    if (enabled) {
      this.spatialAudio.unlock();
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.music.setEnabled(enabled);
  }

  public setMusicBeat(beat: MusicBeatId): void {
    this.music.setBeatSelection(beat);
    this.music.unlock();
  }

  public unlockAudio(): void {
    this.spatialAudio.unlock();
    this.music.unlock();
  }

  public previewScene(sceneId: SceneId): void {
    const idx = SCENE_ORDER.indexOf(sceneId);
    if (idx >= 0) {
      this.sceneIndex = idx;
      this.world.activateScene(sceneId);
      this.pools.setScene(sceneId);
      this.spatialAudio.unlock();
      this.spatialAudio.setWorld(sceneId);
      this.music.unlock();
      this.music.setWorld(sceneId);
      this.emitHud();
    }
  }

  public startRun(): void {
    const diff = DIFFICULTIES[this.difficultyId];
    const charCfg = getCharacterById(this.characterId);
    const upg = this.loadout.upgrades;
    const boosters = new Set(this.loadout.activeBoosters);

    const hasHeadstart = boosters.has('headstart');
    const hasStarterSword = boosters.has('starter_sword');
    this.doubleCoinsActive = boosters.has('double_coins');

    this.score = hasHeadstart ? Math.round(350 * 1.5 * diff.scoreMultiplier) : 0;
    this.distance = hasHeadstart ? 350 : 0;
    this.runCoins = 0;
    this.lives = diff.lives;
    this.maxLives = diff.lives;
    this.speed = diff.startSpeed;

    this.lane = 1;
    this.playerX = -1.65;
    this.prevPlayerX = -1.65;
    this.playerY = 0;
    this.prevPlayerY = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.jumpsUsed = 0;
    this.isOnRamp = false;
    this.jumpStuntStyle = 'clean';
    this.singleJumpStuntCounter = 0;
    this.slideStuntStyle = 'power_slide';
    this.slideStuntCounter = 0;

    this.slideTimer = 0;
    this.flipTimer = 0;
    this.spinTimer = 0;
    this.slashTimer = 0;
    this.slashComboIndex = 0;
    this.stumbleTimer = 0;
    this.invulnTimer = 0;
    this.flyBarrelTimer = 0;
    this.flyLoopTimer = 0;
    this.flySwoopTimer = 0;
    this.hitStopTimer = 0;

    this.activeSwordDuration = SWORD_DURATION + upg.sword * 1.2;
    this.activeStarDuration = STAR_DURATION + upg.star * 1.0;
    this.swordTimer = 0;
    this.starTimer = 0;
    this.boardTimer = 0;
    this.activeBoardId = 'none';
    this.activeBoardDuration = BOARD_CLAIMED_DURATION;
    this.yeti.setSkateboard('none');
    this.introPendingHeadstart = hasHeadstart;
    this.introPendingStarterSword = hasStarterSword;
    this.cameraShake = 0;
    this.cameraFovKick = 0;
    this.trailAccum = 0;

    // Reset 5-second rolling stunt replay recorder
    this.replayRecorder.reset();
    this.replayActive = false;
    this.replayStuntLabel = null;
    this.replayProgress = 0;
    this.replayRecordedSec = 0;
    this.replaySlowMo = false;
    this.replayCooldown = 1.5;
    this.pendingPerfectReplayTimer = 0;
    this.pendingPerfectStuntLabel = null;
    this.liveReplayRestore = null;
    this.closeSlideAwardedObs = new WeakSet<object>();

    // Reset Fever, Ramps, Mystery, Bounties, Daily Mutators, Ghost & Emotes
    this.comboCount = 0;
    this.comboMultiplier = 1;
    this.comboDecayTimer = 0;
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.giantTimer = 0;
    this.timeSlowTimer = 0;
    this.chaosSurgeTimer = 0;
    this.nearMissObs = new WeakSet<object>();
    this.beatSyncCooldown = 0;
    this.emoteCooldown = 0;

    this.runMode = this.loadout.runMode ?? 'classic';
    const mutatorId =
      this.runMode === 'daily'
        ? this.loadout.dailyMutatorId ?? getTodayDailyMutator().id
        : null;
    const mutatorCfg =
      mutatorId !== null ? getTodayDailyMutator() : null;
    this.activeMutatorName =
      this.runMode === 'daily' && mutatorCfg ? mutatorCfg.name : null;
    this.mutatorScoreMult =
      this.runMode === 'daily' && mutatorCfg ? 1 + mutatorCfg.scoreBonusPct / 100 : 1.0;
    this.lowGravityActive = mutatorId === 'low_gravity';
    this.bladeFrenzyActive = mutatorId === 'blade_frenzy';
    this.skyRailsActive = mutatorId === 'sky_rails';
    this.coinStormActive = mutatorId === 'coin_storm';
    this.turboRushActive = mutatorId === 'turbo_rush';

    this.bountyIndex = 0;
    this.bountyCooldown = 0;
    this.bountyCleanDist = 0;
    this.activeBounty = this.createNextBounty();

    this.recordedPath = [{ d: 0, x: 0, y: 0 }];
    this.nextGhostSampleDist = 25;
    this.ghostGapMeters = null;
    this.ghostRival.startRun(
      this.loadout.ghostPath,
      this.loadout.ghostBestDistance ?? 650,
      this.loadout.ghostLabel ?? 'BEST GHOST',
    );

    const homeIdx = Math.max(0, SCENE_ORDER.indexOf(charCfg.homeWorldId));
    this.sceneIndex = homeIdx;
    this.worldLevel = 0;
    this.nextPortalDistance = SCENE_SWITCH_DISTANCE;
    this.nextSpeedSurgeDistance = 1500;
    this.cleanRunDistance = hasHeadstart ? HUNTER_OUTRUN_DISTANCE : 0;
    this.hunterActive = !hasHeadstart;
    this.worldSlideActive = false;
    const startSceneId = SCENE_ORDER[homeIdx];

    this.fadeOpacity = 0;
    this.portalWarpColor = SCENE_PORTAL_THEME[startSceneId].flashHex;
    this.portal.hide();

    this.world.activateScene(startSceneId);
    this.world.setSlideMode(false);
    this.pools.setDifficulty(this.difficultyId);
    this.pools.reset();
    this.pools.setScene(startSceneId);
    this.pools.setSlideMode(false);
    this.pools.clearObstaclesInRange(hasHeadstart ? -95 : -70, 14);
    const wasWaitingRoom = this.screen === 'menu';
    this.yeti.clearSwordTrail();
    this.yeti.resetPose(wasWaitingRoom);
    this.yeti.root.scale.setScalar(1);
    this.yeti.root.position.set(this.playerX, 0, 0);

    // Continue seamlessly from the emoting spray-painting waiting room into Baron Frostbane's ambush!
    this.introActive = true;
    this.introTimer = 0;
    this.introSpraySfx1 = false;
    this.introSpraySfx2 = false;
    this.introAmbushSfx = false;
    this.introBurstStarted = false;
    this.introParticleAccum = 0;
    const equippedTag = getGraffitiTagById(this.loadout.graffitiTagId ?? 'lofi_classic');
    this.introWall.showAtStart(charCfg.accentHex, equippedTag);
    this.introWall.setSprayProgress(0.65);
    this.villain.hide();

    if (!wasWaitingRoom) {
      const isPortrait = this.camera.aspect < 0.85;
      this.camera.position.set(isPortrait ? 1.85 : 2.15, isPortrait ? 1.72 : 1.62, isPortrait ? 3.55 : 2.75);
      _camLookAt.set(-1.65, 1.25, -1.15);
      this.camera.lookAt(_camLookAt);
    }

    this.screen = 'playing';
    this.audio.play('uiClick');
    this.spatialAudio.unlock();
    this.spatialAudio.setWorld(startSceneId);
    this.spatialAudio.setActivity(false, 0, this.playerX);
    this.music.unlock();
    this.music.setWorld(startSceneId);
    this.music.setState('playing', 0, false, false);
    this.emitHud();
  }

  private activatePendingRunBoosters(): void {
    const upg = this.loadout.upgrades;
    if (this.introPendingStarterSword || this.bladeFrenzyActive) {
      this.swordTimer = this.bladeFrenzyActive ? 999 : this.activeSwordDuration;
      this.introPendingStarterSword = false;
    }
    if (this.introPendingHeadstart) {
      this.starTimer = Math.max(4.0, 4.0 + upg.star * 0.4);
      if (this.starTimer > this.activeStarDuration) {
        this.activeStarDuration = this.starTimer;
      }
      this.playerY = STAR_FLY_HEIGHT * 0.72;
      this.isGrounded = false;
      this.invulnTimer = Math.max(this.invulnTimer, 1.5);
      this.cameraFovKick = 6.5;
      this.pools.elevateUpcomingCoinsForAir(STAR_FLY_HEIGHT + 0.9);
      this.introPendingHeadstart = false;
    }
  }

  private mountEquippedBoardForRun(): void {
    if (this.equippedBoardId === 'none') {
      this.activeBoardId = 'none';
      this.boardTimer = 0;
      this.yeti.setSkateboard('none');
      return;
    }

    this.activeBoardId = this.equippedBoardId;
    this.activeBoardDuration = BOARD_CLAIMED_DURATION;
    this.boardTimer = BOARD_CLAIMED_DURATION;
    this.yeti.setSkateboard(this.equippedBoardId);
    const trailColor =
      this.yeti.getSkateboardTrailColor() ?? getCharacterById(this.characterId).accentColor;
    this.pools.spawnBurst(this.playerX, this.playerY + 0.25, 0, trailColor, 14);
  }

  private finishIntro(): void {
    if (!this.introActive) return;
    this.introActive = false;
    this.introWall.beginPassBy();
    this.activatePendingRunBoosters();
    this.mountEquippedBoardForRun();
    if (this.hunterActive) {
      this.villain.startChase();
    } else {
      this.villain.hide();
    }
    this.spatialAudio.setActivity(true, 0, this.playerX);
    this.music.setState('playing', 0, this.starTimer > 0, false);
    this.emitHud();
  }

  public moveLeft(): void {
    if (this.screen !== 'playing' || this.introActive || this.replayActive) return;
    if (this.lane > 0) {
      this.lane--;
      this.yeti.triggerLaneSnap(-1);
      const charCfg = getCharacterById(this.characterId);
      if (this.starTimer > 0) {
        this.flyBarrelTimer = 0;
        this.pools.spawnBurst(this.playerX, this.playerY + 0.9, 0, charCfg.trailColor, 5);
      } else {
        this.pools.spawnBurst(this.playerX, this.playerY + 0.3, 0.2, charCfg.trailColor, 4);
      }
    }
  }

  public moveRight(): void {
    if (this.screen !== 'playing' || this.introActive || this.replayActive) return;
    if (this.lane < 2) {
      this.lane++;
      this.yeti.triggerLaneSnap(1);
      const charCfg = getCharacterById(this.characterId);
      if (this.starTimer > 0) {
        this.flyBarrelTimer = 0;
        this.pools.spawnBurst(this.playerX, this.playerY + 0.9, 0, charCfg.trailColor, 5);
      } else {
        this.pools.spawnBurst(this.playerX, this.playerY + 0.3, 0.2, charCfg.trailColor, 4);
      }
    }
  }

  public triggerJump(): void {
    if (this.screen !== 'playing' || this.introActive || this.replayActive) return;
    const charCfg = getCharacterById(this.characterId);

    // While Star Flying -> perform an exhilarating Sky Loop-de-Loop stunt!
    if (this.starTimer > 0) {
      if (this.flyLoopTimer <= 0) {
        this.flyLoopTimer = FLY_LOOP_DURATION;
        this.flySwoopTimer = 0;
        this.yeti.triggerFlightStuntImpulse(1);
        const pts = 60;
        this.addBonus(pts);
        this.audio.play('flyStunt');
        this.cameraFovKick = 6.5;
        this.pools.spawnBurst(this.playerX, this.playerY + 1.1, 0, 0xfacc15, 16);
        this.pools.spawnBurst(this.playerX, this.playerY + 1.1, 0, charCfg.accentColor, 10);
        this.triggerPerfectStunt();
      }
      return;
    }

    // While Floating in Cyborg Space -> playful Zero-G Cosmic Backflip!
    if (this.worldSlideActive && SCENE_ORDER[this.sceneIndex] === 'cyber_foundry') {
      if (this.flipTimer <= 0) {
        this.flipTimer = this.flipDuration;
        this.yeti.triggerJumpLaunch(true);
        this.addBonus(45);
        this.audio.play('flip');
        this.triggerPerfectStunt();
      }
      return;
    }

    if (this.isGrounded) {
      this.isGrounded = false;
      this.jumpsUsed = 1;
      this.slideTimer = 0;
      const trailTint = this.yeti.getSkateboardTrailColor() ?? charCfg.trailColor;

      // Jumping while riding a ramp gives an instant Super Ramp Boost Launch (no skateboard spawn)!
      const activeRamp = this.pools.ramps.find((r) => r.active && r.riding && !r.launched);
      if (activeRamp || this.isOnRamp) {
        if (activeRamp) {
          activeRamp.launched = true;
          activeRamp.riding = false;
        }
        this.isOnRamp = false;
        this.velocityY = 23.2 * (this.lowGravityActive ? 0.94 : 1.0);
        this.jumpStuntStyle = 'ramp_corkscrew';
        this.flipTimer = this.flipDuration;
        this.spinTimer = SPIN_DURATION;
        this.yeti.triggerJumpLaunch(true);
        this.audio.play('flip');
        this.audio.play('flyStunt');
        this.cameraFovKick = Math.max(this.cameraFovKick, 6.2);
        this.pools.spawnBurst(this.playerX, this.playerY + 0.5, 0, 0xfde047, 14);
        this.advanceBounty('rail', 1);
        this.registerComboAndFever(95, 0.16);
        return;
      }

      this.velocityY = JUMP_VELOCITY * (this.lowGravityActive ? 1.05 : 1.0);

      // Android & Desktop Friendly: normal single jumps perform obstacle-matched stunts & skills automatically!
      const aheadObs = this.findUpcomingLaneObstacle(-18, 2.5);
      this.singleJumpStuntCounter++;

      if (aheadObs) {
        if (aheadObs.kind === 'crate') {
          if (aheadObs.z > -10 && this.singleJumpStuntCounter % 3 === 0) {
            this.jumpStuntStyle = 'method_grab';
            this.flipTimer = this.flipDuration * 0.92;
            this.yeti.triggerJumpLaunch(true);
            this.audio.play('flip');
          } else {
            this.jumpStuntStyle = 'method_grab';
            this.spinTimer = this.singleJumpStuntCounter % 2 === 0 ? SPIN_DURATION * 0.85 : 0;
            this.yeti.triggerJumpLaunch(false);
            this.audio.play(this.spinTimer > 0 ? 'flip' : 'jump');
          }
          this.registerComboAndFever(45, 0.09);
          this.advanceBounty('stunt', 1);
          this.pools.spawnBurst(this.playerX, this.playerY + 0.35, 0.15, charCfg.accentColor, 10);
        } else {
          this.jumpStuntStyle = 'tail_whip';
          this.spinTimer = SPIN_DURATION;
          this.yeti.triggerJumpLaunch(true);
          this.audio.play('spin');
          this.registerComboAndFever(50, 0.1);
          this.advanceBounty('stunt', 1);
          this.pools.spawnBurst(this.playerX, this.playerY + 0.45, 0.1, 0x38bdf8, 12);
        }
      } else {
        this.jumpStuntStyle =
          this.singleJumpStuntCounter % 2 === 0 ? 'nose_poke' : 'method_grab';
        this.yeti.triggerJumpLaunch(false);
        this.audio.play('jump');
        this.registerComboAndFever(25, 0.05);
        this.pools.spawnBurst(this.playerX, this.playerY + 0.2, 0.2, trailTint, 7);
      }

      this.checkBeatSyncBonus();
    } else if (this.jumpsUsed === 1) {
      this.jumpsUsed = 2;
      this.velocityY = DOUBLE_JUMP_VELOCITY * (this.lowGravityActive ? 1.05 : 1.0);
      this.flipTimer = this.flipDuration;
      this.slideTimer = 0;
      this.jumpStuntStyle = 'clean';
      this.yeti.triggerJumpLaunch(true);
      this.registerComboAndFever(55, 0.1);
      this.advanceBounty('stunt', 1);
      this.audio.play('flip');
      this.checkBeatSyncBonus();
      this.cameraFovKick = 3.5;
      this.pools.spawnBurst(this.playerX, this.playerY + 0.6, 0, charCfg.accentColor, 12);

      // Perfect Backflip if vaulting cleanly over an obstacle or executing at high jump apex!
      const vaultingObs = this.findUpcomingLaneObstacle(-12.5, 2.2);
      if (vaultingObs || this.playerY >= 1.4) {
        this.triggerPerfectStunt();
      }
    }
  }

  public triggerSlide(): void {
    if (this.screen !== 'playing' || this.introActive || this.replayActive) return;

    // While Star Flying -> perform a Low Sky Swoop to scoop lower coin trails!
    if (this.starTimer > 0) {
      if (this.flySwoopTimer <= 0) {
        this.flySwoopTimer = FLY_SWOOP_DURATION;
        this.flyLoopTimer = 0;
        this.yeti.triggerFlightStuntImpulse(-1);
        this.addBonus(40);
        this.audio.play('spin');
        this.cameraFovKick = 5.0;
        this.pools.spawnBurst(this.playerX, this.playerY + 0.5, 0, 0x38bdf8, 12);
      }
      return;
    }

    // While Floating in Cyborg Space -> Zero-G Barrel Spin!
    if (this.worldSlideActive && SCENE_ORDER[this.sceneIndex] === 'cyber_foundry') {
      if (this.spinTimer <= 0) {
        this.spinTimer = SPIN_DURATION;
        this.audio.play('spin');
        this.addBonus(35);
      }
      return;
    }

    const charCfg = getCharacterById(this.characterId);
    if (!this.isGrounded) {
      this.velocityY = Math.min(this.velocityY, -28);
    }

    if (this.boardTimer > 0) {
      this.slideStuntStyle = 'board_coffin';
    } else {
      this.slideStuntCounter++;
      const styles: SlideStuntStyle[] = ['power_slide', 'baseball_spark', 'breakdance_sweep'];
      this.slideStuntStyle = styles[(this.slideStuntCounter - 1) % styles.length];
    }

    const wasSliding = this.slideTimer > 0;
    this.slideTimer = SLIDE_DURATION;
    this.flipTimer = 0;
    this.yeti.triggerSlideDrop();
    this.checkBeatSyncBonus();

    if (!wasSliding) {
      if (this.slideStuntStyle === 'breakdance_sweep') {
        this.audio.play('spin');
        this.registerComboAndFever(45, 0.1);
        this.advanceBounty('stunt', 1);
      } else {
        this.audio.play('land');
        this.registerComboAndFever(25, 0.06);
      }
      const sparkColor =
        this.boardTimer > 0
          ? (this.yeti.getSkateboardTrailColor() ?? charCfg.accentColor)
          : charCfg.accentColor;
      this.pools.spawnBurst(this.playerX, this.playerY + 0.14, 0.25, sparkColor, 8);
    }
  }

  public triggerSpin(): void {
    if (this.screen !== 'playing' || this.introActive || this.replayActive) return;
    const charCfg = getCharacterById(this.characterId);

    // While Star Flying -> blazing Meteor Corkscrew spin!
    if (this.starTimer > 0) {
      if (this.spinTimer <= 0) {
        this.spinTimer = SPIN_DURATION * 1.15;
        this.yeti.triggerFlightStuntImpulse(1);
        this.registerComboAndFever(55, 0.12);
        this.audio.play('flyStunt');
        this.cameraFovKick = 5.5;
        this.pools.spawnBurst(this.playerX, this.playerY + 1.0, 0, 0xfde047, 16);
        this.triggerPerfectStunt();
      }
      return;
    }

    if (!this.isGrounded && this.spinTimer <= 0) {
      const chainedFromFlip = this.flipTimer > 0;
      this.spinTimer = SPIN_DURATION;
      this.velocityY = Math.max(this.velocityY, 4.2);
      this.registerComboAndFever(40, 0.1);
      this.advanceBounty('stunt', 1);
      this.audio.play('spin');
      this.checkBeatSyncBonus();
      this.pools.spawnBurst(this.playerX, this.playerY + 1.0, 0, charCfg.accentColor, 10);

      if (chainedFromFlip || this.findUpcomingLaneObstacle(-11.5, 2.2) !== null) {
        this.triggerPerfectStunt();
      }
    }
  }

  public triggerSlash(): void {
    if (this.screen !== 'playing' || this.introActive || this.replayActive) return;
    if (this.slashTimer > 0) return;

    const charCfg = getCharacterById(this.characterId);
    this.slashTimer = SLASH_DURATION;
    const comboStep = this.slashComboIndex;
    this.slashComboIndex = (this.slashComboIndex + 1) % 3;
    const cutDir = comboStep === 1 ? -1 : 1;
    this.audio.play('sword');
    this.checkBeatSyncBonus();

    if (this.swordTimer > 0) {
      const reachZ = -12.5 - this.loadout.upgrades.sword * 0.6;
      let slicedAny = false;
      for (const obs of this.pools.obstacles) {
        if (!obs.active || obs.sliced) continue;
        if (obs.lane === this.lane && obs.z > reachZ && obs.z < 2.2) {
          if (obs.kind === 'mystery') {
            this.triggerMysteryCrateReward(obs);
          } else {
            this.pools.sliceObstacle(obs, charCfg.slashColor, cutDir);
            const pts = comboStep === 2 ? 100 : 80;
            this.registerComboAndFever(pts, 0.12);
          }
          this.advanceBounty('slice', 1);
          slicedAny = true;
        }
      }
      if (slicedAny) {
        this.onRealBoxCutImpact();
        this.triggerPerfectStunt();
      }
    }
  }

  private findUpcomingLaneObstacle(
    minZ: number,
    maxZ: number,
  ): { kind: ObstacleKind; z: number } | null {
    let closest: { kind: ObstacleKind; z: number } | null = null;
    for (const obs of this.pools.obstacles) {
      if (!obs.active || obs.sliced) continue;
      if (obs.lane === this.lane && obs.z >= minZ && obs.z <= maxZ) {
        if (!closest || obs.z > closest.z) {
          closest = { kind: obs.kind, z: obs.z };
        }
      }
    }
    return closest;
  }

  public triggerEmote(): void {
    if (this.screen !== 'playing' || this.introActive || this.replayActive) return;
    if (this.emoteCooldown > 0) return;

    const tag = getGraffitiTagById(this.loadout.graffitiTagId ?? 'lofi_classic');
    this.emoteCooldown = 4.0;
    this.spinTimer = SPIN_DURATION * 0.9;
    this.audio.play('spray');
    this.pools.spawnBurst(
      this.playerX,
      this.playerY + 1.35,
      -0.4,
      new THREE.Color(tag.primaryHex).getHex(),
      14,
    );
    this.pools.spawnBurst(
      this.playerX,
      this.playerY + 1.5,
      -0.4,
      new THREE.Color(tag.secondaryHex).getHex(),
      10,
    );
    this.registerComboAndFever(75, 0.14);
    this.advanceBounty('stunt', 1);
  }

  private checkBeatSyncBonus(): void {
    if (this.beatSyncCooldown > 0) return;
    const telemetry = this.music.getBeatTelemetry(this.elapsed);
    if (telemetry.onBeat) {
      this.beatSyncCooldown = 0.45;
      const pts = 50;
      this.score += Math.round(pts * this.comboMultiplier * this.mutatorScoreMult);
      this.feverCharge = Math.min(1, this.feverCharge + 0.08);
      this.pools.spawnBurst(this.playerX, this.playerY + 0.9, 0, 0x22d3ee, 8);
      this.advanceBounty('beat', 1);
    }
  }

  private registerComboAndFever(basePoints: number, feverGain: number): void {
    this.comboCount++;
    this.comboDecayTimer = 4.5;
    this.comboMultiplier =
      this.feverTimer > 0
        ? 4
        : this.comboCount >= 12
          ? 4
          : this.comboCount >= 6
            ? 3
            : this.comboCount >= 3
              ? 2
              : 1;

    if (this.feverTimer <= 0) {
      this.feverCharge = Math.min(1, this.feverCharge + feverGain);
      if (this.feverCharge >= 1) {
        this.feverCharge = 0;
        this.feverTimer = this.feverDuration;
        this.comboMultiplier = 4;
        this.cameraFovKick = Math.max(this.cameraFovKick, 7.5);
        this.audio.play('star');
        this.pools.spawnBurst(this.playerX, this.playerY + 1.2, 0, 0xfacc15, 22);
      }
    }
    this.addBonus(basePoints);
  }

  private createNextBounty(): InRunBounty {
    const templates: Array<{ id: string; label: string; target: number; rewardCoins: number }> = [
      { id: 'coins', label: 'Collect 25 SUI Coins', target: 25, rewardCoins: 12 },
      { id: 'stunt', label: 'Land 4 Stunts or Tags', target: 4, rewardCoins: 14 },
      { id: 'near_miss', label: 'Pull 3 Near Misses', target: 3, rewardCoins: 15 },
      { id: 'slice', label: 'Smash or Slice 3 Crates', target: 3, rewardCoins: 14 },
      { id: 'rail', label: 'Launch off 2 Boost Ramps', target: 2, rewardCoins: 15 },
      { id: 'beat', label: 'Hit 3 Beat Syncs', target: 3, rewardCoins: 16 },
    ];
    const pick = templates[this.bountyIndex % templates.length];
    this.bountyIndex++;
    return {
      id: pick.id,
      label: pick.label,
      progress: 0,
      target: pick.target,
      rewardCoins: pick.rewardCoins,
      completed: false,
    };
  }

  private advanceBounty(kind: string, amount = 1): void {
    const b = this.activeBounty;
    if (!b || b.completed || b.id !== kind) return;
    b.progress = Math.min(b.target, b.progress + amount);
    if (b.progress >= b.target) {
      b.completed = true;
      this.bountyCooldown = 2.6;
      this.runCoins += b.rewardCoins;
      this.score += Math.round(180 * this.comboMultiplier * this.mutatorScoreMult);
      this.audio.play('star');
      this.pools.spawnBurst(this.playerX, this.playerY + 1.4, 0, 0x34d399, 18);
    }
  }

  private triggerPerfectStunt(): void {
    if (this.screen !== 'playing') return;
    const charCfg = getCharacterById(this.characterId);
    this.registerComboAndFever(150, 0.18);
    this.advanceBounty('stunt', 1);
    this.cameraFovKick = Math.max(this.cameraFovKick, 5.2);
    this.pools.spawnBurst(this.playerX, this.playerY + 1.25, 0, 0xfde047, 18);
    this.pools.spawnBurst(this.playerX, this.playerY + 1.1, 0, charCfg.accentColor, 14);
  }

  private beginPerfectReplay(stuntLabel: string): void {
    if (this.replayActive || this.screen !== 'playing') return;
    const liveSceneId = SCENE_ORDER[this.sceneIndex];
    const entities = this.pools.captureReplayEntities();
    const started = this.replayRecorder.beginReplay(stuntLabel);
    if (!started) return;

    this.liveReplayRestore = {
      sceneId: liveSceneId,
      worldSlideActive: this.worldSlideActive,
      playerX: this.playerX,
      playerY: this.playerY,
      entities,
    };
    this.replayActive = true;
    this.replayStuntLabel = stuntLabel;
    this.replayProgress = 0;
    this.replayRecordedSec = this.replayRecorder.getRecordedDuration();
    this.replaySlowMo = false;
    this.replayVisualElapsed = this.elapsed;
    this.replaySceneId = liveSceneId;
    this.replaySlideMode = this.worldSlideActive;
    // Orbit camera toward open center of track so side architecture never blocks the hero view
    this.replayCameraSide = this.playerX >= 0 ? -1 : 1;
    this.yeti.clearSwordTrail();
    this.spatialAudio.setActivity(true, 0.25, this.playerX);
    this.music.setState('replay', 0.2, false, false);
    this.emitHud();
  }

  private finishReplay(): void {
    if (!this.replayActive) return;
    this.replayRecorder.stopReplay();
    this.replayRecorder.reset();
    this.replayActive = false;
    this.replayStuntLabel = null;
    this.replayProgress = 0;
    this.replayRecordedSec = 0;
    this.replaySlowMo = false;
    this.replayCooldown = 12.0;

    if (this.liveReplayRestore) {
      const restore = this.liveReplayRestore;
      this.liveReplayRestore = null;
      if (this.replaySceneId !== restore.sceneId) {
        this.world.activateScene(restore.sceneId);
        this.pools.setScene(restore.sceneId);
      }
      if (this.replaySlideMode !== restore.worldSlideActive) {
        this.world.setSlideMode(restore.worldSlideActive);
        this.pools.setSlideMode(restore.worldSlideActive);
      }
      this.pools.restoreLiveEntities(restore.entities);
      this.playerX = restore.playerX;
      this.prevPlayerX = restore.playerX;
      this.playerY = restore.playerY;
      this.yeti.root.position.set(this.playerX, 0, 0);
    }

    // Brief grace invulnerability so resuming from the 3D replay camera always feels fair and smooth
    this.invulnTimer = Math.max(this.invulnTimer, 1.65);
    this.cameraFovKick = 3.2;

    // Snap camera close to chase vantage so transition back to forward view is instant and readable
    const isPortrait = this.camera.aspect < 0.85;
    this.camera.position.set(
      this.playerX * 0.62,
      (isPortrait ? 5.25 : 4.55) + this.playerY * 0.55,
      (isPortrait ? 10.6 : 8.5) + (this.starTimer > 0 ? 1.5 : 0),
    );
    _camLookAt.set(this.playerX * 0.45, 1.95 + this.playerY * 0.62, -16);
    this.camera.lookAt(_camLookAt);
    this.music.setState('playing', 0.3, this.starTimer > 0, false);
    this.emitHud();
  }

  private onRealBoxCutImpact(): void {
    this.cameraShake = Math.max(this.cameraShake, 0.28);
    this.cameraFovKick = Math.max(this.cameraFovKick, 4.5);
    this.yeti.triggerSlashImpact();
    this.villain.triggerDodgeBack();
    this.audio.play('sliceImpact');
  }

  private addBonus(points: number): void {
    const starStuntMult = this.starTimer > 0 ? 1 + this.loadout.upgrades.star * 0.1 : 1;
    const mult = Math.max(1, this.comboMultiplier) * this.mutatorScoreMult;
    this.score += Math.round(points * starStuntMult * mult * DIFFICULTIES[this.difficultyId].scoreMultiplier);
    this.emitHud();
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    this.spatialAudio.unlock();
    this.music.unlock();

    if (this.screen === 'playing') {
      if (this.introActive) {
        if (['Space', 'Enter', 'Escape'].includes(code)) {
          e.preventDefault();
          this.skipIntro();
        }
        return;
      }
      if (this.replayActive) {
        if (['Space', 'Enter', 'Escape'].includes(code)) {
          e.preventDefault();
          this.skipReplay();
        }
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (code === 'ArrowLeft' || code === 'KeyA') this.moveLeft();
      else if (code === 'ArrowRight' || code === 'KeyD') this.moveRight();
      else if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') this.triggerJump();
      else if (code === 'KeyS' || code === 'ArrowDown') this.triggerSlide();
      else if (code === 'KeyX') this.triggerSpin();
      else if (code === 'KeyZ') this.triggerSlash();
      else if (code === 'KeyE') this.triggerEmote();
      else if (code === 'Escape' || code === 'KeyP') {
        this.callbacks.onPauseRequest();
      }
    } else if (this.screen === 'paused') {
      if (code === 'Escape' || code === 'KeyP') {
        this.callbacks.onPauseRequest();
      }
    }
  };

  private handleTouchStart = (e: TouchEvent): void => {
    this.spatialAudio.unlock();
    this.music.unlock();
    if (this.screen !== 'playing' || e.touches.length === 0) return;
    e.preventDefault();
    const t = e.touches[0];
    this.touchStartX = t.clientX;
    this.touchStartY = t.clientY;
    this.touchStartTime = performance.now();
    this.touchHandledSwipe = false;
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (
      this.screen !== 'playing' ||
      this.introActive ||
      this.replayActive ||
      this.touchHandledSwipe ||
      e.touches.length === 0
    ) {
      return;
    }
    e.preventDefault();
    const t = e.touches[0];
    const dx = t.clientX - this.touchStartX;
    const dy = t.clientY - this.touchStartY;
    const threshold = 28;

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      this.touchHandledSwipe = true;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) this.moveLeft();
        else this.moveRight();
      } else {
        if (dy < 0) this.triggerJump();
        else this.triggerSlide();
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    if (this.screen !== 'playing') return;
    e.preventDefault();
    if (this.introActive) {
      this.skipIntro();
      return;
    }
    if (this.replayActive) {
      this.skipReplay();
      return;
    }
    const elapsed = performance.now() - this.touchStartTime;
    if (!this.touchHandledSwipe && elapsed < 260) {
      if (this.starTimer > 0) {
        this.triggerSpin(); // Tap while flying -> Star Corkscrew!
      } else if (this.isGrounded) {
        this.triggerJump();
      } else {
        this.triggerSpin();
      }
    }
  };

  private handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 74 : aspect < 1.1 ? 68 : 60;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost?.(false);
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = now;
    this.elapsed += dt;

    if (this.screen === 'playing') {
      if (this.introActive) {
        this.updateIntro(dt);
      } else if (this.replayActive) {
        this.updateReplay(dt);
      } else {
        this.updatePlaying(dt);
      }
    } else if (
      this.screen === 'menu' ||
      this.screen === 'character' ||
      this.screen === 'store' ||
      this.screen === 'web3' ||
      this.screen === 'settings'
    ) {
      this.updateShowcase(dt);
    } else if (this.screen === 'gameover') {
      this.updateGameOverIdle(dt);
    }

    this.spatialAudio.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateShowcase(dt: number): void {
    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.85;

    if (this.screen === 'menu') {
      // Emoting Spray-Painting Waiting Room: Yeti alternates between tagging the 3D Graffiti Wall and grooving/emoting beside it!
      this.world.update(dt, 0, this.elapsed, this.playerX);
      this.pools.update(dt, 0, this.elapsed, 0, false, true);

      const charCfg = getCharacterById(this.characterId);
      const cycle = this.elapsed % 8.4;
      const isSpraying = cycle < 3.4;

      if (isSpraying) {
        const sprayP = cycle / 3.4;
        const sweepX = Math.sin(sprayP * 11);
        const sweepY = Math.cos(sprayP * 8.5);
        this.introWall.setSprayProgress(0.15 + sprayP * 0.85, sweepX, sweepY);
        if (sprayP > 0.14) {
          this.waitingRoomSprayAccum += dt;
          if (this.waitingRoomSprayAccum >= 0.055) {
            this.waitingRoomSprayAccum = 0;
            this.pools.spawnBurst(
              -2.48 + sweepX * 0.35,
              1.48 + sweepY * 0.28,
              -1.28,
              charCfg.accentColor,
              2,
            );
          }
        }
      } else {
        this.introWall.setSprayProgress(1);
      }

      const camX = (isPortrait ? 0.55 : 0.95) + Math.sin(this.elapsed * 0.42) * 0.24;
      const camY = (isPortrait ? 1.78 : 1.72) + Math.sin(this.elapsed * 1.1) * 0.05;
      const camZ = isPortrait ? 5.65 : 4.25;
      _camTargetPos.set(camX, camY, camZ);
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-5.5 * dt));
      _camLookAt.set(-1.95, isPortrait ? 0.82 : 0.95, -1.05);
      this.camera.lookAt(_camLookAt);

      this.yeti.root.position.set(this.playerX, 0, 0);
      this.yeti.update({
        dt,
        elapsed: this.elapsed,
        state: isSpraying ? 'introSpray' : 'idle',
        speedRatio: 0,
        forwardSpeed: 0,
        laneVelocity: 0,
        yPos: 0,
        velocityY: 0,
        flipProgress: 0,
        spinProgress: 0,
        slashProgress: 0,
        slashComboIndex: 0,
        stumbleProgress: 0,
        flyBarrelProgress: 0,
        flyBarrelDir: 1,
        flyLoopProgress: 0,
        flySwoopProgress: 0,
        swordActive: false,
        starActive: false,
        invulnerable: false,
        invulnTimer: 0,
        isMenuPreview: true,
        introProgress: isSpraying ? cycle / 3.4 : 1,
        introYaw: 0.68,
      });
      return;
    }

    this.world.update(dt, 4.0, this.elapsed);

    const isCharScreen = this.screen === 'character';
    // Smooth, living showcase camera orbit with gentle breathing elevation
    const camX = isCharScreen
      ? Math.sin(this.elapsed * 0.58) * (isPortrait ? 0.72 : 1.15)
      : Math.sin(this.elapsed * 0.42) * (isPortrait ? 0.68 : 1.05);
    const camY =
      (isCharScreen ? (isPortrait ? 1.88 : 1.82) : isPortrait ? 2.2 : 2.15) +
      Math.sin(this.elapsed * 1.15) * 0.07;
    const camZ = isCharScreen
      ? isPortrait
        ? 5.35
        : 3.95
      : isPortrait
        ? 6.75
        : 5.25;

    _camTargetPos.set(camX, camY, camZ);
    this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-5.5 * dt));

    _camLookAt.set(
      Math.sin(this.elapsed * 0.42) * 0.1,
      isCharScreen ? (isPortrait ? 1.12 : 1.24) : isPortrait ? 1.28 : 1.42,
      -1.2,
    );
    this.camera.lookAt(_camLookAt);

    this.yeti.update({
      dt,
      elapsed: this.elapsed,
      state: 'idle',
      speedRatio: 0,
      forwardSpeed: 0,
      laneVelocity: 0,
      yPos: 0,
      velocityY: 0,
      flipProgress: 0,
      spinProgress: 0,
      slashProgress: 0,
      slashComboIndex: 0,
      stumbleProgress: 0,
      flyBarrelProgress: 0,
      flyBarrelDir: 1,
      flyLoopProgress: 0,
      flySwoopProgress: 0,
      swordActive: false,
      starActive: false,
      invulnerable: false,
      invulnTimer: 0,
      isMenuPreview: true,
    });
  }

  private updateGameOverIdle(dt: number): void {
    this.world.update(dt, 1.2, this.elapsed);
    this.villain.update({
      dt,
      elapsed: this.elapsed,
      playerX: this.playerX,
      playerY: 0,
      isPlayerSliding: false,
      isPlayerFlying: false,
      speedRatio: 0,
      isChasing: true,
      isGameOver: true,
      isMenuPreview: false,
    });
    _camTargetPos.set(this.playerX * 0.6 + 1.1, 3.6, 7.6);
    this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-3 * dt));
    _camLookAt.set(this.playerX * 0.5 + 0.35, 1.45, -1.5);
    this.camera.lookAt(_camLookAt);
  }

  private updateIntro(dt: number): void {
    this.introTimer += dt;
    const t = this.introTimer;
    const diff = DIFFICULTIES[this.difficultyId];
    const charCfg = getCharacterById(this.characterId);
    const isPortrait = this.camera.aspect < 0.85;

    if (t < INTRO_SPRAY_END) {
      // Act 1: Final tag flourish from the waiting room before Baron Frostbane bursts in!
      const p = THREE.MathUtils.clamp(t / INTRO_SPRAY_END, 0, 1);
      if (t >= 0.06 && !this.introSpraySfx1) {
        this.introSpraySfx1 = true;
        this.audio.play('spray');
      }

      const sweepX = Math.sin(p * 10);
      const sweepY = Math.cos(p * 8);
      this.introWall.setSprayProgress(0.65 + p * 0.35, sweepX, sweepY);

      this.introParticleAccum += dt;
      if (this.introParticleAccum >= 0.04) {
        this.introParticleAccum = 0;
        this.pools.spawnBurst(
          -2.48 + sweepX * 0.35,
          1.48 + sweepY * 0.28,
          -1.28,
          charCfg.accentColor,
          2,
        );
      }

      this.world.update(dt, 0, this.elapsed, this.playerX);
      this.pools.update(dt, 0, this.elapsed, this.distance, false, true);

      this.yeti.root.position.set(this.playerX, 0, 0);
      this.yeti.update({
        dt,
        elapsed: this.elapsed,
        state: 'introSpray',
        speedRatio: 0,
        forwardSpeed: 0,
        laneVelocity: 0,
        yPos: 0,
        velocityY: 0,
        flipProgress: 0,
        spinProgress: 0,
        slashProgress: 0,
        slashComboIndex: 0,
        stumbleProgress: 0,
        flyBarrelProgress: 0,
        flyBarrelDir: 1,
        flyLoopProgress: 0,
        flySwoopProgress: 0,
        swordActive: false,
        starActive: false,
        invulnerable: false,
        invulnTimer: 0,
        isMenuPreview: false,
        introProgress: p,
        introYaw: 0.68,
      });

      _camTargetPos.set(
        THREE.MathUtils.lerp(isPortrait ? 1.85 : 2.15, isPortrait ? 1.35 : 1.15, p),
        THREE.MathUtils.lerp(isPortrait ? 1.72 : 1.62, 1.48, p),
        THREE.MathUtils.lerp(isPortrait ? 3.55 : 2.75, isPortrait ? 2.95 : 2.15, p),
      );
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-7.5 * dt));
      _camLookAt.set(-1.72, 1.28, -1.18);
      this.camera.lookAt(_camLookAt);
    } else if (t < INTRO_SHOCK_END) {
      // Act 2: Baron Frostbane storms in from behind! Yeti whips around startled!
      if (!this.introAmbushSfx) {
        this.introAmbushSfx = true;
        this.introWall.setSprayProgress(1);
        this.audio.play('villainSurge');
        this.cameraShake = 0.24;
      }

      const shockT = THREE.MathUtils.clamp(
        (t - INTRO_SPRAY_END) / (INTRO_SHOCK_END - INTRO_SPRAY_END),
        0,
        1,
      );

      this.world.update(dt, 0, this.elapsed, this.playerX);
      this.pools.update(dt, 0, this.elapsed, this.distance, false, true);
      this.villain.updateIntroAmbush(dt, this.elapsed, shockT);

      const yawNow = THREE.MathUtils.lerp(0.68, 0, Math.min(1, shockT * 1.45));
      this.yeti.root.position.set(this.playerX, 0, 0);
      this.yeti.update({
        dt,
        elapsed: this.elapsed,
        state: 'introShock',
        speedRatio: 0,
        forwardSpeed: 0,
        laneVelocity: 0,
        yPos: 0,
        velocityY: 0,
        flipProgress: 0,
        spinProgress: 0,
        slashProgress: 0,
        slashComboIndex: 0,
        stumbleProgress: 0,
        flyBarrelProgress: 0,
        flyBarrelDir: 1,
        flyLoopProgress: 0,
        flySwoopProgress: 0,
        swordActive: false,
        starActive: false,
        invulnerable: false,
        invulnTimer: 0,
        isMenuPreview: false,
        introProgress: shockT,
        introYaw: yawNow,
      });

      const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake * 0.6 : 0;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);
      _camTargetPos.set(
        THREE.MathUtils.lerp(1.15, isPortrait ? 0.65 : 0.55, shockT) + shakeX,
        THREE.MathUtils.lerp(1.48, isPortrait ? 2.85 : 2.45, shockT),
        THREE.MathUtils.lerp(isPortrait ? 2.95 : 2.15, isPortrait ? 6.2 : 4.9, shockT),
      );
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-6.5 * dt));
      _camLookAt.set(
        THREE.MathUtils.lerp(-1.4, -0.35, shockT),
        THREE.MathUtils.lerp(1.28, 1.45, shockT),
        THREE.MathUtils.lerp(-1.1, -4.5, shockT),
      );
      this.camera.lookAt(_camLookAt);
    } else {
      // Act 3: Burst into sprint! Yeti carves into center lane as Graffiti Wall rushes past!
      if (!this.introBurstStarted) {
        this.introBurstStarted = true;
        this.introWall.beginPassBy();
        this.activatePendingRunBoosters();
        this.mountEquippedBoardForRun();
        this.audio.play(this.starTimer > 0 ? 'star' : 'jump');
        if (this.hunterActive) {
          this.villain.startChase();
        }
        this.spatialAudio.setActivity(true, 0.25, this.playerX);
        this.music.setState('playing', 0.2, this.starTimer > 0, false);
      }

      const launchT = THREE.MathUtils.clamp(
        (t - INTRO_SHOCK_END) / (INTRO_TOTAL_DURATION - INTRO_SHOCK_END),
        0,
        1,
      );
      const easeOut = 1 - Math.pow(1 - launchT, 2);
      const launchSpeed = diff.startSpeed * easeOut;

      this.prevPlayerX = this.playerX;
      this.playerX = THREE.MathUtils.damp(this.playerX, 0, 9.5, dt);
      const laneVel = (this.playerX - this.prevPlayerX) / Math.max(dt, 0.001);

      this.world.update(dt, launchSpeed, this.elapsed, this.playerX);
      this.pools.update(dt, launchSpeed, this.elapsed, this.distance, this.starTimer > 0, true);
      this.introWall.updatePassBy(dt, launchSpeed);

      this.yeti.root.position.set(this.playerX, 0, 0);
      this.yeti.update({
        dt,
        elapsed: this.elapsed,
        state: this.starTimer > 0 ? 'fly' : 'run',
        speedRatio: easeOut * 0.35,
        forwardSpeed: launchSpeed,
        laneVelocity: laneVel,
        yPos: this.playerY,
        velocityY: 0,
        flipProgress: 0,
        spinProgress: 0,
        slashProgress: 0,
        slashComboIndex: 0,
        stumbleProgress: 0,
        flyBarrelProgress: 0,
        flyBarrelDir: 1,
        flyLoopProgress: 0,
        flySwoopProgress: 0,
        swordActive: this.swordTimer > 0,
        starActive: this.starTimer > 0,
        invulnerable: false,
        invulnTimer: 0,
        isMenuPreview: false,
      });

      this.villain.update({
        dt,
        elapsed: this.elapsed,
        playerX: this.playerX,
        playerY: this.playerY,
        isPlayerSliding: false,
        isPlayerFlying: this.starTimer > 0,
        speedRatio: easeOut * 0.35,
        isChasing: this.hunterActive,
        isGameOver: false,
        isMenuPreview: false,
      });

      const baseCamZ = isPortrait ? 11.2 : 8.5;
      const baseCamY = isPortrait ? 5.35 : 4.55;
      _camTargetPos.set(
        this.playerX * (isPortrait ? 0.54 : 0.62),
        baseCamY + this.playerY * 0.55,
        baseCamZ + (this.starTimer > 0 ? 1.5 : 0),
      );
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-5.5 * dt));
      _camLookAt.set(this.playerX * 0.45, 1.95 + this.playerY * 0.62, -16);
      this.camera.lookAt(_camLookAt);

      if (t >= INTRO_TOTAL_DURATION) {
        this.introActive = false;
        this.emitHud();
      }
    }
  }

  private updatePlaying(dt: number): void {
    // Hit-stop micro-freeze on weighty box/obstacle slices!
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.55;
      const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.45;
      this.camera.position.x += shakeX * 0.25;
      this.camera.position.y += shakeY * 0.25;
      return;
    }

    const diff = DIFFICULTIES[this.difficultyId];
    const charCfg = getCharacterById(this.characterId);

    this.speed = computeProgressiveSpeed(diff, this.distance, this.worldLevel);
    const activeScenePre = SCENE_ORDER[this.sceneIndex];
    const isCyberSpaceFloatPre = this.worldSlideActive && activeScenePre === 'cyber_foundry';
    const slideSpeedMult = isCyberSpaceFloatPre ? 1.38 : this.worldSlideActive ? 1.16 : 1.0;
    const turboMult = this.turboRushActive ? 1.22 : 1.0;
    const chaosSpeedMult = this.chaosSurgeTimer > 0 ? 1.16 : 1.0;
    const timeSlowMult = this.timeSlowTimer > 0 ? 0.66 : 1.0;
    const feverMult = this.feverTimer > 0 ? 1.18 : 1.0;
    const activeSpeed =
      this.speed *
      slideSpeedMult *
      turboMult *
      chaosSpeedMult *
      timeSlowMult *
      feverMult *
      (this.starTimer > 0 ? 1.48 : 1.0);
    this.introWall.updatePassBy(dt, activeSpeed);
    const stepDist = activeSpeed * dt;
    this.distance += stepDist;
    this.score +=
      stepDist *
      1.5 *
      Math.max(1, this.comboMultiplier) *
      this.mutatorScoreMult *
      diff.scoreMultiplier;

    // Record compact Ghost Rival path samples every 25m
    if (this.distance >= this.nextGhostSampleDist && this.recordedPath.length < 180) {
      this.nextGhostSampleDist += 25;
      this.recordedPath.push({
        d: Math.round(this.distance),
        x: Number(this.playerX.toFixed(2)),
        y: Number(this.playerY.toFixed(2)),
      });
    }

    const ghostRes = this.ghostRival.update(this.elapsed, this.distance);
    this.ghostGapMeters = ghostRes.gapMeters;
    if (ghostRes.justOvertaken) {
      const pts = 250;
      this.registerComboAndFever(pts, 0.25);
      this.audio.play('star');
      this.pools.spawnBurst(this.playerX, this.playerY + 1.4, 0, 0x38bdf8, 22);
    }

    // Subtle speed-surge feedback on sustained long runs
    if (this.distance >= this.nextSpeedSurgeDistance) {
      const isOverdrive = this.speed >= diff.maxSpeed;
      this.nextSpeedSurgeDistance += 1500;
      this.cameraFovKick = Math.max(this.cameraFovKick, isOverdrive ? 5.5 : 3.8);
    }

    // Hunter drops off after running cleanly for HUNTER_OUTRUN_DISTANCE (returns only if player hits an obstacle!)
    this.cleanRunDistance += stepDist;
    if (this.hunterActive && this.cleanRunDistance >= HUNTER_OUTRUN_DISTANCE) {
      this.hunterActive = false;
    }

    // Mid-world transformation: Road turns into world-specific Slide Chute or Cyber Zero-G Space Float!
    const worldStartDist = this.nextPortalDistance - SCENE_SWITCH_DISTANCE;
    const worldRatio = (this.distance - worldStartDist) / SCENE_SWITCH_DISTANCE;
    const shouldSlide =
      worldRatio >= SLIDE_ZONE_START_RATIO &&
      worldRatio < SLIDE_ZONE_END_RATIO &&
      !this.portal.isActive();

    if (shouldSlide !== this.worldSlideActive) {
      this.worldSlideActive = shouldSlide;
      this.world.setSlideMode(shouldSlide);
      this.pools.setSlideMode(shouldSlide);
      this.pools.clearObstaclesInRange(-52, 12);
      this.cameraFovKick = Math.max(this.cameraFovKick, 6.5);
      if (shouldSlide) {
        this.audio.play('flyStunt');
        if (SCENE_ORDER[this.sceneIndex] === 'cyber_foundry') {
          this.pools.elevateUpcomingCoinsForAir(3.65);
        }
      } else {
        this.invulnTimer = Math.max(this.invulnTimer, 0.85);
      }
      this.emitHud();
    }

    // Physical 3D Split Risk/Reward World Portal Gate spawns approaching every biome boundary
    if (!this.portal.isActive() && this.distance >= this.nextPortalDistance - 155) {
      const nextIdx = (this.sceneIndex + 1) % SCENE_ORDER.length;
      const nextId = SCENE_ORDER[nextIdx];
      this.portal.spawn(nextId, -155, true);
      this.pools.clearObstaclesInRange(-170, -108);
      this.emitHud();
    }

    const portalStatus = this.portal.update(dt, activeSpeed, this.elapsed);
    if (portalStatus === 'crossed') {
      const nextId = this.portal.getDestinationSceneId();
      const choseChaos = this.portal.isSplitActive() && this.playerX > 1.25;
      this.sceneIndex = Math.max(0, SCENE_ORDER.indexOf(nextId));
      this.worldLevel++;
      this.nextPortalDistance += SCENE_SWITCH_DISTANCE;
      this.worldSlideActive = false;
      this.world.activateScene(nextId);
      this.world.setSlideMode(false);
      this.pools.setScene(nextId);
      this.pools.setSlideMode(false);
      this.pools.clearObstaclesInRange(-52, 8);
      this.spatialAudio.setWorld(nextId);
      this.music.setWorld(nextId);

      if (choseChaos) {
        this.chaosSurgeTimer = 10.0;
        this.swordTimer = Math.max(this.swordTimer, this.activeSwordDuration);
      } else {
        if (this.lives < this.maxLives) {
          this.lives = Math.min(this.maxLives, this.lives + 1);
        } else {
          this.runCoins += 25;
          this.feverCharge = Math.min(1, this.feverCharge + 0.45);
        }
      }

      const theme = SCENE_PORTAL_THEME[nextId];
      this.portalWarpColor = theme.flashHex;
      this.fadeOpacity = 0.88;
      this.cameraFovKick = Math.max(this.cameraFovKick, 9.5);
      this.cameraShake = Math.max(this.cameraShake, 0.25);
      this.pools.spawnBurst(this.playerX, this.playerY + 1.2, 0, theme.primary, 24);
      this.pools.spawnBurst(this.playerX, this.playerY + 1.4, -0.4, theme.secondary, 16);
      this.audio.play('portalWarp');
      this.emitHud();
    }

    if (this.fadeOpacity > 0) {
      this.fadeOpacity = Math.max(0, this.fadeOpacity - dt * 2.35);
    }

    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    if (this.flipTimer > 0) this.flipTimer = Math.max(0, this.flipTimer - dt);
    if (this.spinTimer > 0) this.spinTimer = Math.max(0, this.spinTimer - dt);
    if (this.slashTimer > 0) this.slashTimer = Math.max(0, this.slashTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.flyBarrelTimer > 0) this.flyBarrelTimer = Math.max(0, this.flyBarrelTimer - dt);
    if (this.flyLoopTimer > 0) this.flyLoopTimer = Math.max(0, this.flyLoopTimer - dt);
    if (this.flySwoopTimer > 0) this.flySwoopTimer = Math.max(0, this.flySwoopTimer - dt);
    if (this.beatSyncCooldown > 0) this.beatSyncCooldown = Math.max(0, this.beatSyncCooldown - dt);
    if (this.emoteCooldown > 0) this.emoteCooldown = Math.max(0, this.emoteCooldown - dt);
    if (this.chaosSurgeTimer > 0) this.chaosSurgeTimer = Math.max(0, this.chaosSurgeTimer - dt);
    if (this.timeSlowTimer > 0) this.timeSlowTimer = Math.max(0, this.timeSlowTimer - dt);

    if (this.giantTimer > 0) {
      this.giantTimer = Math.max(0, this.giantTimer - dt);
      const targetScale = this.giantTimer > 0 ? 1.56 : 1.0;
      const curScale = THREE.MathUtils.damp(this.yeti.root.scale.x, targetScale, 8, dt);
      this.yeti.root.scale.setScalar(curScale);
    } else if (this.yeti.root.scale.x > 1.01) {
      const curScale = THREE.MathUtils.damp(this.yeti.root.scale.x, 1.0, 8, dt);
      this.yeti.root.scale.setScalar(curScale);
    }

    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      this.comboMultiplier = 4;
      if (this.feverTimer === 0) {
        this.comboCount = 0;
        this.comboMultiplier = 1;
      }
    } else if (this.comboDecayTimer > 0) {
      this.comboDecayTimer = Math.max(0, this.comboDecayTimer - dt);
      if (this.comboDecayTimer === 0) {
        this.comboCount = 0;
        this.comboMultiplier = 1;
      }
    }

    if (this.bountyCooldown > 0) {
      this.bountyCooldown = Math.max(0, this.bountyCooldown - dt);
      if (this.bountyCooldown === 0) {
        this.activeBounty = this.createNextBounty();
      }
    }

    if (this.swordTimer > 0 && !this.bladeFrenzyActive) {
      this.swordTimer = Math.max(0, this.swordTimer - dt);
    }
    if (this.boardTimer > 0) {
      this.boardTimer = Math.max(0, this.boardTimer - dt);
      if (this.boardTimer === 0) {
        const trailColor = this.yeti.getSkateboardTrailColor() ?? charCfg.trailColor;
        this.activeBoardId = 'none';
        this.yeti.setSkateboard('none');
        this.pools.spawnBurst(this.playerX, this.playerY + 0.2, 0, trailColor, 12);
        this.audio.play('land');
        this.emitHud();
      }
    }
    if (this.starTimer > 0) {
      this.starTimer = Math.max(0, this.starTimer - dt);
      if (this.starTimer === 0) {
        this.invulnTimer = Math.max(this.invulnTimer, 1.0);
        this.flyBarrelTimer = 0;
        this.flyLoopTimer = 0;
        this.flySwoopTimer = 0;
        this.pools.normalizeSkyCoinsAfterFlight(-16);
      }
    }
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.9);
    }
    if (this.cameraFovKick > 0) {
      this.cameraFovKick = THREE.MathUtils.damp(this.cameraFovKick, 0, 7, dt);
    }

    // Live Music Beat Pulse sync
    const beatState = this.music.getBeatTelemetry(this.elapsed);
    this.beatPhase = beatState.phase;

    // Crisp, responsive lateral lane damping that tightens smoothly as progressive speed climbs
    const speedRatioPre = THREE.MathUtils.clamp(
      (activeSpeed - diff.startSpeed) / Math.max(1, diff.maxSpeed + 10 - diff.startSpeed),
      0,
      1,
    );
    const activeSceneNow = SCENE_ORDER[this.sceneIndex];
    const isCyberSpaceFloat = this.worldSlideActive && activeSceneNow === 'cyber_foundry';
    const isAerialFlight = this.starTimer > 0 || isCyberSpaceFloat;
    this.prevPlayerX = this.playerX;
    this.prevPlayerY = this.playerY;
    const targetX = LANE_X[this.lane];
    const laneDamp = isAerialFlight ? 16.5 + speedRatioPre * 5.5 : 21 + speedRatioPre * 8;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, laneDamp, dt);
    const laneVelocity = (this.playerX - this.prevPlayerX) / Math.max(dt, 0.001);
    const slideFloorY =
      this.worldSlideActive && !isCyberSpaceFloat
        ? Math.max(0, 5.56 - Math.sqrt(Math.max(1, 5.6 * 5.6 - this.playerX * this.playerX)))
        : 0;

    // Vertical physics (Star flight vs Cyber Zero-G vs Gravity Jump)
    if (this.starTimer > 0) {
      this.playerY = THREE.MathUtils.damp(this.playerY, STAR_FLY_HEIGHT, 7, dt);
      this.velocityY = 0;
      this.isGrounded = false;
      this.slideTimer = 0;
    } else if (isCyberSpaceFloat) {
      const floatTarget = 2.95 + Math.sin(this.elapsed * 2.8) * 0.24;
      this.playerY = THREE.MathUtils.damp(this.playerY, floatTarget, 6.5, dt);
      this.velocityY = 0;
      this.isGrounded = false;
      this.slideTimer = 0;
    } else {
      if (!this.isGrounded || this.playerY > slideFloorY + 0.02) {
        const gravScale = this.lowGravityActive ? 0.68 : 1.0;
        const effGravity = (this.spinTimer > 0 ? GRAVITY * 0.8 : GRAVITY) * gravScale;
        this.velocityY -= effGravity * dt;
        this.playerY += this.velocityY * dt;
        if (this.playerY <= slideFloorY) {
          this.playerY = slideFloorY;
          this.velocityY = 0;
          if (!this.isGrounded) {
            this.audio.play('land');
            const trailTint = this.yeti.getSkateboardTrailColor() ?? charCfg.trailColor;
            this.pools.spawnBurst(this.playerX, slideFloorY + 0.15, 0.15, trailTint, 5);
          }
          this.isGrounded = true;
          this.jumpsUsed = 0;
          this.flipTimer = 0;
          this.spinTimer = 0;
          this.jumpStuntStyle = 'clean';
        }
      } else {
        this.playerY = slideFloorY;
      }
      if (this.slideTimer > 0 && this.isGrounded && Math.random() < 0.36) {
        const slideSpark =
          this.boardTimer > 0
            ? (this.yeti.getSkateboardTrailColor() ?? charCfg.trailColor)
            : charCfg.accentColor;
        this.pools.spawnBurst(this.playerX, this.playerY + 0.08, 0.35, slideSpark, 2);
      }
    }

    this.yeti.root.position.set(this.playerX, 0, 0);
    void this.trailAccum;

    const nearSlideBoundary =
      Math.abs(worldRatio - SLIDE_ZONE_START_RATIO) < 0.028 ||
      Math.abs(worldRatio - SLIDE_ZONE_END_RATIO) < 0.028;
    const pauseSpawnsForPortal =
      nearSlideBoundary ||
      this.distance >= this.nextPortalDistance - 165 ||
      (this.portal.isApproaching() && this.portal.getZ() < -6);

    this.world.update(dt, activeSpeed, this.elapsed, this.playerX);
    this.pools.update(
      dt,
      activeSpeed,
      this.elapsed,
      this.distance,
      this.starTimer > 0,
      pauseSpawnsForPortal,
      this.skyRailsActive ? 1.85 : 1.0,
      this.coinStormActive,
    );

    this.checkCollisions(dt);

    let animState: YetiAnimState = 'run';
    if (this.starTimer > 0) animState = 'fly';
    else if (this.stumbleTimer > 0) animState = 'hit';
    else if (this.slashTimer > 0) animState = 'slash';
    else if (this.flipTimer > 0) animState = 'flip';
    else if (isCyberSpaceFloat) animState = 'spaceFloat';
    else if (!this.isGrounded) animState = 'jump';
    else if (this.slideTimer > 0) animState = 'slide';
    else if (this.worldSlideActive) animState = 'worldSlide';

    const speedRatio = THREE.MathUtils.clamp(
      (activeSpeed - diff.startSpeed) / Math.max(1, diff.maxSpeed + 10 - diff.startSpeed),
      0,
      1.2,
    );
    this.spatialAudio.setActivity(true, speedRatio, this.playerX);
    this.music.setState('playing', speedRatio, this.starTimer > 0 || this.feverTimer > 0, false);

    const flyBarrelProgress =
      this.flyBarrelTimer > 0 ? 1 - this.flyBarrelTimer / FLY_BARREL_DURATION : 0;
    const flyLoopProgress =
      this.flyLoopTimer > 0 ? 1 - this.flyLoopTimer / FLY_LOOP_DURATION : 0;
    const flySwoopProgress =
      this.flySwoopTimer > 0 ? 1 - this.flySwoopTimer / FLY_SWOOP_DURATION : 0;

    this.yeti.update({
      dt,
      elapsed: this.elapsed,
      state: animState,
      speedRatio,
      forwardSpeed: activeSpeed,
      laneVelocity,
      yPos: this.playerY,
      velocityY: this.velocityY,
      flipProgress: this.flipTimer > 0 ? 1 - this.flipTimer / this.flipDuration : 0,
      spinProgress: this.spinTimer > 0 ? 1 - this.spinTimer / SPIN_DURATION : 0,
      slashProgress: this.slashTimer > 0 ? 1 - this.slashTimer / SLASH_DURATION : 0,
      slashComboIndex: (this.slashComboIndex + 2) % 3,
      stumbleProgress: this.stumbleTimer > 0 ? 1 - this.stumbleTimer / STUMBLE_DURATION : 0,
      flyBarrelProgress,
      flyBarrelDir: this.flyBarrelDir,
      flyLoopProgress,
      flySwoopProgress,
      swordActive: this.swordTimer > 0,
      starActive: this.starTimer > 0,
      invulnerable: this.invulnTimer > 0,
      invulnTimer: this.invulnTimer,
      isMenuPreview: false,
      jumpStuntStyle: this.jumpStuntStyle,
      slideProgress: this.slideTimer > 0 ? 1 - this.slideTimer / SLIDE_DURATION : 0,
      slideStuntStyle: this.slideStuntStyle,
      onRamp: this.isOnRamp,
    });

    // Update pursuing 3D Villain Chaser (drops off behind camera once outrun; surges back on hit!)
    this.villain.update({
      dt,
      elapsed: this.elapsed,
      playerX: this.playerX,
      playerY: this.playerY,
      isPlayerSliding: this.slideTimer > 0,
      isPlayerFlying: this.starTimer > 0 || isCyberSpaceFloat,
      speedRatio,
      isChasing: this.hunterActive && !this.worldSlideActive,
      isGameOver: false,
      isMenuPreview: false,
    });

    if (this.replayCooldown > 0) {
      this.replayCooldown = Math.max(0, this.replayCooldown - dt);
    }

    // Record compact 30 Hz rolling 5-second snapshot for Perfect Stunt 3D Replay
    if (this.replayRecorder.shouldSample(dt)) {
      this.replayRecorder.pushFrame({
        time: this.elapsed,
        sceneId: activeSceneNow,
        worldSlideActive: this.worldSlideActive,
        playerX: this.playerX,
        playerY: this.playerY,
        velocityY: this.velocityY,
        laneVelocity,
        activeSpeed,
        speedRatio,
        animState,
        flipProgress: this.flipTimer > 0 ? 1 - this.flipTimer / this.flipDuration : 0,
        spinProgress: this.spinTimer > 0 ? 1 - this.spinTimer / SPIN_DURATION : 0,
        slashProgress: this.slashTimer > 0 ? 1 - this.slashTimer / SLASH_DURATION : 0,
        slashComboIndex: (this.slashComboIndex + 2) % 3,
        stumbleProgress: this.stumbleTimer > 0 ? 1 - this.stumbleTimer / STUMBLE_DURATION : 0,
        flyBarrelProgress,
        flyBarrelDir: this.flyBarrelDir,
        flyLoopProgress,
        flySwoopProgress,
        swordActive: this.swordTimer > 0,
        starActive: this.starTimer > 0,
        isChasing: this.hunterActive && !this.worldSlideActive,
        isPlayerSliding: this.slideTimer > 0,
        isPlayerFlying: this.starTimer > 0 || isCyberSpaceFloat,
        entities: this.pools.captureReplayEntities(),
      });
    }

    // Launch brief 3D replay right after the Perfect Stunt follow-through apex completes
    if (this.pendingPerfectReplayTimer > 0) {
      this.pendingPerfectReplayTimer = Math.max(0, this.pendingPerfectReplayTimer - dt);
      if (this.pendingPerfectReplayTimer === 0 && this.pendingPerfectStuntLabel) {
        const label = this.pendingPerfectStuntLabel;
        this.pendingPerfectStuntLabel = null;
        this.beginPerfectReplay(label);
        if (this.replayActive) return;
      }
    }

    // Dynamic chase camera framing the Yeti, slide chutes & towering horizon Titans
    const isPortrait = this.camera.aspect < 0.85;
    const baseCamZ = isPortrait ? 11.2 : 8.5;
    const baseCamY = isPortrait ? 5.35 : 4.55;
    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake * 0.7 : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake * 0.5 : 0;

    _camTargetPos.set(
      this.playerX * (isPortrait ? 0.54 : 0.62) + shakeX,
      baseCamY + this.playerY * 0.55 + shakeY,
      baseCamZ + (this.starTimer > 0 || isCyberSpaceFloat ? 1.5 : 0),
    );
    this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-9 * dt));

    const targetFov =
      (isPortrait ? 75 : 60) + speedRatio * 7 + (this.starTimer > 0 ? 5.5 : 0) + this.cameraFovKick;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    _camLookAt.set(this.playerX * 0.45, 1.95 + this.playerY * 0.62, -16);
    this.camera.lookAt(_camLookAt);

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.05 || this.fadeOpacity > 0) {
      this.hudSyncAccum = 0;
      this.emitHud();
    }
  }

  private updateReplay(dt: number): void {
    const sample = this.replayRecorder.step(dt);
    if (!sample) {
      this.finishReplay();
      return;
    }

    const { frame, nextFrame, alpha, progress, isSlowMo, playbackRate, done } = sample;
    const scaledDt = Math.min(0.05, dt * playbackRate);
    this.replayVisualElapsed += scaledDt;
    this.replayProgress = progress;
    this.replaySlowMo = isSlowMo;
    this.music.setState('replay', frame.speedRatio, frame.starActive, isSlowMo);

    // Sync biome/slide visuals if the 5-second clip crossed a transition
    if (frame.sceneId !== this.replaySceneId) {
      this.replaySceneId = frame.sceneId;
      this.world.activateScene(frame.sceneId);
      this.pools.setScene(frame.sceneId);
    }
    if (frame.worldSlideActive !== this.replaySlideMode) {
      this.replaySlideMode = frame.worldSlideActive;
      this.world.setSlideMode(frame.worldSlideActive);
      this.pools.setSlideMode(frame.worldSlideActive);
    }

    const interpX = nextFrame
      ? THREE.MathUtils.lerp(frame.playerX, nextFrame.playerX, alpha)
      : frame.playerX;
    const interpY = nextFrame
      ? THREE.MathUtils.lerp(frame.playerY, nextFrame.playerY, alpha)
      : frame.playerY;
    const interpVelY = nextFrame
      ? THREE.MathUtils.lerp(frame.velocityY, nextFrame.velocityY, alpha)
      : frame.velocityY;
    const interpLaneVel = nextFrame
      ? THREE.MathUtils.lerp(frame.laneVelocity, nextFrame.laneVelocity, alpha)
      : frame.laneVelocity;

    const lerpCycle = (a: number, b: number): number =>
      nextFrame && b >= a ? THREE.MathUtils.lerp(a, b, alpha) : a;

    // Scroll world & apply interpolated pooled obstacles/coins/powerups
    this.world.update(scaledDt, frame.activeSpeed, this.replayVisualElapsed, interpX);
    this.pools.applyReplayEntities(
      frame.entities,
      nextFrame ? nextFrame.entities : null,
      alpha,
      this.replayVisualElapsed,
    );

    // Drive Yeti rig with interpolated recorded kinematics
    this.yeti.root.position.set(interpX, 0, 0);
    this.yeti.update({
      dt: scaledDt,
      elapsed: this.replayVisualElapsed,
      state: frame.animState,
      speedRatio: frame.speedRatio,
      forwardSpeed: frame.activeSpeed,
      laneVelocity: interpLaneVel,
      yPos: interpY,
      velocityY: interpVelY,
      flipProgress: lerpCycle(frame.flipProgress, nextFrame?.flipProgress ?? frame.flipProgress),
      spinProgress: lerpCycle(frame.spinProgress, nextFrame?.spinProgress ?? frame.spinProgress),
      slashProgress: lerpCycle(frame.slashProgress, nextFrame?.slashProgress ?? frame.slashProgress),
      slashComboIndex: frame.slashComboIndex,
      stumbleProgress: lerpCycle(
        frame.stumbleProgress,
        nextFrame?.stumbleProgress ?? frame.stumbleProgress,
      ),
      flyBarrelProgress: lerpCycle(
        frame.flyBarrelProgress,
        nextFrame?.flyBarrelProgress ?? frame.flyBarrelProgress,
      ),
      flyBarrelDir: frame.flyBarrelDir,
      flyLoopProgress: lerpCycle(
        frame.flyLoopProgress,
        nextFrame?.flyLoopProgress ?? frame.flyLoopProgress,
      ),
      flySwoopProgress: lerpCycle(
        frame.flySwoopProgress,
        nextFrame?.flySwoopProgress ?? frame.flySwoopProgress,
      ),
      swordActive: frame.swordActive,
      starActive: frame.starActive,
      invulnerable: false,
      invulnTimer: 0,
      isMenuPreview: false,
    });

    this.villain.update({
      dt: scaledDt,
      elapsed: this.replayVisualElapsed,
      playerX: interpX,
      playerY: interpY,
      isPlayerSliding: frame.isPlayerSliding,
      isPlayerFlying: frame.isPlayerFlying,
      speedRatio: frame.speedRatio,
      isChasing: frame.isChasing,
      isGameOver: false,
      isMenuPreview: false,
    });

    // Dramatic sweeping 3D side-orbit / low-angle hero replay camera
    const smoothP = progress * progress * (3 - 2 * progress);
    const orbitAngle = THREE.MathUtils.lerp(0.68, -0.58, smoothP);
    const isPortrait = this.camera.aspect < 0.85;
    const radius = (isSlowMo ? 5.05 : 5.75) * (isPortrait ? 1.18 : 1.0);
    const camX = interpX + this.replayCameraSide * Math.cos(orbitAngle) * radius;
    const camY = Math.max(1.25, interpY + 1.55 + Math.sin(smoothP * Math.PI) * 0.45);
    const camZ = Math.sin(orbitAngle) * radius + 0.55;

    _camTargetPos.set(camX, camY, camZ);
    if (progress < 0.04) {
      this.camera.position.copy(_camTargetPos);
    } else {
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-10 * dt));
    }

    const replayFov = (isPortrait ? 60 : 50) + (isSlowMo ? -3 : 3);
    if (Math.abs(this.camera.fov - replayFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, replayFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    _camLookAt.set(interpX, interpY + 1.18, -0.35);
    this.camera.lookAt(_camLookAt);

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.04) {
      this.hudSyncAccum = 0;
      this.emitHud();
    }

    if (done) {
      this.finishReplay();
    }
  }

  private triggerMysteryCrateReward(obs: { lane: number; z: number; sliced: boolean }): void {
    const poolObs = this.pools.obstacles.find((o) => o === obs);
    if (poolObs) {
      this.pools.sliceObstacle(poolObs, 0xfde047, 1);
    } else {
      obs.sliced = true;
    }
    this.audio.play('sliceImpact');
    this.audio.play('star');
    this.cameraShake = Math.max(this.cameraShake, 0.28);

    const roll = Math.random();
    if (roll < 0.36) {
      this.runCoins += 10;
      this.pools.spawnCoinFountain(this.playerX, -24, 9);
      this.registerComboAndFever(120, 0.18);
    } else if (roll < 0.68) {
      this.giantTimer = 5.5;
      this.invulnTimer = Math.max(this.invulnTimer, 1.5);
      this.registerComboAndFever(140, 0.22);
    } else {
      this.timeSlowTimer = 5.0;
      this.registerComboAndFever(130, 0.18);
    }
    this.advanceBounty('slice', 1);
  }

  private checkCollisions(dt: number): void {
    const charCfg = getCharacterById(this.characterId);
    const swoopOffset =
      this.flySwoopTimer > 0
        ? Math.sin((1 - this.flySwoopTimer / FLY_SWOOP_DURATION) * Math.PI) * -2.1
        : 0;
    const effectiveY = Math.max(0, this.playerY + swoopOffset);
    const playerCenterY = effectiveY + (this.slideTimer > 0 ? 0.55 : 1.05);

    // 1. SUI Coins (Pull ONLY when Store Magnet upgrade is leveled; zero magneting during/after flight)
    const upg = this.loadout.upgrades;
    const magnetRadius = upg.magnet > 0 ? upg.magnet * 1.1 : 0;
    const coinRadiusX = this.giantTimer > 0 ? 1.7 : 1.15;
    const coinRadiusY = this.giantTimer > 0 ? 2.0 : 1.38;
    const coinGain =
      (this.doubleCoinsActive ? 2 : 1) *
      (this.chaosSurgeTimer > 0 ? 2 : 1) *
      (this.coinStormActive ? 2 : 1);

    for (const coin of this.pools.coins) {
      if (!coin.active) continue;

      if (magnetRadius > 0 && coin.z > -14.5 && coin.z < 2.2) {
        const dx = this.playerX - coin.x;
        const dy = playerCenterY - coin.y;
        const dz = -coin.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < magnetRadius * magnetRadius) {
          const pull = 1 - Math.exp(-14.5 * dt);
          coin.x += dx * pull;
          coin.y += dy * pull;
          coin.z += dz * pull * 0.5;
        }
      }

      if (
        Math.abs(coin.z) < 1.25 &&
        Math.abs(coin.x - this.playerX) < coinRadiusX &&
        Math.abs(coin.y - playerCenterY) < coinRadiusY
      ) {
        coin.active = false;
        coin.mesh.visible = false;
        this.runCoins += coinGain;
        this.score += Math.round(
          15 *
            coinGain *
            Math.max(1, this.comboMultiplier) *
            this.mutatorScoreMult *
            DIFFICULTIES[this.difficultyId].scoreMultiplier,
        );
        this.feverCharge = Math.min(1, this.feverCharge + 0.015);
        this.advanceBounty('coins', coinGain);
        this.audio.play('coin');
      }
    }

    // 2. Power-ups (Sword & Star)
    for (const pu of this.pools.powerups) {
      if (!pu.active) continue;
      const puX = LANE_X[pu.lane];
      if (Math.abs(pu.z) < 1.65 && Math.abs(puX - this.playerX) < 1.35 && effectiveY < 3.6) {
        pu.active = false;
        pu.group.visible = false;
        if (pu.kind === 'sword') {
          this.activeSwordDuration = SWORD_DURATION + upg.sword * 1.2;
          this.swordTimer = this.bladeFrenzyActive ? 999 : this.activeSwordDuration;
          this.registerComboAndFever(100, 0.12);
          this.audio.play('sword');
          this.pools.spawnBurst(puX, 1.5, 0, charCfg.slashColor, 14);
        } else {
          this.activeStarDuration = STAR_DURATION + upg.star * 1.0;
          this.starTimer = this.activeStarDuration;
          this.pools.elevateUpcomingCoinsForAir(STAR_FLY_HEIGHT + 0.9);
          this.registerComboAndFever(120, 0.14);
          this.audio.play('star');
        }
      }
    }

    // 3. Boost Launch Ramps: physically carry player/board up the incline before launching cleanly off the lip!
    this.isOnRamp = false;
    for (const ramp of this.pools.ramps) {
      if (!ramp.active || ramp.launched) continue;
      if (ramp.z < -2.6 || ramp.z > 2.75) {
        ramp.riding = false;
        continue;
      }
      const rx = LANE_X[ramp.lane];
      if (Math.abs(rx - this.playerX) > 1.35) {
        ramp.riding = false;
        continue;
      }

      const rampProgress = THREE.MathUtils.clamp((ramp.z + 2.6) / 5.2, 0, 1);
      const rampSurfaceY = rampProgress * 1.24;

      if (this.playerY <= rampSurfaceY + 0.88 && this.velocityY <= 8) {
        ramp.riding = true;
        this.isOnRamp = true;
        this.playerY = Math.max(this.playerY, rampSurfaceY);
        this.velocityY = Math.max(0, this.velocityY);
        this.isGrounded = true;
        this.jumpsUsed = 0;

        if (Math.random() < 0.45) {
          this.pools.spawnBurst(this.playerX, this.playerY + 0.08, 0.35, 0x38bdf8, 2);
        }

        // Launch cleanly off the upper lip into the sky coin arc
        if (ramp.z >= 1.85) {
          ramp.launched = true;
          ramp.riding = false;
          this.isOnRamp = false;
          this.isGrounded = false;
          this.jumpsUsed = 1;
          this.velocityY = 22.8 * (this.lowGravityActive ? 0.94 : 1.0);
          this.jumpStuntStyle = 'ramp_corkscrew';
          this.flipTimer = this.flipDuration;
          this.spinTimer = SPIN_DURATION;
          this.slideTimer = 0;
          this.yeti.triggerJumpLaunch(true);
          this.audio.play('flyStunt');
          this.audio.play('flip');
          this.cameraFovKick = Math.max(this.cameraFovKick, 6.2);
          this.pools.spawnBurst(rx, this.playerY + 0.35, 0, 0xfde047, 14);
          this.pools.spawnBurst(rx, this.playerY + 0.25, 0, 0x38bdf8, 10);
          this.advanceBounty('rail', 1);
          this.registerComboAndFever(95, 0.16);
        }
      } else {
        ramp.riding = false;
      }
    }

    // 4. Obstacles (Star flight grants complete obstacle immunity)
    if (this.starTimer > 0) return;

    const autoCutRangeZ = -4.2 - upg.sword * 0.35;

    for (const obs of this.pools.obstacles) {
      if (!obs.active || obs.sliced) continue;
      const obsX = LANE_X[obs.lane];
      const halfDepth =
        obs.kind === 'special' && this.world.getCurrentSceneId() === 'cyber_foundry' ? 2.15 : 1.05;

      // Mystery Crate: smashing or slashing always grants a bonus reward!
      if (obs.kind === 'mystery' && Math.abs(obsX - this.playerX) < 1.38 && obs.z > -3.5 && obs.z < 1.35 && effectiveY < 2.3) {
        this.triggerMysteryCrateReward(obs);
        continue;
      }

      // Fever Shockwave OR Giant Yeti Mode OR Signature Sword slices cleanly through obstacles!
      if (
        (this.swordTimer > 0 || this.giantTimer > 0 || this.feverTimer > 0) &&
        Math.abs(obsX - this.playerX) < 1.45 &&
        obs.z > (this.swordTimer > 0 ? autoCutRangeZ : -2.2) &&
        obs.z < 1.25
      ) {
        this.slashTimer = SLASH_DURATION;
        const comboStep = this.slashComboIndex;
        this.slashComboIndex = (this.slashComboIndex + 1) % 3;
        const cutDir = comboStep === 1 ? -1 : 1;
        this.pools.sliceObstacle(obs, this.feverTimer > 0 ? 0xfacc15 : charCfg.slashColor, cutDir);
        this.onRealBoxCutImpact();
        this.advanceBounty('slice', 1);
        const pts = comboStep === 2 ? 95 : 75;
        this.registerComboAndFever(pts, 0.12);
        continue;
      }

      const dzObs = obs.z - obs.prevZ;
      const zOverlaps = obs.z >= -halfDepth && obs.prevZ <= halfDepth;

      if (zOverlaps && Math.abs(obsX - this.playerX) < 1.08) {
        let overlapMinY = effectiveY;
        let overlapMaxY = effectiveY;
        if (dzObs > 0.0001) {
          const tStart = THREE.MathUtils.clamp((-halfDepth - obs.prevZ) / dzObs, 0, 1);
          const tEnd = THREE.MathUtils.clamp((halfDepth - obs.prevZ) / dzObs, 0, 1);
          const prevEffY = Math.max(0, this.prevPlayerY + swoopOffset);
          const yAtStart = THREE.MathUtils.lerp(prevEffY, effectiveY, tStart);
          const yAtEnd = THREE.MathUtils.lerp(prevEffY, effectiveY, tEnd);
          overlapMinY = Math.min(yAtStart, yAtEnd);
          overlapMaxY = Math.max(yAtStart, yAtEnd);
        }
        const playerHeight = this.slideTimer > 0 ? 1.1 : 2.1;

        let hit = false;
        if (obs.kind === 'crate') {
          hit = overlapMinY < 1.32;
        } else if (obs.kind === 'overhead') {
          hit = overlapMaxY + playerHeight > 1.36 && overlapMinY < 2.45;
        } else {
          hit = overlapMinY < 5.0;
        }

        if (hit && this.invulnTimer <= 0) {
          this.handleObstacleHit(obs);
          break;
        }

        if (
          !hit &&
          obs.kind === 'overhead' &&
          this.slideTimer > 0 &&
          obs.z > -0.35 &&
          obs.z < 1.35 &&
          !this.closeSlideAwardedObs.has(obs)
        ) {
          this.closeSlideAwardedObs.add(obs);
          this.triggerPerfectStunt();
        }
      } else if (
        // Near-Miss detection: grazing right past an adjacent-lane obstacle or leaping cleanly over a crate!
        !this.nearMissObs.has(obs) &&
        obs.z > 0.25 &&
        obs.z < 1.8 &&
        ((Math.abs(obsX - this.playerX) >= 1.15 && Math.abs(obsX - this.playerX) <= 3.1) ||
          (obs.kind === 'crate' && Math.abs(obsX - this.playerX) < 1.1 && this.playerY >= 1.32))
      ) {
        this.nearMissObs.add(obs);
        this.advanceBounty('near_miss', 1);
        this.registerComboAndFever(60, 0.16);
      }
    }
  }

  private handleObstacleHit(obs: { lane: number; z: number; sliced: boolean }): void {
    const charCfg = getCharacterById(this.characterId);
    obs.sliced = true;

    // Active skateboard absorbs 1 crash cleanly and returns you to running on foot!
    if (this.boardTimer > 0) {
      const trailColor = this.yeti.getSkateboardTrailColor() ?? 0x38bdf8;
      this.boardTimer = 0;
      this.activeBoardId = 'none';
      this.yeti.setSkateboard('none');
      this.invulnTimer = Math.max(this.invulnTimer, 1.35);
      this.cameraShake = 0.35;
      this.pools.spawnBurst(this.playerX, this.playerY + 0.65, 0, trailColor, 20);
      this.audio.play('sliceImpact');
      this.emitHud();
      return;
    }

    this.pendingPerfectReplayTimer = 0;
    this.pendingPerfectStuntLabel = null;

    // Reset combo streak on crash (unless Fever Mode is active)
    if (this.feverTimer <= 0) {
      this.comboCount = 0;
      this.comboMultiplier = 1;
      this.feverCharge = Math.max(0, this.feverCharge - 0.25);
    }

    this.cleanRunDistance = 0;
    this.hunterActive = true;

    const extraRecovery = this.loadout.upgrades.shield * 0.32;
    if (this.loadout.upgrades.shield > 0) {
      this.feverCharge = Math.min(1, this.feverCharge + 0.12 * this.loadout.upgrades.shield);
    }

    this.lives--;
    this.stumbleTimer = STUMBLE_DURATION;
    this.invulnTimer = INVULNERABLE_DURATION + extraRecovery;
    this.cameraShake = 0.55;
    this.pools.spawnBurst(this.playerX, this.playerY + 1.1, 0, 0xf43f5e, 16);

    if (this.lives <= 0) {
      this.lives = 0;
      this.screen = 'gameover';
      this.ghostRival.hide();
      this.yeti.root.scale.setScalar(1);
      this.spatialAudio.setActivity(false, 0, this.playerX);
      this.music.setState('gameover', 0, false, false);
      this.audio.play('gameOver');
      const yieldMult = 1 + this.loadout.upgrades.yield * 0.15;
      const finalCoins = Math.round(this.runCoins * yieldMult);
      const finalScore = Math.floor(this.score * yieldMult);
      this.runCoins = finalCoins;
      this.score = finalScore;
      this.emitHud();
      this.callbacks.onGameOver({
        score: finalScore,
        distance: Math.floor(this.distance),
        runCoins: finalCoins,
        ghostPath: this.recordedPath,
      });
    } else {
      this.villain.triggerSurge(6.5);
      this.audio.play('hit');
      this.audio.play('villainSurge');
      this.emitHud();
    }
  }

  private emitHud(): void {
    const currentId = SCENE_ORDER[this.sceneIndex];
    const sceneProgress = (this.distance % SCENE_SWITCH_DISTANCE) / SCENE_SWITCH_DISTANCE;

    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      runCoins: this.runCoins,
      lives: this.lives,
      maxLives: this.maxLives,
      speed: Math.round(this.speed),
      characterId: this.characterId,
      sceneId: currentId,
      sceneName: SCENE_NAMES[currentId],
      sceneProgress,
      swordRemaining: this.bladeFrenzyActive ? 99 : this.swordTimer,
      swordDuration: this.bladeFrenzyActive ? 99 : this.activeSwordDuration,
      starRemaining: this.starTimer,
      starDuration: this.activeStarDuration,
      boardRemaining: this.boardTimer,
      boardDuration: this.activeBoardDuration,
      boardName:
        this.boardTimer > 0 && this.activeBoardId !== 'none'
          ? getSkateboardById(this.activeBoardId).name
          : null,
      sceneFadeOpacity: this.fadeOpacity,
      portalWarpColor: this.portalWarpColor,
      portalSplitActive: this.portal.isSplitActive(),
      villainThreat: this.villain.getThreatLevel(),
      yetiSource: this.yetiSource,
      introActive: this.introActive,
      replayActive: this.replayActive,
      replayStuntLabel: this.replayStuntLabel,
      replayProgress: this.replayProgress,
      replayRecordedSec: this.replayRecordedSec,
      replaySlowMo: this.replaySlowMo,
      comboCount: this.comboCount,
      comboMultiplier: this.comboMultiplier,
      feverCharge: this.feverCharge,
      feverRemaining: this.feverTimer,
      feverDuration: this.feverDuration,
      giantRemaining: this.giantTimer,
      timeSlowRemaining: this.timeSlowTimer,
      chaosSurgeRemaining: this.chaosSurgeTimer,
      runMode: this.runMode,
      activeMutatorName: this.activeMutatorName,
      beatPhase: this.beatPhase,
      emoteCooldown: this.emoteCooldown,
      ghostGapMeters: this.ghostGapMeters,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('keydown', this.handleKeyDown);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('touchstart', this.handleTouchStart);
    canvas.removeEventListener('touchmove', this.handleTouchMove);
    canvas.removeEventListener('touchend', this.handleTouchEnd);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.world.dispose();
    this.portal.dispose();
    this.ghostRival.dispose();
    this.introWall.dispose();
    this.yeti.dispose();
    this.villain.dispose();
    this.pools.dispose();
    this.audio.dispose();
    this.music.dispose();
    this.spatialAudio.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
