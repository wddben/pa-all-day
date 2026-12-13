import type {
  ForwardAction,
  ForwardConfidence,
  ForwardContext,
  ForwardOutcome,
  ForwardReading,
  PAEvent,
  PAMarketBundle,
} from '../types/schema';

export const HISTORY = 40;
export const HORIZON = 5;
export const BAND = 0.5;
export const outcomes = ['上移', '小变动', '下移'] as const;
export const contexts = ['趋势延续', '区间来回', '反转尝试', '尚不明确'] as const;
export const actions = ['等突破', '等回调', '先观望'] as const;
export const levels = [40, 60, 80] as const;

export interface Forecast {
  context: ForwardContext;
  prediction: ForwardOutcome;
  action: ForwardAction;
  confidence: ForwardConfidence;
}

export type Reading = ForwardReading;

// Eligibility uses timestamps and information already known at the anchor.
// The selection never queries future prices, events, fills or the model's bias.
function measurable({ bars, meta }: PAMarketBundle, i: number) {
  if (i < Math.max(meta.warmupEndIdx, HISTORY - 1) || i + HORIZON >= bars.t.length || !(bars.atr[i] > 0)) return false;
  if (meta.tfMinutes < 1440) {
    for (let j = i + 1; j <= i + HORIZON; j++) {
      if (bars.t[j] - bars.t[j - 1] !== meta.tfMinutes * 60) return false;
    }
  }
  return true;
}

export function availableAnchors(
  bundle: { meta: PAMarketBundle['meta']; bars: Pick<PAMarketBundle['bars'], 't' | 'atr'> },
  past: Reading[],
): number[] {
  const { bars, meta } = bundle;
  const used = new Set(past.filter(x => x.market === meta.id).map(x => x.timestamp));
  const blocked = new Int32Array(bars.t.length + 1);
  if (used.size > 0) {
    for (let u = 0; u < bars.t.length; u++) {
      if (!used.has(bars.t[u])) continue;
      // Exclude windows whose 5-bar future [i+1..i+HORIZON] overlaps any bar shown during reading u ([u-HISTORY+1..u+HORIZON]).
      const lo = Math.max(0, u - HISTORY + 1 - HORIZON);
      const hi = Math.min(bars.t.length - 1, u + HORIZON - 1);
      if (lo <= hi) {
        blocked[lo] += 1;
        blocked[hi + 1] -= 1;
      }
    }
  }
  const minStart = Math.max(meta.warmupEndIdx, HISTORY - 1);
  let activeBlock = 0;
  const anchors: number[] = [];
  for (let i = 0; i + HORIZON < bars.t.length; i++) {
    activeBlock += blocked[i];
    if (i < minStart || activeBlock > 0) continue;
    if (measurable(bundle as PAMarketBundle, i)) anchors.push(i);
  }
  return anchors;
}

export function classifyMove(change: number): Reading['actual'] {
  return change >= BAND - 1e-10 ? '上移' : change <= -BAND + 1e-10 ? '下移' : '小变动';
}

export function readPath({ bars }: PAMarketBundle, i: number) {
  if (i < HISTORY - 1 || i + HORIZON >= bars.t.length || !(bars.atr[i] > 0)) throw Error('行情窗口不完整');
  const start = bars.c[i];
  const units = (price: number) => (price - start) / bars.atr[i];
  const path = Array.from({ length: HORIZON }, (_, j) => i + 1 + j);
  const net = units(bars.c[i + HORIZON]);
  const high = Math.max(start, ...path.map(j => bars.h[j]));
  const low = Math.min(start, ...path.map(j => bars.l[j]));
  const above = path.filter(j => bars.c[j] > bars.h[i]);
  const below = path.filter(j => bars.c[j] < bars.l[i]);
  return {
    actual: classifyMove(net), net, up: units(high), down: units(low),
    above: above.length, below: below.length,
    first: above[0] === i + 1 ? '收在 #40 高点上方' : below[0] === i + 1 ? '收在 #40 低点下方' : '收在 #40 高低点之间',
  };
}

export function calibration(records: Reading[]) {
  return levels.map(level => {
    const group = records.filter(x => x.confidence === level);
    const hits = group.filter(x => x.actual === x.prediction).length;
    return { level, hits, count: group.length, rate: group.length ? Math.round(hits * 100 / group.length) : null };
  });
}

/** A retrospective reference, never used to select, label or grade a question.
 * Match the same event AND side. Count only windows finished at the anchor.
 */
export function priorExamples(data: PAMarketBundle, anchor: number) {
  const event = data.events.filter(e => e.confirmIdx <= anchor && e.confirmIdx > anchor - HORIZON && e.realm !== 5).at(-1);
  if (!event) return null;
  return earlierOutcomes(data, anchor, event);
}

export function earlierOutcomes(data: PAMarketBundle, anchor: number, event: PAEvent) {
  const counts = { 上移: 0, 小变动: 0, 下移: 0 };
  let n = 0;
  for (const e of data.events) {
    if (e.confirmIdx + HORIZON > anchor) break;
    if (e.kind !== event.kind || e.side !== event.side || !measurable(data, e.confirmIdx)) continue;
    counts[readPath(data, e.confirmIdx).actual]++;
    n++;
  }
  return { event, n, counts };
}
