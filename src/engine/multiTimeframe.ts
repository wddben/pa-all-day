import type { LiveBarSnapshot } from '../canvas/liveBarSim';
import type {
  BiasDir,
  PAMarketBundle,
  PAMarketMeta,
} from '../types/schema';

export type HtfTargetCode = '15m' | '1H' | '4H' | '1D' | '1W' | '1M';
export type HtfLensPreference = 'OFF' | 'PRIMARY' | 'SECONDARY';

export interface HtfOption {
  code: HtfTargetCode;
  label: string;
  ratioBars: number;
  bucketSec: number;
}

export interface CausalHtfBar {
  htfIdx: number;
  bucketKey: number;
  openTime: number;
  lastTime: number;
  startBaseIdx: number;
  endBaseIdx: number;
  o: number;
  h: number;
  l: number;
  c: number;
  ema20: number;
  atr14: number;
  constituentCount: number;
  expectedCount: number;
  isForming: boolean;
  isJustClosed: boolean;
  hasLiveTick: boolean;
}

export interface CausalHtfSeries {
  target: HtfOption;
  bars: CausalHtfBar[];
  lastClosedEma20: number;
  lastClosedClose: number;
  lastSessionId: number;
  lastSessionStartTs: number;
  cutoffIdx: number;
}

export type HtfAlignmentKind =
  | 'ALIGNED_BULL'
  | 'ALIGNED_BEAR'
  | 'COUNTER_HTF_RESIST'
  | 'COUNTER_HTF_SUPPORT'
  | 'HTF_RANGE_EDGE'
  | 'NEUTRAL';

export interface CausalHtfContext {
  targetCode: HtfTargetCode;
  targetLabel: string;
  htfBias: BiasDir;
  regimeLabel: '多头突破' | '多头通道' | '空头突破' | '空头通道' | '箱体震荡';
  ema20: number;
  emaRelLabel: string;
  emaDistAtr: number;
  isForming: boolean;
  isJustClosed: boolean;
  constituentCount: number;
  expectedCount: number;
  progressLabel: string;
  formingSummary: string;
  alignment: HtfAlignmentKind;
  alignmentLabel: string;
  alignmentNote: string;
  prevHtfHigh: number | null;
  prevHtfLow: number | null;
  rangeLocPct: number;
}

export interface TradingSessionItem {
  dayNumber: number;
  startIdx: number;
  barCount: number;
  dateLabel: string;
  pdh: number;
  pdl: number;
  dayOpen: number;
}

export interface CausalMagnetStatus {
  id: 'PDH' | 'PDL' | 'OPEN';
  label: string;
  price: number;
  state: 'UNTOUCHED' | 'TESTING' | 'HELD_REJECT' | 'BROKEN';
  stateLabel: string;
  distAtr: number;
}

export interface CausalDayOrderEvent {
  key: string;
  barIdx: number;
  signalIdx: number;
  side: 1 | -1;
  kind: 'PENDING' | 'CANCELLED' | 'SKIPPED' | 'OPEN' | 'PREMISE_EXIT' | 'CLOSED';
  label: string;
  badge: string;
  detail: string;
  isFlip?: boolean;
  rMult?: number;
}

export interface CausalSessionContext {
  dayNumber: number;
  dateLabel: string;
  startIdx: number;
  barInDay: number;
  phaseLabel: string;
  dayOpen: number;
  pdh: number;
  pdl: number;
  prevClose: number;
  hod: number;
  lod: number;
  openingGapAtr: number;
  openingGapLabel: string;
  openingGapFilled: boolean;
  magnets: CausalMagnetStatus[];
  orderTimeline: CausalDayOrderEvent[];
}

export function getHtfOptionsForBundle(
  meta: Pick<PAMarketMeta, 'tfMinutes'>,
): [HtfOption, HtfOption] {
  if (meta.tfMinutes === 5) {
    return [
      { code: '15m', label: '15m', ratioBars: 3, bucketSec: 900 },
      { code: '1H', label: '1H', ratioBars: 12, bucketSec: 3600 },
    ];
  }
  if (meta.tfMinutes === 15) {
    return [
      { code: '1H', label: '1H', ratioBars: 4, bucketSec: 3600 },
      { code: '4H', label: '4H', ratioBars: 16, bucketSec: 14400 },
    ];
  }
  if (meta.tfMinutes === 60) {
    return [
      { code: '4H', label: '4H', ratioBars: 4, bucketSec: 14400 },
      { code: '1D', label: '1D', ratioBars: 24, bucketSec: 86400 },
    ];
  }
  return [
    { code: '1W', label: '周线', ratioBars: 5, bucketSec: 604800 },
    { code: '1M', label: '月线', ratioBars: 21, bucketSec: 2592000 },
  ];
}

export function resolveHtfTarget(
  meta: Pick<PAMarketMeta, 'tfMinutes'>,
  pref: HtfLensPreference,
): HtfOption | null {
  if (pref === 'OFF') return null;
  const [primary, secondary] = getHtfOptionsForBundle(meta);
  return pref === 'SECONDARY' ? secondary : primary;
}

interface BucketStamp {
  bucketKey: number;
  openTime: number;
  reachedScheduledEnd: boolean;
  sessionId: number;
  sessionStartTs: number;
}

function resolveExpectedCount(
  meta: Pick<PAMarketMeta, 'symbol' | 'tfMinutes' | 'isRth'>,
  target: HtfOption,
): number {
  if (target.code === '1W' && !meta.isRth && meta.symbol === 'BTC') {
    return 7;
  }
  return target.ratioBars;
}

function computeCausalBucketStamp(
  ts: number,
  prevTs: number | null,
  sessionId: number,
  sessionStartTs: number,
  meta: Pick<PAMarketMeta, 'tfMinutes' | 'isRth'>,
  target: HtfOption,
): BucketStamp {
  const baseSec = meta.tfMinutes * 60;
  if (meta.tfMinutes < 1440 && meta.isRth) {
    let nextSessId = sessionId;
    let nextSessStart = sessionStartTs;
    if (prevTs === null) {
      nextSessId = 0;
      nextSessStart = ts;
    } else if (ts - prevTs > Math.max(baseSec * 4, 3600)) {
      nextSessId = sessionId + 1;
      nextSessStart = ts;
    }
    const bucketNum = Math.max(0, Math.floor((ts - nextSessStart) / target.bucketSec));
    const openTime = nextSessStart + bucketNum * target.bucketSec;
    return {
      bucketKey: nextSessId * 10000 + bucketNum,
      openTime,
      reachedScheduledEnd: ts - openTime + baseSec >= target.bucketSec,
      sessionId: nextSessId,
      sessionStartTs: nextSessStart,
    };
  }

  if (meta.tfMinutes < 1440) {
    const bucketKey = Math.floor(ts / target.bucketSec);
    const openTime = bucketKey * target.bucketSec;
    return {
      bucketKey,
      openTime,
      reachedScheduledEnd: ts - openTime + baseSec >= target.bucketSec,
      sessionId,
      sessionStartTs,
    };
  }

  if (target.code === '1W') {
    // 1970-01-01 was Thursday (offset +3 days aligns buckets to UTC Monday 00:00).
    const weekSec = 7 * 86400;
    const bucketKey = Math.floor((ts + 3 * 86400) / weekSec);
    const openTime = bucketKey * weekSec - 3 * 86400;
    const dow = new Date(ts * 1000).getUTCDay();
    return {
      bucketKey,
      openTime,
      reachedScheduledEnd: meta.isRth ? dow === 5 : dow === 0,
      sessionId,
      sessionStartTs,
    };
  }

  const d = new Date(ts * 1000);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  return {
    bucketKey: year * 12 + month,
    openTime: Math.floor(Date.UTC(year, month, 1) / 1000),
    reachedScheduledEnd: false,
    sessionId,
    sessionStartTs,
  };
}

function computeTrailingAtr14(bars: CausalHtfBar[]): number {
  if (bars.length === 0) return 0;
  const start = Math.max(0, bars.length - 14);
  let sum = 0;
  let count = 0;
  for (let i = start; i < bars.length; i++) {
    const b = bars[i];
    const prevC = i > 0 ? bars[i - 1].c : b.c;
    const tr = Math.max(b.h, prevC) - Math.min(b.l, prevC);
    sum += tr;
    count++;
  }
  return sum / Math.max(1, count);
}

/**
 * Aggregates lower-timeframe bars `0..cutoff` strictly causally into HTF bars.
 * NEVER reads `bars.*[cutoff + 1]` or `magnets[].endIdx`.
 */
export function buildCausalHtfSeries(
  bundle: PAMarketBundle,
  cursorIdx: number,
  target: HtfOption,
  barSettled: boolean,
): CausalHtfSeries {
  const { bars, meta } = bundle;
  const maxIdx = Math.max(0, bars.t.length - 1);
  const clampedCursor = Math.max(0, Math.min(maxIdx, cursorIdx));
  const cutoff = barSettled ? clampedCursor : Math.max(0, clampedCursor - 1);
  const expectedCount = resolveExpectedCount(meta, target);

  const out: CausalHtfBar[] = [];
  let sessionId = 0;
  let sessionStartTs = bars.t[0] ?? 0;
  let prevTs: number | null = null;
  let cur: CausalHtfBar | null = null;
  let curReachedEnd = false;
  let prevClosedEma = 0;

  for (let i = 0; i <= cutoff; i++) {
    const ts = bars.t[i];
    const stamp = computeCausalBucketStamp(
      ts,
      prevTs,
      sessionId,
      sessionStartTs,
      meta,
      target,
    );
    sessionId = stamp.sessionId;
    sessionStartTs = stamp.sessionStartTs;
    prevTs = ts;

    const bo = bars.o[i];
    const bh = bars.h[i];
    const bl = bars.l[i];
    const bc = bars.c[i];

    if (!cur || cur.bucketKey !== stamp.bucketKey) {
      if (cur) {
        cur.isForming = false;
        cur.isJustClosed = false;
        out.push(cur);
        prevClosedEma = cur.ema20;
      }
      const ema20 = out.length === 0 ? bc : prevClosedEma + (bc - prevClosedEma) * (2 / 21);
      cur = {
        htfIdx: out.length,
        bucketKey: stamp.bucketKey,
        openTime: stamp.openTime,
        lastTime: ts,
        startBaseIdx: i,
        endBaseIdx: i,
        o: bo,
        h: bh,
        l: bl,
        c: bc,
        ema20,
        atr14: bh - bl,
        constituentCount: 1,
        expectedCount,
        isForming: true,
        isJustClosed: false,
        hasLiveTick: false,
      };
      cur.atr14 = computeTrailingAtr14([...out, cur]);
      curReachedEnd = stamp.reachedScheduledEnd;
    } else {
      cur.lastTime = ts;
      cur.endBaseIdx = i;
      if (bh > cur.h) cur.h = bh;
      if (bl < cur.l) cur.l = bl;
      cur.c = bc;
      cur.constituentCount += 1;
      cur.expectedCount = Math.max(expectedCount, cur.constituentCount);
      cur.ema20 = out.length === 0 ? cur.c : prevClosedEma + (cur.c - prevClosedEma) * (2 / 21);
      cur.atr14 = computeTrailingAtr14([...out, cur]);
      curReachedEnd = stamp.reachedScheduledEnd;
    }
  }

  if (cur) {
    const isEnd = barSettled && curReachedEnd;
    cur.isForming = !isEnd;
    cur.isJustClosed = isEnd;
    out.push(cur);
  }

  const lastBar = out[out.length - 1];
  const prevBar = out.length >= 2 ? out[out.length - 2] : undefined;
  const lastClosedEma20 =
    lastBar && !lastBar.isForming ? lastBar.ema20 : prevBar ? prevBar.ema20 : (lastBar?.c ?? 0);
  const lastClosedClose =
    lastBar && !lastBar.isForming ? lastBar.c : prevBar ? prevBar.c : (lastBar?.c ?? 0);

  return {
    target,
    bars: out,
    lastClosedEma20,
    lastClosedClose,
    lastSessionId: sessionId,
    lastSessionStartTs: sessionStartTs,
    cutoffIdx: cutoff,
  };
}

/**
 * Updates `settledBeforeSeries` (closed through `cursorIdx - 1`) with the current
 * `liveBar` at `cursorIdx`, computing HTF EMA20 strictly from the previous closed HTF bar
 * so intermediate ticks never drift from the settled close.
 */
export function applyLiveTickToHtfSeries(
  settledBeforeSeries: CausalHtfSeries,
  bundle: PAMarketBundle,
  cursorIdx: number,
  target: HtfOption,
  liveBar: LiveBarSnapshot,
): CausalHtfSeries {
  if (cursorIdx <= settledBeforeSeries.cutoffIdx || settledBeforeSeries.bars.length === 0) {
    return settledBeforeSeries;
  }

  const { bars, meta } = bundle;
  const clampedCursor = Math.max(0, Math.min(bars.t.length - 1, cursorIdx));
  const ts = bars.t[clampedCursor];
  const prevTs = clampedCursor > 0 ? bars.t[clampedCursor - 1] : null;
  const stamp = computeCausalBucketStamp(
    ts,
    prevTs,
    settledBeforeSeries.lastSessionId,
    settledBeforeSeries.lastSessionStartTs,
    meta,
    target,
  );
  const expectedCount = resolveExpectedCount(meta, target);
  const baseBars = settledBeforeSeries.bars;
  const lastBar = baseBars[baseBars.length - 1];
  const isEnd = !liveBar.isDeveloping && stamp.reachedScheduledEnd;

  if (lastBar && lastBar.bucketKey === stamp.bucketKey) {
    const prevClosed = baseBars.length >= 2 ? baseBars[baseBars.length - 2] : undefined;
    const baseEma = prevClosed ? prevClosed.ema20 : liveBar.c;
    const nextEma = prevClosed ? baseEma + (liveBar.c - baseEma) * (2 / 21) : liveBar.c;
    const nextCount = lastBar.constituentCount + 1;
    const updated: CausalHtfBar = {
      ...lastBar,
      lastTime: ts,
      endBaseIdx: clampedCursor,
      h: Math.max(lastBar.h, liveBar.h),
      l: Math.min(lastBar.l, liveBar.l),
      c: liveBar.c,
      ema20: nextEma,
      constituentCount: nextCount,
      expectedCount: Math.max(expectedCount, nextCount),
      isForming: !isEnd,
      isJustClosed: isEnd,
      hasLiveTick: liveBar.isDeveloping,
    };
    const nextBars = baseBars.slice(0, -1);
    nextBars.push(updated);
    updated.atr14 = computeTrailingAtr14(nextBars);

    return {
      target,
      bars: nextBars,
      lastClosedEma20: isEnd ? updated.ema20 : (prevClosed?.ema20 ?? updated.c),
      lastClosedClose: isEnd ? updated.c : (prevClosed?.c ?? updated.c),
      lastSessionId: stamp.sessionId,
      lastSessionStartTs: stamp.sessionStartTs,
      cutoffIdx: clampedCursor,
    };
  }

  const prevClosedEma = lastBar ? lastBar.ema20 : liveBar.c;
  const nextEma = lastBar ? prevClosedEma + (liveBar.c - prevClosedEma) * (2 / 21) : liveBar.c;
  const fresh: CausalHtfBar = {
    htfIdx: baseBars.length,
    bucketKey: stamp.bucketKey,
    openTime: stamp.openTime,
    lastTime: ts,
    startBaseIdx: clampedCursor,
    endBaseIdx: clampedCursor,
    o: liveBar.o,
    h: liveBar.h,
    l: liveBar.l,
    c: liveBar.c,
    ema20: nextEma,
    atr14: liveBar.h - liveBar.l,
    constituentCount: 1,
    expectedCount,
    isForming: !isEnd,
    isJustClosed: isEnd,
    hasLiveTick: liveBar.isDeveloping,
  };
  const nextBars = baseBars.map((b) =>
    b.isForming || b.isJustClosed ? { ...b, isForming: false, isJustClosed: false } : b,
  );
  nextBars.push(fresh);
  fresh.atr14 = computeTrailingAtr14(nextBars);

  return {
    target,
    bars: nextBars,
    lastClosedEma20: isEnd ? fresh.ema20 : (lastBar?.ema20 ?? fresh.c),
    lastClosedClose: isEnd ? fresh.c : (lastBar?.c ?? fresh.c),
    lastSessionId: stamp.sessionId,
    lastSessionStartTs: stamp.sessionStartTs,
    cutoffIdx: clampedCursor,
  };
}

/**
 * Evaluates strictly-causal HTF structure, forming-bar anatomy, and cross-timeframe
 * alignment against the active primary timeframe.
 */
export function analyzeHtfContext(
  bundle: PAMarketBundle,
  cursorIdx: number,
  target: HtfOption,
  barSettled: boolean,
): CausalHtfContext | null {
  const series = buildCausalHtfSeries(bundle, cursorIdx, target, barSettled);
  const hBars = series.bars;
  if (hBars.length === 0) return null;

  const cutoff = series.cutoffIdx;
  const digits = bundle.meta.digits;
  const cur = hBars[hBars.length - 1];
  const prev = hBars.length >= 2 ? hBars[hBars.length - 2] : null;
  const atr = Math.max(1e-9, cur.atr14 || cur.h - cur.l);

  const winCount = Math.min(12, hBars.length);
  const winSlice = hBars.slice(-winCount);
  let winHi = -Infinity;
  let winLo = Infinity;
  let aboveEma = 0;
  let belowEma = 0;
  for (const b of winSlice) {
    if (b.h > winHi) winHi = b.h;
    if (b.l < winLo) winLo = b.l;
    if (b.c >= b.ema20) aboveEma++;
    else belowEma++;
  }
  const winSpan = Math.max(1e-9, winHi - winLo);
  const rangeLocPct = Math.round(((cur.c - winLo) / winSpan) * 100);
  const firstClose = winSlice[0].c;
  const netMoveAtr = (cur.c - firstClose) / atr;

  // Causal HH/HL vs LH/LL comparison across prior closed HTF bars
  let higherHighs = 0;
  let lowerLows = 0;
  for (let i = Math.max(1, hBars.length - 6); i < hBars.length; i++) {
    if (hBars[i].h > hBars[i - 1].h) higherHighs++;
    if (hBars[i].l < hBars[i - 1].l) lowerLows++;
  }

  let htfBias: BiasDir = 0;
  let regimeLabel: CausalHtfContext['regimeLabel'] = '箱体震荡';
  if (aboveEma >= Math.ceil(winCount * 0.72) && netMoveAtr >= 1.6 && cur.c > cur.ema20) {
    htfBias = 1;
    regimeLabel = netMoveAtr >= 3.2 && lowerLows <= 1 ? '多头突破' : '多头通道';
  } else if (belowEma >= Math.ceil(winCount * 0.72) && netMoveAtr <= -1.6 && cur.c < cur.ema20) {
    htfBias = -1;
    regimeLabel = netMoveAtr <= -3.2 && higherHighs <= 1 ? '空头突破' : '空头通道';
  } else if (cur.c > cur.ema20 && higherHighs >= lowerLows + 2 && netMoveAtr >= 0.8) {
    htfBias = 1;
    regimeLabel = '多头通道';
  } else if (cur.c < cur.ema20 && lowerLows >= higherHighs + 2 && netMoveAtr <= -0.8) {
    htfBias = -1;
    regimeLabel = '空头通道';
  }

  const emaDistAtr = Number(((cur.c - cur.ema20) / atr).toFixed(2));
  const emaRelLabel =
    Math.abs(emaDistAtr) <= 0.28
      ? `贴近 ${target.label} 20 EMA`
      : cur.c > cur.ema20
      ? `站在 ${target.label} 20 EMA 上 (+${emaDistAtr.toFixed(1)} ATR)`
      : `压在 ${target.label} 20 EMA 下 (${emaDistAtr.toFixed(1)} ATR)`;

  const curRange = Math.max(1e-9, cur.h - cur.l);
  const body = Math.abs(cur.c - cur.o);
  const bodyPct = Math.round((body / curRange) * 100);
  const upperWickPct = Math.round(((cur.h - Math.max(cur.o, cur.c)) / curRange) * 100);
  const lowerWickPct = Math.round(((Math.min(cur.o, cur.c) - cur.l) / curRange) * 100);
  const isBull = cur.c >= cur.o;
  const stageWord = cur.isForming
    ? `形成中 (${cur.constituentCount}/${cur.expectedCount})`
    : `已收盘定型 (${cur.constituentCount}/${cur.expectedCount})`;
  const progressLabel = cur.isForming
    ? `形成中 ${cur.constituentCount}/${cur.expectedCount}`
    : `刚收盘定型 ${cur.constituentCount}/${cur.expectedCount}`;

  let formingSummary = `${target.label} 当前 K 线${stageWord}：多空拉锯（实体约 ${bodyPct}%），暂等${cur.isForming ? '收盘定型后再验延续性' : '下一根高周期接力确认'}。`;
  if (prev && cur.h > prev.h && cur.c < prev.h) {
    formingSummary = `${target.label} ${stageWord}：上破前高 ${prev.h.toFixed(digits)} 后暂被压回（上影 ${upperWickPct}%），高周期上方抛压仍在测试买方成色。`;
  } else if (prev && cur.l < prev.l && cur.c > prev.l) {
    formingSummary = `${target.label} ${stageWord}：下探前低 ${prev.l.toFixed(digits)} 后收回（下影 ${lowerWickPct}%），高周期下方承接买盘正在吸收恐慌盘。`;
  } else if (upperWickPct >= 42 && !isBull) {
    formingSummary = `${target.label} ${stageWord}：冲高留下 ${upperWickPct}% 长上影并转阴，高周期阻力带呈现拒绝。`;
  } else if (lowerWickPct >= 42 && isBull) {
    formingSummary = `${target.label} ${stageWord}：下探留下 ${lowerWickPct}% 长下影并转阳，高周期低点出现买盘防守。`;
  } else if (isBull && bodyPct >= 58) {
    formingSummary = `${target.label} ${stageWord}：大阳实体占 ${bodyPct}%，高周期主动买盘持续推高。`;
  } else if (!isBull && bodyPct >= 58) {
    formingSummary = `${target.label} ${stageWord}：大阴实体占 ${bodyPct}%，高周期主动抛压控盘下推。`;
  }

  const ltfAi = bundle.bars.alwaysIn[cutoff];
  const baseTf = bundle.meta.timeframe;

  let alignment: HtfAlignmentKind = 'NEUTRAL';
  let alignmentLabel = '大小周期磨合';
  let alignmentNote = `${baseTf} 与 ${target.label} 均未形成单边倾斜，按边界高抛低吸或等待强实体突破后再站队。`;

  if (htfBias > 0 && ltfAi > 0) {
    alignment = 'ALIGNED_BULL';
    alignmentLabel = '大小周期同向看多';
    alignmentNote =
      rangeLocPct >= 85
        ? `${target.label} 维持${regimeLabel}且 ${baseTf} 站稳多头；但当前处于近 ${winCount} 根高周期高位（${rangeLocPct}% 分位），更适合等浅回调而非追最顶端。`
        : `${target.label} ${regimeLabel}（${emaRelLabel}）与 ${baseTf} 多头共振，回调靠近高/低周期均线或 H1/H2 顺势接力容错更高。`;
  } else if (htfBias < 0 && ltfAi < 0) {
    alignment = 'ALIGNED_BEAR';
    alignmentLabel = '大小周期同向看空';
    alignmentNote =
      rangeLocPct <= 15
        ? `${target.label} 维持${regimeLabel}且 ${baseTf} 仍属空头；但价格已压近高周期低位（${rangeLocPct}% 分位），谨防空头获利了结引发快速反抽。`
        : `${target.label} ${regimeLabel}（${emaRelLabel}）与 ${baseTf} 空头同向压制，反弹遇阻做空（L1/L2）更契合主趋势惯性。`;
  } else if (htfBias < 0 && ltfAi > 0) {
    alignment = 'COUNTER_HTF_RESIST';
    alignmentLabel = `逆 ${target.label} 遇阻`;
    alignmentNote = `${baseTf} 正在尝试拉升，但大一级 ${target.label} 仍处${regimeLabel}（${emaRelLabel}）：留意 ${target.label} 均线或前高处会否出现假突破套牢与反弹衰竭。`;
  } else if (htfBias > 0 && ltfAi < 0) {
    alignment = 'COUNTER_HTF_SUPPORT';
    alignmentLabel = `逆 ${target.label} 遇撑`;
    alignmentNote = `${baseTf} 短线走弱回落，但大一级 ${target.label} 仍是${regimeLabel}（${emaRelLabel}）：空方下行空间可能受高周期买盘制约，盯紧支撑区反转信号。`;
  } else if (htfBias === 0 && (rangeLocPct >= 82 || rangeLocPct <= 18)) {
    alignment = 'HTF_RANGE_EDGE';
    alignmentLabel = rangeLocPct >= 82 ? `${target.label} 箱体上沿` : `${target.label} 箱体下沿`;
    alignmentNote = `${target.label} 处于箱体震荡（当前位于区间 ${rangeLocPct}% 分位边缘），在区间边界出现 ${baseTf} 强跟进突破前，谨防把边界反转误看成单边起点。`;
  } else if (ltfAi !== 0) {
    alignmentNote = `${target.label} 暂属震荡均衡，而 ${baseTf} 短线偏向${ltfAi > 0 ? '多头' : '空头'}；需要连续突破棒配跟进才能把高周期一起拉出区间。`;
  }

  return {
    targetCode: target.code,
    targetLabel: target.label,
    htfBias,
    regimeLabel,
    ema20: cur.ema20,
    emaRelLabel,
    emaDistAtr,
    isForming: cur.isForming,
    isJustClosed: cur.isJustClosed,
    constituentCount: cur.constituentCount,
    expectedCount: cur.expectedCount,
    progressLabel,
    formingSummary,
    alignment,
    alignmentLabel,
    alignmentNote,
    prevHtfHigh: prev ? prev.h : null,
    prevHtfLow: prev ? prev.l : null,
    rangeLocPct,
  };
}

function formatUtcDate(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function extractTradingSessions(bundle: PAMarketBundle): TradingSessionItem[] {
  if (!bundle.magnets || bundle.magnets.length === 0) return [];
  const warmup = bundle.meta.warmupEndIdx;
  const items: TradingSessionItem[] = [];
  for (const m of bundle.magnets) {
    if (m.startIdx < warmup) continue;
    const ts = bundle.bars.t[m.startIdx];
    if (ts === undefined) continue;
    items.push({
      dayNumber: items.length + 1,
      startIdx: m.startIdx,
      barCount: m.endIdx - m.startIdx + 1,
      dateLabel: formatUtcDate(ts),
      pdh: m.pdh,
      pdl: m.pdl,
      dayOpen: m.dayOpen,
    });
  }
  return items;
}

function evaluateMagnetState(
  label: 'PDH' | 'PDL' | '今开',
  level: number,
  isUpperBoundary: boolean,
  startIdx: number,
  cutoff: number,
  bars: PAMarketBundle['bars'],
  refPx: number,
  atr: number,
): CausalMagnetStatus {
  const id: CausalMagnetStatus['id'] = label === '今开' ? 'OPEN' : label;
  const distAtr = Number(((refPx - level) / atr).toFixed(2));
  const tol = atr * 0.14;

  let touched = false;
  let closedAbove = false;
  let closedBelow = false;
  for (let i = startIdx; i <= cutoff; i++) {
    if (bars.h[i] >= level - tol && bars.l[i] <= level + tol) touched = true;
    if (bars.c[i] > level + tol * 0.5) closedAbove = true;
    if (bars.c[i] < level - tol * 0.5) closedBelow = true;
  }

  let state: CausalMagnetStatus['state'] = 'UNTOUCHED';
  let stateLabel = '今日尚未触及';

  if (Math.abs(refPx - level) <= atr * 0.25) {
    state = 'TESTING';
    stateLabel = '当前贴近测试';
  } else if (isUpperBoundary) {
    if (closedAbove && refPx > level + tol * 0.4) {
      state = 'BROKEN';
      stateLabel = '实体已站稳上方';
    } else if (touched && refPx < level) {
      state = 'HELD_REJECT';
      stateLabel = '上冲遇阻回落';
    }
  } else if (label === 'PDL') {
    if (closedBelow && refPx < level - tol * 0.4) {
      state = 'BROKEN';
      stateLabel = '实体已跌破下方';
    } else if (touched && refPx > level) {
      state = 'HELD_REJECT';
      stateLabel = '下探承接收回';
    }
  } else {
    if (touched && (closedAbove || closedBelow)) {
      state = Math.abs(distAtr) >= 0.45 ? 'BROKEN' : 'HELD_REJECT';
      stateLabel =
        Math.abs(distAtr) >= 0.45
          ? refPx > level
            ? '突破今开走强'
            : '跌破今开走弱'
          : '回踩今开反复争夺';
    }
  }

  return { id, label, price: level, state, stateLabel, distAtr };
}

/**
 * Builds strictly causal intraday session telemetry & same-day order-decision timeline.
 * NEVER accesses `m.endIdx`, future `bars`, future `resolvedIdx`, or future `exitIdx`.
 */
export function getCausalSessionContext(
  bundle: PAMarketBundle,
  cursorIdx: number,
  barSettled: boolean,
): CausalSessionContext | null {
  if (!bundle.magnets || bundle.magnets.length === 0) return null;
  const { bars, meta, master } = bundle;
  const maxIdx = Math.max(0, bars.t.length - 1);
  const clampedCursor = Math.max(0, Math.min(maxIdx, cursorIdx));
  const cutoff = barSettled ? clampedCursor : Math.max(0, clampedCursor - 1);

  let magIdx = -1;
  for (let i = bundle.magnets.length - 1; i >= 0; i--) {
    if (bundle.magnets[i].startIdx <= clampedCursor) {
      magIdx = i;
      break;
    }
  }
  if (magIdx < 0) return null;

  const mag = bundle.magnets[magIdx];
  const dayNumber = Math.max(
    1,
    bundle.magnets.slice(0, magIdx + 1).filter((m) => m.startIdx >= meta.warmupEndIdx).length,
  );
  const startIdx = mag.startIdx;
  const tsOpen = bars.t[startIdx];
  const dateLabel = formatUtcDate(tsOpen);
  const dayOpen = mag.dayOpen;
  const pdh = mag.pdh;
  const pdl = mag.pdl;
  const prevClose = startIdx > 0 ? bars.c[startIdx - 1] : dayOpen;

  const hasClosedTodayBar = cutoff >= startIdx;
  const barInDay = hasClosedTodayBar ? cutoff - startIdx + 1 : 1;
  const refTime = hasClosedTodayBar ? bars.t[cutoff] : tsOpen;
  const elapsedMin = Math.max(0, Math.round((refTime - tsOpen) / 60));

  let phaseLabel = '开盘首小时';
  if (meta.isRth) {
    if (elapsedMin < 60) phaseLabel = '开盘首小时';
    else if (elapsedMin < 150) phaseLabel = '早盘延续';
    else if (elapsedMin < 270) phaseLabel = '午盘过渡';
    else phaseLabel = '尾盘博弈';
  } else {
    if (elapsedMin < 480) phaseLabel = '亚盘段';
    else if (elapsedMin < 960) phaseLabel = '欧盘段';
    else phaseLabel = '美盘段';
  }

  let hod = dayOpen;
  let lod = dayOpen;
  if (hasClosedTodayBar) {
    hod = -Infinity;
    lod = Infinity;
    for (let i = startIdx; i <= cutoff; i++) {
      if (bars.h[i] > hod) hod = bars.h[i];
      if (bars.l[i] < lod) lod = bars.l[i];
    }
  }
  const refIdx = hasClosedTodayBar ? cutoff : Math.max(0, startIdx - 1);
  const atr = Math.max(1e-9, bars.atr[refIdx] || pdh - pdl || 1);
  const refPx = hasClosedTodayBar ? bars.c[cutoff] : dayOpen;

  const gapSigned = dayOpen - prevClose;
  const openingGapAtr = Number((gapSigned / atr).toFixed(2));
  const openingGapFilled =
    Math.abs(openingGapAtr) < 0.25
      ? true
      : hasClosedTodayBar && (gapSigned > 0 ? lod <= prevClose : hod >= prevClose);
  const openingGapLabel =
    Math.abs(openingGapAtr) < 0.25
      ? '平开接续'
      : openingGapAtr > 0
      ? `高开 +${openingGapAtr.toFixed(1)} ATR`
      : `低开 ${openingGapAtr.toFixed(1)} ATR`;

  const evalEnd = hasClosedTodayBar ? cutoff : startIdx - 1;
  const magnets: CausalMagnetStatus[] = [
    evaluateMagnetState('PDH', pdh, true, startIdx, evalEnd, bars, refPx, atr),
    evaluateMagnetState('PDL', pdl, false, startIdx, evalEnd, bars, refPx, atr),
    evaluateMagnetState('今开', dayOpen, false, startIdx, evalEnd, bars, refPx, atr),
  ];

  const orderTimeline: CausalDayOrderEvent[] = [];
  if (master && hasClosedTodayBar) {
    const digits = meta.digits;
    const tradeBySignalIdx = new Map<number, (typeof master.trades)[number]>();
    for (const tr of master.trades) {
      if (tr.signalIdx >= startIdx && tr.entryIdx <= cutoff) {
        tradeBySignalIdx.set(tr.signalIdx, tr);
        const closedNow = typeof tr.exitIdx === 'number' && tr.exitIdx <= cutoff;
        const kind: CausalDayOrderEvent['kind'] = !closedNow
          ? 'OPEN'
          : tr.outcome === 'PREMISE_EXIT'
          ? 'PREMISE_EXIT'
          : 'CLOSED';
        const badge =
          kind === 'OPEN'
            ? '持仓中'
            : kind === 'PREMISE_EXIT'
            ? '改口平仓'
            : tr.rMult >= 0
            ? `+${tr.rMult.toFixed(2)}R`
            : `${tr.rMult.toFixed(2)}R`;
        orderTimeline.push({
          key: `tr_${tr.id}`,
          barIdx: closedNow ? tr.exitIdx : tr.entryIdx,
          signalIdx: tr.signalIdx,
          side: tr.side,
          kind,
          label: `${tr.side > 0 ? '做多' : '做空'} · ${tr.setupLabel}`,
          badge,
          detail: closedNow
            ? tr.exitBasis ?? `在 ${tr.exitPx.toFixed(digits)} 平仓结案`
            : `已在 ${tr.entryPx.toFixed(digits)} 成交，保护性止损 ${tr.stopPx.toFixed(digits)}`,
          rMult: closedNow ? tr.rMult : undefined,
        });
      }
    }

    for (const p of master.plans ?? []) {
      if (p.signalIdx < startIdx || p.signalIdx > cutoff) continue;
      if (tradeBySignalIdx.has(p.signalIdx)) continue;
      const hasResolved = typeof p.resolvedIdx === 'number';
      const isCancelled = hasResolved && p.resolvedIdx! <= cutoff && !p.filled;
      const isActivePending = !hasResolved || p.resolvedIdx! > cutoff;
      if (isCancelled) {
        orderTimeline.push({
          key: `plan_cancel_${p.signalIdx}`,
          barIdx: p.resolvedIdx!,
          signalIdx: p.signalIdx,
          side: p.side,
          kind: 'CANCELLED',
          label: `${p.side > 0 ? '多单' : '空单'}挂单撤销 · ${p.setupLabel}`,
          badge: '未触发撤单',
          detail: `#${p.signalIdx} 计划价 ${p.plannedEntry.toFixed(digits)} 至 #${p.resolvedIdx} 未成交而撤销。`,
        });
      } else if (isActivePending) {
        orderTimeline.push({
          key: `plan_pend_${p.signalIdx}`,
          barIdx: p.signalIdx,
          signalIdx: p.signalIdx,
          side: p.side,
          kind: 'PENDING',
          label: `${p.side > 0 ? '多单' : '空单'}挂单埋伏 · ${p.setupLabel}`,
          badge: p.orderStyle === 'STOP' ? '突破挂单' : '限价接回',
          detail: `拟在 ${p.plannedEntry.toFixed(digits)} 入场，有效至 #${p.validUntil}。`,
        });
      }
    }

    for (const sk of master.skipped ?? []) {
      if (sk.signalIdx < startIdx || sk.signalIdx > cutoff) continue;
      const resolvedNow = typeof sk.resolvedIdx === 'number' && sk.resolvedIdx <= cutoff;
      orderTimeline.push({
        key: `skip_${sk.id}`,
        barIdx: sk.signalIdx,
        signalIdx: sk.signalIdx,
        side: sk.side,
        kind: 'SKIPPED',
        label: `按住手观望 · ${sk.setupLabel}`,
        badge: sk.reasonTag,
        detail: resolvedNow ? sk.passNote : sk.hesitateNote,
      });
    }

    orderTimeline.sort((a, b) => a.barIdx - b.barIdx || a.signalIdx - b.signalIdx);

    let prevActiveSide: 1 | -1 | null = null;
    for (const ev of orderTimeline) {
      if (ev.kind === 'PENDING' || ev.kind === 'OPEN' || ev.kind === 'PREMISE_EXIT' || ev.kind === 'CLOSED') {
        if (prevActiveSide !== null && prevActiveSide !== ev.side) {
          ev.isFlip = true;
        }
        prevActiveSide = ev.side;
      }
    }
  }

  return {
    dayNumber,
    dateLabel,
    startIdx,
    barInDay,
    phaseLabel,
    dayOpen,
    pdh,
    pdl,
    prevClose,
    hod,
    lod,
    openingGapAtr,
    openingGapLabel,
    openingGapFilled,
    magnets,
    orderTimeline,
  };
}
