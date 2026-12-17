import type {
  ContrastReason,
  ContrastRegimeKey,
  ContrastRound,
  ForwardAction,
  ForwardConfidence,
  ForwardContext,
  ForwardOutcome,
  ForwardReading,
  PAEvent,
  PAEventKind,
  PAMarketBundle,
  V4ChartMark,
} from '../types/schema';
import { availableAnchors, hasPriorWindow, HISTORY, readPath } from './forwardPractice';
import {
  CUT,
  eligible,
  facts,
  level,
  pivot,
  px,
  validPlan,
  type Clip,
  type Exercise,
  type Pair,
  type Plan,
  type Side,
} from './contrastPractice';
import { formatPrice } from './commentaryComposer';

export type TrappedDiagnosis =
  | 'BULLS_TRAPPED'
  | 'BEARS_TRAPPED'
  | 'TREND_PRESSURE'
  | 'BALANCED_NO_TRAP';

export type GameStance = 'LONG' | 'SHORT' | 'PASS';
export type SampleMix = 'MIXED' | 'CONFLICT' | 'RANDOM';

export type ConfluenceCategory =
  | 'MAGNET'
  | 'MULTI_PUSH'
  | 'SECONDARY_TEST'
  | 'SWING_WALL'
  | 'MA_TRENDLINE'
  | 'MEASURED_MOVE'
  | 'FVG_GAP'
  | 'BAR_TRAP';

export interface ConfluenceFactor {
  category: ConfluenceCategory;
  badge: string;
  title: string;
  detail: string;
  side: 1 | -1 | 0;
  price?: number;
  fromBar?: number;
  lineLabel?: string;
}

export interface ConfluenceLine {
  price: number;
  fromBar: number;
  label: string;
  tone: 'bull' | 'bear' | 'accent' | 'ict';
}

export interface DiagnosisOptionMeta {
  id: TrappedDiagnosis;
  title: string;
  short: string;
  hint: string;
}

export const DIAGNOSIS_OPTIONS: readonly DiagnosisOptionMeta[] = [
  {
    id: 'BULLS_TRAPPED',
    title: '追多被套 / 上方扫流动',
    short: '多头被套',
    hint: '刺破前高或上边界后收回，追多者浮亏急于平仓',
  },
  {
    id: 'BEARS_TRAPPED',
    title: '追空被套 / 下方扫流动',
    short: '空头被套',
    hint: '跌破前低或下边界后拉回，追空者浮亏急于回补',
  },
  {
    id: 'TREND_PRESSURE',
    title: '逆势失守 / 顺势碾压',
    short: '顺势碾压',
    hint: '强实体或二次发力挤压逆势防线，逼迫对手停损离场',
  },
  {
    id: 'BALANCED_NO_TRAP',
    title: '双边拉锯 / 没人被套',
    short: '区间拉锯',
    hint: '重叠或均线横穿中部，双方都未逼到绝境，先管住手',
  },
];

export const CONFLICT_EVENT_KINDS = new Set<PAEventKind>([
  'FAILED_BREAKOUT_TRAP',
  'ICT_LIQUIDITY_SWEEP',
  'TWO_BAR_REVERSAL',
  'REVERSAL_BAR',
  'H2_L2_PB',
  'H1_L1_PB',
  'BREAKOUT_FT_OK',
  'BREAKOUT_FT_WEAK',
  'WEDGE_THREE_PUSH',
  'DOUBLE_TOP_BOTTOM',
  'MTR_SETUP',
  'MICRO_CHANNEL_BREAK',
  'OPENING_MAGNET_TEST',
  'ICT_MSS_DISPLACEMENT',
  'ICT_FVG_RETEST',
  'CLIMAX_EXHAUSTION',
  'ALWAYS_IN_FLIP',
  'SPIKE_LAUNCH',
]);

const TRAP_REVERSAL_KINDS = new Set<PAEventKind>([
  'FAILED_BREAKOUT_TRAP',
  'ICT_LIQUIDITY_SWEEP',
  'TWO_BAR_REVERSAL',
  'REVERSAL_BAR',
  'BREAKOUT_FT_WEAK',
  'DOUBLE_TOP_BOTTOM',
  'WEDGE_THREE_PUSH',
  'MTR_SETUP',
  'CLIMAX_EXHAUSTION',
]);

const TREND_SQUEEZE_KINDS = new Set<PAEventKind>([
  'BREAKOUT_FT_OK',
  'H2_L2_PB',
  'H1_L1_PB',
  'SPIKE_LAUNCH',
  'ALWAYS_IN_FLIP',
  'MICRO_CHANNEL_BREAK',
  'ICT_MSS_DISPLACEMENT',
  'ICT_FVG_RETEST',
  'TWENTY_GAP_BARS',
  'OPENING_MAGNET_TEST',
]);

export interface SweepLevel {
  price: number;
  fromBar: number;
  label: string;
  side: 1 | -1;
}

export interface TrappedZone {
  fromBar: number;
  pTop: number;
  pBot: number;
  label: string;
  tone: 'bull' | 'bear' | 'accent';
  trappedSide: 1 | -1;
}

export interface BarrierInfo {
  bar: number;
  price: number;
  roomAtr: number;
  label: string;
}

export interface OrderFlowAnatomy {
  primary: TrappedDiagnosis;
  acceptable: TrappedDiagnosis[];
  eventLabel?: string;
  eventKind?: PAEventKind;
  sweepLevel?: SweepLevel;
  trappedZone?: TrappedZone;
  nearestBullBarrier?: BarrierInfo;
  nearestBearBarrier?: BarrierInfo;
  confluenceHeadline: string;
  confluenceCount: number;
  defendingSide: 1 | -1 | 0;
  confluenceFactors: ConfluenceFactor[];
  counterFactors: ConfluenceFactor[];
  confluenceLines: ConfluenceLine[];
  brooksNote: string;
  liquidityNote: string;
  defaultLongStopBar: number;
  defaultShortStopBar: number;
}

export interface RevealReaction {
  bar1Based: number;
  kind: 'STOP_FUEL' | 'BREAKEVEN_TEST' | 'INVALIDATED' | 'TRAP_FAILED';
  label: string;
  tone: 'bull' | 'bear' | 'accent';
  detail: string;
}

export interface RevealSummary {
  reactions: RevealReaction[];
  summary: string;
  invalidated: boolean;
  breakevenTested: boolean;
  netAtr: number;
  maxFavAtr: number;
  maxAdvAtr: number;
}

export interface PairDraft {
  diagnosis?: TrappedDiagnosis;
  stance?: 'FOLLOW' | 'PASS';
  stopBar?: number;
}

type SliceHint = {
  kind?: PAEventKind;
  side?: number;
  label?: string;
  auxPrice?: number;
  boundary?: number;
  points?: number[];
  lag?: number;
};

interface MagnetSnapshot {
  pdh?: number;
  pdl?: number;
  dayOpen?: number;
  pwh?: number;
  pwl?: number;
  pmh?: number;
  pml?: number;
}

interface ExtraCausalContext {
  magnets?: MagnetSnapshot;
  ema200?: number;
  hCount?: number;
  lCount?: number;
  regime?: number;
  alwaysIn?: number;
  recentEventKinds?: Set<PAEventKind>;
  wedgeOrClimaxKind?: 'WEDGE_THREE_PUSH' | 'CLIMAX_EXHAUSTION';
  priorSwingHighs?: { price: number; barsAgo: number; relBar: number }[];
  priorSwingLows?: { price: number; barsAgo: number; relBar: number }[];
  activeTrendlines?: { side: 1 | -1; projPrice: number; fromBar: number }[];
  unclosedGaps?: { level: number; side: 1 | -1; fromBar: number }[];
  activeFvgs?: { top: number; bottom: number; side: 1 | -1; fromBar: number; isMeasuringGap: boolean }[];
  mmTargets?: { targetPx: number; side: 1 | -1; fromBar: number }[];
}

function causalAnchorConfluenceScore(data: PAMarketBundle, i: number, hasConflictEv: boolean): number {
  let score = hasConflictEv ? 1 : 0;
  const b = data.bars;
  const atr = Math.max(1e-9, b.atr[i]);
  const hi = Math.max(b.h[i], b.h[Math.max(0, i - 1)]);
  const lo = Math.min(b.l[i], b.l[Math.max(0, i - 1)]);

  if (b.hCount[i] >= 2 || b.lCount[i] >= 2) score++;
  if (b.ema200[i] > 0 && Math.min(Math.abs(lo - b.ema200[i]), Math.abs(hi - b.ema200[i])) <= 0.45 * atr) {
    score++;
  }

  let latestMag: PAMarketBundle['magnets'][number] | undefined;
  for (const m of data.magnets) {
    if (m.startIdx > i) break;
    latestMag = m;
  }
  if (
    latestMag &&
    (Math.min(Math.abs(hi - latestMag.pdh), Math.abs(lo - latestMag.pdh)) <= 0.45 * atr ||
      Math.min(Math.abs(hi - latestMag.pdl), Math.abs(lo - latestMag.pdl)) <= 0.45 * atr)
  ) {
    score++;
  }

  for (const mm of data.measuredMoves) {
    if (mm.confirmIdx > i) break;
    if (i - mm.confirmIdx <= 80 && Math.min(Math.abs(hi - mm.targetPx), Math.abs(lo - mm.targetPx)) <= 0.45 * atr) {
      score++;
      break;
    }
  }
  return score;
}

/**
 * Pick a strictly causal single-chart blind practice anchor.
 * MIXED draws ~70% from recently confirmed order-flow conflict anchors (weighted toward multi-factor confluences)
 * and ~30% unscreened random anchors to keep trader judgment sharp.
 */
export function pickSingleGameAnchor(
  data: PAMarketBundle,
  history: ForwardReading[],
  mix: SampleMix = 'MIXED',
  rng: () => number = Math.random,
): { anchor: number | null; isConflict: boolean; conflictCount: number; totalCount: number } {
  const baseAnchors = availableAnchors(data, history);
  const crossFresh = baseAnchors.filter((i) => !hasPriorWindow(data, i, history));
  const anchors = crossFresh.length > 0 ? crossFresh : baseAnchors;
  if (anchors.length === 0) {
    return { anchor: null, isConflict: false, conflictCount: 0, totalCount: 0 };
  }

  const conflictBars = new Set<number>();
  for (const ev of data.events) {
    if (!CONFLICT_EVENT_KINDS.has(ev.kind)) continue;
    conflictBars.add(ev.confirmIdx);
    conflictBars.add(ev.confirmIdx + 1);
  }

  const richConflictPool: number[] = [];
  const basicConflictPool: number[] = [];
  const randomPool: number[] = [];
  for (const i of anchors) {
    if (conflictBars.has(i)) {
      if (causalAnchorConfluenceScore(data, i, true) >= 2) richConflictPool.push(i);
      else basicConflictPool.push(i);
    } else {
      randomPool.push(i);
    }
  }
  const conflictCount = richConflictPool.length + basicConflictPool.length;

  const pickConflictPool = (): number[] => {
    if (richConflictPool.length > 0 && basicConflictPool.length > 0) {
      return rng() < 0.8 ? richConflictPool : basicConflictPool;
    }
    return richConflictPool.length > 0 ? richConflictPool : basicConflictPool;
  };

  let chosenPool: number[];
  if (mix === 'CONFLICT') {
    chosenPool = conflictCount > 0 ? pickConflictPool() : randomPool;
  } else if (mix === 'RANDOM') {
    chosenPool = anchors;
  } else if (conflictCount > 0 && randomPool.length > 0) {
    chosenPool = rng() < 0.7 ? pickConflictPool() : randomPool;
  } else {
    chosenPool = conflictCount > 0 ? pickConflictPool() : randomPool;
  }

  const pickIdx = Math.min(chosenPool.length - 1, Math.floor(rng() * chosenPool.length));
  const anchor = chosenPool[pickIdx] ?? null;
  return {
    anchor,
    isConflict: anchor !== null && conflictBars.has(anchor),
    conflictCount,
    totalCount: anchors.length,
  };
}

/** Find a clean structural invalidation stop bar (1-based within visible slice). */
export function findDefaultStopBar(bars: [number, number, number, number][], side: 1 | -1): number {
  const n = bars.length;
  if (n === 0) return 1;
  const entry = bars[n - 1][3];
  const isValid = (b: [number, number, number, number]) =>
    side === 1 ? b[2] < entry : b[1] > entry;

  const tailStart = Math.max(0, n - 3);
  let bestTail = -1;
  for (let k = tailStart; k < n; k++) {
    if (!isValid(bars[k])) continue;
    if (
      bestTail < 0 ||
      (side === 1 ? bars[k][2] < bars[bestTail][2] : bars[k][1] > bars[bestTail][1])
    ) {
      bestTail = k;
    }
  }
  if (bestTail >= 0) return bestTail + 1;

  for (let k = n - 1; k >= 0; k--) {
    if (isValid(bars[k])) return k + 1;
  }
  return n;
}

/** Find the nearest unbroken 2-left / 2-right swing barrier strictly ahead of the close. */
export function findNearestBarrier(
  bars: [number, number, number, number][],
  atr: number,
  side: 1 | -1,
): BarrierInfo | undefined {
  const n = bars.length;
  if (n < 5) return undefined;
  const entry = bars[n - 1][3];
  const atrSafe = Math.max(1e-9, atr);
  let bestBar = -1;
  let bestPrice = 0;
  let bestDist = Infinity;

  for (let i = 2; i < n - 2; i++) {
    const levelPx = side === 1 ? bars[i][1] : bars[i][2];
    const ahead = (levelPx - entry) * side;
    if (ahead <= 0) continue;

    const isLocalPivot =
      side === 1
        ? levelPx > Math.max(bars[i - 1][1], bars[i - 2][1]) &&
          bars.slice(i + 1).every((b) => b[1] <= levelPx) &&
          !(bars[i + 1][1] === levelPx && bars[i + 2][1] === levelPx)
        : levelPx < Math.min(bars[i - 1][2], bars[i - 2][2]) &&
          bars.slice(i + 1).every((b) => b[2] >= levelPx) &&
          !(bars[i + 1][2] === levelPx && bars[i + 2][2] === levelPx);

    if (!isLocalPivot) continue;
    if (ahead < bestDist) {
      bestDist = ahead;
      bestBar = i + 1;
      bestPrice = levelPx;
    }
  }

  if (bestBar < 0) return undefined;
  return {
    bar: bestBar,
    price: bestPrice,
    roomAtr: bestDist / atrSafe,
    label: side === 1 ? '上方波段阻力' : '下方波段支撑',
  };
}

function extremeInLookback(
  bars: [number, number, number, number][],
  lookback: number,
  side: 1 | -1,
): { bar: number; price: number } {
  const end = Math.max(1, bars.length - 1);
  const start = Math.max(0, end - lookback);
  let bestIdx = start;
  for (let k = start + 1; k < end; k++) {
    if (side === 1 ? bars[k][1] > bars[bestIdx][1] : bars[k][2] < bars[bestIdx][2]) {
      bestIdx = k;
    }
  }
  return { bar: bestIdx + 1, price: side === 1 ? bars[bestIdx][1] : bars[bestIdx][2] };
}

function collectLocalPivots(
  bars: [number, number, number, number][],
  side: 1 | -1,
): { bar: number; price: number }[] {
  const out: { bar: number; price: number }[] = [];
  for (let k = 2; k < bars.length - 3; k++) {
    const pxVal = side === 1 ? bars[k][1] : bars[k][2];
    const ok =
      side === 1
        ? pxVal > Math.max(bars[k - 1][1], bars[k - 2][1]) &&
          pxVal >= Math.max(bars[k + 1][1], bars[k + 2][1])
        : pxVal < Math.min(bars[k - 1][2], bars[k - 2][2]) &&
          pxVal <= Math.min(bars[k + 1][2], bars[k + 2][2]);
    if (ok) out.push({ bar: k + 1, price: pxVal });
  }
  return out;
}

function scanSliceUnmitigatedFvgs(
  bars: [number, number, number, number][],
): { top: number; bottom: number; side: 1 | -1; fromBar: number }[] {
  const res: { top: number; bottom: number; side: 1 | -1; fromBar: number }[] = [];
  const endLimit = bars.length - 2; // stop strictly before the current decision bar
  for (let k = 2; k < endLimit; k++) {
    const b0 = bars[k - 2];
    const b2 = bars[k];
    if (b2[2] > b0[1]) {
      const bot = b0[1];
      const top = b2[2];
      let mitigated = false;
      for (let j = k + 1; j < bars.length - 1; j++) {
        if (bars[j][3] < bot) {
          mitigated = true;
          break;
        }
      }
      if (!mitigated) res.push({ top, bottom: bot, side: 1, fromBar: k });
    } else if (b2[1] < b0[2]) {
      const top = b0[2];
      const bot = b2[1];
      let mitigated = false;
      for (let j = k + 1; j < bars.length - 1; j++) {
        if (bars[j][3] > top) {
          mitigated = true;
          break;
        }
      }
      if (!mitigated) res.push({ top, bottom: bot, side: -1, fromBar: k });
    }
  }
  return res.slice(-4);
}

/** Compute PWH/PWL and (on daily) PMH/PML strictly from bars <= anchorIdx. */
function computePriorPeriodMagnets(
  t: number[],
  h: number[],
  l: number[],
  anchorIdx: number,
  tfMinutes: number,
): { pwh?: number; pwl?: number; pmh?: number; pml?: number } {
  const curDay = Math.floor(t[anchorIdx] / 86400);
  const curWeek = Math.floor((curDay + 3) / 7);
  let targetWeek: number | null = null;
  let pwh = -Infinity;
  let pwl = Infinity;

  for (let k = anchorIdx - 1; k >= 0; k--) {
    const w = Math.floor((Math.floor(t[k] / 86400) + 3) / 7);
    if (w === curWeek) continue;
    if (targetWeek === null) targetWeek = w;
    if (w !== targetWeek) break;
    if (h[k] > pwh) pwh = h[k];
    if (l[k] < pwl) pwl = l[k];
  }

  let pmh = -Infinity;
  let pml = Infinity;
  if (tfMinutes >= 1440) {
    const curD = new Date(t[anchorIdx] * 1000);
    const curYm = curD.getUTCFullYear() * 12 + curD.getUTCMonth();
    let targetYm: number | null = null;
    for (let k = anchorIdx - 1; k >= 0; k--) {
      const d = new Date(t[k] * 1000);
      const ym = d.getUTCFullYear() * 12 + d.getUTCMonth();
      if (ym === curYm) continue;
      if (targetYm === null) targetYm = ym;
      if (ym !== targetYm) break;
      if (h[k] > pmh) pmh = h[k];
      if (l[k] < pml) pml = l[k];
    }
  }

  return {
    pwh: Number.isFinite(pwh) ? pwh : undefined,
    pwl: Number.isFinite(pwl) ? pwl : undefined,
    pmh: Number.isFinite(pmh) ? pmh : undefined,
    pml: Number.isFinite(pml) ? pml : undefined,
  };
}

function buildSweepLabel(kind?: PAEventKind, side: 1 | -1 = 1, hasExplicit = false): string {
  if (kind === 'ICT_LIQUIDITY_SWEEP') return side === 1 ? 'BSL 买方止损线' : 'SSL 卖方止损线';
  if (kind === 'FAILED_BREAKOUT_TRAP' || hasExplicit) return side === 1 ? '假上破边界' : '假下破边界';
  return side === 1 ? '前波段高点' : '前波段低点';
}

function buildConfluenceFactors(params: {
  bars: [number, number, number, number][];
  ema: number[];
  atrSafe: number;
  digits: number;
  primary: TrappedDiagnosis;
  hint?: SliceHint;
  sweepLevel?: SweepLevel;
  bullB?: BarrierInfo;
  bearB?: BarrierInfo;
  extra?: ExtraCausalContext;
}): {
  allFactors: ConfluenceFactor[];
  counterFactors: ConfluenceFactor[];
} {
  const { bars, ema, atrSafe, digits, primary, hint, sweepLevel, bullB, bearB, extra } = params;
  const n = bars.length;
  const last = bars[n - 1];
  const prev = bars[Math.max(0, n - 2)];
  const [lo, hi, lw, lc] = last;
  const rng = Math.max(1e-9, hi - lw);
  const twoHi = Math.max(hi, prev[1]);
  const twoLo = Math.min(lw, prev[2]);
  const emaLast = ema[n - 1] ?? lc;
  const emaSlopeUp = emaLast >= (ema[Math.max(0, n - 6)] ?? emaLast);

  const factors: ConfluenceFactor[] = [];
  const seenCatSide = new Set<string>();
  const addFactor = (f: ConfluenceFactor) => {
    const key = `${f.category}:${f.side}:${f.title.slice(0, 6)}`;
    if (seenCatSide.has(key)) return;
    seenCatSide.add(key);
    factors.push(f);
  };

  // 1. MAGNET (PWH/PWL, PMH/PML, PDH/PDL, dayOpen)
  const mags = extra?.magnets;
  if (mags) {
    const magCandidates: { label: string; short: string; pxVal?: number; naturalSide: 1 | -1 | 0 }[] = [
      { label: '上周高点 PWH', short: '上周高 PWH', pxVal: mags.pwh, naturalSide: -1 },
      { label: '上周低点 PWL', short: '上周低 PWL', pxVal: mags.pwl, naturalSide: 1 },
      { label: '上月高点 PMH', short: '上月高 PMH', pxVal: mags.pmh, naturalSide: -1 },
      { label: '上月低点 PML', short: '上月低 PML', pxVal: mags.pml, naturalSide: 1 },
      { label: '昨日高点 PDH', short: '昨日高 PDH', pxVal: mags.pdh, naturalSide: -1 },
      { label: '昨日低点 PDL', short: '昨日低 PDL', pxVal: mags.pdl, naturalSide: 1 },
      { label: '今日开盘价', short: '今开线', pxVal: mags.dayOpen, naturalSide: 0 },
    ];
    for (const mc of magCandidates) {
      if (mc.pxVal === undefined) continue;
      const dHi = Math.abs(twoHi - mc.pxVal);
      const dLo = Math.abs(twoLo - mc.pxVal);
      const dist = Math.min(dHi, dLo);
      const touched = twoHi >= mc.pxVal && twoLo <= mc.pxVal;
      if (!touched && dist > 0.45 * atrSafe) continue;

      const s: 1 | -1 =
        mc.naturalSide !== 0
          ? twoHi > mc.pxVal && lc < mc.pxVal
            ? -1
            : twoLo < mc.pxVal && lc > mc.pxVal
            ? 1
            : dHi < dLo
            ? -1
            : 1
          : lc >= mc.pxVal
          ? 1
          : -1;
      const swept = (s === -1 && twoHi > mc.pxVal && lc < mc.pxVal) || (s === 1 && twoLo < mc.pxVal && lc > mc.pxVal);
      addFactor({
        category: 'MAGNET',
        badge: '周/日磁力',
        title: swept ? `刺破${mc.label}后收回` : `贴近${mc.label}测试`,
        detail: `${mc.label}（${formatPrice(mc.pxVal, digits)}）聚集隔夜参考盘与期权/机构保护单，${
          swept ? '假破扫损后立刻收回，形成强拒斥锚点。' : '是高关注度水平磁力位。'
        }`,
        side: s,
        price: mc.pxVal,
        fromBar: Math.max(1, n - 18),
        lineLabel: mc.short,
      });
    }
  }

  // 2. MULTI_PUSH (3-push wedge or climax exhaustion)
  const wedgeKind = extra?.wedgeOrClimaxKind ?? (hint?.kind === 'WEDGE_THREE_PUSH' || hint?.kind === 'CLIMAX_EXHAUSTION' ? hint.kind : undefined);
  if (wedgeKind === 'WEDGE_THREE_PUSH') {
    const s: 1 | -1 = hint?.side === 1 ? 1 : -1;
    addFactor({
      category: 'MULTI_PUSH',
      badge: '三推衰竭',
      title: '三推楔形动能逐推收敛',
      detail: '连续三次向极值推进（Wedge），第三推斜率与留仓买/卖力衰减，早先建仓盘常借最后一推集中兑现。',
      side: s,
    });
  } else if (wedgeKind === 'CLIMAX_EXHAUSTION') {
    const s: 1 | -1 = hint?.side === 1 ? 1 : -1;
    addFactor({
      category: 'MULTI_PUSH',
      badge: '高潮衰竭',
      title: '远离均线的加速高潮',
      detail: '连续偏离均线后突发极端单根振幅，末班情绪追单常沦为早期持仓资金的获利了结出口。',
      side: s,
    });
  } else {
    const ups = extra?.priorSwingHighs?.slice(-3) ?? collectLocalPivots(bars, 1).slice(-3);
    const dns = extra?.priorSwingLows?.slice(-3) ?? collectLocalPivots(bars, -1).slice(-3);
    const recentUp = ups.length >= 2 && ups[ups.length - 1].price < twoHi;
    if (
      ups.length === 3 &&
      ups[1].price > ups[0].price &&
      ups[2].price > ups[1].price &&
      ups[2].price - ups[1].price <= (ups[1].price - ups[0].price) * 1.15 &&
      twoHi >= ups[2].price - 0.3 * atrSafe
    ) {
      addFactor({
        category: 'MULTI_PUSH',
        badge: '三推衰竭',
        title: '三推新高斜率衰减（广义楔形）',
        detail: `依次创出 ${formatPrice(ups[0].price, digits)} → ${formatPrice(ups[1].price, digits)} → ${formatPrice(ups[2].price, digits)} 三推高点，第三段超幅收窄，上方追多后劲渐衰。`,
        side: -1,
      });
    } else if (
      dns.length === 3 &&
      dns[1].price < dns[0].price &&
      dns[2].price < dns[1].price &&
      dns[1].price - dns[2].price <= (dns[0].price - dns[1].price) * 1.15 &&
      twoLo <= dns[2].price + 0.3 * atrSafe &&
      !recentUp
    ) {
      addFactor({
        category: 'MULTI_PUSH',
        badge: '三推衰竭',
        title: '三推新低跌幅衰减（广义楔形）',
        detail: `依次下探 ${formatPrice(dns[0].price, digits)} → ${formatPrice(dns[1].price, digits)} → ${formatPrice(dns[2].price, digits)} 三段抛压后下探收敛，空头继续追空动力下降。`,
        side: 1,
      });
    }
  }

  // 3. SECONDARY_TEST (DT/DB, H2/L2, MTR, or prior swing extreme match)
  const nearSwHi = (extra?.priorSwingHighs ?? collectLocalPivots(bars, 1).map((p) => ({
    price: p.price,
    barsAgo: n - p.bar,
    relBar: p.bar,
  })))
    .filter((sw) => sw.barsAgo >= 4 && Math.abs(twoHi - sw.price) <= 0.35 * atrSafe)
    .at(-1);

  const nearSwLo = (extra?.priorSwingLows ?? collectLocalPivots(bars, -1).map((p) => ({
    price: p.price,
    barsAgo: n - p.bar,
    relBar: p.bar,
  })))
    .filter((sw) => sw.barsAgo >= 4 && Math.abs(twoLo - sw.price) <= 0.35 * atrSafe)
    .at(-1);

  if ((extra?.hCount ?? 0) >= 2 || (hint?.kind === 'H2_L2_PB' && (hint?.side ?? 1) > 0)) {
    addFactor({
      category: 'SECONDARY_TEST',
      badge: '二次测试',
      title: 'H2 两段回调二次企稳',
      detail: '空头两次试图把趋势压翻均未成功，市场完成两段式消化并再度向上越过前 K 高点，顺势接力意愿明显增强。',
      side: 1,
    });
  } else if ((extra?.lCount ?? 0) >= 2 || (hint?.kind === 'H2_L2_PB' && (hint?.side ?? -1) < 0)) {
    addFactor({
      category: 'SECONDARY_TEST',
      badge: '二次测试',
      title: 'L2 两段反抽二次受阻',
      detail: '多头连续两次上攻均未夺回主导权，空头在二次高点附近重新压低价格，逼迫短线抄底盘止损。',
      side: -1,
    });
  } else if (nearSwHi && lc <= nearSwHi.price + 0.2 * atrSafe) {
    addFactor({
      category: 'SECONDARY_TEST',
      badge: '二次测试',
      title: `二次测试前波段高点（${nearSwHi.barsAgo} 根前）`,
      detail: `当前回到 ${nearSwHi.barsAgo} 根前的波段高点 ${formatPrice(nearSwHi.price, digits)} 一带再度遇阻（广义双顶测试），前高套牢抛压与二次摸顶空单叠加。`,
      side: -1,
      price: nearSwHi.price,
      fromBar: Math.max(1, nearSwHi.relBar),
      lineLabel: '前高双顶位',
    });
  } else if (nearSwLo && lc >= nearSwLo.price - 0.2 * atrSafe) {
    addFactor({
      category: 'SECONDARY_TEST',
      badge: '二次测试',
      title: `二次测试前波段低点（${nearSwLo.barsAgo} 根前）`,
      detail: `下探到 ${nearSwLo.barsAgo} 根前的波段低点 ${formatPrice(nearSwLo.price, digits)} 附近企稳收回（广义双底测试），二次下探未破令空头止盈、低吸买盘集中。`,
      side: 1,
      price: nearSwLo.price,
      fromBar: Math.max(1, nearSwLo.relBar),
      lineLabel: '前低双底位',
    });
  }

  // 4. SWING_WALL (unclosed breakout gap or explicit range boundary)
  const hitGap = extra?.unclosedGaps?.find(
    (g) => g.level >= twoLo - 0.35 * atrSafe && g.level <= twoHi + 0.35 * atrSafe,
  );
  if (hitGap) {
    addFactor({
      category: 'SWING_WALL',
      badge: '突破缺口',
      title: hitGap.side > 0 ? '回踩未补突破支撑缺口' : '反抽未补下破压力缺口',
      detail: `价格回测未关闭的突破参考线 ${formatPrice(hitGap.level, digits)}（${
        hitGap.side > 0 ? '原阻力转支撑' : '原支撑转阻力'
      }），此前踏空机构的防守限价单与止损单集中守在这里。`,
      side: hitGap.side,
      price: hitGap.level,
      fromBar: Math.max(1, hitGap.fromBar),
      lineLabel: hitGap.side > 0 ? '未补多缺口' : '未补空缺口',
    });
  } else if (hint?.boundary !== undefined && Math.abs(lc - hint.boundary) <= 0.6 * atrSafe) {
    const s: 1 | -1 = lc >= hint.boundary ? 1 : -1;
    addFactor({
      category: 'SWING_WALL',
      badge: '波段边界',
      title: `紧贴结构箱体边界（${formatPrice(hint.boundary, digits)}）`,
      detail: `多空此前围绕 ${formatPrice(hint.boundary, digits)} 反复换手，当前刺破并收回将边界外侧追单变成直接对手燃料。`,
      side: s,
    });
  } else if (sweepLevel && Math.abs(lc - sweepLevel.price) <= 0.5 * atrSafe) {
    addFactor({
      category: 'SWING_WALL',
      badge: '波段墙',
      title: `${sweepLevel.label}（${formatPrice(sweepLevel.price, digits)}）被回收`,
      detail: `明确越过近期摆动极值后再被实体拉回，证明墙外没有连续买盘/卖盘承接。`,
      side: sweepLevel.side === 1 ? -1 : 1,
    });
  }

  // 5. MA_TRENDLINE (200 EMA institutional wall, 20 EMA, unbroken TL, or MTR combo)
  const ema200 = extra?.ema200;
  const nearEma200 = ema200 !== undefined && ema200 > 0 && twoHi >= ema200 - 0.4 * atrSafe && twoLo <= ema200 + 0.4 * atrSafe;
  const nearTl = extra?.activeTrendlines?.find(
    (tl) => tl.projPrice >= twoLo - 0.35 * atrSafe && tl.projPrice <= twoHi + 0.35 * atrSafe,
  );
  const hasMtrCombo =
    extra?.recentEventKinds?.has('TRENDLINE_BREAK') || extra?.recentEventKinds?.has('EMA_GAP_BAR');

  if (nearEma200 && ema200) {
    const s: 1 | -1 = lc >= ema200 ? 1 : -1;
    addFactor({
      category: 'MA_TRENDLINE',
      badge: '200 均线',
      title: s === 1 ? '回踩 200 EMA 大均线防线' : '反抽受阻于 200 EMA 压制',
      detail: `价格恰好打到跨级别程序化基金高度盯防的 200 EMA（${formatPrice(ema200, digits)}），常吸引更高周期限价盘同步出手。`,
      side: s,
      price: ema200,
      fromBar: Math.max(1, n - 15),
      lineLabel: '200 EMA',
    });
  }
  if (nearTl) {
    addFactor({
      category: 'MA_TRENDLINE',
      badge: '趋势线',
      title: nearTl.side === 1 ? '回触上升趋势线支撑' : '反抽触及下降趋势线压制',
      detail: `此处恰好重合近期未破的动态趋势线（${formatPrice(nearTl.projPrice, digits)}），顺势算法单常在此自动触发。`,
      side: nearTl.side,
      price: nearTl.projPrice,
      fromBar: Math.max(1, nearTl.fromBar),
      lineLabel: nearTl.side === 1 ? '支撑趋势线' : '压力趋势线',
    });
  }
  if (twoHi >= emaLast - 0.25 * atrSafe && twoLo <= emaLast + 0.25 * atrSafe && (emaSlopeUp ? lc >= emaLast : lc <= emaLast)) {
    const s: 1 | -1 = emaSlopeUp ? 1 : -1;
    addFactor({
      category: 'MA_TRENDLINE',
      badge: '20 EMA',
      title: s === 1 ? '回靠上升 20 EMA 动态支撑' : '反抽受阻于下行 20 EMA',
      detail: `价格贴合 20 EMA（${formatPrice(emaLast, digits)}）且收盘站回趋势一侧，顺势机构常用均线当作回调加仓坐标。`,
      side: s,
    });
  }

  if (hasMtrCombo && (nearSwHi || nearSwLo || primary === 'BULLS_TRAPPED' || primary === 'BEARS_TRAPPED')) {
    const s: 1 | -1 = primary === 'BEARS_TRAPPED' || Boolean(nearSwLo) ? 1 : -1;
    addFactor({
      category: 'MA_TRENDLINE',
      badge: '破线前置',
      title: '先破趋势线 / 均线缺口已出现（MTR 双重投票）',
      detail: '左侧逆势方已经证明过一次能打穿斜率防线或收出均线缺口 K，因此当前二次极值测试绝非单根盲目摸顶抄底。',
      side: s,
    });
  }

  // 6. MEASURED_MOVE (MM 1:1 target reached OR range extreme)
  const hitMm = extra?.mmTargets?.find(
    (mm) => mm.targetPx >= twoLo - 0.45 * atrSafe && mm.targetPx <= twoHi + 0.45 * atrSafe,
  );
  if (hitMm) {
    const defSide: 1 | -1 = hitMm.side === 1 ? -1 : 1; // arriving at bull MM target -> profit taking & bear limit resistance
    addFactor({
      category: 'MEASURED_MOVE',
      badge: '等距到位',
      title: `AB=CD 等距目标（${formatPrice(hitMm.targetPx, digits)}）到位`,
      detail: `前期推进的 1:1 等距测算目标（Measured Move）已兑现，大量顺势波段单在此集中挂限价止盈，引发强力对冲回补。`,
      side: defSide,
      price: hitMm.targetPx,
      fromBar: Math.max(1, hitMm.fromBar),
      lineLabel: 'MM 1:1 目标',
    });
  } else {
    const rangeTop = Math.max(...bars.map((r) => r[1]));
    const rangeBot = Math.min(...bars.map((r) => r[2]));
    const loc = rangeTop > rangeBot ? (lc - rangeBot) / (rangeTop - rangeBot) : 0.5;
    if (loc >= 0.85) {
      addFactor({
        category: 'MEASURED_MOVE',
        badge: '区间上沿',
        title: `处于近 ${n} 根最高位区（上 ${Math.round(loc * 100)}% 极值带）`,
        detail: '已经处在可见波段的顶部 15% 边缘区域，上方追多空间往往受限且止损分母变大，天然吸引高位兑现盘。',
        side: -1,
      });
    } else if (loc <= 0.15) {
      addFactor({
        category: 'MEASURED_MOVE',
        badge: '区间下沿',
        title: `处于近 ${n} 根最低位区（下 ${Math.round(loc * 100)}% 极值带）`,
        detail: '已回落至可见波段底部 15% 极值带，下方止损空间清晰、向上回归中轴赔率明显优于追空。',
        side: 1,
      });
    }
  }

  // 7. FVG_GAP (unmitigated imbalance / measuring gap)
  const fvgs = extra?.activeFvgs ?? scanSliceUnmitigatedFvgs(bars).map((z) => ({ ...z, isMeasuringGap: false }));
  const hitFvg = fvgs.find(
    (z) => z.bottom <= twoHi + 0.15 * atrSafe && z.top >= twoLo - 0.15 * atrSafe,
  );
  if (hitFvg) {
    addFactor({
      category: 'FVG_GAP',
      badge: '失衡缺口',
      title: hitFvg.side > 0 ? '回测未回补看涨 FVG / 测量缺口' : '反抽未回补看跌 FVG / 测量缺口',
      detail: `第 ${hitFvg.fromBar} 根附近强位移留下的空白失衡带（${formatPrice(hitFvg.bottom, digits)}–${formatPrice(hitFvg.top, digits)}）尚存，踏空顺势限价盘在此守候承接。`,
      side: hitFvg.side,
    });
  }

  // 8. BAR_TRAP (bar-level price action trap / rejection / displacement trigger)
  const upperWick = (hi - Math.max(lo, lc)) / rng;
  const lowerWick = (Math.min(lo, lc) - lw) / rng;
  if (primary === 'BULLS_TRAPPED' || upperWick >= 0.42) {
    addFactor({
      category: 'BAR_TRAP',
      badge: '套牢燃料',
      title: upperWick >= 0.42 ? `长上影拒绝（上影 ${Math.round(upperWick * 100)}%）锁死追高盘` : '强反收把高位突破买单锁入浮亏',
      detail: 'K 线语言将静态阻力位转化为了动态订单流陷阱——刚刚在高位成交的买单此刻全部浮亏，回抽难过成本时被迫砍仓助跌。',
      side: -1,
    });
  } else if (primary === 'BEARS_TRAPPED' || lowerWick >= 0.42) {
    addFactor({
      category: 'BAR_TRAP',
      badge: '套牢燃料',
      title: lowerWick >= 0.42 ? `长下影强收（下影 ${Math.round(lowerWick * 100)}%）逼空拉回` : '强收复把低位跌破空单锁入浮亏',
      detail: '低位追空止损单被瞬间扫出后价格重回上方，被迫回补的买单与抄底限价盘形成共振。',
      side: 1,
    });
  } else if (primary === 'TREND_PRESSURE') {
    const dir: 1 | -1 = lc >= emaLast ? 1 : -1;
    addFactor({
      category: 'BAR_TRAP',
      badge: '实体位移',
      title: `饱满收盘体现${dir === 1 ? '多头' : '空头'}紧迫位移`,
      detail: `实体比例与收盘站位显示主动市价单直接吞掉对侧挂单，不愿给逆势方舒适的保本逃生价。`,
      side: dir,
    });
  }

  // Counter-factors (honest headwinds & risks!)
  const counterFactors: ConfluenceFactor[] = [];
  const expDir: 1 | -1 | 0 =
    primary === 'BULLS_TRAPPED' ? -1 : primary === 'BEARS_TRAPPED' ? 1 : primary === 'TREND_PRESSURE' ? (lc >= emaLast ? 1 : -1) : 0;

  if (expDir === 1 && bullB && bullB.roomAtr < 0.85) {
    counterFactors.push({
      category: 'SWING_WALL',
      badge: '空间制约',
      title: `上方障碍过近（#${bullB.bar} · ${bullB.roomAtr.toFixed(2)} ATR）`,
      detail: `虽然多方有防御或反击线索，但距上方前高阻力仅 ${bullB.roomAtr.toFixed(2)} ATR，直接追高赔率易被挤压。`,
      side: -1,
    });
  } else if (expDir === -1 && bearB && bearB.roomAtr < 0.85) {
    counterFactors.push({
      category: 'SWING_WALL',
      badge: '空间制约',
      title: `下方支撑过近（#${bearB.bar} · ${bearB.roomAtr.toFixed(2)} ATR）`,
      detail: `虽有空头阻击线索，但下方前低支撑距离仅 ${bearB.roomAtr.toFixed(2)} ATR，可能很快遇到买盘兜底或演变为区间。`,
      side: 1,
    });
  }

  const regime = extra?.regime;
  if (expDir !== 0 && regime !== undefined) {
    const tightAgainst = Math.abs(regime) <= 3 && expDir * regime <= -2;
    if (tightAgainst) {
      counterFactors.push({
        category: 'MA_TRENDLINE',
        badge: '逆大势警告',
        title: `左侧处于${regime > 0 ? '紧密多头' : '紧密空头'}单边通道`,
        detail: `紧密通道是高周期的连续单边推力，未先破趋势线与二次测试前，逆势首脚极易沦为顺势旗形后再续跌/续涨。`,
        side: expDir === 1 ? -1 : 1,
      });
    }
  }

  return { allFactors: factors, counterFactors };
}

function finalizeConfluenceSynthesis(params: {
  primary: TrappedDiagnosis;
  trappedZone?: TrappedZone;
  sweepLevel?: SweepLevel;
  atrSafe: number;
  allFactors: ConfluenceFactor[];
  counterFactors: ConfluenceFactor[];
  fallbackBrooks: string;
  fallbackLiquidity: string;
  bullB?: BarrierInfo;
  bearB?: BarrierInfo;
}): {
  defendingSide: 1 | -1 | 0;
  confluenceCount: number;
  confluenceHeadline: string;
  confluenceFactors: ConfluenceFactor[];
  confluenceLines: ConfluenceLine[];
  brooksNote: string;
  liquidityNote: string;
} {
  const {
    primary,
    trappedZone,
    sweepLevel,
    atrSafe,
    allFactors,
    counterFactors,
    fallbackBrooks,
    fallbackLiquidity,
    bullB,
    bearB,
  } = params;

  const defendingSide: 1 | -1 | 0 =
    primary === 'BEARS_TRAPPED'
      ? 1
      : primary === 'BULLS_TRAPPED'
      ? -1
      : primary === 'TREND_PRESSURE' && trappedZone
      ? (trappedZone.trappedSide === 1 ? -1 : 1)
      : 0;

  // Merge related factor families and overlapping price levels (< 0.25 ATR)
  // so the same support/resistance region is never double-counted as artificial confluence.
  const deduplicateFactors = (items: ConfluenceFactor[]): ConfluenceFactor[] => {
    const kept: ConfluenceFactor[] = [];
    const familyOf = (f: ConfluenceFactor): string =>
      f.category === 'MULTI_PUSH' || f.category === 'SECONDARY_TEST'
        ? 'STRUCTURE'
        : f.category === 'SWING_WALL' || f.category === 'FVG_GAP'
        ? 'BOUNDARY'
        : f.category;
    for (const f of items) {
      const duplicate = kept.some(
        (existing) =>
          existing.side === f.side &&
          (familyOf(existing) === familyOf(f) ||
            (f.price !== undefined &&
              existing.price !== undefined &&
              Math.abs(f.price - existing.price) < 0.25 * atrSafe)),
      );
      if (!duplicate) kept.push(f);
    }
    return kept;
  };

  let chosen: ConfluenceFactor[];
  let confluenceCount: number;
  if (defendingSide !== 0) {
    const alignedUnique = deduplicateFactors(allFactors.filter((f) => f.side === defendingSide));
    chosen = alignedUnique.slice(0, 6);
    if (chosen.length === 0) {
      chosen = deduplicateFactors(allFactors).slice(0, 2);
    }
    confluenceCount = alignedUnique.length;
    const opposingUnique = deduplicateFactors([
      ...counterFactors,
      ...allFactors.filter((f) => f.side === -defendingSide),
    ]);
    counterFactors.splice(0, counterFactors.length, ...opposingUnique.slice(0, 4));
  } else {
    chosen = deduplicateFactors(allFactors).slice(0, 3);
    confluenceCount = 0;
  }

  let confluenceHeadline: string;
  if (defendingSide === 1) {
    confluenceHeadline =
      confluenceCount >= 3
        ? `${confluenceCount} 类买方线索叠合 · 观察下方承接与跟进`
        : confluenceCount === 2
        ? '2 类买方线索呼应 · 存在支撑仍须看跟进'
        : '仅 1 类孤立线索 · 缺乏多维度叠合，谨防下破';
  } else if (defendingSide === -1) {
    confluenceHeadline =
      confluenceCount >= 3
        ? `${confluenceCount} 类卖方线索叠合 · 观察上方遇阻与跟进`
        : confluenceCount === 2
        ? '2 类卖方线索呼应 · 上方遇阻仍须防再试'
        : '仅 1 类孤立线索 · 缺乏多维度叠合，谨防上破';
  } else {
    confluenceHeadline = '多空线索分散 / 铁丝网均衡 · 等待脱离区间后再定';
  }

  // Extract up to 2 deduplicated visual reference lines on the canvas
  const usedPrices: number[] = [];
  if (sweepLevel) usedPrices.push(sweepLevel.price);
  const confluenceLines: ConfluenceLine[] = [];
  for (const f of chosen) {
    if (f.price === undefined || !f.lineLabel) continue;
    if (usedPrices.some((p) => Math.abs(p - f.price!) < 0.25 * atrSafe)) continue;
    usedPrices.push(f.price);
    confluenceLines.push({
      price: f.price,
      fromBar: f.fromBar ?? 1,
      label: f.lineLabel,
      tone:
        f.category === 'MAGNET' || f.category === 'MEASURED_MOVE'
          ? 'accent'
          : f.category === 'FVG_GAP'
          ? 'ict'
          : f.side === 1
          ? 'bull'
          : 'bear',
    });
    if (confluenceLines.length >= 2) break;
  }

  // Synthesize rich natural summary referencing actual stacked factors
  const factorNames = chosen.map((f) => `「${f.badge}」`).join(' + ');
  const relevantBarrier = defendingSide === 1 ? bullB : defendingSide === -1 ? bearB : undefined;
  const barrierText = relevantBarrier
    ? `距离下一道${relevantBarrier.label}（#${relevantBarrier.bar}）约 ${relevantBarrier.roomAtr.toFixed(1)} ATR。`
    : '前方图内暂未见到近处显性波段阻碍。';

  const brooksNote =
    confluenceCount >= 2 && defendingSide !== 0
      ? `此处共有 ${factorNames} 等 ${confluenceCount} 类同向结构线索叠合（注：仅基于 OHLC 价格推演假设，实际挂单与持仓不可见）：${fallbackBrooks}`
      : fallbackBrooks;

  const liquidityNote =
    confluenceCount >= 2 && defendingSide !== 0
      ? `${fallbackLiquidity}（${barrierText}${counterFactors.length ? ` 另注意：${counterFactors[0].title}` : ''}）`
      : fallbackLiquidity;

  return {
    defendingSide,
    confluenceCount,
    confluenceHeadline,
    confluenceFactors: chosen,
    confluenceLines,
    brooksNote,
    liquidityNote,
  };
}

/**
 * Strictly causal analysis of trapped traders + multi-factor structural confluence using ONLY pre-cut data.
 */
export function analyzeSliceOrderFlow(
  bars: [number, number, number, number][],
  ema: number[],
  atr: number,
  digits = 2,
  hint?: SliceHint,
  extra?: ExtraCausalContext,
): OrderFlowAnatomy {
  const n = bars.length;
  const last = bars[n - 1];
  const prev = bars[Math.max(0, n - 2)];
  const atrSafe = Math.max(1e-9, atr);
  const [lo, hi, lw, lc] = last;
  const rng = Math.max(1e-9, hi - lw);
  const emaLast = ema[n - 1] ?? lc;
  const upperWick = (hi - Math.max(lo, lc)) / rng;
  const lowerWick = (Math.min(lo, lc) - lw) / rng;

  const priorHi = extremeInLookback(bars, 15, 1);
  const priorLo = extremeInLookback(bars, 15, -1);
  const bullB = findNearestBarrier(bars, atrSafe, 1);
  const bearB = findNearestBarrier(bars, atrSafe, -1);
  const defaultLongStopBar = findDefaultStopBar(bars, 1);
  const defaultShortStopBar = findDefaultStopBar(bars, -1);

  const kind = hint?.kind;
  const label = hint?.label;
  const hintSide = hint?.side === 1 || hint?.side === -1 ? (hint.side as 1 | -1) : undefined;
  const explicitBoundary = hint?.boundary ?? hint?.auxPrice;

  let primary: TrappedDiagnosis = 'BALANCED_NO_TRAP';
  let acceptable: TrappedDiagnosis[] = ['BALANCED_NO_TRAP'];
  let sweepLevel: SweepLevel | undefined;
  let trappedZone: TrappedZone | undefined;
  let fallbackBrooks = '';
  let fallbackLiquidity = '';

  // Classify primary diagnosis & trapped zone strictly causally
  if (kind && TRAP_REVERSAL_KINDS.has(kind)) {
    const revSide: 1 | -1 = hintSide ?? (lc >= lo ? 1 : -1);
    const trappedSide: 1 | -1 = revSide === 1 ? -1 : 1;
    primary = trappedSide === 1 ? 'BULLS_TRAPPED' : 'BEARS_TRAPPED';
    acceptable =
      kind === 'WEDGE_THREE_PUSH' || kind === 'CLIMAX_EXHAUSTION' || kind === 'MTR_SETUP'
        ? [primary, 'TREND_PRESSURE']
        : kind === 'BREAKOUT_FT_WEAK'
        ? [primary, 'BALANCED_NO_TRAP']
        : [primary];

    const recentTail = bars.slice(Math.max(0, n - 3));
    const tailHi = Math.max(...recentTail.map((b) => b[1]));
    const tailLo = Math.min(...recentTail.map((b) => b[2]));
    const sweepPx = explicitBoundary ?? (trappedSide === 1 ? priorHi.price : priorLo.price);
    const sweepFrom =
      explicitBoundary !== undefined ? Math.max(1, n - 12) : trappedSide === 1 ? priorHi.bar : priorLo.bar;
    const bandTop =
      trappedSide === 1
        ? tailHi
        : Math.min(Math.max(lo, lc), Math.max(sweepPx, Math.min(lo, lc) + 0.35 * atrSafe));
    const bandBot =
      trappedSide === 1
        ? Math.max(Math.min(lo, lc), Math.min(sweepPx, Math.max(lo, lc) - 0.35 * atrSafe))
        : tailLo;

    sweepLevel = {
      price: sweepPx,
      fromBar: sweepFrom,
      label: buildSweepLabel(kind, trappedSide, explicitBoundary !== undefined),
      side: trappedSide,
    };
    trappedZone = {
      fromBar: Math.max(1, n - 2),
      pTop: Math.max(bandTop, bandBot),
      pBot: Math.min(bandTop, bandBot),
      label: trappedSide === 1 ? '多头被套成本带' : '空头被套成本带',
      tone: trappedSide === 1 ? 'bear' : 'bull',
      trappedSide,
    };
    fallbackBrooks = `${label ? `「${label}」` : ''}把冲过 ${formatPrice(sweepPx, digits)} 的追单盘困入浮亏，若后续回抽不过成本或跌破防守位，平仓盘会加速释放${trappedSide === 1 ? '抛压' : '买盘'}。`;
    fallbackLiquidity = `${trappedSide === 1 ? '上方前高' : '下方前低'}止损与追单流动性刚被刺破回收，重点盯住反方向位移跟进。`;
  } else if (kind && TREND_SQUEEZE_KINDS.has(kind)) {
    const dir: 1 | -1 = hintSide ?? (lc >= emaLast ? 1 : -1);
    const trappedSide: 1 | -1 = dir === 1 ? -1 : 1;
    primary = 'TREND_PRESSURE';
    acceptable =
      kind === 'H2_L2_PB' || kind === 'H1_L1_PB' || kind === 'OPENING_MAGNET_TEST'
        ? ['TREND_PRESSURE', dir === 1 ? 'BEARS_TRAPPED' : 'BULLS_TRAPPED']
        : ['TREND_PRESSURE'];

    const refLevel = explicitBoundary ?? (dir === 1 ? priorHi.price : priorLo.price);
    const pTop = dir === 1 ? Math.max(lo, lc) : hi;
    const pBot = dir === 1 ? lw : Math.min(lo, lc);

    if (explicitBoundary !== undefined) {
      sweepLevel = {
        price: refLevel,
        fromBar: Math.max(1, n - 12),
        label: dir === 1 ? '突破参考边界' : '下破参考边界',
        side: dir,
      };
    }
    trappedZone = {
      fromBar: Math.max(1, n - 1),
      pTop: Math.max(pTop, pBot),
      pBot: Math.min(pTop, pBot),
      label: dir === 1 ? '空头防守溃退带' : '多头防守溃退带',
      tone: dir === 1 ? 'bull' : 'bear',
      trappedSide,
    };
    fallbackBrooks = `${label ? `「${label}」` : '当前推进'}由${dir === 1 ? '多头' : '空头'}挤压逆势防线，小回抽常成为对手保本逃命而非反转起点。`;
    fallbackLiquidity = `实体沿主方向挤压推进，未回补缺口与均线成为动态承接带。`;
  } else if (kind === 'TIGHT_TR_BARBWIRE') {
    primary = 'BALANCED_NO_TRAP';
    acceptable = ['BALANCED_NO_TRAP'];
    fallbackBrooks = '铁丝网 / 紧密重叠区：多空 K 线反复咬合在 20 EMA 附近，双边都未把对手逼到绝境，观望是最省钱的决策。';
    fallbackLiquidity = '窄区间内微小极值突破极易立即回归中轴，须等大实体彻底脱离后再看。';
  } else {
    const twoHi = Math.max(hi, prev[1]);
    const twoLo = Math.min(lw, prev[2]);
    const twoBody = lc - prev[0];

    if (twoHi > priorHi.price && lc < priorHi.price && (upperWick >= 0.38 || lc < lo)) {
      primary = 'BULLS_TRAPPED';
      acceptable = ['BULLS_TRAPPED', 'BALANCED_NO_TRAP'];
      sweepLevel = { price: priorHi.price, fromBar: priorHi.bar, label: '前高参考线', side: 1 };
      trappedZone = {
        fromBar: Math.max(1, n - 1),
        pTop: twoHi,
        pBot: Math.max(lc, priorHi.price - 0.15 * atrSafe),
        label: '上方追多浮亏带',
        tone: 'bear',
        trappedSide: 1,
      };
      fallbackBrooks = `末两根冲过前高 #${priorHi.bar} 后收回，上方追多单暂陷浮亏。`;
      fallbackLiquidity = '前高上方流动性刚经过试探收回，看后续能否跟出阴线脱离。';
    } else if (twoLo < priorLo.price && lc > priorLo.price && (lowerWick >= 0.38 || lc > lo)) {
      primary = 'BEARS_TRAPPED';
      acceptable = ['BEARS_TRAPPED', 'BALANCED_NO_TRAP'];
      sweepLevel = { price: priorLo.price, fromBar: priorLo.bar, label: '前低参考线', side: -1 };
      trappedZone = {
        fromBar: Math.max(1, n - 1),
        pTop: Math.min(lc, priorLo.price + 0.15 * atrSafe),
        pBot: twoLo,
        label: '下方追空浮亏带',
        tone: 'bull',
        trappedSide: -1,
      };
      fallbackBrooks = `末两根刺破前低 #${priorLo.bar} 后收回，下方追空者暂陷浮亏。`;
      fallbackLiquidity = '前低下方流动性被清扫收回，观察多头能否带实体离开底部重叠。';
    } else if (Math.abs(twoBody) >= 1.15 * atrSafe && (twoBody > 0 ? lc > emaLast && lc > lo : lc < emaLast && lc < lo)) {
      const dir: 1 | -1 = twoBody > 0 ? 1 : -1;
      primary = 'TREND_PRESSURE';
      acceptable = ['TREND_PRESSURE'];
      trappedZone = {
        fromBar: Math.max(1, n - 1),
        pTop: dir === 1 ? Math.max(lo, lc) : hi,
        pBot: dir === 1 ? lw : Math.min(lo, lc),
        label: dir === 1 ? '推力起涨带' : '推力起跌带',
        tone: dir === 1 ? 'bull' : 'bear',
        trappedSide: dir === 1 ? -1 : 1,
      };
      fallbackBrooks = `近两根走出 ${Math.abs(twoBody / atrSafe).toFixed(1)}×ATR 的净推进并站稳 EMA20 ${dir === 1 ? '上方' : '下方'}。`;
      fallbackLiquidity = '实体动量正在挤压对侧防线。';
    } else {
      primary = 'BALANCED_NO_TRAP';
      acceptable = ['BALANCED_NO_TRAP'];
      fallbackBrooks = '常规过渡或均衡拉锯时刻：双方都尚未被逼出集中止损燃料，学会空仓能避开大部分手痒损耗。';
      fallbackLiquidity = `当前靠近均值拉锯，上下最近结构参考分别在 #${bullB?.bar ?? priorHi.bar} 与 #${bearB?.bar ?? priorLo.bar}。`;
    }
  }

  const { allFactors, counterFactors } = buildConfluenceFactors({
    bars,
    ema,
    atrSafe,
    digits,
    primary,
    hint,
    sweepLevel,
    bullB,
    bearB,
    extra,
  });

  const synth = finalizeConfluenceSynthesis({
    primary,
    trappedZone,
    sweepLevel,
    atrSafe,
    allFactors,
    counterFactors,
    fallbackBrooks,
    fallbackLiquidity,
    bullB,
    bearB,
  });

  return {
    primary,
    acceptable,
    eventLabel: label,
    eventKind: kind,
    sweepLevel,
    trappedZone,
    nearestBullBarrier: bullB,
    nearestBearBarrier: bearB,
    confluenceHeadline: synth.confluenceHeadline,
    confluenceCount: synth.confluenceCount,
    defendingSide: synth.defendingSide,
    confluenceFactors: synth.confluenceFactors,
    counterFactors,
    confluenceLines: synth.confluenceLines,
    brooksNote: synth.brooksNote,
    liquidityNote: synth.liquidityNote,
    defaultLongStopBar,
    defaultShortStopBar,
  };
}

/** Strictly causal wrapper for single-chart markets (`anchorIdx` is cut bar index). */
export function analyzeMarketOrderFlow(data: PAMarketBundle, anchorIdx: number): OrderFlowAnatomy {
  const start = Math.max(0, anchorIdx - HISTORY + 1);
  const bars: [number, number, number, number][] = [];
  const ema: number[] = [];
  for (let k = start; k <= anchorIdx; k++) {
    bars.push([data.bars.o[k], data.bars.h[k], data.bars.l[k], data.bars.c[k]]);
    ema.push(data.bars.ema20[k]);
  }
  const b = data.bars;
  const atr = b.atr[anchorIdx];
  const atrSafe = Math.max(1e-9, atr);

  let bestEv: PAEvent | undefined;
  const recentEventKinds = new Set<PAEventKind>();
  let wedgeOrClimaxKind: 'WEDGE_THREE_PUSH' | 'CLIMAX_EXHAUSTION' | undefined;

  for (const ev of data.events) {
    if (ev.confirmIdx > anchorIdx) break;
    if (ev.confirmIdx >= anchorIdx - 12) recentEventKinds.add(ev.kind);
    if (ev.confirmIdx >= anchorIdx - 6 && (ev.kind === 'WEDGE_THREE_PUSH' || ev.kind === 'CLIMAX_EXHAUSTION')) {
      wedgeOrClimaxKind = ev.kind;
    }
    if (ev.confirmIdx < anchorIdx - 1) continue;
    if (
      !bestEv ||
      ev.confirmIdx > bestEv.confirmIdx ||
      (ev.confirmIdx === bestEv.confirmIdx &&
        Number(CONFLICT_EVENT_KINDS.has(ev.kind)) >= Number(CONFLICT_EVENT_KINDS.has(bestEv.kind)))
    ) {
      bestEv = ev;
    }
  }

  // Strictly causal magnets: compute PWH/PWL/PMH/PML from <= anchorIdx + latest magnet started <= anchorIdx
  const periodMags = computePriorPeriodMagnets(b.t, b.h, b.l, anchorIdx, data.meta.tfMinutes);
  let dayMag: PAMarketBundle['magnets'][number] | undefined;
  for (const m of data.magnets) {
    if (m.startIdx > anchorIdx) break;
    dayMag = m;
  }

  // Strictly causal confirmed swings <= anchorIdx
  const priorSwingHighs: { price: number; barsAgo: number; relBar: number }[] = [];
  const priorSwingLows: { price: number; barsAgo: number; relBar: number }[] = [];
  for (const sw of data.swings) {
    if (sw.confirmIdx > anchorIdx) break;
    if (sw.barIdx < anchorIdx - 120) continue;
    const rec = {
      price: sw.price,
      barsAgo: anchorIdx - sw.barIdx,
      relBar: Math.max(1, sw.barIdx - start + 1),
    };
    if (sw.isHigh) priorSwingHighs.push(rec);
    else priorSwingLows.push(rec);
  }

  // Strictly causal unbroken trendlines confirmed <= anchorIdx (verify unbroken on bars <= anchorIdx - 1 without trusting tl.endIdx!)
  const activeTrendlines: { side: 1 | -1; projPrice: number; fromBar: number }[] = [];
  for (const tl of data.trendlines) {
    if (tl.confirmIdx > anchorIdx) break;
    if (anchorIdx - tl.confirmIdx > 80) continue;
    const dx = Math.max(1, tl.x2 - tl.x1);
    const slope = (tl.y2 - tl.y1) / dx;
    let unbroken = true;
    for (let k = Math.max(tl.x2 + 1, tl.confirmIdx); k < anchorIdx; k++) {
      const pLine = tl.y1 + slope * (k - tl.x1);
      if (tl.side === 1 ? b.c[k] < pLine - 0.15 * atrSafe : b.c[k] > pLine + 0.15 * atrSafe) {
        unbroken = false;
        break;
      }
    }
    if (unbroken) {
      activeTrendlines.push({
        side: tl.side,
        projPrice: tl.y1 + slope * (anchorIdx - tl.x1),
        fromBar: Math.max(1, tl.x2 - start + 1),
      });
    }
  }

  // Strictly causal unclosed master gaps (verified unclosed strictly on bars <= anchorIdx - 1)
  const unclosedGaps: { level: number; side: 1 | -1; fromBar: number }[] = [];
  for (const g of data.master?.gaps ?? []) {
    if (g.createdIdx > anchorIdx) break;
    if (anchorIdx - g.createdIdx > 90) continue;
    let closed = false;
    for (let k = g.createdIdx + 1; k < anchorIdx; k++) {
      if (g.side === 1 ? b.c[k] < g.bodyLevel : b.c[k] > g.bodyLevel) {
        closed = true;
        break;
      }
    }
    if (!closed) {
      unclosedGaps.push({
        level: g.level,
        side: g.side,
        fromBar: Math.max(1, g.createdIdx - start + 1),
      });
    }
  }

  // Strictly causal unmitigated FVGs (verified purely on bars <= anchorIdx - 1 without trusting f.endIdx / mitigatedIdx!)
  const activeFvgs: { top: number; bottom: number; side: 1 | -1; fromBar: number; isMeasuringGap: boolean }[] = [];
  for (const f of data.fvgs) {
    if (f.confirmIdx > anchorIdx) break;
    if (anchorIdx - f.confirmIdx > 60) continue;
    let mitigated = false;
    for (let k = f.confirmIdx + 1; k < anchorIdx; k++) {
      if (f.side === 1 ? b.c[k] < f.bottom : b.c[k] > f.top) {
        mitigated = true;
        break;
      }
    }
    if (!mitigated) {
      activeFvgs.push({
        top: f.top,
        bottom: f.bottom,
        side: f.side,
        fromBar: Math.max(1, f.startIdx - start + 1),
        isMeasuringGap: f.isMeasuringGap,
      });
    }
  }

  // Strictly causal AB=CD measured move targets confirmed <= anchorIdx
  const mmTargets: { targetPx: number; side: 1 | -1; fromBar: number }[] = [];
  for (const mm of data.measuredMoves) {
    if (mm.confirmIdx > anchorIdx) break;
    if (anchorIdx - mm.confirmIdx > 80) continue;
    mmTargets.push({
      targetPx: mm.targetPx,
      side: mm.side,
      fromBar: Math.max(1, mm.cIdx - start + 1),
    });
  }

  return analyzeSliceOrderFlow(
    bars,
    ema,
    atr,
    data.meta.digits,
    bestEv
      ? {
          kind: bestEv.kind,
          side: bestEv.side,
          label: bestEv.shortLabel,
          auxPrice: bestEv.auxPrice,
        }
      : undefined,
    {
      magnets: {
        pdh: dayMag?.pdh,
        pdl: dayMag?.pdl,
        dayOpen: dayMag?.dayOpen,
        pwh: periodMags.pwh,
        pwl: periodMags.pwl,
        pmh: periodMags.pmh,
        pml: periodMags.pml,
      },
      ema200: b.ema200[anchorIdx],
      hCount: b.hCount[anchorIdx],
      lCount: b.lCount[anchorIdx],
      regime: b.regime[anchorIdx],
      alwaysIn: b.alwaysIn[anchorIdx],
      recentEventKinds,
      wedgeOrClimaxKind,
      priorSwingHighs,
      priorSwingLows,
      activeTrendlines,
      unclosedGaps,
      activeFvgs,
      mmTargets,
    },
  );
}

/** Strictly causal wrapper for 32-bar contrast clips (`CUT = 32`). */
export function analyzeContrastOrderFlow(clip: Clip, pair?: Pair): OrderFlowAnatomy {
  const factor = 10 ** clip.dp;
  const bars = clip.bars
    .slice(0, CUT)
    .map((r) => [r[0] / factor, r[1] / factor, r[2] / factor, r[3] / factor] as [number, number, number, number]);
  const ema = clip.ema.slice(0, CUT).map((v) => v / factor);
  const atr = facts(clip).atr / factor;
  const kindLabel = pair
    ? pair.kind === 'FAILED_BREAKOUT_TRAP'
      ? '失败突破陷阱'
      : pair.kind === 'H2_L2_PB'
      ? pair.side > 0
        ? 'H2 二次试探'
        : 'L2 二次试探'
      : pair.kind === 'WEDGE_THREE_PUSH'
      ? '三推楔形'
      : '突破强跟进'
    : undefined;

  return analyzeSliceOrderFlow(
    bars,
    ema,
    atr,
    clip.dp,
    pair
      ? {
          kind: pair.kind,
          side: pair.side,
          label: kindLabel,
          boundary: clip.boundary !== undefined ? clip.boundary / factor : undefined,
          points: clip.points,
          lag: clip.lag,
        }
      : undefined,
  );
}

/** Walk ONLY already-revealed future bars [cutLen .. cutLen + step - 1] to trace trapped-trader reactions. */
export function analyzeRevealReactions(
  fullBars: [number, number, number, number][],
  cutLen: number,
  step: number,
  atr: number,
  anatomy: OrderFlowAnatomy,
  stance: GameStance,
  invalidationPrice?: number,
): RevealSummary {
  const revealedEnd = Math.min(fullBars.length, cutLen + Math.max(0, step));
  const entry = fullBars[cutLen - 1][3];
  const atrSafe = Math.max(1e-9, atr);
  const dir: 1 | -1 =
    stance === 'LONG'
      ? 1
      : stance === 'SHORT'
      ? -1
      : anatomy.trappedZone
      ? (-anatomy.trappedZone.trappedSide as 1 | -1)
      : 1;

  let maxHi = entry;
  let minLo = entry;
  const reactions: RevealReaction[] = [];
  let invalidated = false;
  let breakevenTested = false;
  let fuelTriggered = false;
  let testAt = -1;
  let moveAt = -1;
  let trapFailed = false;

  const zone = anatomy.trappedZone;

  for (let k = cutLen; k < revealedEnd; k++) {
    const [, h, l, c] = fullBars[k];
    const bar1 = k + 1;
    if (h > maxHi) maxHi = h;
    if (l < minLo) minLo = l;

    if (!invalidated && invalidationPrice !== undefined && stance !== 'PASS') {
      const hitStop = dir === 1 ? l <= invalidationPrice : h >= invalidationPrice;
      if (hitStop) {
        invalidated = true;
        reactions.push({
          bar1Based: bar1,
          kind: 'INVALIDATED',
          label: '触发反证位',
          tone: 'bear',
          detail: `#${bar1} 触及你的反证位，原设想失效。`,
        });
      }
    }

    if (zone && !breakevenTested) {
      const touchedZone = h >= zone.pBot && l <= zone.pTop;
      const closedOutsideAway = zone.trappedSide === 1 ? c < zone.pBot : c > zone.pTop;
      if (touchedZone && closedOutsideAway) {
        breakevenTested = true;
        testAt = k;
        reactions.push({
          bar1Based: bar1,
          kind: 'BREAKEVEN_TEST',
          label: '回测后收回',
          tone: 'accent',
          detail: `#${bar1} 回探假设成本带后收回，原受压区域继续构成阻挡。`,
        });
      }
    }

    if (!trapFailed && zone) {
      const reclaimedWrongWay = zone.trappedSide === 1 ? c > zone.pTop : c < zone.pBot;
      if (reclaimedWrongWay) {
        trapFailed = true;
        reactions.push({
          bar1Based: bar1,
          kind: 'TRAP_FAILED',
          label: '反向收穿',
          tone: 'bear',
          detail: `#${bar1} 收穿假设成本带外沿，原受压假设失效。`,
        });
      }
    }

    if (!fuelTriggered && (stance !== 'PASS' || zone)) {
      const favDist = ((c - entry) * dir) / atrSafe;
      if (favDist >= 0.75) {
        fuelTriggered = true;
        moveAt = k;
        reactions.push({
          bar1Based: bar1,
          kind: 'STOP_FUEL',
          label: '顺向位移',
          tone: dir === 1 ? 'bull' : 'bear',
          detail: `#${bar1} 沿观察方向拉出 ${favDist.toFixed(2)} ATR 位移。`,
        });
      }
    }
  }

  const lastClose = revealedEnd > cutLen ? fullBars[revealedEnd - 1][3] : entry;
  const netAtr = ((lastClose - entry) * dir) / atrSafe;
  const favP = dir === 1 ? (maxHi - entry) / atrSafe : (entry - minLo) / atrSafe;
  const advP = dir === 1 ? (entry - minLo) / atrSafe : (maxHi - entry) / atrSafe;

  let summary = '';
  if (step === 0) {
    summary = '尚未放出后续 K 线。';
  } else if (invalidated) {
    summary = '价格随后触发了你的反证位：需区分方向判断、入场位置与止损宽度。';
  } else if (trapFailed) {
    summary = '价格曾反向收穿假设成本带外沿，原受压假设失效。';
  } else if (fuelTriggered && breakevenTested) {
    summary =
      moveAt < testAt
        ? '先沿观察方向走出位移，随后再回测假设成本带并收回。'
        : moveAt === testAt
        ? '回测与顺向位移发生在同一根 K 线上，棒内先后顺序未知。'
        : '先回测假设成本带并收回，随后沿观察方向走出清晰位移。';
  } else if (fuelTriggered) {
    summary = '收盘沿观察方向推进至少 0.75 ATR，尚未出现先回测再收回的动作。';
  } else if (breakevenTested) {
    summary = '价格曾回测假设成本带并收回，但尚未走出大段单边延续。';
  } else {
    summary = '后续数根仍在原位震荡消化，暂未出现设定的回测或大幅位移条件。';
  }

  return {
    reactions: reactions.slice(0, 3),
    summary,
    invalidated,
    breakevenTested,
    netAtr,
    maxFavAtr: favP,
    maxAdvAtr: advP,
  };
}

/** Build causal pre-reveal and post-reveal V4ChartMarks for InteractivePAChart. */
export function buildOrderFlowMarks(params: {
  cutBar: number;
  totalVisibleBars: number;
  revealed: boolean;
  showOverlay: boolean;
  anatomy: OrderFlowAnatomy;
  stance?: GameStance;
  stopPrice?: number;
  stopBar?: number;
  reactions?: RevealReaction[];
  extraMarks?: V4ChartMark[];
}): V4ChartMark[] {
  const {
    cutBar,
    totalVisibleBars,
    revealed,
    showOverlay,
    anatomy,
    stance,
    stopPrice,
    stopBar,
    reactions = [],
    extraMarks = [],
  } = params;
  const marks: V4ChartMark[] = [...extraMarks];

  if (stance && stance !== 'PASS' && stopPrice !== undefined) {
    marks.push({
      t: 'hline',
      from: stopBar ? Math.max(1, stopBar) : Math.max(1, cutBar - 6),
      p: stopPrice,
      label: '反证位',
      tone: 'bear',
      dash: true,
      labelBelow: stance === 'LONG',
    });
  }

  if (!revealed || !showOverlay) return marks;

  // Liquidity sweep / boundary line
  if (anatomy.sweepLevel) {
    marks.push({
      t: 'hline',
      from: Math.max(1, Math.min(cutBar, anatomy.sweepLevel.fromBar)),
      to: totalVisibleBars,
      p: anatomy.sweepLevel.price,
      label: anatomy.sweepLevel.label,
      tone: 'accent',
      dash: true,
      labelBelow: anatomy.sweepLevel.side === -1,
    });
  }

  // Additional up to 2 deduplicated confluence structure lines (e.g. PDL, 200 EMA, MM 1:1)
  for (const cl of anatomy.confluenceLines) {
    if (stopPrice !== undefined && Math.abs(cl.price - stopPrice) < 1e-9) continue;
    marks.push({
      t: 'hline',
      from: Math.max(1, Math.min(cutBar, cl.fromBar)),
      to: totalVisibleBars,
      p: cl.price,
      label: cl.label,
      tone: cl.tone,
      dash: true,
      labelBelow: cl.tone === 'bull',
    });
  }

  // Horizontal trapped-trader cost band
  if (anatomy.trappedZone) {
    marks.push({
      t: 'zone',
      from: Math.max(1, Math.min(cutBar, anatomy.trappedZone.fromBar)),
      to: totalVisibleBars,
      extend: true,
      p: anatomy.trappedZone.pTop,
      p2: anatomy.trappedZone.pBot,
      label: anatomy.trappedZone.label,
      tone: anatomy.trappedZone.tone,
    });
  }

  for (const rx of reactions) {
    if (rx.bar1Based <= totalVisibleBars) {
      marks.push({
        t: 'tag',
        i: rx.bar1Based,
        text: rx.label,
        tone: rx.tone,
        pos: rx.kind === 'INVALIDATED' || rx.kind === 'TRAP_FAILED' ? 'below' : 'above',
      });
    }
  }

  return marks;
}

/** Persist a single-chart round using existing ForwardReading storage format. */
export function toForwardReading(
  data: PAMarketBundle,
  anchorIdx: number,
  diagnosis: TrappedDiagnosis,
  stance: GameStance,
): ForwardReading {
  const context: ForwardContext =
    diagnosis === 'TREND_PRESSURE'
      ? '趋势延续'
      : diagnosis === 'BALANCED_NO_TRAP'
      ? '区间来回'
      : '反转尝试';
  const prediction: ForwardOutcome =
    stance === 'LONG' ? '上移' : stance === 'SHORT' ? '下移' : '小变动';
  const action: ForwardAction =
    stance === 'PASS' ? '先观望' : diagnosis === 'TREND_PRESSURE' ? '等回调' : '等突破';
  const confidence: ForwardConfidence = stance === 'PASS' ? 40 : 60;

  return {
    context,
    prediction,
    action,
    confidence,
    market: data.meta.id,
    timestamp: data.bars.t[anchorIdx],
    actual: readPath(data, anchorIdx).actual,
    madeAt: Date.now(),
  };
}

/** Find an integer-exact eligible stop bar for contrast clip Plans. */
export function findContrastStopBar(clip: Clip, side: Side): number {
  const opposite: Side = side === 1 ? -1 : 1;
  const tailStart = Math.max(1, CUT - 2);
  let best = 0;
  for (let b = tailStart; b <= CUT; b++) {
    if (!eligible(clip, opposite, b)) continue;
    if (
      best === 0 ||
      (side === 1
        ? level(clip, b, opposite) < level(clip, best, opposite)
        : level(clip, b, opposite) > level(clip, best, opposite))
    ) {
      best = b;
    }
  }
  if (best > 0) return best;
  for (let b = CUT; b >= 1; b--) {
    if (eligible(clip, opposite, b)) return b;
  }
  return 1;
}

/** Map a streamlined PAIR session draft array into a valid ContrastRound (or null if invalid). */
export function toContrastRound(exercise: Exercise, drafts: PairDraft[]): ContrastRound | null {
  if (drafts.length !== exercise.clips.length) return null;
  const plans: Plan[] = [];

  for (let i = 0; i < exercise.clips.length; i++) {
    const clip = exercise.clips[i];
    const d = drafts[i];
    if (!d.diagnosis || !d.stance) return null;

    const side: Side = exercise.pair?.side ?? 1;
    const opposite: Side = side === 1 ? -1 : 1;
    const stop =
      d.stopBar && eligible(clip, opposite, d.stopBar)
        ? d.stopBar
        : findContrastStopBar(clip, side);

    const regime: ContrastRegimeKey =
      d.diagnosis === 'TREND_PRESSURE'
        ? side === 1
          ? 'U'
          : 'D'
        : d.diagnosis === 'BALANCED_NO_TRAP'
        ? 'R'
        : 'V';

    const reason: ContrastReason =
      d.stance === 'PASS'
        ? d.diagnosis === 'BALANCED_NO_TRAP'
          ? '区间混战'
          : '空间受限'
        : d.diagnosis === 'TREND_PRESSURE'
        ? exercise.pair?.kind === 'BREAKOUT_FT_OK'
          ? '突破延续'
          : '顺势回调'
        : '边缘反转';

    const plan: Plan = {
      side,
      regime,
      reason,
      stop,
      barrier: pivot(clip, side),
      goal: 1,
      thesis: '两收逆向',
      decision: d.stance === 'PASS' ? '放弃' : '按计划做',
      probability: d.stance === 'PASS' ? 30 : 70,
    };
    if (!validPlan(clip, plan, exercise.pair?.side)) return null;
    plans.push(plan);
  }

  return {
    id: exercise.id,
    at: Date.now(),
    plans,
  };
}

export function formatClipPrice(clip: Clip, price: number): string {
  return px(clip, Math.round(price * 10 ** clip.dp));
}
