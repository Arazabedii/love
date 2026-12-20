/**
 * iOS Safari-safe ambient audio synthesis & MediaRecorder voice notes.
 * Generates gentle "Rain on Window" ambient sound using Web Audio API
 * with zero external audio downloads required.
 */

class AmbientRainEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private running = false;

  start(): void {
    if (this.running) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = buffer.getChannelData(0);

      // Soft pink-ish noise (calm rain texture)
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        const drop = Math.random() > 0.9993 ? (Math.random() * 0.25) : 0;
        output[i] = (b0 + b1 + b2) * 0.22 + drop;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 950;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, this.ctx.currentTime + 1.2);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();

      this.sourceNode = src;
      this.gainNode = gain;
      this.running = true;
    } catch {
      this.running = false;
    }
  }

  stop(): void {
    if (!this.running) return;
    try {
      if (this.gainNode && this.ctx) {
        this.gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.35);
      }
      const src = this.sourceNode;
      setTimeout(() => {
        try {
          src?.stop();
          src?.disconnect();
        } catch {
          // ignore
        }
      }, 380);
    } catch {
      // ignore
    }
    this.running = false;
    this.sourceNode = null;
  }

  isRunning(): boolean {
    return this.running;
  }
}

export const rainEngine = new AmbientRainEngine();

/** Gentle warm lo-fi cassette ambient pad (zero external audio files) */
class AmbientPadEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscs: OscillatorNode[] = [];
  private running = false;

  start(): void {
    if (this.running) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.045, this.ctx.currentTime + 1.4);

      filter.connect(gain);
      gain.connect(this.ctx.destination);

      // Warm Fmaj7 chord (F3, A3, C4, E4)
      const freqs = [174.61, 220.0, 261.63, 329.63];
      this.oscs = freqs.map((f, idx) => {
        const osc = this.ctx!.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f + (idx - 1.5) * 0.28;
        osc.connect(filter);
        osc.start();
        return osc;
      });

      this.masterGain = gain;
      this.running = true;
    } catch {
      this.running = false;
    }
  }

  stop(): void {
    if (!this.running) return;
    try {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.45);
      }
      const prev = this.oscs;
      setTimeout(() => {
        prev.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // ignore
          }
        });
      }, 480);
    } catch {
      // ignore
    }
    this.oscs = [];
    this.running = false;
  }

  isRunning(): boolean {
    return this.running;
  }
}

export const padEngine = new AmbientPadEngine();

const MICRO_SOUND_KEY = 'halo_micro_sounds';

export function isMicroSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(MICRO_SOUND_KEY);
    return raw !== '0';
  } catch {
    return true;
  }
}

export function setMicroSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(MICRO_SOUND_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

/** Ultra-soft wax seal chime (gentle warm sine envelope) */
export function playSoftChime(): void {
  if (!isMicroSoundEnabled()) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.75);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
    setTimeout(() => void ctx.close().catch(() => undefined), 900);
  } catch {
    // ignore
  }
}

/** Delicate glassy crystal tap for UI rituals & stickers */
export function playCrystalTap(): void {
  if (!isMicroSoundEnabled()) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.032, ctx.currentTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
    setTimeout(() => void ctx.close().catch(() => undefined), 220);
  } catch {
    // ignore
  }
}

/** Luminous triad chord played when two live Halos connect */
export function playHaloMergeChime(): void {
  if (!isMicroSoundEnabled()) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 987.77];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = ctx.currentTime + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.042, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.2);
    });
    setTimeout(() => void ctx.close().catch(() => undefined), 1500);
  } catch {
    // ignore
  }
}

/** Soft tactile shutter cue for Instant Drop & Canvas send */
export function playDropShutter(): void {
  if (!isMicroSoundEnabled()) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.055);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
    setTimeout(() => void ctx.close().catch(() => undefined), 200);
  } catch {
    // ignore
  }
}

/** Pick best audio recording MIME type for iOS Safari + Android Chrome */
export function getPreferredAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export function triggerGentleHaptic(pattern: number | number[] = 18): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore
  }
}

/**
 * Multi-scene procedural Web Audio engine for Halo Sync Lounge.
 * Supports: 'rain' | 'fireplace' | 'ocean' | 'cafe' | 'night' | 'off'.
 * Zero external downloads required — works completely offline on iOS Safari & Chrome.
 */
class SyncLoungeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private currentScene: string = 'off';
  private lfoTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 3, brown = false): AudioBuffer {
    const size = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < size; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        data[i] = (last + 0.02 * white) / 1.02;
        last = data[i];
        data[i] *= 2.8;
      } else {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.25;
      }
    }
    return buf;
  }

  play(scene: string): void {
    if (scene === 'off') {
      this.stop();
      return;
    }
    if (this.currentScene === scene) return;
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 1.0);
    master.connect(ctx.destination);
    this.masterGain = master;
    this.currentScene = scene;

    const tracked: AudioNode[] = [];

    if (scene === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 3, false);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1050;
      src.connect(lp);
      lp.connect(master);
      src.start();
      tracked.push(src, lp);
    } else if (scene === 'fireplace') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 3, true);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      src.connect(lp);
      lp.connect(master);
      src.start();
      tracked.push(src, lp);
      // Warm crackle pops
      this.lfoTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.currentScene !== 'fireplace') return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = 180 + Math.random() * 680;
        g.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.06, this.ctx.currentTime + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.065);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.075);
      }, 280);
    } else if (scene === 'ocean') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, true);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 280;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      src.connect(lp);
      lp.connect(master);
      src.start();
      lfo.start();
      tracked.push(src, lp, lfo, lfoGain);
    } else if (scene === 'cafe') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 3, false);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 640;
      bp.Q.value = 0.7;
      src.connect(bp);
      bp.connect(master);
      src.start();
      // Subtle warm chord murmur
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 196;
      g.gain.value = 0.04;
      osc.connect(g);
      g.connect(master);
      osc.start();
      tracked.push(src, bp, osc, g);
    } else if (scene === 'night') {
      const freqs = [146.83, 220.0, 261.63, 329.63]; // Dm7 dreamy night
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;
      lp.connect(master);
      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.09;
        osc.connect(g);
        g.connect(lp);
        osc.start();
        tracked.push(osc, g);
      });
      tracked.push(lp);
    }

    this.nodes = tracked;
  }

  stop(): void {
    if (this.lfoTimer) {
      window.clearInterval(this.lfoTimer);
      this.lfoTimer = null;
    }
    const prevNodes = this.nodes;
    const prevGain = this.masterGain;
    const ctx = this.ctx;
    this.nodes = [];
    this.masterGain = null;
    this.currentScene = 'off';
    if (prevGain && ctx) {
      try {
        prevGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        prevNodes.forEach((n) => {
          try {
            if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
              (n as OscillatorNode).stop();
            }
            n.disconnect();
          } catch {
            // ignore
          }
        });
        try {
          prevGain.disconnect();
        } catch {
          // ignore
        }
      }, 340);
    }
  }

  getScene(): string {
    return this.currentScene;
  }
}

export const loungeAudioEngine = new SyncLoungeAudioEngine();
