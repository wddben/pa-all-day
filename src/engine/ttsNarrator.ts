/**
 * Yunyang Neural Voiceover Engine
 * Primary: /api/tts -> Microsoft Edge Neural TTS (`zh-CN-YunyangNeural`, rate -10%, pitch -3Hz)
 * Fallback: Web Speech API prioritizing natural Chinese neural voices.
 */

export interface VoiceOption {
  name: string;
  lang: string;
  label: string;
  score: number;
  isNeuralApi?: boolean;
}

export interface NeuralVoicePreset {
  id: string;
  voice: string;
  label: string;
  baseRatePct: number;
  pitch: string;
}

export const NEURAL_VOICE_PRESETS: NeuralVoicePreset[] = [
  {
    id: 'neural:zh-CN-YunyangNeural',
    voice: 'zh-CN-YunyangNeural',
    label: '云扬 · 沉稳播音男声 (推荐)',
    baseRatePct: -10,
    pitch: '-3Hz',
  },
  {
    id: 'neural:zh-CN-YunxiNeural',
    voice: 'zh-CN-YunxiNeural',
    label: '云希 · 自然娓娓讲述',
    baseRatePct: -6,
    pitch: '-2Hz',
  },
  {
    id: 'neural:zh-CN-XiaoxiaoNeural',
    voice: 'zh-CN-XiaoxiaoNeural',
    label: '晓晓 · 温润知性女声',
    baseRatePct: -6,
    pitch: '+0Hz',
  },
];

const DEFAULT_NEURAL_ID = NEURAL_VOICE_PRESETS[0].id;

let lastSpokenKey = '';
let cachedSystemVoices: SpeechSynthesisVoice[] = [];
let activeRunToken = 0;
let speakingNow = false;
let sharedAudioEl: HTMLAudioElement | null = null;
let currentAbort: AbortController | null = null;
const audioBlobCache = new Map<string, string>();
let apiAvailable: boolean | null = null;

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && (typeof Audio !== 'undefined' || 'speechSynthesis' in window);
}

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = 'auto';
  }
  return sharedAudioEl;
}

export function unlockMobileAudio(): void {
  const audio = getSharedAudio();
  if (!audio) return;
  try {
    if (audio.paused && !audio.src) {
      audio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => audio.pause()).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

function scoreSystemChineseVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase();
  const name = v.name.toLowerCase();
  if (!lang.startsWith('zh') && !name.includes('chinese') && !name.includes('mandarin')) return -1;
  let s = 10;
  if (lang.includes('zh-cn') || lang.includes('zh_cn')) s += 30;
  else if (lang.includes('zh-tw') || lang.includes('zh-hk')) s += 12;
  if (name.includes('natural') || name.includes('online')) s += 55;
  if (name.includes('yunyang')) s += 50;
  if (name.includes('yunxi')) s += 32;
  if (name.includes('xiaoxiao')) s += 30;
  if (name.includes('tingting') || name.includes('ting-ting')) s += 26;
  return s;
}

function refreshSystemVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) cachedSystemVoices = list;
  return cachedSystemVoices;
}

export function getChineseVoiceOptions(): VoiceOption[] {
  const neuralOpts: VoiceOption[] = NEURAL_VOICE_PRESETS.map((p, idx) => ({
    name: p.id,
    lang: 'zh-CN',
    label: p.label,
    score: 200 - idx * 5,
    isNeuralApi: true,
  }));

  const sysOpts: VoiceOption[] = refreshSystemVoices()
    .map((v) => ({
      name: v.name,
      lang: v.lang,
      label: `${v.name.replace(/Microsoft |Online \(Natural\) /gi, '').trim()} (本机离线)`,
      score: scoreSystemChineseVoice(v),
      isNeuralApi: false,
    }))
    .filter((o) => o.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return [...neuralOpts, ...sysOpts];
}

function findNeuralPreset(preferredName?: string): NeuralVoicePreset | null {
  if (!preferredName || preferredName.startsWith('neural:')) {
    const target = preferredName || DEFAULT_NEURAL_ID;
    return NEURAL_VOICE_PRESETS.find((p) => p.id === target) ?? NEURAL_VOICE_PRESETS[0];
  }
  return null;
}

function buildTtsApiUrl(text: string, preset: NeuralVoicePreset, speedMultiplier: number): string {
  const rateDelta = Math.round((speedMultiplier - 1) * 30);
  const finalRate = Math.max(-25, Math.min(35, preset.baseRatePct + rateDelta));
  const rateStr = `${finalRate >= 0 ? '+' : ''}${finalRate}%`;
  const params = new URLSearchParams({
    text: text.slice(0, 320),
    voice: preset.voice,
    rate: rateStr,
    pitch: preset.pitch,
  });
  return `./api/tts?${params.toString()}`;
}

async function fetchNeuralAudioBlob(
  text: string,
  preset: NeuralVoicePreset,
  speedMultiplier: number,
  signal?: AbortSignal,
): Promise<string | null> {
  if (apiAvailable === false) return null;
  const clean = text.trim();
  if (!clean) return null;
  const cacheKey = `${preset.voice}|${speedMultiplier.toFixed(2)}|${clean}`;
  const cached = audioBlobCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url = buildTtsApiUrl(clean, preset, speedMultiplier);
    const res = await fetch(url, { signal });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('audio')) {
      if (res.status === 404 || res.status === 405) apiAvailable = false;
      return null;
    }
    const blob = await res.blob();
    if (blob.size < 256) return null;
    apiAvailable = true;
    const objUrl = URL.createObjectURL(blob);
    audioBlobCache.set(cacheKey, objUrl);
    if (audioBlobCache.size > 56) {
      const oldest = audioBlobCache.keys().next().value;
      if (oldest) {
        const oldUrl = audioBlobCache.get(oldest);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        audioBlobCache.delete(oldest);
      }
    }
    return objUrl;
  } catch {
    return null;
  }
}

export function prefetchSubtitleCues(cues: string[], preferredVoiceName?: string, speedMultiplier = 1): void {
  const preset = findNeuralPreset(preferredVoiceName);
  if (!preset || apiAvailable === false || cues.length === 0) return;
  for (let i = 0; i < Math.min(2, cues.length); i++) {
    void fetchNeuralAudioBlob(cues[i], preset, speedMultiplier);
  }
}

export function stopNarration(): void {
  activeRunToken++;
  speakingNow = false;
  if (currentAbort) {
    currentAbort.abort();
    currentAbort = null;
  }
  if (sharedAudioEl) {
    try {
      sharedAudioEl.onended = null;
      sharedAudioEl.onerror = null;
      sharedAudioEl.pause();
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function resetTtsDedupe(): void {
  lastSpokenKey = '';
}

export function isNarrating(): boolean {
  return speakingNow;
}

function speakCueWithWebSpeech(
  text: string,
  preferredVoiceName: string | undefined,
  rate: number,
  token: number,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }
    const voices = refreshSystemVoices();
    const chosen =
      (preferredVoiceName && !preferredVoiceName.startsWith('neural:')
        ? voices.find((v) => v.name === preferredVoiceName)
        : undefined) ??
      voices
        .filter((v) => scoreSystemChineseVoice(v) > 0)
        .sort((a, b) => scoreSystemChineseVoice(b) - scoreSystemChineseVoice(a))[0];

    const u = new SpeechSynthesisUtterance(text);
    u.lang = chosen?.lang || 'zh-CN';
    if (chosen) u.voice = chosen;
    u.rate = Math.max(0.85, Math.min(1.45, rate));
    u.onend = () => resolve(token === activeRunToken);
    u.onerror = () => resolve(false);
    try {
      window.speechSynthesis.speak(u);
    } catch {
      resolve(false);
    }
  });
}

function playBlobUrl(blobUrl: string, token: number): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = getSharedAudio();
    if (!audio || token !== activeRunToken) {
      resolve(false);
      return;
    }
    audio.onended = () => resolve(token === activeRunToken);
    audio.onerror = () => resolve(false);
    audio.src = blobUrl;
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => resolve(false));
    }
  });
}

export function speakSubtitleQueue(
  cues: string[],
  dedupeKey: string,
  opts: {
    preferredVoiceName?: string;
    rate?: number;
    onCueStart?: (idx: number) => void;
    onAllDone?: () => void;
  } = {},
): void {
  if (!isTtsSupported() || cues.length === 0) return;
  if (dedupeKey && dedupeKey === lastSpokenKey) return;
  lastSpokenKey = dedupeKey;

  stopNarration();
  const token = ++activeRunToken;
  speakingNow = true;
  const abort = new AbortController();
  currentAbort = abort;

  const rate = opts.rate ?? 1.0;
  const preset = findNeuralPreset(opts.preferredVoiceName);

  void (async () => {
    for (let i = 0; i < cues.length; i++) {
      if (token !== activeRunToken) return;
      const line = cues[i].trim();
      if (!line) continue;
      opts.onCueStart?.(i);

      // Prefetch next line in parallel
      if (preset && i + 1 < cues.length) {
        void fetchNeuralAudioBlob(cues[i + 1], preset, rate);
      }

      let ok = false;
      if (preset) {
        const blobUrl = await fetchNeuralAudioBlob(line, preset, rate, abort.signal);
        if (token !== activeRunToken) return;
        if (blobUrl) {
          ok = await playBlobUrl(blobUrl, token);
        }
      }
      if (!ok && token === activeRunToken) {
        await speakCueWithWebSpeech(line, opts.preferredVoiceName, rate, token);
      }
    }
    if (token === activeRunToken) {
      speakingNow = false;
      opts.onAllDone?.();
    }
  })();
}
