import type { BiasDir, PAMarketBundle } from '../types/schema';
import type { CausalHtfContext } from './multiTimeframe';

export type BarReadingPhase =
  | 'BULL_BO'
  | 'BEAR_BO'
  | 'BULL_LEAN'
  | 'BEAR_LEAN'
  | 'RANGE_BOX'
  | 'BARBWIRE'
  | 'TRANSITION';

export interface BarReadingFrame {
  phase: BarReadingPhase;
  group: BiasDir;
  forcedSide: 1 | -1;
  pressure: number; // -100..+100
  boxLen: number;
  boxHigh: number | null;
  boxLow: number | null;
  impulse: BiasDir;
  originIdx: number;
  level: number | null;
  test: -2 | -1 | 0 | 1 | 2;
  prior: BiasDir;
  priorIdx: number;
  priorLevel: number | null;
  recentHigh: number;
  recentLow: number;
}

export interface LiveBarReadingView {
  barIdx: number;
  frame: BarReadingFrame;
  phaseLabel: string;
  tone: 'bull' | 'bear' | 'neutral';
  phaseTransition: string | null;
  verifyText: string;
  expectText: string;
  invalidText: string;
  htfDivergenceText: string | null;
  tape: Array<{ group: BiasDir; opacity: number }>;
}

const PHASE_LABELS: Record<BarReadingPhase, string> = {
  BULL_BO: '多头突破主导',
  BEAR_BO: '空头突破主导',
  BULL_LEAN: '多头占优',
  BEAR_LEAN: '空头占优',
  RANGE_BOX: '成熟箱体往返',
  BARBWIRE: '紧密重叠铁丝网',
  TRANSITION: '过渡待定',
};

function countCloseRotations(
  highs: number[],
  lows: number[],
  closes: number[],
  start: number,
  end: number,
): number {
  let hi = -Infinity;
  let lo = Infinity;
  for (let k = start; k < end; k++) {
    if (highs[k] > hi) hi = highs[k];
    if (lows[k] < lo) lo = lows[k];
  }
  const width = Math.max(hi - lo, 1e-10);
  let side = 0;
  let turns = 0;
  for (let k = start; k < end; k++) {
    const loc = (closes[k] - lo) / width;
    const tag = loc >= 0.68 ? 1 : loc <= 0.32 ? -1 : 0;
    if (tag !== 0) {
      if (side !== 0 && tag !== side) turns++;
      side = tag;
    }
  }
  return turns;
}

/**
 * Strictly causal bar-by-bar discretion stream computed lazily in memory.
 * Depends ONLY on OHLC, EMA20, ATR, alwaysIn, regime, and confirmed events at index <= i.
 */
export function computeCausalBarReadings(
  bundle: PAMarketBundle,
  throughIdx = bundle.bars.c.length - 1,
): BarReadingFrame[] {
  const { bars, meta, events } = bundle;
  const { t, o, h, l, c, ema20, atr, alwaysIn, regime } = bars;
  const limit = Math.min(throughIdx, c.length - 1);
  if (limit < 0) return [];

  const ftByBar = new Map<number, BiasDir>();
  for (const ev of events) {
    if (ev.confirmIdx > limit) break;
    if (ev.kind === 'BREAKOUT_FT_OK' && ev.side !== 0) {
      ftByBar.set(ev.confirmIdx, ev.side);
    }
  }

  let memory = 0;
  let thesis: BiasDir = 0;
  let originIdx = 0;
  let level = 0;
  let peak = 0;
  const frames: BarReadingFrame[] = new Array(limit + 1);

  for (let i = 0; i <= limit; i++) {
    const price = c[i];
    const a = Math.max(atr[i] || 0, 1e-10);
    const prev = i > 0 ? i - 1 : 0;
    const freshSession = meta.tfMinutes < 1440 && i > 0 && t[i] - t[prev] !== meta.tfMinutes * 60;
    if (freshSession) {
      memory *= 0.45;
      thesis = 0;
    }

    const pStart = Math.max(0, i - 6);
    const speed = (price - c[pStart]) / a;
    let pathLen = 0;
    for (let k = pStart + 1; k <= i; k++) {
      pathLen += Math.abs(c[k] - c[k - 1]);
    }
    const efficiency = Math.abs(price - c[pStart]) / Math.max(pathLen, 1e-10);
    const slope = (ema20[i] - ema20[Math.max(0, i - 10)]) / a;
    const barRng = Math.max(h[i] - l[i], 1e-10);
    const body = (price - o[i]) / barRng;
    const closeLoc = (2 * (price - l[i])) / barRng - 1;

    let recentHigh = h[i];
    let recentLow = l[i];
    if (i > 0) {
      recentHigh = -Infinity;
      recentLow = Infinity;
      for (let k = Math.max(0, i - 10); k < i; k++) {
        if (h[k] > recentHigh) recentHigh = h[k];
        if (l[k] < recentLow) recentLow = l[k];
      }
    }

    let shock: BiasDir = ftByBar.get(i) ?? 0;
    if (shock === 0 && i >= 10 && Math.abs(body) >= 0.6 && Math.abs(price - o[i]) >= 0.85 * a) {
      if (price > recentHigh && closeLoc > 0.5) shock = 1;
      else if (price < recentLow && closeLoc < -0.5) shock = -1;
    }

    const prior: BiasDir = thesis;
    const priorIdx = thesis !== 0 ? originIdx : -1;
    const priorLevel = thesis !== 0 ? level : null;
    let test: -2 | -1 | 0 | 1 | 2 = 0;

    if (thesis !== 0) {
      const beyond = ((price - level) * thesis) / a;
      if (beyond < -0.1) {
        test = -2;
        memory *= 0.3;
        thesis = 0;
      } else if ((price - peak) * thesis > 0.08 * a) {
        peak = price;
        test = 2;
      } else if ((price - peak) * thesis < -0.8 * a || (i - originIdx >= 3 && beyond < 0.5)) {
        test = -1;
      } else {
        test = 1;
      }
      if (i - originIdx >= 10) {
        thesis = 0;
      }
    }

    if (shock !== 0 && (shock !== thesis || i - originIdx >= 4)) {
      originIdx = i;
      thesis = shock;
      peak = price;
      const startRef = Math.max(0, ftByBar.has(i) ? i - 1 : i);
      let boundary = price;
      if (startRef > 0) {
        boundary = shock > 0 ? -Infinity : Infinity;
        for (let k = Math.max(0, startRef - 10); k < startRef; k++) {
          if (shock > 0 && h[k] > boundary) boundary = h[k];
          if (shock < 0 && l[k] < boundary) boundary = l[k];
        }
      }
      level = shock > 0 ? Math.min(boundary, price) : Math.max(boundary, price);
    }

    const fast = Math.max(-1, Math.min(1, speed / 2.5)) * efficiency;
    const slow = Math.max(-1, Math.min(1, slope / 1.5));
    const strength = 0.37 * fast + 0.23 * slow + 0.17 * (alwaysIn[i] ?? 0) + 0.13 * body + 0.1 * closeLoc;
    memory = 0.73 * memory + 0.27 * strength;
    if (shock !== 0) {
      memory = shock * Math.max(0.53, shock * memory);
    }
    if (test === -1 && shock === 0) {
      memory *= 0.82;
    }
    const pressure = Math.max(-1, Math.min(1, memory + 0.13 * thesis));
    const lean: BiasDir = pressure >= 0.23 ? 1 : pressure <= -0.23 ? -1 : 0;

    let locked: BiasDir =
      thesis !== 0 && test !== -2 && (i - originIdx <= 4 || thesis * pressure >= 0.38) ? thesis : 0;
    if (shock !== 0) locked = shock;

    let boxLen = 0;
    let boxHigh: number | null = null;
    let boxLow: number | null = null;
    if (i >= 24 && locked === 0 && Math.abs(pressure) < 0.36 && Math.abs(slope) < 1.25) {
      for (const win of [24, 18]) {
        const sIdx = i - win;
        let bHi = -Infinity;
        let bLo = Infinity;
        for (let k = sIdx; k < i; k++) {
          if (h[k] > bHi) bHi = h[k];
          if (l[k] < bLo) bLo = l[k];
        }
        const width = bHi - bLo;
        if (
          width >= 1.75 * a &&
          width <= 7.5 * a &&
          countCloseRotations(h, l, c, sIdx, i) >= 2 &&
          price >= recentLow &&
          price <= recentHigh
        ) {
          boxLen = win;
          boxHigh = bHi;
          boxLow = bLo;
          break;
        }
      }
    }

    const forcedSide: 1 | -1 =
      locked !== 0
        ? locked
        : alwaysIn[i] === 1 || alwaysIn[i] === -1
        ? (alwaysIn[i] as 1 | -1)
        : price >= ema20[i]
        ? 1
        : -1;

    const phase: BarReadingPhase =
      locked === 1
        ? 'BULL_BO'
        : locked === -1
        ? 'BEAR_BO'
        : regime[i] === 9
        ? 'BARBWIRE'
        : boxLen > 0
        ? 'RANGE_BOX'
        : lean === 1
        ? 'BULL_LEAN'
        : lean === -1
        ? 'BEAR_LEAN'
        : 'TRANSITION';

    const group: BiasDir =
      phase === 'BULL_BO' || phase === 'BULL_LEAN'
        ? 1
        : phase === 'BEAR_BO' || phase === 'BEAR_LEAN'
        ? -1
        : 0;

    frames[i] = {
      phase,
      group,
      forcedSide,
      pressure: Math.round(pressure * 100),
      boxLen,
      boxHigh,
      boxLow,
      impulse: thesis,
      originIdx: thesis !== 0 ? originIdx : -1,
      level: thesis !== 0 ? level : null,
      test,
      prior,
      priorIdx,
      priorLevel,
      recentHigh,
      recentLow,
    };
  }

  return frames;
}

const readingCache = new WeakMap<PAMarketBundle, BarReadingFrame[]>();

export function getCachedBarReadings(bundle: PAMarketBundle): BarReadingFrame[] {
  let cached = readingCache.get(bundle);
  if (!cached) {
    cached = computeCausalBarReadings(bundle);
    readingCache.set(bundle, cached);
  }
  return cached;
}

export function getLiveBarReadingView(
  bundle: PAMarketBundle,
  cutoffIdx: number,
  htfContext?: CausalHtfContext | null,
): LiveBarReadingView | null {
  const frames = getCachedBarReadings(bundle);
  const clamped = Math.max(0, Math.min(cutoffIdx, frames.length - 1));
  const f = frames[clamped];
  if (!f) return null;

  const prev = clamped > 0 ? frames[clamped - 1] : null;
  const digits = bundle.meta.digits;
  const fmt = (px: number) => px.toFixed(digits);
  const dirZh = (s: number) => (s > 0 ? '多头' : '空头');
  const flipVerb = (s: number) => (s > 0 ? '跌破' : '升破');
  const closePx = bundle.bars.c[clamped];
  const atrVal = Math.max(bundle.bars.atr[clamped] || 0, bundle.meta.tick || 1e-6);

  let verifyText: string;
  if (f.prior === 0) {
    verifyText =
      f.impulse !== 0
        ? `#${f.originIdx} 刚出现新${dirZh(f.impulse)}突破，等待下一根收盘验证跟进。`
        : f.boxLen > 0
        ? `前 ${f.boxLen} 根收盘已在 ${fmt(f.boxLow!)}–${fmt(f.boxHigh!)} 区间完成双向折返。`
        : '当前无活跃突破需要验证，观察价格如何脱离近期重叠区。';
  } else {
    const tag = `#${f.priorIdx} ${dirZh(f.prior)}突破`;
    if (f.test === -2 && f.priorLevel !== null) {
      verifyText = `${tag}已失效：收盘反穿突破位 ${fmt(f.priorLevel)} 超过 0.1 ATR。`;
    } else if (f.test === -1) {
      verifyText = `${tag}跟进减弱，延续斜率放缓，谨防演变为双向拉锯。`;
    } else if (f.test === 2) {
      verifyText = `${tag}获得有效跟进，收盘继续顺向推进。`;
    } else {
      verifyText = `${tag}暂未失效，尚缺新的顺向推进棒。`;
    }
  }

  let expectText: string;
  if (f.boxLen > 0 && f.boxLow !== null && f.boxHigh !== null) {
    expectText = `留意箱体下沿 ${fmt(f.boxLow)} 与上沿 ${fmt(f.boxHigh)}，仅看边界测试或连续收出箱外。`;
  } else if (f.group !== 0) {
    const refPx = f.group > 0 ? f.recentHigh : f.recentLow;
    const beyondNow = (closePx - refPx) * f.group > 0;
    expectText = `盯住${f.group > 0 ? '前高' : '前低'} ${fmt(refPx)}${
      beyondNow ? ' 外侧能否继续收出同向跟进棒' : ' 附近的测试反应与收盘位置'
    }。`;
  } else {
    expectText = `等待收盘明确脱离前十根范围 ${fmt(f.recentLow)}–${fmt(f.recentHigh)} 并给出跟进。`;
  }

  let invalidText: string;
  if (f.impulse !== 0 && f.level !== null) {
    const invalidPx = f.level - f.impulse * 0.1 * atrVal;
    invalidText = `若后续收盘反向收回 ${fmt(f.level)} 超过 0.1 ATR（约 ${fmt(invalidPx)}），撤销当前突破假设。`;
  } else if (f.boxLen > 0) {
    invalidText = '若出现连续两根强实体收在箱体边界之外，停止按震荡区间反做。';
  } else {
    const refInvalid = f.forcedSide > 0 ? f.recentLow : f.recentHigh;
    invalidText = `若收盘${flipVerb(f.forcedSide)} ${fmt(refInvalid)}，需重估当前${dirZh(f.forcedSide)}倾向。`;
  }

  const htfDivergenceText =
    htfContext && htfContext.htfBias !== 0 && f.group !== 0 && htfContext.htfBias * f.group < 0
      ? `${htfContext.targetLabel}${htfContext.isForming ? '（形成中）' : ''}偏${
          htfContext.htfBias > 0 ? '多' : '空'
        }，与当前周期反向，逆高周期顺势单需等收盘确认。`
      : null;

  const tapeStart = Math.max(0, clamped - 11);
  const tape: Array<{ group: BiasDir; opacity: number }> = [];
  for (let k = tapeStart; k <= clamped; k++) {
    const x = frames[k];
    tape.push({
      group: x.group,
      opacity: Math.min(1, 0.35 + Math.abs(x.pressure) * 0.0065),
    });
  }

  const tone: 'bull' | 'bear' | 'neutral' =
    f.group > 0 ? 'bull' : f.group < 0 ? 'bear' : 'neutral';

  const phaseTransition =
    prev && prev.phase !== f.phase ? `${PHASE_LABELS[prev.phase]} → ${PHASE_LABELS[f.phase]}` : null;

  return {
    barIdx: clamped,
    frame: f,
    phaseLabel: PHASE_LABELS[f.phase],
    tone,
    phaseTransition,
    verifyText,
    expectText,
    invalidText,
    htfDivergenceText,
    tape,
  };
}
