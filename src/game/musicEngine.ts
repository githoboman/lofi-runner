import {
  acquireSharedAudio,
  getSharedAudioContext,
  getSharedMasterOutput,
  isMobileAudioDevice,
  releaseSharedAudio,
} from './audioContext';
import { SCENE_MUSIC_BEATS } from './config';
import type { MusicBeatId, SceneId } from './types';

type ResolvedBeatId = Exclude<MusicBeatId, 'auto'>;

export type MusicMood = 'menu' | 'playing' | 'paused' | 'replay' | 'gameover';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const BEAT_BPM: Record<ResolvedBeatId, number> = {
  lofi_boombap: 92,
  phonk_trap: 134,
  afro_amapiano: 114,
  cyber_synthwave: 124,
  liquid_dnb: 164,
};

const BEAT_SWING: Record<ResolvedBeatId, number> = {
  lofi_boombap: 0.16,
  phonk_trap: 0.02,
  afro_amapiano: 0.08,
  cyber_synthwave: 0.0,
  liquid_dnb: 0.04,
};

interface BakedDrumKit {
  kickWarm: AudioBuffer;
  kickPunch: AudioBuffer;
  kickFast: AudioBuffer;
  snareDusty: AudioBuffer;
  snareTight: AudioBuffer;
  snareGated: AudioBuffer;
  clap: AudioBuffer;
  hatClosed: AudioBuffer;
  hatOpen: AudioBuffer;
  rim: AudioBuffer;
  shaker: AudioBuffer;
}

const DRUM_SR = 24000;

function renderBuffer(
  ctx: AudioContext,
  seconds: number,
  fn: (t: number, dur: number) => number,
): AudioBuffer {
  const len = Math.max(1, Math.floor(DRUM_SR * seconds));
  const buf = ctx.createBuffer(1, len, DRUM_SR);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const s = fn(i / DRUM_SR, seconds);
    data[i] = Math.max(-1, Math.min(1, s));
  }
  return buf;
}

/**
 * Pre-renders studio drum one-shots into tiny AudioBuffers ONCE (~1.8ms total).
 * Playback uses a single AudioBufferSourceNode -> GainNode with near-zero CPU on mobile!
 */
function bakeDrumKit(ctx: AudioContext): BakedDrumKit {
  const makeKick = (fStart: number, fEnd: number, dur: number, drive: number) => {
    let phase = 0;
    return renderBuffer(ctx, dur, (t, d) => {
      const f = fEnd + (fStart - fEnd) * Math.exp(-t * 36);
      phase += (2 * Math.PI * f) / DRUM_SR;
      const env = Math.min(1, t / 0.003) * Math.exp(-t * (4.8 / dur)) * (1 - t / d);
      const click = Math.sin(2 * Math.PI * 340 * t) * Math.exp(-t * 160) * 0.34;
      const body = Math.tanh((Math.sin(phase) + click) * drive);
      return body * env * 0.92;
    });
  };

  const makeSnare = (toneHz: number, dur: number, gated: boolean, brightness: number) => {
    let hpPrev = 0;
    let prevIn = 0;
    let bodyPhase = 0;
    return renderBuffer(ctx, dur, (t, d) => {
      const w = Math.random() * 2 - 1;
      hpPrev = brightness * (hpPrev + w - prevIn);
      prevIn = w;

      const f = toneHz * (0.64 + 0.36 * Math.exp(-t * 32));
      bodyPhase += (2 * Math.PI * f) / DRUM_SR;
      const body = Math.sin(bodyPhase) * Math.exp(-t * 28) * 0.56;

      let noiseEnv: number;
      if (gated) {
        noiseEnv = t < d * 0.68 ? 1.0 - (t / d) * 0.3 : Math.exp(-(t - d * 0.68) * 42);
      } else {
        noiseEnv = Math.exp(-t * (5.2 / dur));
      }
      return (body + hpPrev * noiseEnv * 0.72) * (1 - t / d) * 0.85;
    });
  };

  // Layered 3-tap studio clap baked into a single buffer (replaces 9 live Web Audio nodes!)
  let clapHp = 0;
  let clapPrev = 0;
  let clapLp = 0;
  const clap = renderBuffer(ctx, 0.16, (t, d) => {
    const w = Math.random() * 2 - 1;
    clapHp = 0.78 * (clapHp + w - clapPrev);
    clapPrev = w;
    clapLp += 0.35 * (clapHp - clapLp);
    const tap1 = t < 0.011 ? Math.exp(-t * 140) * 0.75 : 0;
    const tap2 = t >= 0.01 && t < 0.022 ? Math.exp(-(t - 0.01) * 140) * 0.82 : 0;
    const tail = t >= 0.02 ? Math.exp(-(t - 0.02) * 24) : 0;
    return clapLp * (tap1 + tap2 + tail) * (1 - t / d) * 1.15;
  });

  const makeHat = (dur: number) => {
    let hp = 0;
    let prev = 0;
    return renderBuffer(ctx, dur, (t, d) => {
      const w = Math.random() * 2 - 1;
      hp = 0.88 * (hp + w - prev);
      prev = w;
      // Subtle metallic shimmer + crisp air
      const metal =
        (Math.sin(2 * Math.PI * 6200 * t) + Math.sin(2 * Math.PI * 8450 * t)) * 0.12;
      const env = Math.exp(-t * (5.5 / dur)) * (1 - t / d);
      return (hp * 0.8 + metal) * env * 0.7;
    });
  };

  // Woody Afrobeats clave / rimshot baked into ONE buffer
  const rim = renderBuffer(ctx, 0.05, (t, d) => {
    const f = 520 + 340 * Math.exp(-t * 95);
    const tone = Math.sin(2 * Math.PI * f * t) * 0.72 + Math.sin(2 * Math.PI * 1680 * t) * 0.25;
    return Math.tanh(tone * 1.5) * Math.exp(-t * 64) * (1 - t / d) * 0.75;
  });

  // Silky Amapiano shaker baked into ONE buffer
  let shHp = 0;
  let shPrev = 0;
  const shaker = renderBuffer(ctx, 0.055, (t, d) => {
    const w = Math.random() * 2 - 1;
    shHp = 0.82 * (shHp + w - shPrev);
    shPrev = w;
    const env = Math.min(1, t / 0.012) * Math.exp(-t * 58) * (1 - t / d);
    return shHp * env * 0.65;
  });

  return {
    kickWarm: makeKick(132, 46, 0.21, 1.45),
    kickPunch: makeKick(162, 43, 0.22, 1.85),
    kickFast: makeKick(150, 52, 0.15, 1.55),
    snareDusty: makeSnare(188, 0.15, false, 0.74),
    snareTight: makeSnare(224, 0.13, false, 0.82),
    snareGated: makeSnare(182, 0.22, true, 0.8),
    clap,
    hatClosed: makeHat(0.036),
    hatOpen: makeHat(0.16),
    rim,
    shaker,
  };
}

/**
 * Ultra-Lightweight Mobile-First Procedural Beat Engine.
 * Runs on the single shared AudioContext with pre-baked drum buffers, persistent shared
 * bass/chord filter buses (zero per-note WaveShaper or BiquadFilter allocations), automatic
 * node cleanup, and a calm 75ms lookahead scheduler for silky-smooth zero-lag mobile playback.
 */
export class MusicBeatEngine {
  private drumKit: BakedDrumKit | null = null;
  private masterGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private drumBus: GainNode | null = null;
  private sidechainGain: GainNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private chordFilter: BiquadFilterNode | null = null;

  private isMobile = isMobileAudioDevice();
  private enabled = true;
  private selectedBeat: MusicBeatId = 'auto';
  private worldId: SceneId = 'frost_sanctuary';
  private activeBeat: ResolvedBeatId = 'lofi_boombap';

  private mood: MusicMood = 'menu';
  private speedRatio = 0;
  private starActive = false;
  private lastTargetGain = -1;
  private lastTargetCutoff = -1;

  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0; // 0..63
  private disposed = false;

  constructor() {
    acquireSharedAudio();
  }

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
    if (flag) {
      this.unlock();
    } else if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.applyMixState(true);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setBeatSelection(beat: MusicBeatId): void {
    this.selectedBeat = beat;
    const nextResolved = this.resolveBeat();
    if (nextResolved !== this.activeBeat) {
      this.activeBeat = nextResolved;
      this.stepIndex = 0;
    }
  }

  public setWorld(sceneId: SceneId): void {
    this.worldId = sceneId;
    const nextResolved = this.resolveBeat();
    if (nextResolved !== this.activeBeat) {
      this.activeBeat = nextResolved;
      this.stepIndex = Math.floor(this.stepIndex / 16) * 16;
    }
  }

  public setState(
    mood: MusicMood,
    speedRatio = 0,
    starActive = false,
    _replaySlowMo = false,
  ): void {
    const clampedSpeed = Math.max(0, Math.min(1.2, speedRatio));
    const mixChanged = this.mood !== mood || this.starActive !== starActive;
    this.mood = mood;
    this.speedRatio = clampedSpeed;
    this.starActive = starActive;
    if (mixChanged || this.lastTargetGain < 0) {
      this.applyMixState(false);
    }
  }

  public unlock(): void {
    if (this.disposed || !this.enabled || document.hidden) return;
    const ctx = getSharedAudioContext();
    const master = getSharedMasterOutput();
    if (!ctx || !master) return;

    if (!this.masterGain) {
      this.initGraph(ctx, master);
    }
    if (this.schedulerTimer === null) {
      this.nextStepTime = ctx.currentTime + 0.08;
      // 75ms calm scheduler tick + 0.22s hardware lookahead: zero main-thread stutter on mobile!
      this.schedulerTimer = window.setInterval(this.schedulerTick, 75);
    }
    this.applyMixState(false);
  }

  private resolveBeat(): ResolvedBeatId {
    if (this.selectedBeat !== 'auto') return this.selectedBeat;
    return SCENE_MUSIC_BEATS[this.worldId];
  }

  private initGraph(ctx: AudioContext, masterOut: GainNode): void {
    this.drumKit = bakeDrumKit(ctx);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(masterOut);

    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 3200;
    this.musicFilter.Q.value = 0.6;
    this.musicFilter.connect(this.masterGain);

    this.drumBus = ctx.createGain();
    this.drumBus.gain.value = 0.92;
    this.drumBus.connect(this.musicFilter);

    this.sidechainGain = ctx.createGain();
    this.sidechainGain.gain.value = 1.0;
    this.sidechainGain.connect(this.musicFilter);

    // Persistent shared bass & chord filters (ZERO per-note filter allocations!)
    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = 'lowpass';
    this.bassFilter.frequency.value = 320;
    this.bassFilter.Q.value = 1.2;
    this.bassFilter.connect(this.sidechainGain);

    this.chordFilter = ctx.createBiquadFilter();
    this.chordFilter.type = 'lowpass';
    this.chordFilter.frequency.value = 2100;
    this.chordFilter.Q.value = 0.7;
    this.chordFilter.connect(this.sidechainGain);

    this.activeBeat = this.resolveBeat();
  }

  private applyMixState(immediate: boolean): void {
    const ctx = getSharedAudioContext();
    if (!ctx || !this.masterGain || !this.musicFilter) return;

    let targetGain = 0.0001;
    let targetCutoff = 16000;

    if (this.enabled && !document.hidden) {
      switch (this.mood) {
        case 'playing':
          targetGain = this.starActive ? 0.38 : 0.34;
          targetCutoff = 16500;
          break;
        case 'replay':
          targetGain = 0.3;
          targetCutoff = 14000;
          break;
        case 'paused':
          targetGain = 0.14;
          targetCutoff = 680;
          break;
        case 'gameover':
          targetGain = 0.16;
          targetCutoff = 1050;
          break;
        case 'menu':
        default:
          targetGain = 0.22;
          targetCutoff = 2800;
          break;
      }
    }

    if (
      !immediate &&
      Math.abs(targetGain - this.lastTargetGain) < 0.002 &&
      Math.abs(targetCutoff - this.lastTargetCutoff) < 2
    ) {
      return;
    }

    this.lastTargetGain = targetGain;
    this.lastTargetCutoff = targetCutoff;

    const now = ctx.currentTime;
    const tc = immediate ? 0.025 : 0.14;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetGain, now, tc);
    this.musicFilter.frequency.cancelScheduledValues(now);
    this.musicFilter.frequency.setTargetAtTime(targetCutoff, now, tc * 1.1);
  }

  private getStepDur(): number {
    const baseBpm = BEAT_BPM[this.activeBeat];
    const tempoMult = this.mood === 'playing' ? 1.0 + this.speedRatio * 0.055 : 1.0;
    return 60 / (baseBpm * tempoMult) / 4;
  }

  /**
   * Returns current rhythmic quarter-note beat phase (0..1) and whether an input lands
   * inside the Beat-Sync timing window (±115ms around each beat drop).
   */
  public getBeatTelemetry(elapsedFallback: number): {
    phase: number;
    onBeat: boolean;
    beatIndex: number;
  } {
    const baseBpm = BEAT_BPM[this.activeBeat];
    const tempoMult = this.mood === 'playing' ? 1.0 + this.speedRatio * 0.055 : 1.0;
    const beatDur = 60 / (baseBpm * tempoMult);

    const ctx = getSharedAudioContext();
    if (this.enabled && ctx && ctx.state === 'running' && this.nextStepTime > 0) {
      const stepDur = beatDur / 4;
      const stepsPerBeat = 4;
      const currentBeatStep = Math.floor(this.stepIndex / stepsPerBeat);
      const fracSteps = this.stepIndex % stepsPerBeat;
      const timeIntoBeat =
        fracSteps * stepDur - Math.max(-stepDur, Math.min(stepDur, this.nextStepTime - ctx.currentTime));
      const phase = ((timeIntoBeat / beatDur) % 1 + 1) % 1;
      const distFromBeat = Math.min(phase, 1 - phase) * beatDur;
      return {
        phase,
        onBeat: distFromBeat <= 0.12,
        beatIndex: currentBeatStep,
      };
    }

    const raw = (elapsedFallback / beatDur) % 1;
    const phase = (raw + 1) % 1;
    const distFromBeat = Math.min(phase, 1 - phase) * beatDur;
    return {
      phase,
      onBeat: distFromBeat <= 0.115,
      beatIndex: Math.floor(elapsedFallback / beatDur),
    };
  }

  private schedulerTick = (): void => {
    if (this.disposed || !this.enabled || document.hidden) return;
    const ctx = getSharedAudioContext();
    if (!ctx || ctx.state !== 'running' || !this.drumKit) return;

    const now = ctx.currentTime;
    const lookAhead = 0.22;

    if (this.nextStepTime < now - 0.18) {
      this.nextStepTime = now + 0.05;
    }

    let safety = 0;
    while (this.nextStepTime < now + lookAhead && safety < 8) {
      safety++;
      const stepDur = this.getStepDur();
      const swing = BEAT_SWING[this.activeBeat];
      const playTime = this.nextStepTime + (this.stepIndex % 2 === 1 ? stepDur * swing : 0);

      this.scheduleStep(ctx, this.activeBeat, this.stepIndex, playTime, stepDur);

      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  };

  private scheduleStep(
    ctx: AudioContext,
    beat: ResolvedBeatId,
    step: number,
    t: number,
    stepDur: number,
  ): void {
    const kit = this.drumKit;
    if (!kit) return;

    const bar = Math.floor(step / 16);
    const s = step % 16;

    if (beat === 'lofi_boombap') {
      if (s === 0 || s === 9 || s === 10 || (bar === 3 && s === 14)) {
        const vel = s === 9 ? 0.58 : 0.86;
        this.playDrum(ctx, kit.kickWarm, t, vel, 0.38 * vel);
      }
      if (s === 4 || s === 12) {
        this.playDrum(ctx, kit.snareDusty, t, 0.56);
      } else if (s === 15 && bar === 3) {
        this.playDrum(ctx, kit.snareDusty, t, 0.22);
      }
      if (s % 2 === 0) {
        this.playDrum(ctx, s === 14 && bar % 2 === 1 ? kit.hatOpen : kit.hatClosed, t, s % 4 === 0 ? 0.24 : 0.15);
      }
      if (s === 0) {
        const chords = [
          [50, 57, 60, 64], // Dm7
          [43, 53, 59, 64], // G13
          [48, 55, 59, 62], // Cmaj9
          [45, 55, 61, 64], // A7
        ];
        this.playWarmChord(ctx, t, chords[bar], stepDur * 13.5, 0.22);
      }
      const bassRoots = [38, 43, 36, 45];
      const bassWalk = [45, 47, 43, 40];
      if (s === 0) this.playSubBass(ctx, t, midiToFreq(bassRoots[bar]), stepDur * 8.0, 0.44);
      else if (s === 10) this.playSubBass(ctx, t, midiToFreq(bassWalk[bar]), stepDur * 4.8, 0.34);

      if (this.starActive && (s === 2 || s === 11)) {
        const notes = [74, 76, 79, 81];
        this.playBellPluck(ctx, t, midiToFreq(notes[(bar + s) % notes.length]), 0.2, 0.11);
      }
      return;
    }

    if (beat === 'phonk_trap') {
      if (s === 0 || s === 6 || s === 10 || (bar === 3 && s === 14)) {
        this.playDrum(ctx, kit.kickPunch, t, 0.92, 0.46);
      }
      if (s === 8) {
        this.playDrum(ctx, kit.clap, t, 0.58);
        this.playDrum(ctx, kit.snareTight, t, 0.36);
      } else if (bar === 3 && (s === 13 || s === 15)) {
        this.playDrum(ctx, kit.snareTight, t, 0.3);
      }
      if (s % 2 === 0) {
        this.playDrum(ctx, s === 14 ? kit.hatOpen : kit.hatClosed, t, s === 14 ? 0.24 : 0.19);
      }
      if ((bar === 0 && s === 11) || (bar === 2 && s === 13)) {
        this.playDrum(ctx, kit.hatClosed, t, 0.18);
        this.playDrum(ctx, kit.hatClosed, t + stepDur * 0.5, 0.16);
      }
      if (s === 0) {
        this.playSubBass(ctx, t, midiToFreq(28), stepDur * 5.2, 0.54);
      } else if (s === 6) {
        this.playSubBass(ctx, t, midiToFreq(28), stepDur * 3.6, 0.5, midiToFreq(31));
      } else if (s === 10) {
        this.playSubBass(ctx, t, midiToFreq(bar % 2 === 0 ? 29 : 31), stepDur * 4.8, 0.52);
      }
      const cowbellA: (number | null)[] = [76, null, 76, null, 79, null, 77, null, 76, null, 74, null, 71, null, 72, null];
      const cowbellB: (number | null)[] = [76, null, 79, null, 81, null, 79, null, 77, null, 76, null, 71, null, 74, null];
      const cb = (bar % 2 === 0 ? cowbellA : cowbellB)[s];
      if (cb !== null && (this.mood === 'playing' || s % 4 === 0)) {
        this.playCowbell(ctx, t, midiToFreq(cb), this.mood === 'playing' ? 0.2 : 0.12);
      }
      return;
    }

    if (beat === 'afro_amapiano') {
      if (s === 0 || s === 4 || s === 8 || s === 12 || (bar === 3 && s === 14)) {
        this.playDrum(ctx, kit.kickWarm, t, 0.84, 0.36);
      }
      if (s === 3 || s === 6 || s === 10 || s === 14) {
        this.playDrum(ctx, kit.rim, t, s === 3 || s === 10 ? 0.42 : 0.28);
      }
      if (s % 2 === 0 || !this.isMobile) {
        this.playDrum(ctx, kit.shaker, t, s % 4 === 0 ? 0.22 : 0.11);
      }
      if (s === 14 && bar % 2 === 1) {
        this.playDrum(ctx, kit.hatOpen, t, 0.16);
      }
      const logA: (number | null)[] = [42, null, null, 45, null, null, 42, null, null, 47, 45, null, 42, null, 40, null];
      const logB: (number | null)[] = [42, null, null, 45, null, 47, null, 49, null, 47, null, 45, 42, null, 45, null];
      const logNote = (bar % 2 === 0 ? logA : logB)[s];
      if (logNote !== null) {
        this.playLogBass(ctx, t, midiToFreq(logNote), stepDur * 2.2, 0.56);
      }
      if (s === 0) {
        const chords = [
          [54, 57, 61, 64],
          [50, 54, 57, 61],
          [57, 61, 64, 68],
          [52, 56, 59, 64],
        ];
        this.playWarmChord(ctx, t, chords[bar], stepDur * 12.5, 0.18);
      }
      if (s === 2 || s === 11) {
        const note = s === 2 ? 69 : 73;
        this.playBellPluck(ctx, t, midiToFreq(note + (bar === 1 ? -2 : 0)), 0.16, 0.14);
      }
      return;
    }

    if (beat === 'cyber_synthwave') {
      if (s % 4 === 0) {
        this.playDrum(ctx, kit.kickPunch, t, 0.88, 0.48);
      }
      if (s === 4 || s === 12) {
        this.playDrum(ctx, kit.snareGated, t, 0.6);
      } else if (bar === 3 && s === 14) {
        this.playDrum(ctx, kit.snareTight, t, 0.36);
      }
      if (s % 4 === 2) {
        this.playDrum(ctx, kit.hatOpen, t, 0.22);
      } else if (s % 2 === 0) {
        this.playDrum(ctx, kit.hatClosed, t, 0.12);
      }
      // Clean driving 8th-note synthwave octave pulse (half the CPU of 16th dual-saw!)
      const roots = [33, 29, 36, 31];
      if (s % 2 === 0) {
        const oct = s % 4 === 2 ? 12 : 0;
        this.playSynthBass(ctx, t, midiToFreq(roots[bar] + oct), stepDur * 1.75, 0.32);
      }
      if (s === 0 || s === 10) {
        const chords = [
          [57, 60, 64],
          [53, 57, 60],
          [60, 64, 67],
          [55, 59, 62],
        ];
        this.playWarmChord(ctx, t, chords[bar], stepDur * (s === 0 ? 6.2 : 4.0), 0.17, 'triangle');
      }
      if ((bar >= 2 || this.starActive) && s % 4 === 0) {
        const arp = [69, 72, 76, 79];
        this.playBellPluck(ctx, t, midiToFreq(arp[(s / 4) % arp.length]), 0.16, 0.11);
      }
      return;
    }

    // 5. liquid_dnb (164 BPM silky UK breakbeat)
    if (s === 0 || s === 10 || (bar === 3 && s === 14)) {
      this.playDrum(ctx, kit.kickFast, t, 0.84, 0.38);
    }
    if (s === 4 || s === 12) {
      this.playDrum(ctx, kit.snareTight, t, 0.56);
    } else if (s === 7 || s === 9) {
      this.playDrum(ctx, kit.snareTight, t, 0.18);
    }
    if (s % 2 === 0) {
      this.playDrum(ctx, s === 6 || s === 14 ? kit.hatOpen : kit.hatClosed, t, s % 4 === 2 ? 0.19 : 0.13);
    }
    const dnbBass = [36, 32, 34, 31];
    if (s === 0) {
      this.playSubBass(ctx, t, midiToFreq(dnbBass[bar]), stepDur * 14.5, 0.44, midiToFreq(dnbBass[(bar + 1) % 4]));
      const chords = [
        [60, 63, 67, 70],
        [56, 60, 63, 67],
        [58, 62, 65, 69],
        [55, 58, 62, 65],
      ];
      this.playWarmChord(ctx, t, chords[bar], stepDur * 14.5, 0.2);
    }
    if (this.starActive && (s === 0 || s === 8)) {
      const notes = [79, 82, 86, 84];
      this.playBellPluck(ctx, t, midiToFreq(notes[bar % notes.length]), 0.22, 0.11);
    }
  }

  private playDrum(
    ctx: AudioContext,
    buffer: AudioBuffer,
    t: number,
    gainLevel: number,
    duck = 0,
  ): void {
    if (!this.drumBus) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainLevel, t);

    src.connect(g);
    g.connect(this.drumBus);
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
    src.start(t);

    if (duck > 0 && this.sidechainGain) {
      const sc = this.sidechainGain.gain;
      const dip = Math.max(0.45, 1.0 - duck);
      sc.setValueAtTime(1.0, t);
      sc.linearRampToValueAtTime(dip, t + 0.012);
      sc.exponentialRampToValueAtTime(1.0, t + 0.15);
    }
  }

  private playSubBass(
    ctx: AudioContext,
    t: number,
    freq: number,
    dur: number,
    gainLevel: number,
    slideToFreq?: number,
  ): void {
    if (!this.bassFilter) return;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.28, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.022);
    if (slideToFreq) {
      osc.frequency.setValueAtTime(freq, t + dur * 0.58);
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, t + dur * 0.92);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.01);
    g.gain.setValueAtTime(gainLevel * 0.88, t + Math.max(0.04, dur * 0.72));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g);
    g.connect(this.bassFilter);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playLogBass(ctx: AudioContext, t: number, freq: number, dur: number, gainLevel: number): void {
    if (!this.bassFilter) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 2.3, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.025);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g);
    g.connect(this.bassFilter);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playSynthBass(ctx: AudioContext, t: number, freq: number, dur: number, gainLevel: number): void {
    if (!this.bassFilter) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g);
    g.connect(this.bassFilter);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playWarmChord(
    ctx: AudioContext,
    t: number,
    midiNotes: number[],
    dur: number,
    gainLevel: number,
    wave: OscillatorType = 'sine',
  ): void {
    if (!this.chordFilter) return;
    const count = this.isMobile ? Math.min(3, midiNotes.length) : midiNotes.length;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel / Math.sqrt(count), t + 0.028);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.chordFilter);

    for (let i = 0; i < count; i++) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(midiNotes[i]), t + i * 0.01);
      osc.connect(g);
      const isLast = i === count - 1;
      osc.onended = () => {
        osc.disconnect();
        if (isLast) g.disconnect();
      };
      osc.start(t + i * 0.01);
      osc.stop(t + dur + 0.025);
    }
  }

  private playCowbell(ctx: AudioContext, t: number, freq: number, gainLevel: number): void {
    if (!this.chordFilter) return;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);

    osc.connect(g);
    g.connect(this.chordFilter);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(t);
    osc.stop(t + 0.19);
  }

  private playBellPluck(ctx: AudioContext, t: number, freq: number, dur: number, gainLevel: number): void {
    if (!this.chordFilter) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainLevel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g);
    g.connect(this.chordFilter);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.masterGain?.disconnect();
    this.musicFilter?.disconnect();
    this.drumBus?.disconnect();
    this.sidechainGain?.disconnect();
    this.bassFilter?.disconnect();
    this.chordFilter?.disconnect();
    this.masterGain = null;
    this.musicFilter = null;
    this.drumBus = null;
    this.sidechainGain = null;
    this.bassFilter = null;
    this.chordFilter = null;
    this.drumKit = null;
    releaseSharedAudio();
  }
}
