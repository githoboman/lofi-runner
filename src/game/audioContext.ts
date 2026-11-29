/**
 * Single shared Web Audio hardware context & pre-baked noise buffer for the entire game.
 * Sharing ONE AudioContext across SFX, Music, and Ambient eliminates mobile audio-thread
 * contention, resampling jitter, and frame drops during gameplay.
 */

let sharedCtx: AudioContext | null = null;
let sharedMaster: GainNode | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;
let visibilityBound = false;
let refCount = 0;

export function isMobileAudioDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(navigator.userAgent) ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

function handleVisibilityChange(): void {
  if (!sharedCtx) return;
  if (document.hidden) {
    if (sharedCtx.state === 'running') {
      void sharedCtx.suspend();
    }
  } else if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume();
  }
}

export function acquireSharedAudio(): void {
  refCount++;
  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true;
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
}

export function releaseSharedAudio(): void {
  refCount = Math.max(0, refCount - 1);
  if (refCount === 0) {
    if (visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      visibilityBound = false;
    }
    if (sharedCtx) {
      void sharedCtx.close();
      sharedCtx = null;
      sharedMaster = null;
      sharedNoiseBuffer = null;
    }
  }
}

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      // 'playback' latencyHint on mobile dramatically lowers audio-thread CPU & stops stutter
      const hint: AudioContextLatencyCategory = isMobileAudioDevice() ? 'playback' : 'interactive';
      try {
        sharedCtx = new AudioCtx({ latencyHint: hint });
      } catch {
        sharedCtx = new AudioCtx();
      }
      sharedMaster = sharedCtx.createGain();
      sharedMaster.gain.value = 0.88;
      sharedMaster.connect(sharedCtx.destination);
    }
    if (sharedCtx.state === 'suspended' && !document.hidden) {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function getSharedMasterOutput(): GainNode | null {
  getSharedAudioContext();
  return sharedMaster;
}

/**
 * Single reusable 0.65s white-noise buffer created once (~15k samples at 24kHz, <0.4ms).
 * Eliminates all per-SFX createBuffer allocations during gameplay.
 */
export function getSharedNoiseBuffer(): AudioBuffer | null {
  const ctx = getSharedAudioContext();
  if (!ctx) return null;
  if (sharedNoiseBuffer) return sharedNoiseBuffer;

  const sr = 24000;
  const len = Math.floor(sr * 0.65);
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buf;
  return buf;
}
