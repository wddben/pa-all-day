/**
 * Deterministic intra-bar realistic market tick simulator.
 * Transforms a single bar's OHLC into an organic live tick trajectory with causal high/low wick watermarks.
 */
export interface LiveBarSnapshot {
  o: number;
  h: number;
  l: number;
  c: number;
  isDeveloping: boolean;
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return x - Math.floor(x);
}

export function simulateLiveBarAtProgress(
  o: number,
  h: number,
  l: number,
  c: number,
  barIdx: number,
  progress: number,
): LiveBarSnapshot {
  if (progress >= 0.995 || h <= l) {
    return { o, h, l, c, isDeveloping: false };
  }

  const p = Math.max(0, Math.min(1, progress));
  const isBull = c >= o;
  const r1 = hash01(barIdx * 3 + 1);
  const r2 = hash01(barIdx * 3 + 2);
  const r3 = hash01(barIdx * 3 + 3);

  const probeCounterFirst = r1 > 0.28;
  const firstExtreme = isBull ? (probeCounterFirst ? l : h) : probeCounterFirst ? h : l;
  const secondExtreme = isBull ? (probeCounterFirst ? h : l) : probeCounterFirst ? l : h;

  const t1 = 0.14 + r2 * 0.1;
  const tMid = 0.38 + r3 * 0.12;
  const t2 = 0.68 + r1 * 0.12;
  const tSettle = 0.94;

  const midPx = o + (secondExtreme - o) * (0.35 + r2 * 0.22);
  const preSettlePx = secondExtreme + (c - secondExtreme) * (0.55 + r3 * 0.25);

  const knots: [number, number][] = [
    [0.0, o],
    [t1 * 0.55, o + (firstExtreme - o) * 0.55],
    [t1, firstExtreme],
    [tMid, midPx],
    [(tMid + t2) * 0.5, midPx + (secondExtreme - midPx) * 0.68],
    [t2, secondExtreme],
    [(t2 + tSettle) * 0.5, preSettlePx],
    [tSettle, c],
    [1.0, c],
  ];

  const sampleAt = (t: number): number => {
    for (let i = 0; i < knots.length - 1; i++) {
      const [ta, pa] = knots[i];
      const [tb, pb] = knots[i + 1];
      if (t >= ta && t <= tb) {
        const local = tb > ta ? (t - ta) / (tb - ta) : 1;
        const eased = local * local * (3 - 2 * local);
        const base = pa + (pb - pa) * eased;
        const envelope = Math.sin(local * Math.PI) * (1 - t);
        const jitter =
          (Math.sin(t * 47 + barIdx * 1.7) * 0.5 + Math.cos(t * 83 + barIdx * 2.3) * 0.5) *
          (h - l) *
          0.032 *
          envelope;
        return Math.max(l, Math.min(h, base + jitter));
      }
    }
    return c;
  };

  const STEPS = 28;
  const maxStep = Math.max(1, Math.floor(p * STEPS));
  let curH = o;
  let curL = o;
  let liveC = o;

  for (let s = 1; s <= maxStep; s++) {
    const ts = Math.min(p, s / STEPS);
    const val = sampleAt(ts);
    if (val > curH) curH = val;
    if (val < curL) curL = val;
    liveC = val;
  }

  const curVal = sampleAt(p);
  if (curVal > curH) curH = curVal;
  if (curVal < curL) curL = curVal;
  liveC = curVal;

  return { o, h: curH, l: curL, c: liveC, isDeveloping: true };
}
