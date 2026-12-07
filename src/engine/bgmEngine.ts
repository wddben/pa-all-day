/**
 * PA All Day — Concert-Hall Ambient Learning Music Engine (Zero Dependencies)
 * ---------------------------------------------------------------------------
 * Web Audio synthesis of 《茉莉花》(Jasmine Flower) in 3 beloved movements
 * (Symphony Piano / Plucked Guzheng / Night Rain Celesta) plus a serene
 * 4th Satie-inspired contemplative piano slow movement (《静水慢板》).
 * Works 100% offline & across iPad/iPhone Safari / Desktop with zero MP3 bloat.
 */

import type { BgmMode } from '../types/schema';

export interface BgmTrackMeta {
  id: BgmMode;
  title: string;
  shortLabel: string;
  desc: string;
}

export const BGM_TRACKS: BgmTrackMeta[] = [
  {
    id: 'jasmine_symphony',
    title: '茉莉花 · 交响钢琴变奏',
    shortLabel: '交响钢琴',
    desc: '音乐厅三角钢琴 + 柔和弦乐铺底，舒展静心',
  },
  {
    id: 'jasmine_guzheng',
    title: '茉莉花 · 古筝清韵雅乐',
    shortLabel: '古筝清韵',
    desc: '五声清拨古筝 + 低吟竹息长音，适合慢读图表',
  },
  {
    id: 'jasmine_rain',
    title: '茉莉花 · 书斋夜雨八音盒',
    shortLabel: '夜雨八音盒',
    desc: '微雨白噪 + 水晶钢片琴，深夜复盘专注陪伴',
  },
  {
    id: 'zen_piano',
    title: '静水 · 极简慢板钢琴',
    shortLabel: '静水慢板',
    desc: '萨蒂式留白和弦与稀疏慢板单音，零干扰读盘',
  },
];

const N = {
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  D3: 146.83,
  E3: 164.81,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  Cs4: 277.18,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  Cs5: 554.37,
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  A5: 880.0,
};

interface ScoreBar {
  chord: number[];
  arp: number[];
  notes: [number, number, number, number][]; // [beatOffset, freq, durBeats, velocity]
}

const JASMINE_SCORE: ScoreBar[] = [
  {
    chord: [N.D3, N.A3, N.E4, N.Fs4],
    arp: [N.D4, N.A4, N.D5, N.Fs5],
    notes: [
      [0.0, N.Fs4, 1.0, 0.9], [1.0, N.Fs4, 0.5, 0.78], [1.5, N.A4, 0.5, 0.86],
      [2.0, N.B4, 0.5, 0.92], [2.5, N.D5, 0.5, 0.96], [3.0, N.D5, 0.5, 0.88], [3.5, N.B4, 0.5, 0.82],
    ],
  },
  {
    chord: [N.A2, N.E3, N.B3, N.D4],
    arp: [N.A3, N.E4, N.A4, N.B4],
    notes: [[0.0, N.A4, 1.0, 0.9], [1.0, N.A4, 0.5, 0.8], [1.5, N.B4, 0.5, 0.88], [2.0, N.A4, 2.0, 0.86]],
  },
  {
    chord: [N.B2, N.Fs3, N.A3, N.D4],
    arp: [N.B3, N.Fs4, N.A4, N.D5],
    notes: [
      [0.0, N.Fs4, 1.0, 0.92], [1.0, N.Fs4, 0.5, 0.8], [1.5, N.A4, 0.5, 0.88],
      [2.0, N.B4, 0.5, 0.95], [2.5, N.D5, 0.5, 0.98], [3.0, N.D5, 0.5, 0.9], [3.5, N.B4, 0.5, 0.84],
    ],
  },
  {
    chord: [N.G2, N.D3, N.B3, N.Fs4],
    arp: [N.G3, N.D4, N.A4, N.B4],
    notes: [[0.0, N.A4, 1.0, 0.9], [1.0, N.A4, 0.5, 0.8], [1.5, N.B4, 0.5, 0.88], [2.0, N.A4, 2.0, 0.86]],
  },
  {
    chord: [N.D3, N.A3, N.D4, N.Fs4],
    arp: [N.D4, N.Fs4, N.A4, N.D5],
    notes: [
      [0.0, N.A4, 1.0, 0.9], [1.0, N.A4, 1.0, 0.86], [2.0, N.A4, 1.0, 0.9],
      [3.0, N.Fs4, 0.5, 0.8], [3.5, N.A4, 0.5, 0.88],
    ],
  },
  {
    chord: [N.B2, N.Fs3, N.D4, N.A4],
    arp: [N.B3, N.D4, N.Fs4, N.B4],
    notes: [[0.0, N.B4, 1.0, 0.94], [1.0, N.B4, 1.0, 0.9], [2.0, N.A4, 2.0, 0.86]],
  },
  {
    chord: [N.E3, N.B3, N.D4, N.Fs4],
    arp: [N.E4, N.B4, N.D5, N.E5],
    notes: [
      [0.0, N.Fs4, 1.0, 0.88], [1.0, N.E4, 0.5, 0.78], [1.5, N.Fs4, 0.5, 0.84],
      [2.0, N.A4, 1.0, 0.92], [3.0, N.Fs4, 0.5, 0.82], [3.5, N.E4, 0.5, 0.78],
    ],
  },
  {
    chord: [N.D3, N.A3, N.E4, N.Fs4],
    arp: [N.D4, N.A4, N.E5, N.Fs5],
    notes: [[0.0, N.D4, 1.0, 0.88], [1.0, N.D4, 0.5, 0.78], [1.5, N.E4, 0.5, 0.84], [2.0, N.D4, 2.0, 0.86]],
  },
  {
    chord: [N.G2, N.D3, N.B3, N.E4],
    arp: [N.G3, N.D4, N.B4, N.D5],
    notes: [
      [0.0, N.Fs4, 0.5, 0.86], [0.5, N.E4, 0.5, 0.8], [1.0, N.D4, 0.5, 0.78],
      [1.5, N.Fs4, 0.5, 0.86], [2.0, N.E4, 2.0, 0.9],
    ],
  },
  {
    chord: [N.Fs3, N.A3, N.D4, N.E4],
    arp: [N.A3, N.D4, N.Fs4, N.A4],
    notes: [
      [0.0, N.Fs4, 0.5, 0.84], [0.5, N.A4, 0.5, 0.9], [1.0, N.B4, 0.5, 0.94],
      [1.5, N.D5, 0.5, 0.96], [2.0, N.A4, 2.0, 0.9],
    ],
  },
  {
    chord: [N.E3, N.B3, N.D4, N.G4],
    arp: [N.E4, N.G4, N.B4, N.D5],
    notes: [
      [0.0, N.E4, 1.0, 0.86], [1.0, N.Fs4, 0.5, 0.82], [1.5, N.A4, 0.5, 0.88],
      [2.0, N.E4, 0.5, 0.8], [2.5, N.Fs4, 0.5, 0.82], [3.0, N.D4, 0.5, 0.78], [3.5, N.B3, 0.5, 0.74],
    ],
  },
  {
    chord: [N.A2, N.E3, N.A3, N.D4],
    arp: [N.A3, N.D4, N.E4, N.A4],
    notes: [[0.0, N.A3, 3.6, 0.84]],
  },
  {
    chord: [N.B2, N.Fs3, N.D4, N.E4],
    arp: [N.B3, N.D4, N.Fs4, N.A4],
    notes: [[0.0, N.B3, 1.0, 0.8], [1.0, N.D4, 1.0, 0.86], [2.0, N.E4, 1.5, 0.92], [3.5, N.Fs4, 0.5, 0.86]],
  },
  {
    chord: [N.G2, N.D3, N.B3, N.E4],
    arp: [N.G3, N.D4, N.A4, N.B4],
    notes: [
      [0.0, N.D4, 0.5, 0.84], [0.5, N.E4, 0.5, 0.82], [1.0, N.D4, 0.5, 0.78],
      [1.5, N.B3, 0.5, 0.74], [2.0, N.A3, 2.0, 0.8],
    ],
  },
  {
    chord: [N.D3, N.A3, N.E4, N.Fs4],
    arp: [N.D4, N.Fs4, N.A4, N.E5],
    notes: [[0.0, N.D4, 2.0, 0.74], [2.0, N.A4, 2.0, 0.7]],
  },
  {
    chord: [N.A2, N.E3, N.B3, N.E4],
    arp: [N.E4, N.A4, N.B4, N.D5],
    notes: [[0.0, N.Fs4, 1.5, 0.66], [1.5, N.E4, 2.2, 0.62]],
  },
];

// Serene Satie Gymnopédie-inspired contemplative waltz/slow-4 meditation in D major
const ZEN_PIANO_SCORE: ScoreBar[] = [
  { chord: [N.G2, N.B3, N.D4, N.Fs4], arp: [N.G3, N.B3, N.D4, N.Fs4], notes: [[1.0, N.Fs4, 2.5, 0.72]] },
  { chord: [N.D3, N.A3, N.Cs4, N.Fs4], arp: [N.D4, N.Fs4, N.A4, N.Cs5], notes: [[1.0, N.A4, 1.5, 0.76], [2.5, N.G4, 1.5, 0.7]] },
  { chord: [N.G2, N.B3, N.D4, N.Fs4], arp: [N.G3, N.D4, N.Fs4, N.B4], notes: [[1.0, N.Fs4, 1.5, 0.74], [2.5, N.Cs4, 1.5, 0.68]] },
  { chord: [N.D3, N.A3, N.Cs4, N.Fs4], arp: [N.D4, N.A4, N.Cs5, N.Fs5], notes: [[0.5, N.B3, 1.5, 0.66], [2.0, N.Cs4, 2.0, 0.7]] },
  { chord: [N.B2, N.D4, N.Fs4, N.A4], arp: [N.B3, N.D4, N.Fs4, N.A4], notes: [[1.0, N.D4, 3.0, 0.74]] },
  { chord: [N.E3, N.B3, N.D4, N.G4], arp: [N.E4, N.G4, N.B4, N.D5], notes: [[1.0, N.E4, 1.5, 0.76], [2.5, N.Fs4, 1.5, 0.72]] },
  { chord: [N.A2, N.E3, N.A3, N.Cs4], arp: [N.A3, N.Cs4, N.E4, N.A4], notes: [[1.0, N.E4, 3.0, 0.68]] },
  { chord: [N.D3, N.A3, N.D4, N.Fs4], arp: [N.D4, N.Fs4, N.A4, N.D5], notes: [[1.0, N.D4, 3.0, 0.66]] },
];

const LS_KEY = 'pa_all_day_bgm_v1';

interface BgmSnapshot {
  playing: boolean;
  mode: BgmMode;
  volume: number;
}

class BgmStudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private playing = false;
  private mode: BgmMode = 'jasmine_symphony';
  private volume = 0.28;
  private timer: number | null = null;
  private stopTimer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private pinkBuf: AudioBuffer | null = null;
  private barIdx = 0;
  private cycle = 0;
  private nextBarTime = 0;
  private listeners = new Set<(snap: BgmSnapshot) => void>();

  constructor() {
    this.loadPrefs();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.playing && this.ctx && this.ctx.state !== 'running') {
          this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  private loadPrefs() {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(LS_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as Partial<{ mode: BgmMode; volume: number }>;
      if (p.mode && BGM_TRACKS.some((t) => t.id === p.mode)) this.mode = p.mode;
      if (typeof p.volume === 'number' && Number.isFinite(p.volume)) {
        this.volume = Math.max(0.02, Math.min(0.8, p.volume));
      }
    } catch {
      // ignore storage errors
    }
  }

  private savePrefs() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify({ mode: this.mode, volume: this.volume }));
    } catch {
      // ignore
    }
  }

  getSnapshot(): BgmSnapshot {
    return { playing: this.playing, mode: this.mode, volume: this.volume };
  }

  subscribe(fn: (snap: BgmSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      // Warm Concert-Hall Reverb Bus
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.44;
      const d1 = this.ctx.createDelay(1.2);
      const d2 = this.ctx.createDelay(1.2);
      d1.delayTime.value = 0.34;
      d2.delayTime.value = 0.51;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.35;
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 1850;

      this.reverbSend.connect(d1);
      d1.connect(damp);
      damp.connect(d2);
      d2.connect(fb);
      fb.connect(d1);

      const wet = this.ctx.createGain();
      wet.gain.value = 0.56;
      damp.connect(wet);
      d2.connect(wet);
      wet.connect(this.master);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyGain() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const target = this.playing ? Math.max(0.0001, this.volume) : 0.0001;
    this.master.gain.setTargetAtTime(target, now, 0.3);
  }

  toggle() {
    if (this.playing) this.stop();
    else this.start();
  }

  start() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    this.playing = true;
    this.stopEngineNodes();
    this.startEngine();
    this.applyGain();
    this.emit();
  }

  stop() {
    this.playing = false;
    this.applyGain();
    if (this.stopTimer !== null) window.clearTimeout(this.stopTimer);
    this.stopTimer = window.setTimeout(() => {
      this.stopTimer = null;
      if (!this.playing) this.stopEngineNodes();
    }, 620);
    this.emit();
  }

  setMode(mode: BgmMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.savePrefs();
    if (this.playing) {
      this.stopEngineNodes();
      this.startEngine();
    }
    this.emit();
  }

  setVolume(vol: number) {
    this.volume = Math.max(0.02, Math.min(0.8, vol));
    this.applyGain();
    this.savePrefs();
    this.emit();
  }

  private stopEngineNodes() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.activeNodes.forEach((n) => {
      try {
        (n as AudioScheduledSourceNode).stop?.();
      } catch {
        // ignore
      }
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    });
    this.activeNodes = [];
  }

  private getPinkNoise(seconds = 6): AudioBuffer {
    if (this.pinkBuf) return this.pinkBuf;
    const ctx = this.ctx!;
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.036;
        b6 = w * 0.115926;
      }
    }
    this.pinkBuf = buf;
    return buf;
  }

  private playPiano(freq: number, t0: number, dur: number, vel = 0.85, volScale = 0.15) {
    const ctx = this.ctx;
    if (!ctx || !this.playing || !this.master || !this.reverbSend) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const o3 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = freq;
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    o3.type = 'sine';
    o3.frequency.value = freq * 3;

    const g2 = ctx.createGain();
    g2.gain.value = 0.24;
    const g3 = ctx.createGain();
    g3.gain.value = 0.07;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4200, freq * 6.5), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 1.9), t0 + Math.min(2.2, dur * 1.1));

    const env = ctx.createGain();
    const peak = volScale * vel;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peak, t0 + 0.018);
    env.gain.exponentialRampToValueAtTime(peak * 0.38, t0 + Math.min(0.65, dur * 0.45));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.9);

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    o3.connect(g3);
    g3.connect(lp);
    lp.connect(env);
    env.connect(this.master);
    env.connect(this.reverbSend);

    o1.start(t0);
    o2.start(t0);
    o3.start(t0);
    const stopT = t0 + dur + 1.0;
    o1.stop(stopT);
    o2.stop(stopT);
    o3.stop(stopT);
  }

  private playStrings(freqs: number[], t0: number, dur: number, vol = 0.05) {
    const ctx = this.ctx;
    if (!ctx || !this.playing || !this.master || !this.reverbSend) return;
    freqs.forEach((f, idx) => {
      const oA = ctx.createOscillator();
      const oB = ctx.createOscillator();
      oA.type = idx === 0 ? 'triangle' : 'sawtooth';
      oB.type = 'triangle';
      oA.frequency.value = f * 0.998;
      oB.frequency.value = f * 1.0025;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(idx === 0 ? 340 : 620, t0);
      lp.frequency.linearRampToValueAtTime(idx === 0 ? 480 : 1000, t0 + dur * 0.55);
      lp.frequency.linearRampToValueAtTime(idx === 0 ? 320 : 620, t0 + dur);

      const env = ctx.createGain();
      const v = idx === 0 ? vol * 1.8 : vol;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(v, t0 + Math.min(1.1, dur * 0.34));
      env.gain.setValueAtTime(v * 0.92, t0 + dur * 0.72);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.45);

      oA.connect(lp);
      oB.connect(lp);
      lp.connect(env);
      env.connect(this.master!);
      env.connect(this.reverbSend!);

      oA.start(t0);
      oB.start(t0);
      oA.stop(t0 + dur + 0.55);
      oB.stop(t0 + dur + 0.55);
    });
  }

  private playGuzheng(freq: number, t0: number, dur: number, vel = 0.9, volScale = 0.15) {
    const ctx = this.ctx;
    if (!ctx || !this.playing || !this.master || !this.reverbSend) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 1.006, t0);
    o1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.045);
    o2.frequency.value = freq * 2;

    if (dur >= 1.2) {
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      vib.frequency.value = 4.6;
      vibG.gain.setValueAtTime(0, t0);
      vibG.gain.linearRampToValueAtTime(freq * 0.0045, t0 + 0.45);
      vib.connect(vibG);
      vibG.connect(o1.frequency);
      vib.start(t0);
      vib.stop(t0 + dur + 0.9);
    }

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, t0);
    g2.gain.exponentialRampToValueAtTime(0.02, t0 + 0.55);

    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(Math.min(5400, freq * 8.5), t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.6), t0 + Math.min(1.6, dur));

    const env = ctx.createGain();
    const peak = volScale * vel;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peak, t0 + 0.009);
    env.gain.exponentialRampToValueAtTime(peak * 0.25, t0 + 0.42);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.95);

    o1.connect(bp);
    o2.connect(g2);
    g2.connect(bp);
    bp.connect(env);
    env.connect(this.master);
    env.connect(this.reverbSend);

    o1.start(t0);
    o2.start(t0);
    o1.stop(t0 + dur + 1.0);
    o2.stop(t0 + dur + 1.0);
  }

  private playCelesta(freq: number, t0: number, dur = 2.6, vol = 0.065) {
    const ctx = this.ctx;
    if (!ctx || !this.playing || !this.master || !this.reverbSend) return;
    const o = ctx.createOscillator();
    const h = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    h.type = 'sine';
    h.frequency.value = freq * 4;

    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.16, t0);
    hg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(vol, t0 + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    o.connect(env);
    h.connect(hg);
    hg.connect(env);
    env.connect(this.master);
    env.connect(this.reverbSend);

    o.start(t0);
    h.start(t0);
    o.stop(t0 + dur + 0.1);
    h.stop(t0 + dur + 0.1);
  }

  private startEngine() {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.barIdx = 0;
    this.cycle = 0;

    const beatSec =
      this.mode === 'zen_piano'
        ? 1.18
        : this.mode === 'jasmine_rain'
        ? 1.02
        : this.mode === 'jasmine_guzheng'
        ? 0.92
        : 0.88;
    const barDur = beatSec * 4;
    this.nextBarTime = ctx.currentTime + 0.08;

    if (this.mode === 'jasmine_rain') {
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.getPinkNoise(6);
      rainSrc.loop = true;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'lowpass';
      rFilter.frequency.value = 1220;
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      lfo.frequency.value = 0.07;
      lfoG.gain.value = 360;
      lfo.connect(lfoG);
      lfoG.connect(rFilter.frequency);
      const rGain = ctx.createGain();
      rGain.gain.value = 0.38;
      rainSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(this.master);
      rainSrc.start();
      lfo.start();
      this.activeNodes.push(rainSrc, rFilter, lfo, lfoG, rGain);
    }

    const scheduleBar = (baseT: number) => {
      if (!this.playing) return;
      const score = this.mode === 'zen_piano' ? ZEN_PIANO_SCORE : JASMINE_SCORE;
      const bar = score[this.barIdx % score.length];
      const isBloom = this.cycle % 2 === 1;

      if (this.mode === 'jasmine_symphony') {
        this.playStrings(bar.chord, baseT, barDur, isBloom ? 0.054 : 0.042);
        bar.arp.forEach((f, idx) => {
          this.playPiano(f, baseT + idx * 0.16, 2.2, 0.45, 0.072);
        });
        bar.notes.forEach(([offset, freq, durB, vel]) => {
          const t = baseT + offset * beatSec;
          const d = Math.max(0.55, durB * beatSec * 1.15);
          this.playPiano(freq, t, d, vel, 0.14);
          if (isBloom && durB >= 1.0) {
            this.playCelesta(freq * 2, t + 0.02, d * 1.2, 0.034);
          }
        });
      } else if (this.mode === 'jasmine_guzheng') {
        this.playStrings([bar.chord[0], bar.chord[1]], baseT, barDur, 0.036);
        if (this.barIdx % 4 === 0) {
          [N.D4, N.E4, N.Fs4, N.A4, N.B4, N.D5].forEach((gf, gi) => {
            this.playGuzheng(gf, baseT + gi * 0.055, 1.8, 0.42, 0.068);
          });
        } else {
          bar.arp.slice(0, 3).forEach((f, idx) => {
            this.playGuzheng(f * 0.5, baseT + idx * 0.24, 1.8, 0.46, 0.075);
          });
        }
        bar.notes.forEach(([offset, freq, durB, vel]) => {
          const t = baseT + offset * beatSec;
          const d = Math.max(0.6, durB * beatSec * 1.2);
          const f = isBloom ? freq * 2 : freq;
          this.playGuzheng(f, t, d, vel, isBloom ? 0.105 : 0.148);
        });
      } else if (this.mode === 'jasmine_rain') {
        this.playStrings([bar.chord[0], bar.chord[1]], baseT, barDur, 0.028);
        bar.notes.forEach(([offset, freq, durB, vel]) => {
          const t = baseT + offset * beatSec;
          const d = Math.max(1.2, durB * beatSec * 1.5);
          this.playCelesta(freq * 2, t, d, 0.07 * vel);
          if (offset === 0) {
            this.playPiano(bar.chord[0] * 2, t, barDur * 0.85, 0.48, 0.052);
          }
        });
      } else {
        // Zen slow contemplative piano
        this.playPiano(bar.chord[0], baseT, barDur * 0.95, 0.58, 0.11);
        bar.chord.slice(1).forEach((f, idx) => {
          this.playPiano(f, baseT + beatSec + idx * 0.04, barDur * 0.72, 0.42, 0.072);
        });
        bar.notes.forEach(([offset, freq, durB, vel]) => {
          const t = baseT + offset * beatSec;
          const d = Math.max(1.4, durB * beatSec * 1.2);
          this.playPiano(isBloom ? freq * 2 : freq, t, d, vel, 0.11);
        });
      }

      this.barIdx++;
      if (this.barIdx >= score.length) {
        this.barIdx = 0;
        this.cycle++;
      }
    };

    const lookahead = () => {
      if (!this.playing || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.nextBarTime < now - 0.5) {
        this.nextBarTime = now + 0.08;
      }
      while (this.nextBarTime < now + 0.35) {
        scheduleBar(this.nextBarTime);
        this.nextBarTime += barDur;
      }
    };

    lookahead();
    this.timer = window.setInterval(lookahead, 160);
  }
}

export const bgmEngine = new BgmStudioEngine();
