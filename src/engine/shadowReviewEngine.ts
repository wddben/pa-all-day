import type { MasterTrade, PAMarketBundle } from '../types/schema';

export interface ShadowExitComparison {
  tradeId: number;
  signalIdx: number;
  setupLabel: string;
  side: 1 | -1;
  /** Bar index when BOTH actual managed trade and unmanaged shadow path have settled (strictly causal visibility floor). */
  settledIdx: number;
  managedExitIdx: number;
  fixedExitIdx: number;
  managedR: number;
  fixedR: number;
  deltaR: number;
  managementTags: string[];
  fixedOutcome: 'TARGET_HIT' | 'STOP_LOSS' | 'TIME_EXIT';
  gapPrice?: number;
  ambiguous: boolean;
  summary: string;
}

function defaultMaxHoldBars(tfMinutes: number, tradeStyle?: 'SCALP' | 'SWING'): number {
  const isIntra = tfMinutes <= 15;
  if (tradeStyle === 'SCALP') return isIntra ? 12 : 20;
  return isIntra ? 17 : 32;
}

function hasDynamicManagement(tr: MasterTrade): boolean {
  return Boolean(
    tr.scaleOutEvent ||
      tr.trailEvent ||
      tr.addOnEvent ||
      tr.outcome === 'PREMISE_EXIT' ||
      tr.outcome === 'TRAIL_WIN' ||
      tr.outcome === 'BE',
  );
}

/**
 * Pure causal shadow-exit evaluator for Master Mind trades that underwent dynamic management
 * (scale-out, trailing/BE stop, or premise invalidation exit).
 * Compares actual managed R against holding the exact same fill to the original stop, target,
 * and time limit without intervention. A comparison becomes visible ONLY at `settledIdx = max(managedExit, fixedExit)`.
 */
export function buildShadowExitComparisons(
  bundle: PAMarketBundle,
  throughIdx = bundle.bars.c.length - 1,
): Map<number, ShadowExitComparison[]> {
  const bySettled = new Map<number, ShadowExitComparison[]>();
  const trades = bundle.master?.trades;
  if (!trades?.length) return bySettled;

  const { bars, meta } = bundle;
  const maxIdx = Math.min(throughIdx, bars.c.length - 1);

  for (const tr of trades) {
    if (typeof tr.exitIdx !== 'number' || tr.exitIdx > maxIdx) continue;
    if (!hasDynamicManagement(tr)) continue;

    const side = tr.side;
    const entryPx = tr.entryPx;
    const risk = Math.abs(entryPx - tr.stopPx);
    if (!(risk > 0)) continue;

    const maxHold = defaultMaxHoldBars(meta.tfMinutes, tr.tradeStyle);
    const limitIdx = Math.min(bars.c.length - 1, tr.entryIdx + maxHold);
    const startIdx = tr.orderStyle === 'DIRECT_CLOSE' ? tr.entryIdx + 1 : tr.entryIdx;
    let ambiguous = Boolean(tr.ambiguous);

    for (let i = startIdx; i <= Math.min(maxIdx, limitIdx); i++) {
      const openPx = bars.o[i];
      const highPx = bars.h[i];
      const lowPx = bars.l[i];
      const closePx = bars.c[i];

      const isFillBar = i === tr.entryIdx;
      const gapTarget = !isFillBar && (openPx - tr.targetPx) * side >= 0;
      const gapStop = !isFillBar && (openPx - tr.stopPx) * side <= 0;
      const hitStop = side > 0 ? lowPx <= tr.stopPx : highPx >= tr.stopPx;
      const hitTarget = side > 0 ? highPx >= tr.targetPx : lowPx <= tr.targetPx;
      const closeReachedTarget = (closePx - tr.targetPx) * side >= 0;

      if (!gapStop && !gapTarget && hitStop && hitTarget) {
        ambiguous = true;
      }

      let exitPx: number | null = null;
      let fixedOutcome: ShadowExitComparison['fixedOutcome'] = 'TIME_EXIT';
      let gapPrice: number | undefined;

      if (gapTarget) {
        exitPx = openPx;
        fixedOutcome = 'TARGET_HIT';
        gapPrice = openPx;
      } else if (hitStop) {
        exitPx = gapStop ? openPx : tr.stopPx;
        fixedOutcome = 'STOP_LOSS';
        if (gapStop) gapPrice = openPx;
      } else if (hitTarget && (!isFillBar || closeReachedTarget)) {
        exitPx = tr.targetPx;
        fixedOutcome = 'TARGET_HIT';
      } else if (i === limitIdx) {
        exitPx = closePx;
        fixedOutcome = 'TIME_EXIT';
      }

      if (exitPx === null) continue;

      const fixedR = Number((((exitPx - entryPx) * side) / risk).toFixed(2));
      const managedR = tr.rMult;
      const deltaR = Number((managedR - fixedR).toFixed(2));
      const settledIdx = Math.max(tr.exitIdx, i);

      if (settledIdx <= maxIdx && Math.abs(deltaR) >= 0.05) {
        const tags: string[] = [];
        if (tr.scaleOutEvent) tags.push('分批减半');
        if (tr.trailEvent) tags.push('移动保护');
        if (tr.outcome === 'PREMISE_EXIT') tags.push('逻辑失效撤退');
        if (tags.length === 0) tags.push('动态管理');

        const fixedLabel =
          fixedOutcome === 'TARGET_HIT'
            ? `#${i} 抵达原目标`
            : fixedOutcome === 'STOP_LOSS'
            ? `#${i} 触发原止损`
            : `#${i} 到期收盘平仓`;

        const summary =
          deltaR > 0
            ? `${tags.join(' + ')}保住了收益/减少了亏损（比死拿原计划多 ${deltaR >= 0 ? '+' : ''}${deltaR.toFixed(2)}R；若不动将于 ${fixedLabel}）。`
            : `${tags.join(' + ')}降低了持仓风险，但让出了 ${Math.abs(deltaR).toFixed(2)}R 后续空间（若不动将于 ${fixedLabel}）。`;

        const bucket = bySettled.get(settledIdx) ?? [];
        bucket.push({
          tradeId: tr.id,
          signalIdx: tr.signalIdx,
          setupLabel: tr.setupLabel,
          side,
          settledIdx,
          managedExitIdx: tr.exitIdx,
          fixedExitIdx: i,
          managedR,
          fixedR,
          deltaR,
          managementTags: tags,
          fixedOutcome,
          gapPrice,
          ambiguous,
          summary,
        });
        bySettled.set(settledIdx, bucket);
      }
      break;
    }
  }

  return bySettled;
}

const shadowReviewCache = new WeakMap<PAMarketBundle, Map<number, ShadowExitComparison[]>>();

export function getCachedShadowReviews(bundle: PAMarketBundle): Map<number, ShadowExitComparison[]> {
  let cached = shadowReviewCache.get(bundle);
  if (!cached) {
    cached = buildShadowExitComparisons(bundle);
    shadowReviewCache.set(bundle, cached);
  }
  return cached;
}

/**
 * Return causal shadow exit comparisons settled within `[confirmedCutoff - lookbackBars, confirmedCutoff]`.
 */
export function getVisibleShadowReviews(
  bundle: PAMarketBundle,
  confirmedCutoff: number,
  lookbackBars = 6,
): ShadowExitComparison[] {
  const map = getCachedShadowReviews(bundle);
  const start = Math.max(0, confirmedCutoff - lookbackBars);
  const visible: ShadowExitComparison[] = [];
  for (let idx = confirmedCutoff; idx >= start; idx--) {
    const items = map.get(idx);
    if (items?.length) {
      visible.push(...items);
    }
  }
  return visible;
}
