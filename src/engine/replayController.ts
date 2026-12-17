import type {
  BiasDir,
  MarketCycleCode,
  MasterFocusZone,
  MasterGapLine,
  MasterSkippedNote,
  MasterTrade,
  OrderPlan,
  PAEvent,
  PAFvgZone,
  PAMarketBundle,
  PAMeasuredMove,
  PARealm,
  PASwingEvent,
  PATrendline,
  PlaybackSpeed,
} from '../types/schema';

type ExitFields = 'exitIdx' | 'exitPx' | 'exitBasis' | 'outcome' | 'rMult' | 'reviewNote' | 'targetReacted' | 'ambiguous';
type OpenTrade = Omit<MasterTrade, ExitFields> & { [K in ExitFields]?: never };
export type FrameTrade = MasterTrade | OpenTrade;

function openTradeAt(tr: MasterTrade, cutoff: number): OpenTrade {
  const { exitIdx, exitPx, exitBasis, outcome, rMult, reviewNote, targetReacted, ambiguous, ...visible } = tr;
  for (const key of ['trailEvent', 'midHoldEvent', 'addOnEvent', 'scaleOutEvent'] as const) {
    if ((visible[key]?.idx ?? 0) > cutoff) delete visible[key];
  }
  return visible;
}

export type ActiveMasterTradeView = (
  | { stage: 'OPEN'; trade: OpenTrade }
  | { stage: 'JUST_CLOSED'; trade: MasterTrade }
) & {
  liveStopPx: number;
  trailed: boolean;
  scaledOut: boolean;
  addedOn: boolean;
  positionSize: number;
  lockedR: number;
  liveR: number;
  liveThought: string;
  stageLabel: string;
  isNewBeat: boolean;
}

export function resolveCausalMasterStopAndR(
  tr: FrameTrade,
  cutoff: number,
  refPx: number,
): {
  liveStopPx: number;
  trailed: boolean;
  scaledOut: boolean;
  addedOn: boolean;
  positionSize: number;
  lockedR: number;
  liveR: number;
} {
  const risk = Math.max(1e-9, Math.abs(tr.entryPx - tr.stopPx));
  const scaledOut = Boolean(tr.scaleOutEvent && cutoff >= tr.scaleOutEvent.idx);
  const addedOn = Boolean(tr.addOnEvent && cutoff >= tr.addOnEvent.idx);

  let liveStopPx = tr.stopPx;
  let latestStopIdx = -1;
  if (tr.trailEvent && cutoff >= tr.trailEvent.idx && tr.trailEvent.idx >= latestStopIdx) {
    liveStopPx = tr.trailEvent.newStopPx;
    latestStopIdx = tr.trailEvent.idx;
  }
  if (tr.addOnEvent && cutoff >= tr.addOnEvent.idx && tr.addOnEvent.idx >= latestStopIdx) {
    liveStopPx = tr.addOnEvent.newStopPx;
    latestStopIdx = tr.addOnEvent.idx;
  }
  if (tr.scaleOutEvent && cutoff >= tr.scaleOutEvent.idx && tr.scaleOutEvent.idx >= latestStopIdx) {
    liveStopPx = tr.scaleOutEvent.newStopPx;
    latestStopIdx = tr.scaleOutEvent.idx;
  }

  const baseSize = scaledOut && tr.scaleOutEvent ? Math.max(0, 1.0 - tr.scaleOutEvent.closeSize) : 1.0;
  const addSize = addedOn && tr.addOnEvent ? tr.addOnEvent.addSize : 0;
  const lockedR = scaledOut && tr.scaleOutEvent ? tr.scaleOutEvent.lockedR : 0;
  const openR =
    baseSize * (((refPx - tr.entryPx) * tr.side) / risk) +
    (addedOn && tr.addOnEvent ? addSize * (((refPx - tr.addOnEvent.price) * tr.side) / risk) : 0);

  return {
    liveStopPx,
    trailed: latestStopIdx >= 0,
    scaledOut,
    addedOn,
    positionSize: Number((baseSize + addSize).toFixed(2)),
    lockedR,
    liveR: Number((lockedR + openR).toFixed(2)),
  };
}

export interface CausalMasterSnapshot {
  activeFocusZone: MasterFocusZone | null;
  visibleGaps: MasterGapLine[];
  activeTrade: ActiveMasterTradeView | null;
  visibleTrades: FrameTrade[];
  visibleSkipped: MasterSkippedNote[];
  activeSkipped: { note: MasterSkippedNote; resolved: boolean; text: string } | null;
  /** Strictly causal running stats of trades closed <= confirmedCutoff */
  realizedClosed: number;
  realizedWins: number;
  realizedLosses: number;
  realizedNetR: number;
  concurrentOpenCount: number;
  pendingPlan: OrderPlan | null;
  cancelledPlan: OrderPlan | null;
}

export interface CausalPAFrameSnapshot {
  cursorIdx: number;
  barSettled: boolean;
  alwaysIn: BiasDir;
  regime: MarketCycleCode;
  hCount: number;
  lCount: number;
  /** Latest confirmed PA/ICT event on THIS exact bar (masked while developing 0..99%!) */
  currentEvent: PAEvent | null;
  /** Most recent confirmed visible PA/ICT event up to cursorIdx */
  latestEvent: PAEvent | null;
  /** Visible confirmed events in recent window (<= cursorIdx and realm-filtered) */
  visibleEvents: PAEvent[];
  visibleSwings: PASwingEvent[];
  activeFvgs: PAFvgZone[];
  activeTrendlines: PATrendline[];
  activeMeasuredMoves: PAMeasuredMove[];
  todayMagnet: { pdh: number; pdl: number; dayOpen: number; startIdx: number } | null;
  /** 20-Year Price Action Master Mind strictly causal snapshot */
  masterState: CausalMasterSnapshot;
}

export interface DirectorPacing {
  tickDurationMs: number;
  postCloseHoldMs: number;
  delayMs: number;
  paceLabel: string;
  isKeyBeat: boolean;
}

export function isEventVisibleForLens(
  ev: PAEvent,
  effectiveRealm: PARealm,
  ictLensEnabled: boolean,
): boolean {
  if (ev.realm === 5) {
    return ictLensEnabled && effectiveRealm >= 5;
  }
  return ev.realm <= effectiveRealm;
}

function mapRegimeToFocusKind(r: MarketCycleCode): MasterFocusZone['kind'] {
  if (r === 9) return 'BARBWIRE';
  if (r === 3) return 'TREND_UP';
  if (r === -3) return 'TREND_DOWN';
  if (r === 1 || r === 2) return 'CHANNEL_UP';
  if (r === -1 || r === -2) return 'CHANNEL_DOWN';
  return 'RANGE';
}

/**
 * Computes a live, strictly-causal sliding Focus Zone anchored right at `cutoff` (ZERO 46-bar freeze!).
 * Automatically tracks every new bar, adapts window width (11K barbwire / 15K impulse / 20K channel or range),
 * switches promptly when market cycle shifts, and calculates real-time naked-chart criteria without ATR jargon.
 */
function buildLiveDynamicFocusZone(
  bundle: PAMarketBundle,
  cutoff: number,
  visibleGaps: MasterGapLine[],
): MasterFocusZone | null {
  const { bars, meta } = bundle;
  if (cutoff < 24 || cutoff >= bars.t.length) return null;

  let kind = mapRegimeToFocusKind(bars.regime[cutoff]);
  // 1-bar anti-flicker only between CHANNEL and RANGE; impulses & barbwire react immediately!
  if (cutoff >= 2 && kind !== 'BARBWIRE' && kind !== 'TREND_UP' && kind !== 'TREND_DOWN') {
    const prev1 = mapRegimeToFocusKind(bars.regime[cutoff - 1]);
    const prev2 = mapRegimeToFocusKind(bars.regime[cutoff - 2]);
    if (kind !== prev1 && prev1 === prev2) {
      kind = prev1;
    }
  }

  const win = kind === 'BARBWIRE' ? 11 : kind === 'TREND_UP' || kind === 'TREND_DOWN' ? 15 : 20;
  const s = Math.max(0, cutoff - (win - 1));
  const winBars = cutoff - s + 1;

  let hiPx = -Infinity;
  let loPx = Infinity;
  let above = 0;
  let below = 0;
  let crosses = 0;
  for (let k = s; k <= cutoff; k++) {
    if (bars.h[k] > hiPx) hiPx = bars.h[k];
    if (bars.l[k] < loPx) loPx = bars.l[k];
    const isAbove = bars.c[k] >= bars.ema20[k];
    const isBelow = bars.c[k] <= bars.ema20[k];
    if (isAbove) above++;
    if (isBelow) below++;
    if (k > s) {
      const prevAbove = bars.c[k - 1] >= bars.ema20[k - 1];
      if (isAbove !== prevAbove) crosses++;
    }
  }
  const avgBarH = Math.max(1e-9, bars.atr[cutoff]);
  const spanBars = (hiPx - loPx) / avgBarH;

  let ovSum = 0;
  let ovCnt = 0;
  for (let k = Math.max(s + 1, cutoff - 7); k <= cutoff; k++) {
    const r0 = Math.max(1e-9, bars.h[k] - bars.l[k]);
    const r1 = Math.max(1e-9, bars.h[k - 1] - bars.l[k - 1]);
    const ov = Math.max(0, Math.min(bars.h[k], bars.h[k - 1]) - Math.max(bars.l[k], bars.l[k - 1])) / Math.max(r0, r1);
    ovSum += ov;
    ovCnt++;
  }
  const ovPct = Math.round((ovSum / Math.max(1, ovCnt)) * 100);

  const openSameGap = [...visibleGaps]
    .reverse()
    .find(
      (g) =>
        (g.closedIdx === null || g.closedIdx > cutoff) &&
        (((kind === 'TREND_UP' || kind === 'CHANNEL_UP') && g.side > 0) ||
          ((kind === 'TREND_DOWN' || kind === 'CHANNEL_DOWN') && g.side < 0)),
    );

  // Find stable regime stretch start so prose doesn't flicker every bar while the box & numbers glide live!
  let stretchStart = cutoff;
  for (let k = cutoff - 1; k >= Math.max(0, cutoff - 45); k--) {
    if (mapRegimeToFocusKind(bars.regime[k]) === kind) stretchStart = k;
    else break;
  }

  const labels = {
    BARBWIRE: '紧密重叠区', TREND_UP: '多头脉冲', TREND_DOWN: '空头脉冲',
    CHANNEL_UP: '上行通道', CHANNEL_DOWN: '下行通道', RANGE: '震荡区间',
  };
  const label = labels[kind];
  const location = Math.round(100 * (bars.c[cutoff] - loPx) / Math.max(hiPx - loPx, 1e-9));
  const isBearBias = kind === 'TREND_DOWN' || kind === 'CHANNEL_DOWN';
  const guidance = kind === 'BARBWIRE'
    ? '高度重叠压缩，铁丝网内耐心空仓；等强实体收在重叠区外并出现跟进再考虑站队。'
    : kind === 'RANGE'
    ? `震荡区间上下博弈：当前收盘处于振幅 ${location}% 处，优先高抛低吸或先量两侧到边界空间，慎在中轴追单。`
    : kind === 'TREND_UP'
    ? `多头脉冲推进：买盘紧迫，关注缺口防守与首次浅回调（H1），避免盲目摸顶。`
    : kind === 'TREND_DOWN'
    ? `空头脉冲推进：卖压主导，关注缺口防守与首次浅反弹（L1），避免盲目抄底。`
    : kind === 'CHANNEL_UP'
    ? `上行通道运行：当前位于振幅 ${location}% 处，回调靠近均线或通道下沿留意二段买点，防追高。`
    : `下行通道运行：当前位于振幅 ${location}% 处，反弹靠近均线或通道上沿留意二段卖点，防杀跌。`;
  const note = `近 ${winBars} 根运行在 ${loPx.toFixed(meta.digits)}–${hiPx.toFixed(meta.digits)}（当前分位 ${location}%）。${guidance}`;
  const emaCriterion = isBearBias
    ? `${below}/${winBars} 压在 20 EMA 下方`
    : `${above}/${winBars} 站稳 20 EMA 上方`;
  const criteria = [
    emaCriterion,
    `穿均线 ${crosses} 次 · 近 8 对重叠 ${ovPct}%`,
    `区间高 ${spanBars.toFixed(1)} ATR${openSameGap ? ' · 同向缺口未补' : ''}`,
  ];

  return {
    id: stretchStart,
    startIdx: s,
    endIdx: cutoff,
    activeUntilIdx: cutoff,
    highPx: hiPx,
    lowPx: loPx,
    kind,
    label,
    note,
    criteria,
    gapLevel: openSameGap?.level,
    gapIdx: openSameGap?.createdIdx,
  };
}

/**
 * Strictly causal frame snapshot at `cursorIdx`:
 * - NEVER reveals any event/swing/FVG/trendline with `confirmIdx > cursorIdx`.
 * - While the current candle is still developing (`barSettled === false`), hides close-confirmed
 *   events on `cursorIdx` so there is ZERO intra-bar spoiler!
 */
export function getCausalFrameSnapshot(
  bundle: PAMarketBundle,
  cursorIdx: number,
  barSettled: boolean,
  effectiveRealm: PARealm,
  ictLensEnabled: boolean,
): CausalPAFrameSnapshot {
  const { bars } = bundle;
  const confirmedCutoff = barSettled ? cursorIdx : Math.max(0, cursorIdx - 1);
  const windowLeft = Math.max(0, cursorIdx - 120);

  const visibleEvents: PAEvent[] = [];
  let currentEvent: PAEvent | null = null;
  let latestEvent: PAEvent | null = null;

  for (let i = 0; i < bundle.events.length; i++) {
    const ev = bundle.events[i];
    if (ev.confirmIdx > confirmedCutoff) break;
    if (!isEventVisibleForLens(ev, effectiveRealm, ictLensEnabled)) continue;
    latestEvent = ev;
    if (ev.confirmIdx === cursorIdx && barSettled) {
      // Prefer higher-realm / more specific event if multiple land on same bar
      if (!currentEvent || ev.realm >= currentEvent.realm) {
        currentEvent = ev;
      }
    }
    if (ev.barIdx >= windowLeft) {
      visibleEvents.push(ev);
    }
  }

  const visibleSwings: PASwingEvent[] = [];
  if (effectiveRealm >= 4) {
    for (let i = 0; i < bundle.swings.length; i++) {
      const sw = bundle.swings[i];
      if (sw.confirmIdx > confirmedCutoff) break;
      if (sw.barIdx >= windowLeft) visibleSwings.push(sw);
    }
  }

  const activeFvgs: PAFvgZone[] = [];
  if (effectiveRealm >= 3) {
    for (let i = 0; i < bundle.fvgs.length; i++) {
      const z = bundle.fvgs[i];
      if (z.confirmIdx > confirmedCutoff) break;
      if (!ictLensEnabled && !z.isMeasuringGap) continue;
      const mitigatedAlready = z.mitigatedIdx !== undefined && z.mitigatedIdx <= confirmedCutoff;
      if (!mitigatedAlready && z.endIdx >= cursorIdx - 10 && z.startIdx >= windowLeft - 25) {
        activeFvgs.push({ ...z, endIdx: Math.min(z.endIdx, confirmedCutoff), mitigatedIdx: mitigatedAlready ? z.mitigatedIdx : undefined });
      } else if (ictLensEnabled && mitigatedAlready && z.startIdx >= cursorIdx - 50) {
        // When ICT lens is explicitly ON, also keep recently mitigated FVGs in view (strictly clipped to mitigatedIdx)
        activeFvgs.push({ ...z, endIdx: Math.min(z.endIdx, confirmedCutoff), mitigatedIdx: mitigatedAlready ? z.mitigatedIdx : undefined });
      }
    }
  }

  const activeTrendlines: PATrendline[] = [];
  if (effectiveRealm >= 4) {
    for (let i = 0; i < bundle.trendlines.length; i++) {
      const tl = bundle.trendlines[i];
      if (tl.confirmIdx > confirmedCutoff) break;
      if (tl.endIdx >= cursorIdx - 8 && tl.x2 >= windowLeft) {
        const broken = tl.brokenIdx !== undefined && tl.brokenIdx <= confirmedCutoff;
        activeTrendlines.push(broken ? tl : { ...tl, brokenIdx: undefined, endIdx: Math.min(tl.endIdx, confirmedCutoff) });
      }
    }
  }

  const activeMeasuredMoves: PAMeasuredMove[] = [];
  if (effectiveRealm >= 4) {
    for (let i = 0; i < bundle.measuredMoves.length; i++) {
      const mm = bundle.measuredMoves[i];
      if (mm.confirmIdx > confirmedCutoff) break;
      if (mm.endIdx >= cursorIdx && mm.aIdx >= windowLeft - 30) {
        activeMeasuredMoves.push({ ...mm, endIdx: Math.min(mm.endIdx, confirmedCutoff) });
      }
    }
  }

  let todayMagnet: { pdh: number; pdl: number; dayOpen: number; startIdx: number } | null = null;
  for (let i = bundle.magnets.length - 1; i >= 0; i--) {
    const m = bundle.magnets[i];
    if (m.startIdx <= cursorIdx) {
      todayMagnet = { pdh: m.pdh, pdl: m.pdl, dayOpen: m.dayOpen, startIdx: m.startIdx };
      break;
    }
  }

  // Strictly Causal Master Mind Snapshot (ZERO future leakage!)
  const ledger = bundle.master;
  let activeFocusZone: MasterFocusZone | null = null;
  const visibleGaps: MasterGapLine[] = [];
  let activeTrade: ActiveMasterTradeView | null = null;
  const visibleTrades: FrameTrade[] = [];
  const visibleSkipped: MasterSkippedNote[] = [];
  let activeSkipped: { note: MasterSkippedNote; resolved: boolean; text: string } | null = null;
  let pendingPlan: OrderPlan | null = null;
  let cancelledPlan: OrderPlan | null = null;
  let realizedClosed = 0;
  let realizedWins = 0;
  let realizedLosses = 0;
  let realizedNetR = 0;
  let concurrentOpenCount = 0;

  if (ledger) {
    // 1. Breakout Gap Lines (created <= confirmedCutoff, still open or closed within recent window)
    for (let i = 0; i < ledger.gaps.length; i++) {
      const g = ledger.gaps[i];
      if (g.createdIdx > confirmedCutoff) break;
      const bodyClosedAlready = g.bodyClosedIdx !== null && g.bodyClosedIdx <= confirmedCutoff;
      const visible = bodyClosedAlready && g.bodyClosedIdx !== null
        ? cursorIdx - g.bodyClosedIdx <= 12 && g.createdIdx >= windowLeft - 20
        : cursorIdx - g.createdIdx <= 90;
      if (visible) {
        visibleGaps.push({
          ...g,
          closedIdx: g.closedIdx !== null && g.closedIdx <= confirmedCutoff ? g.closedIdx : null,
          bodyClosedIdx: bodyClosedAlready ? g.bodyClosedIdx : null,
        });
      }
    }

    // 2. Live Dynamic Sliding Focus Zone (tracks every new candle strictly causally!)
    activeFocusZone = buildLiveDynamicFocusZone(bundle, confirmedCutoff, visibleGaps);

    // 3. Master Trades (strictly causal stage resolution!)
    const curClose = bars.c[confirmedCutoff];
    for (const rawPlan of ledger.plans ?? []) {
      if (rawPlan.signalIdx > confirmedCutoff) break;
      if (rawPlan.validUntil < confirmedCutoff) continue;
      const { resolvedIdx, filled, ...plan } = rawPlan;
      if (resolvedIdx === undefined || resolvedIdx > confirmedCutoff) pendingPlan = plan;
      else if (!filled && resolvedIdx === confirmedCutoff) cancelledPlan = plan;
    }
    for (let i = 0; i < ledger.trades.length; i++) {
      const tr = ledger.trades[i];
      if (tr.signalIdx > confirmedCutoff) break;
      // Never infer a working order from the set of eventually filled trades.
      if (tr.entryIdx > confirmedCutoff) continue;

      if (tr.exitIdx <= confirmedCutoff) {
        realizedClosed++;
        realizedNetR += tr.rMult;
        if (tr.rMult > 0.10) realizedWins++;
        else realizedLosses++;
      }

      const open = confirmedCutoff < tr.exitIdx ? openTradeAt(tr, confirmedCutoff) : null;
      if (open) {
        concurrentOpenCount++;
      }
      if (tr.exitIdx >= windowLeft - 5 || tr.signalIdx >= windowLeft) {
        visibleTrades.push(open ?? tr);
      }

      if (confirmedCutoff >= tr.signalIdx && cursorIdx <= tr.exitIdx + 4) {
        if (open) {
          const pos = resolveCausalMasterStopAndR(tr, confirmedCutoff, curClose);
          let liveThought = tr.entryNote;
          let stageLabel = tr.side > 0 ? '模拟持多中' : '模拟持空中';
          let isNewBeat = barSettled && cursorIdx === tr.entryIdx;
          let latestBeatIdx = tr.entryIdx;

          if (tr.midHoldEvent && confirmedCutoff >= tr.midHoldEvent.idx && tr.midHoldEvent.idx >= latestBeatIdx) {
            liveThought = tr.midHoldEvent.note;
            stageLabel = '价格回撤 · 维持原止损';
            isNewBeat = barSettled && cursorIdx === tr.midHoldEvent.idx;
            latestBeatIdx = tr.midHoldEvent.idx;
          }
          if (tr.trailEvent && confirmedCutoff >= tr.trailEvent.idx && tr.trailEvent.idx >= latestBeatIdx) {
            liveThought = tr.trailEvent.note;
            stageLabel = '移动止损 · 继续持仓';
            isNewBeat = barSettled && cursorIdx === tr.trailEvent.idx;
            latestBeatIdx = tr.trailEvent.idx;
          }
          if (tr.addOnEvent && confirmedCutoff >= tr.addOnEvent.idx && tr.addOnEvent.idx >= latestBeatIdx) {
            liveThought = tr.addOnEvent.note;
            stageLabel =
              barSettled && cursorIdx === tr.addOnEvent.idx
                ? '顺势加仓 · 加半仓'
                : '加仓后持有 · 统一止损';
            isNewBeat = barSettled && cursorIdx === tr.addOnEvent.idx;
            latestBeatIdx = tr.addOnEvent.idx;
          }
          if (tr.scaleOutEvent && confirmedCutoff >= tr.scaleOutEvent.idx && tr.scaleOutEvent.idx >= latestBeatIdx) {
            liveThought = tr.scaleOutEvent.note;
            stageLabel =
              barSettled && cursorIdx === tr.scaleOutEvent.idx
                ? `分批止盈 · 先平 ${tr.scaleOutEvent.pct}%`
                : '余仓持有 · 已调整止损';
            isNewBeat = barSettled && cursorIdx === tr.scaleOutEvent.idx;
            latestBeatIdx = tr.scaleOutEvent.idx;
          }

          activeTrade = {
            trade: open,
            stage: 'OPEN',
            liveStopPx: pos.liveStopPx,
            trailed: pos.trailed,
            scaledOut: pos.scaledOut,
            addedOn: pos.addedOn,
            positionSize: pos.positionSize,
            lockedR: pos.lockedR,
            liveR: pos.liveR,
            liveThought,
            stageLabel,
            isNewBeat,
          };
        } else {
          const closedPos = resolveCausalMasterStopAndR(tr, tr.exitIdx, tr.exitPx);
          const stageLabel =
            tr.scaleOutEvent && tr.addOnEvent
              ? '加仓后分批离场'
              : tr.scaleOutEvent && tr.outcome === 'TARGET_HIT'
              ? '分批止盈 · 触及第二目标'
              : tr.scaleOutEvent && (tr.outcome === 'TRAIL_WIN' || tr.outcome === 'BE')
              ? '平半仓后余仓触及止损'
              : tr.addOnEvent && tr.outcome === 'TARGET_HIT'
              ? '顺势加仓 · 触及止盈目标'
              : tr.outcome === 'TARGET_HIT'
              ? tr.exitIdx === tr.entryIdx
                ? '入场当根触及止盈目标'
                : '触及目标价 · 止盈离场'
              : tr.outcome === 'TRAIL_WIN'
              ? '触发移动止损'
              : tr.outcome === 'PREMISE_EXIT'
              ? '入场逻辑失效 · 提前离场'
              : tr.outcome === 'STOP_LOSS'
              ? tr.exitIdx === tr.entryIdx
                ? '入场当根触发止损'
                : '触发止损'
              : tr.outcome === 'BE'
              ? '触发止损 · 接近保本'
              : '持仓期或回放结束 · 收盘平仓';
          const closedView: ActiveMasterTradeView = {
            trade: tr,
            stage: 'JUST_CLOSED',
            liveStopPx: closedPos.liveStopPx,
            trailed: closedPos.trailed,
            scaledOut: closedPos.scaledOut,
            addedOn: closedPos.addedOn,
            positionSize: 0,
            lockedR: closedPos.lockedR,
            liveR: tr.rMult,
            liveThought: tr.reviewNote,
            stageLabel,
            isNewBeat: barSettled && cursorIdx === tr.exitIdx,
          };
          // Do not let a lingering post-close review overwrite an actively open runner after its close bar.
          if (activeTrade?.stage === 'OPEN' && cursorIdx > tr.exitIdx) {
            continue;
          }
          activeTrade = closedView;
        }
      }
    }

    // 4. Master Skipped Traps
    for (let i = 0; i < ledger.skipped.length; i++) {
      const raw = ledger.skipped[i];
      if (raw.signalIdx > confirmedCutoff) break;
      const isResolved = raw.resolvedIdx <= confirmedCutoff;
      const sk = isResolved ? raw : { ...raw, resolvedIdx: confirmedCutoff + 1, passNote: '' };
      if (sk.resolvedIdx >= windowLeft) {
        visibleSkipped.push(sk);
      }
      if (confirmedCutoff >= sk.signalIdx && cursorIdx <= raw.resolvedIdx + 3) {
        activeSkipped = {
          note: sk,
          resolved: isResolved,
          text: isResolved ? sk.passNote : sk.hesitateNote,
        };
      }
    }
  }

  return {
    cursorIdx,
    barSettled,
    alwaysIn: bars.alwaysIn[confirmedCutoff] ?? 0,
    regime: bars.regime[confirmedCutoff] ?? 0,
    hCount: bars.hCount[confirmedCutoff] ?? 0,
    lCount: bars.lCount[confirmedCutoff] ?? 0,
    currentEvent,
    latestEvent,
    visibleEvents,
    visibleSwings,
    activeFvgs: activeFvgs.slice(-5),
    activeTrendlines: activeTrendlines.slice(-2),
    activeMeasuredMoves: activeMeasuredMoves.slice(-2),
    todayMagnet,
    masterState: {
      activeFocusZone,
      visibleGaps: visibleGaps.slice(-4),
      activeTrade,
      visibleTrades: visibleTrades.slice(-6),
      visibleSkipped: visibleSkipped.slice(-5),
      activeSkipped,
      realizedClosed,
      realizedWins,
      realizedLosses,
      realizedNetR: Number(realizedNetR.toFixed(2)),
      concurrentOpenCount,
      pendingPlan,
      cancelledPlan,
    },
  };
}

/**
 * Smart Director pacing:
 * - Fast-forwards uneventful chop so attention stays effortlessly locked
 * - Slows down and gives calm reading beat when a PA/ICT structure confirms
 */
export function computeDirectorPacing(
  snap: CausalPAFrameSnapshot,
  speed: PlaybackSpeed,
  smartDirector: boolean,
): DirectorPacing {
  // Base candle evolution times calibrated for calm, unhurried bar-by-bar observation
  const baseGrowMap: Record<PlaybackSpeed, number> = {
    0.25: 3200,
    0.5: 2000,
    1: 1200,
    2: 680,
    4: 320,
  };
  const baseHoldMap: Record<PlaybackSpeed, number> = {
    0.25: 1500,
    0.5: 950,
    1: 560,
    2: 290,
    4: 140,
  };

  let tickDurationMs = baseGrowMap[speed];
  let postCloseHoldMs = baseHoldMap[speed];
  let paceLabel = speed === 0.25 ? '0.25× 慢赏' : `${speed}× 匀速`;
  let isKeyBeat = false;

  if (smartDirector) {
    const mt = snap.masterState.activeTrade;
    const pending = snap.masterState.pendingPlan;
    if (mt && mt.isNewBeat) {
      isKeyBeat = true;
      postCloseHoldMs = Math.max(2400, Math.round(baseHoldMap[speed] * 4.2));
      if (speed >= 4) tickDurationMs = 560;
      paceLabel = `模拟复盘 · ${mt.stageLabel}`;
    } else if (pending && snap.barSettled && pending.signalIdx === snap.cursorIdx) {
      isKeyBeat = true;
      postCloseHoldMs = Math.max(2000, Math.round(baseHoldMap[speed] * 3.5));
      if (speed >= 4) tickDurationMs = 560;
      paceLabel = `挂单计划 · ${pending.setupLabel}`;
    } else if (snap.currentEvent) {
      isKeyBeat = true;
      const holdMult = snap.currentEvent.realm >= 4 ? 3.8 : 2.9;
      postCloseHoldMs = Math.max(1700, Math.round(baseHoldMap[speed] * holdMult));
      if (speed >= 4) {
        tickDurationMs = 560;
      }
      paceLabel = `放慢细看 · ${snap.currentEvent.shortLabel}`;
    } else if (snap.regime === 9) {
      // Pass smoothly through dull tight trading range chop without jarring jumps
      tickDurationMs = Math.round(tickDurationMs * 0.65);
      postCloseHoldMs = Math.max(120, Math.round(postCloseHoldMs * 0.55));
      paceLabel = '平稳过渡 · 紧密区间';
    } else if (Math.abs(snap.regime) === 3) {
      paceLabel = '脉冲推进';
    } else {
      paceLabel = '智能节奏';
    }
  }

  return {
    tickDurationMs,
    postCloseHoldMs,
    delayMs: tickDurationMs + postCloseHoldMs,
    paceLabel,
    isKeyBeat,
  };
}

export function pickDefaultOpeningBar(bundle: PAMarketBundle, effectiveRealm: PARealm): number {
  const firstSessionStart = bundle.magnets?.find((m) => m.startIdx >= bundle.meta.warmupEndIdx)?.startIdx;
  const minIdx = Math.max(bundle.meta.warmupEndIdx, firstSessionStart ?? 210);
  const maxIdx = Math.max(minIdx + 10, bundle.meta.totalBars - 90);
  // Include both cancelled and filled orders in the guided opening.
  const firstPlan = bundle.master?.plans?.find(p => p.signalIdx >= minIdx + 12 && p.signalIdx <= maxIdx);
  if (firstPlan) return Math.max(minIdx, firstPlan.signalIdx - 8);
  const target = bundle.events.find(
    (e) => e.confirmIdx >= minIdx + 24 && e.confirmIdx <= maxIdx && e.realm <= effectiveRealm,
  );
  if (target) {
    return Math.max(minIdx, target.confirmIdx - 6);
  }
  return minIdx + 24;
}

export function pickRandomPAStart(
  bundle: PAMarketBundle,
  effectiveRealm: PARealm,
  ictLensEnabled: boolean,
): number {
  const minIdx = Math.max(bundle.meta.warmupEndIdx, 210);
  const maxIdx = Math.max(minIdx + 20, bundle.meta.totalBars - 70);
  const candidates = bundle.events.filter(
    (e) =>
      e.confirmIdx >= minIdx + 15 &&
      e.confirmIdx <= maxIdx &&
      isEventVisibleForLens(e, effectiveRealm, ictLensEnabled),
  );
  if (candidates.length > 0) {
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    return Math.max(minIdx, picked.confirmIdx - 8);
  }
  return minIdx + Math.floor(Math.random() * Math.max(1, maxIdx - minIdx));
}

const CORE_FALLBACK_KINDS: Record<string, PAEvent['kind'][]> = {
  equation: ['MTR_SETUP', 'H2_L2_PB', 'BREAKOUT_FT_OK'],
  'direction-odds': ['ALWAYS_IN_FLIP', 'BREAKOUT_FT_OK', 'FAILED_BREAKOUT_TRAP'],
  calibration: ['ICT_LIQUIDITY_SWEEP', 'ICT_FVG_RETEST', 'ICT_MSS_DISPLACEMENT', 'FAILED_BREAKOUT_TRAP'],
  'sizing-stops': ['REVERSAL_BAR', 'MTR_SETUP', 'OUTSIDE_BAR'],
  management: ['TWENTY_GAP_BARS', 'CLIMAX_EXHAUSTION', 'H2_L2_PB'],
  scaling: ['TIGHT_TR_BARBWIRE', 'FAILED_BREAKOUT_TRAP', 'H1_L1_PB'],
  'scalp-swing': ['BREAKOUT_FT_OK', 'H2_L2_PB', 'MTR_SETUP'],
  orders: ['BREAKOUT_FT_OK', 'FAILED_BREAKOUT_TRAP', 'H2_L2_PB'],
  costs: ['TIGHT_TR_BARBWIRE', 'II_IOI_MODE'],
  discipline: ['TIGHT_TR_BARBWIRE', 'CLIMAX_EXHAUSTION', 'BREAKOUT_FT_WEAK'],
  'entry-timing': ['REVERSAL_BAR', 'TWO_BAR_REVERSAL', 'II_IOI_MODE'],
  legs: ['H2_L2_PB', 'WEDGE_THREE_PUSH'],
  'trend-life': ['ALWAYS_IN_FLIP', 'SPIKE_LAUNCH', 'EMA_GAP_BAR', 'CLIMAX_EXHAUSTION'],
  magnets: ['OPENING_MAGNET_TEST', 'DOUBLE_TOP_BOTTOM', 'FAILED_BREAKOUT_TRAP'],
  'measured-moves': ['MEASURING_GAP', 'SPIKE_LAUNCH', 'BREAKOUT_FT_OK'],
  tests: ['DOUBLE_TOP_BOTTOM', 'ICT_FVG_RETEST', 'MTR_SETUP'],
  ranges: ['FAILED_BREAKOUT_TRAP', 'TIGHT_TR_BARBWIRE', 'DOUBLE_TOP_BOTTOM', 'BREAKOUT_FT_WEAK'],
  'day-types': ['OPENING_MAGNET_TEST', 'SPIKE_LAUNCH', 'TIGHT_TR_BARBWIRE'],
  sessions: ['OPENING_MAGNET_TEST', 'FAILED_BREAKOUT_TRAP', 'BREAKOUT_FT_OK'],
  opening: ['OPENING_MAGNET_TEST', 'FAILED_BREAKOUT_TRAP', 'SPIKE_LAUNCH'],
  timeframes: ['ICT_MSS_DISPLACEMENT', 'OPENING_MAGNET_TEST', 'ALWAYS_IN_FLIP'],
  'htf-options': ['OPENING_MAGNET_TEST', 'ALWAYS_IN_FLIP', 'BREAKOUT_FT_OK'],
};

/**
 * Targeted Weakness Replay:
 * Jumps ~7 bars BEFORE the next real-market occurrence of `coreId` (across all 39 PA Core Capabilities!)
 * so the learner watches the setup build naturally from left to right and practices muscle memory.
 */
export function pickTargetedCoreBar(
  bundle: PAMarketBundle,
  coreId: string,
  currentCursor: number,
): { barIdx: number; event: PAEvent } | null {
  const minIdx = Math.max(bundle.meta.warmupEndIdx, 210);
  const maxConfirm = bundle.meta.totalBars - 30;
  const inBounds = (e: PAEvent | undefined): e is PAEvent =>
    Boolean(e && e.confirmIdx >= minIdx + 10 && e.confirmIdx < maxConfirm);

  let valid: PAEvent[] = (bundle.eventsByCore[coreId] ?? [])
    .map((idx) => bundle.events[idx])
    .filter(inBounds);

  if (valid.length === 0) {
    const kinds = CORE_FALLBACK_KINDS[coreId];
    if (kinds && kinds.length > 0) {
      // Try highest-priority kind first (e.g. OPENING_MAGNET_TEST on intraday), then broaden cleanly
      const primaryMatches = bundle.events.filter((e) => e.kind === kinds[0] && inBounds(e));
      if (primaryMatches.length > 0) {
        valid = primaryMatches;
      } else {
        const kindSet = new Set(kinds);
        valid = bundle.events.filter((e) => kindSet.has(e.kind) && inBounds(e));
      }

      // Enrich structural cores by preferring events aligned with Measured Moves, Range regimes, or Master Plans
      if (coreId === 'measured-moves' && bundle.measuredMoves.length > 0) {
        const mmAligned = valid.filter((e) =>
          bundle.measuredMoves.some((mm) => Math.abs(mm.confirmIdx - e.confirmIdx) <= 6),
        );
        if (mmAligned.length > 0) valid = mmAligned;
      } else if (coreId === 'ranges') {
        const rangeAligned = valid.filter((e) => {
          const r = bundle.bars.regime[e.confirmIdx];
          return r === 0 || r === 9;
        });
        if (rangeAligned.length > 0) valid = rangeAligned;
      } else if (
        (coreId === 'orders' || coreId === 'equation' || coreId === 'management' || coreId === 'sizing-stops') &&
        bundle.master?.plans?.length
      ) {
        const planAligned = valid.filter((e) =>
          bundle.master!.plans!.some((p) => Math.abs(p.signalIdx - e.confirmIdx) <= 3),
        );
        if (planAligned.length > 0) valid = planAligned;
      }
    }
  }

  if (valid.length === 0) return null;

  // Prefer an event ahead of current cursor; wrap around cleanly if at end
  const ahead = valid.find((e) => e.confirmIdx > currentCursor + 14);
  const chosen = ahead ?? valid[Math.floor(Math.random() * valid.length)];
  return {
    barIdx: Math.max(minIdx, chosen.confirmIdx - 7),
    event: chosen,
  };
}
