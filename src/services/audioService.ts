type SoundCue =
  | 'click'
  | 'correct'
  | 'wrong'
  | 'countdown'
  | 'start'
  | 'levelUp'
  | 'complete'
  | 'cue'
  | 'grandMaster';

const MAX_ACTIVE_VOICES = 12;
const RAPID_TAP_MIN_MS = 24;

class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private enabled = true;
  private activeVoices = 0;
  private totalPlayed = 0;
  private lastCueTs: Partial<Record<SoundCue, number>> = {};
  private unlockBound = false;

  constructor() {
    this.bindFirstGestureUnlock();
  }

  private bindFirstGestureUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;

    const unlock = () => {
      if (!this.enabled) return;
      try {
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore restricted environments
      }
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.ctx && this.masterGain) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(enabled ? 0.9 : 0.0001, now, 0.015);
      } catch {
        // Ignore if context is closing
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getStats(): { enabled: boolean; activeVoices: number; totalPlayed: number } {
    return {
      enabled: this.enabled,
      activeVoices: this.activeVoices,
      totalPlayed: this.totalPlayed,
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        // Master limiter chain: masterGain -> DynamicsCompressor -> destination (prevents rapid-tap clipping)
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.enabled ? 0.9 : 0.0001, this.ctx.currentTime);

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getContext(): AudioContext | null {
    if (!this.enabled) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delaySec = 0
  ): void {
    if (!this.enabled) return;
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const ctx = this.getContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      // Gentle polyphony attenuation so rapid overlapping taps never clip
      const scaledPeak = gainPeak * (this.activeVoices > 4 ? 0.72 : 1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, scaledPeak), now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(this.masterGain);

      this.activeVoices += 1;
      this.totalPlayed += 1;

      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Already disconnected
        }
      };

      osc.start(now);
      osc.stop(now + durationSec + 0.025);
    } catch {
      // Never throw on restricted audio contexts
    }
  }

  public play(cue: SoundCue): void {
    if (!this.enabled) return;

    // Rate-limit rapid identical cues (prevents distortion on rapid taps in Go/No-Go, Flanker, Symbol Match)
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.lastCueTs[cue] ?? 0;
    if (nowPerf - last < RAPID_TAP_MIN_MS) return;
    this.lastCueTs[cue] = nowPerf;

    switch (cue) {
      case 'click':
        this.playTone(520, 0.055, 'sine', 0.05);
        break;
      case 'cue':
        this.playTone(620, 0.09, 'triangle', 0.06);
        break;
      case 'correct':
        this.playTone(587.33, 0.09, 'sine', 0.07, 0);
        this.playTone(880, 0.13, 'sine', 0.07, 0.06);
        break;
      case 'wrong':
        this.playTone(240, 0.14, 'triangle', 0.075, 0);
        this.playTone(185, 0.16, 'triangle', 0.06, 0.08);
        break;
      case 'countdown':
        this.playTone(440, 0.09, 'sine', 0.06);
        break;
      case 'start':
        this.playTone(523.25, 0.09, 'sine', 0.07, 0);
        this.playTone(659.25, 0.11, 'sine', 0.07, 0.07);
        this.playTone(783.99, 0.16, 'sine', 0.08, 0.14);
        break;
      case 'levelUp':
        this.playTone(523.25, 0.1, 'sine', 0.08, 0);
        this.playTone(659.25, 0.1, 'sine', 0.08, 0.08);
        this.playTone(783.99, 0.1, 'sine', 0.08, 0.16);
        this.playTone(1046.5, 0.22, 'sine', 0.09, 0.24);
        break;
      case 'complete':
        this.playTone(523.25, 0.12, 'sine', 0.07, 0);
        this.playTone(659.25, 0.12, 'sine', 0.07, 0.1);
        this.playTone(783.99, 0.2, 'sine', 0.08, 0.2);
        break;
      case 'grandMaster':
        // Triumphant celebratory chime + ascending golden fanfare
        this.playTone(523.25, 0.14, 'triangle', 0.08, 0);
        this.playTone(659.25, 0.14, 'triangle', 0.08, 0.09);
        this.playTone(783.99, 0.14, 'triangle', 0.085, 0.18);
        this.playTone(1046.5, 0.24, 'sine', 0.095, 0.28);
        this.playTone(1318.5, 0.22, 'sine', 0.08, 0.38);
        this.playTone(1567.98, 0.36, 'sine', 0.09, 0.48);
        break;
    }
  }
}

export const audioService = new AudioService();
