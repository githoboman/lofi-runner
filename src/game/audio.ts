import {
  acquireSharedAudio,
  getSharedAudioContext,
  getSharedMasterOutput,
  releaseSharedAudio,
} from './audioContext';
import { AUDIO_CONFIG } from './config';
import type { SoundKey } from './types';

// Clean pentatonic pitch multipliers for sparkling musical coin streaks
const COIN_STREAK_RATES = [1.0, 1.059, 1.122, 1.189, 1.26, 1.335, 1.414, 1.498];

interface BakedSfxBank {
  uiClick: AudioBuffer;
  coin: AudioBuffer;
  jump: AudioBuffer;
  land: AudioBuffer;
  spin: AudioBuffer;
  sword: AudioBuffer;
  sliceImpact: AudioBuffer;
  hit: AudioBuffer;
  whoosh: AudioBuffer;
  villain: AudioBuffer;
  portal: AudioBuffer;
  spray: AudioBuffer;
}

const BAKE_SR = 24000;

function createBuffer(ctx: AudioContext, seconds: number, fill: (i: number, t: number, dur: number) => number): AudioBuffer {
  const len = Math.max(1, Math.floor(BAKE_SR * seconds));
  const buf = ctx.createBuffer(1, len, BAKE_SR);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const sample = fill(i, i / BAKE_SR, seconds);
    data[i] = Math.max(-1, Math.min(1, sample));
  }
  return buf;
}

function bakeSfxBank(ctx: AudioContext): BakedSfxBank {
  // Deterministic soft-filtered noise helper for warm organic transients
  let lp1 = 0;
  let lp2 = 0;
  const resetNoise = () => {
    lp1 = 0;
    lp2 = 0;
  };
  const softNoise = (alpha: number) => {
    const w = Math.random() * 2 - 1;
    lp1 += alpha * (w - lp1);
    return lp1;
  };
  const bandNoise = (loAlpha: number, hiAlpha: number) => {
    const w = Math.random() * 2 - 1;
    lp1 += hiAlpha * (w - lp1);
    lp2 += loAlpha * (lp1 - lp2);
    return lp1 - lp2;
  };

  // 1. Crisp tactile marimba/wood UI pop
  const uiClick = createBuffer(ctx, 0.055, (_i, t, dur) => {
    const env = Math.exp(-t * 68) * (1 - t / dur);
    const body = Math.sin(2 * Math.PI * (760 - t * 1800) * t);
    const over = Math.sin(2 * Math.PI * 1520 * t) * Math.exp(-t * 110) * 0.35;
    return (body * 0.75 + over) * env * 0.6;
  });

  // 1b. Signature Crisp Crystal SUI Coin Clink (snappy tactile transient + bright dual-step sparkle)
  resetNoise();
  let coinPhaseA = 0;
  let coinPhaseB = 0;
  const coin = createBuffer(ctx, 0.145, (_i, t, dur) => {
    // Two-stage arcade coin inflection (B5 -> F#6 sparkle step at 30ms) with warm body
    const fA = t < 0.03 ? 987.77 : 1318.51;
    coinPhaseA += (2 * Math.PI * fA) / BAKE_SR;
    coinPhaseB += (2 * Math.PI * (fA * 1.5)) / BAKE_SR;

    const attack = Math.min(1, t / 0.002);
    const env = attack * Math.exp(-t * 22) * (1 - t / dur);
    const transient = bandNoise(0.25, 0.75) * Math.exp(-t * 145) * 0.24;
    const warmBody = Math.sin(coinPhaseA * 0.5) * Math.exp(-t * 36) * 0.28;
    const bellMain = Math.sin(coinPhaseA) * 0.56 + Math.sin(coinPhaseA * 2) * Math.exp(-t * 44) * 0.18;
    const bellSparkle = Math.sin(coinPhaseB) * (t >= 0.026 ? 0.34 : 0.12) * Math.exp(-t * 26);

    return (bellMain + bellSparkle + warmBody + transient) * env * 0.72;
  });

  // 2. Snappy airy jump pop (springy bounce + soft upward puff, zero sci-fi siren!)
  resetNoise();
  let jumpPhase = 0;
  const jump = createBuffer(ctx, 0.14, (_i, t, dur) => {
    const freq = 185 + 310 * (1 - Math.exp(-t * 28));
    jumpPhase += (2 * Math.PI * freq) / BAKE_SR;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 22) * (1 - t / dur);
    const pop = Math.sin(jumpPhase) * 0.72 + Math.sin(jumpPhase * 2) * 0.14 * Math.exp(-t * 35);
    const air = bandNoise(0.08, 0.45) * Math.exp(-t * 28) * 0.32;
    return (pop + air) * env * 0.75;
  });

  // 3. Soft padded snow/ground landing thump
  resetNoise();
  let landPhase = 0;
  const land = createBuffer(ctx, 0.095, (_i, t, dur) => {
    const freq = 115 * Math.exp(-t * 18) + 42;
    landPhase += (2 * Math.PI * freq) / BAKE_SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 34) * (1 - t / dur);
    const thud = Math.sin(landPhase) * 0.75;
    const scuff = softNoise(0.22) * Math.exp(-t * 42) * 0.36;
    return (thud + scuff) * env * 0.8;
  });

  // 4. Tight aerodynamic whip-spin whoosh
  resetNoise();
  let spinPhase = 0;
  const spin = createBuffer(ctx, 0.16, (_i, t, dur) => {
    const arch = Math.sin((t / dur) * Math.PI);
    const freq = 260 + arch * 340;
    spinPhase += (2 * Math.PI * freq) / BAKE_SR;
    const air = bandNoise(0.12, 0.55) * arch * 0.58;
    const hum = Math.sin(spinPhase) * arch * 0.28;
    return (air + hum) * 0.72;
  });

  // 5. Crisp katana air-cut swoosh (zero harsh buzz)
  resetNoise();
  let swPhase = 0;
  const sword = createBuffer(ctx, 0.145, (_i, t, dur) => {
    const env = Math.min(1, t / 0.01) * Math.exp(-t * 20) * (1 - t / dur);
    const freq = 880 * Math.exp(-t * 14) + 210;
    swPhase += (2 * Math.PI * freq) / BAKE_SR;
    const bladeAir = bandNoise(0.18, 0.72) * 0.65;
    const glint = Math.sin(swPhase) * 0.34 * Math.exp(-t * 18);
    return (bladeAir + glint) * env * 0.82;
  });

  // 6. Juicy crate/ice slice impact (crisp snap + woody crack + warm sub punch)
  resetNoise();
  let slPhase = 0;
  const sliceImpact = createBuffer(ctx, 0.18, (_i, t, dur) => {
    const freq = 175 * Math.exp(-t * 20) + 55;
    slPhase += (2 * Math.PI * freq) / BAKE_SR;
    const sub = Math.sin(slPhase) * Math.exp(-t * 24) * 0.68;
    const crack = bandNoise(0.22, 0.82) * Math.exp(-t * 32) * 0.78;
    const chime = Math.sin(2 * Math.PI * 1240 * t) * Math.exp(-t * 40) * 0.22;
    return (sub + crack + chime) * (1 - t / dur) * 0.85;
  });

  // 7. Punchy damped impact thud (zero harsh buzzing sawtooth!)
  resetNoise();
  let hitPhase = 0;
  const hit = createBuffer(ctx, 0.22, (_i, t, dur) => {
    const freq = 135 * Math.exp(-t * 14) + 38;
    hitPhase += (2 * Math.PI * freq) / BAKE_SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 14) * (1 - t / dur);
    const punch = Math.tanh(Math.sin(hitPhase) * 1.9) * 0.72;
    const crunch = softNoise(0.18) * Math.exp(-t * 22) * 0.52;
    return (punch + crunch) * env * 0.88;
  });

  // 8. Silky aerial flip / stunt breeze whoosh
  resetNoise();
  const whoosh = createBuffer(ctx, 0.19, (_i, t, dur) => {
    const arch = Math.sin((t / dur) * Math.PI);
    const air = bandNoise(0.1, 0.58) * arch * 0.52;
    return air * 0.75;
  });

  // 9. Dark tight sub-pulse villain warning (clean, cinematic, non-harsh)
  resetNoise();
  let vilPhase = 0;
  const villain = createBuffer(ctx, 0.28, (_i, t, dur) => {
    const freq = 104 - 28 * (t / dur);
    vilPhase += (2 * Math.PI * freq) / BAKE_SR;
    const env = Math.min(1, t / 0.02) * Math.exp(-t * 7.5) * (1 - t / dur);
    const brass = Math.tanh((Math.sin(vilPhase) + 0.45 * Math.sin(vilPhase * 2)) * 1.6) * 0.58;
    const hiss = bandNoise(0.25, 0.65) * Math.exp(-t * 16) * 0.22;
    return (brass + hiss) * env * 0.75;
  });

  // 10. Dimensional portal shimmer whoosh + soft sub swell
  resetNoise();
  let portPhase = 0;
  const portal = createBuffer(ctx, 0.36, (_i, t, dur) => {
    const arch = Math.sin((t / dur) * Math.PI);
    const freq = 95 + 140 * arch;
    portPhase += (2 * Math.PI * freq) / BAKE_SR;
    const air = bandNoise(0.14, 0.62) * arch * 0.52;
    const sub = Math.sin(portPhase) * arch * 0.42;
    return (air + sub) * 0.72;
  });

  // 11. Pressurized spray-paint can aerosol burst + rattle ball click
  resetNoise();
  const spray = createBuffer(ctx, 0.58, (_i, t, dur) => {
    const rattleEnv = t < 0.045 ? Math.exp(-t * 95) : 0;
    const rattle = Math.sin(2 * Math.PI * 2250 * t) * rattleEnv * 0.28;
    const hissEnv =
      t < 0.05
        ? Math.max(0, (t - 0.02) / 0.03)
        : Math.sin(Math.min(1, (t - 0.05) / (dur - 0.05)) * Math.PI);
    const hiss = bandNoise(0.22, 0.78) * hissEnv * 0.52;
    return (rattle + hiss) * 0.78;
  });

  return {
    uiClick,
    coin,
    jump,
    land,
    spin,
    sword,
    sliceImpact,
    hit,
    whoosh,
    villain,
    portal,
    spray,
  };
}

/**
 * Crisp, Zero-Lag Pre-Baked Arcade Sound Manager.
 * Runs on the single shared AudioContext with pre-rendered percussive SFX buffers,
 * pentatonic musical chimes, and strict mobile-safe voice throttling (zero per-SFX buffer allocations).
 */
export class SoundManager {
  private sfxBus: GainNode | null = null;
  private bank: BakedSfxBank | null = null;
  private enabled = true;
  private coinStreak = 0;
  private lastCoinMs = 0;
  private lastPlayedMs = new Map<SoundKey, number>();

  public readonly config = AUDIO_CONFIG;

  constructor() {
    acquireSharedAudio();
  }

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
    if (this.sfxBus) {
      const ctx = getSharedAudioContext();
      if (ctx) {
        this.sfxBus.gain.setTargetAtTime(flag ? 0.92 : 0.0001, ctx.currentTime, 0.04);
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureReady(): { ctx: AudioContext; bus: GainNode; bank: BakedSfxBank } | null {
    if (!this.enabled) return null;
    const ctx = getSharedAudioContext();
    const master = getSharedMasterOutput();
    if (!ctx || !master) return null;

    if (!this.sfxBus) {
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.enabled ? 0.92 : 0.0001;
      this.sfxBus.connect(master);
    }
    if (!this.bank) {
      this.bank = bakeSfxBank(ctx);
    }
    return { ctx, bus: this.sfxBus, bank: this.bank };
  }

  public play(key: SoundKey): void {
    if (!this.enabled) return;

    // Rate-limit rapid bursts (e.g., magnet coin trails) so mobile audio stays crystal-smooth
    const nowMs = performance.now();
    const minGapMs = key === 'coin' ? 48 : key === 'land' ? 70 : 32;
    const prevMs = this.lastPlayedMs.get(key) ?? 0;
    if (nowMs - prevMs < minGapMs) return;
    this.lastPlayedMs.set(key, nowMs);

    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, bus, bank } = ready;
    if (ctx.state !== 'running') return;

    const vol = AUDIO_CONFIG[key]?.volume ?? 0.4;
    const now = ctx.currentTime;

    switch (key) {
      case 'uiClick':
        this.playBuffer(ctx, bus, bank.uiClick, now, vol * 0.72, 1.0);
        break;

      case 'jump':
        this.playBuffer(ctx, bus, bank.jump, now, vol * 0.78, 0.98 + Math.random() * 0.05);
        break;

      case 'land':
        this.playBuffer(ctx, bus, bank.land, now, vol * 0.62, 0.96 + Math.random() * 0.08);
        break;

      case 'spin':
        this.playBuffer(ctx, bus, bank.spin, now, vol * 0.68, 1.0);
        break;

      case 'flip':
        this.playBuffer(ctx, bus, bank.whoosh, now, vol * 0.55, 1.15);
        this.chime(ctx, bus, 523.25, now, 0.13, vol * 0.34);
        this.chime(ctx, bus, 783.99, now + 0.045, 0.15, vol * 0.28);
        break;

      case 'flyStunt':
        this.playBuffer(ctx, bus, bank.whoosh, now, vol * 0.5, 1.28);
        this.chime(ctx, bus, 659.25, now, 0.14, vol * 0.3);
        this.chime(ctx, bus, 987.77, now + 0.045, 0.16, vol * 0.24);
        break;

      case 'coin': {
        if (nowMs - this.lastCoinMs < 620) {
          this.coinStreak = Math.min(this.coinStreak + 1, COIN_STREAK_RATES.length - 1);
        } else {
          this.coinStreak = 0;
        }
        this.lastCoinMs = nowMs;
        const rate = COIN_STREAK_RATES[this.coinStreak];
        this.playBuffer(ctx, bus, bank.coin, now, vol * 0.85, rate);
        break;
      }

      case 'sword':
        this.playBuffer(ctx, bus, bank.sword, now, vol * 0.8, 0.96 + Math.random() * 0.1);
        break;

      case 'sliceImpact':
        this.playBuffer(ctx, bus, bank.sliceImpact, now, vol * 0.88, 0.95 + Math.random() * 0.12);
        break;

      case 'star': {
        const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
        for (let i = 0; i < chord.length; i++) {
          this.chime(ctx, bus, chord[i], now + i * 0.052, 0.24, vol * 0.34);
        }
        break;
      }

      case 'hit':
        this.playBuffer(ctx, bus, bank.hit, now, vol * 0.85, 1.0);
        break;

      case 'gameOver': {
        // Warm mellow lo-fi vinyl-down descending triad (zero harsh sawtooth buzzer)
        const notes = [392.0, 329.63, 293.66, 220.0];
        for (let i = 0; i < notes.length; i++) {
          this.warmNote(ctx, bus, notes[i], notes[i] * 0.96, now + i * 0.12, 0.26, vol * 0.36);
        }
        break;
      }

      case 'sceneSwitch':
        this.playBuffer(ctx, bus, bank.whoosh, now, vol * 0.45, 0.92);
        this.chime(ctx, bus, 440.0, now, 0.24, vol * 0.28);
        this.chime(ctx, bus, 659.25, now + 0.07, 0.28, vol * 0.26);
        break;

      case 'portalWarp':
        this.playBuffer(ctx, bus, bank.portal, now, vol * 0.78, 1.0);
        this.chime(ctx, bus, 392.0, now + 0.03, 0.28, vol * 0.32);
        this.chime(ctx, bus, 587.33, now + 0.09, 0.32, vol * 0.28);
        this.chime(ctx, bus, 783.99, now + 0.15, 0.34, vol * 0.22);
        break;

      case 'villainSurge':
        this.playBuffer(ctx, bus, bank.villain, now, vol * 0.72, 1.0);
        break;

      case 'spray':
        this.playBuffer(ctx, bus, bank.spray, now, vol * 0.85, 0.96 + Math.random() * 0.08);
        break;
    }
  }

  private playBuffer(
    ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    startTime: number,
    gainLevel: number,
    playbackRate: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, startTime);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainLevel, startTime);

    src.connect(g);
    g.connect(dest);
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
    src.start(startTime);
  }

  private chime(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private warmNote(
    ctx: AudioContext,
    dest: AudioNode,
    freqStart: number,
    freqEnd: number,
    startTime: number,
    duration: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(g);
    g.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public dispose(): void {
    if (this.sfxBus) {
      this.sfxBus.disconnect();
      this.sfxBus = null;
    }
    this.bank = null;
    releaseSharedAudio();
  }
}
