import {
  acquireSharedAudio,
  getSharedAudioContext,
  getSharedMasterOutput,
  getSharedNoiseBuffer,
  isMobileAudioDevice,
  releaseSharedAudio,
} from './audioContext';
import type { SceneId } from './types';

interface WorldAtmosphereProfile {
  filterType: BiquadFilterType;
  filterFreq: number;
  filterQ: number;
  level: number;
}

const WORLD_ATMOSPHERE: Record<SceneId, WorldAtmosphereProfile> = {
  frost_sanctuary: { filterType: 'bandpass', filterFreq: 640, filterQ: 1.3, level: 0.055 },
  inferno_caldera: { filterType: 'lowpass', filterFreq: 180, filterQ: 1.0, level: 0.085 },
  slime_catacombs: { filterType: 'bandpass', filterFreq: 320, filterQ: 1.8, level: 0.05 },
  cyber_foundry: { filterType: 'bandpass', filterFreq: 440, filterQ: 1.1, level: 0.048 },
  void_gallery: { filterType: 'lowpass', filterFreq: 420, filterQ: 0.8, level: 0.045 },
};

/**
 * Featherweight Single-Bed World Ambience Manager.
 * Runs ONE shared filtered air/atmosphere bed (3 DSP nodes total instead of 45+ concurrent
 * oscillators/drones) on the shared AudioContext, with zero tonal drones clashing against the
 * music beats and zero per-frame AudioParam spam.
 */
export class SpatialWorldAudioManager {
  private bedSource: AudioBufferSourceNode | null = null;
  private bedFilter: BiquadFilterNode | null = null;
  private bedGain: GainNode | null = null;

  private enabled = true;
  private started = false;
  private isMobile = isMobileAudioDevice();
  private currentWorld: SceneId = 'frost_sanctuary';
  private isPlaying = false;
  private lastGainTarget = -1;

  constructor() {
    acquireSharedAudio();
  }

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
    this.syncGain(true);
  }

  public unlock(): void {
    if (!this.enabled || this.isMobile) return;
    const ctx = getSharedAudioContext();
    const master = getSharedMasterOutput();
    const noise = getSharedNoiseBuffer();
    if (!ctx || !master || !noise || this.started) return;

    try {
      this.started = true;
      const profile = WORLD_ATMOSPHERE[this.currentWorld];

      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = profile.filterType;
      filter.frequency.value = profile.filterFreq;
      filter.Q.value = profile.filterQ;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();

      this.bedSource = src;
      this.bedFilter = filter;
      this.bedGain = gain;
      this.syncGain(true);
    } catch {
      this.started = false;
    }
  }

  public setWorld(sceneId: SceneId): void {
    if (this.currentWorld === sceneId) return;
    this.currentWorld = sceneId;
    const ctx = getSharedAudioContext();
    if (!ctx || !this.bedFilter || !this.started) return;

    const p = WORLD_ATMOSPHERE[sceneId];
    const now = ctx.currentTime;
    this.bedFilter.type = p.filterType;
    this.bedFilter.frequency.setTargetAtTime(p.filterFreq, now, 0.35);
    this.bedFilter.Q.setTargetAtTime(p.filterQ, now, 0.35);
    this.syncGain(false);
  }

  public setActivity(playing: boolean, speedRatio: number, _playerX: number): void {
    const changed = this.isPlaying !== playing;
    this.isPlaying = playing;
    if (changed || this.lastGainTarget < 0) {
      this.syncGain(false, speedRatio);
    }
  }

  private syncGain(immediate: boolean, speedRatio = 0): void {
    if (!this.bedGain) return;
    const ctx = getSharedAudioContext();
    if (!ctx) return;

    const p = WORLD_ATMOSPHERE[this.currentWorld];
    const target = !this.enabled
      ? 0.0001
      : this.isPlaying
        ? p.level * (1 + Math.min(1, speedRatio) * 0.35)
        : p.level * 0.35;

    if (!immediate && Math.abs(target - this.lastGainTarget) < 0.006) return;
    this.lastGainTarget = target;

    const now = ctx.currentTime;
    this.bedGain.gain.cancelScheduledValues(now);
    this.bedGain.gain.setTargetAtTime(target, now, immediate ? 0.04 : 0.25);
  }

  public update(_dt: number): void {
    // No random heavy per-frame DSP cues needed — keeps mobile audio 100% stutter-free
  }

  public dispose(): void {
    if (this.bedSource) {
      try {
        this.bedSource.stop();
      } catch {
        // Already stopped
      }
      this.bedSource.disconnect();
      this.bedSource = null;
    }
    if (this.bedFilter) {
      this.bedFilter.disconnect();
      this.bedFilter = null;
    }
    if (this.bedGain) {
      this.bedGain.disconnect();
      this.bedGain = null;
    }
    this.started = false;
    releaseSharedAudio();
  }
}
