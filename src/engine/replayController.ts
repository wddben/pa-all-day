import type {
  BiasDir,
  MarketCycleCode,
  MasterFocusZone,
  MasterGapLine,
  MasterSkippedNote,
  MasterTrade,
  PAEvent,
  PAFvgZone,
  PAMarketBundle,
  PAMeasuredMove,
  PARealm,
  PASwingEvent,
  PATrendline,
  PlaybackSpeed,
} from '../types/schema';

export interface ActiveMasterTradeView {
  trade: MasterTrade;
  stage: 'STALKING' | 'OPEN' | 'JUST_CLOSED';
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
  tr: MasterTrade,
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
  visibleTrades: MasterTrade[];
  visibleSkipped: MasterSkippedNote[];
  activeSkipped: { note: MasterSkippedNote; resolved: boolean; text: string } | null;
  /** Strictly causal running stats of trades closed <= confirmedCutoff */
  realizedClosed: number;
  realizedWins: number;
  realizedLosses: number;
  realizedNetR: number;
  /** Overall full-archive Master ledger stats for this market */
  archiveWinRatePct: number;
  archiveTotalTrades: number;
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
  todayMagnet: { pdh: number; pdl: number; dayOpen: number } | null;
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
        activeFvgs.push(z);
      } else if (ictLensEnabled && mitigatedAlready && z.startIdx >= cursorIdx - 50) {
        // When ICT lens is explicitly ON, also keep recently mitigated FVGs in view (strictly clipped to mitigatedIdx)
        activeFvgs.push(z);
      }
    }
  }

  const activeTrendlines: PATrendline[] = [];
  if (effectiveRealm >= 4) {
    for (let i = 0; i < bundle.trendlines.length; i++) {
      const tl = bundle.trendlines[i];
      if (tl.confirmIdx > confirmedCutoff) break;
      if (tl.endIdx >= cursorIdx - 8 && tl.x2 >= windowLeft) {
        activeTrendlines.push(tl);
      }
    }
  }

  const activeMeasuredMoves: PAMeasuredMove[] = [];
  if (effectiveRealm >= 4) {
    for (let i = 0; i < bundle.measuredMoves.length; i++) {
      const mm = bundle.measuredMoves[i];
      if (mm.confirmIdx > confirmedCutoff) break;
      if (mm.endIdx >= cursorIdx && mm.aIdx >= windowLeft - 30) {
        activeMeasuredMoves.push(mm);
      }
    }
  }

  let todayMagnet: { pdh: number; pdl: number; dayOpen: number } | null = null;
  if (effectiveRealm >= 4) {
    for (let i = 0; i < bundle.magnets.length; i++) {
      const m = bundle.magnets[i];
      if (cursorIdx >= m.startIdx && cursorIdx <= m.endIdx) {
        todayMagnet = { pdh: m.pdh, pdl: m.pdl, dayOpen: m.dayOpen };
        break;
      }
    }
  }

  // Strictly Causal Master Mind Snapshot (ZERO future leakage!)
  const ledger = bundle.master;
  let activeFocusZone: MasterFocusZone | null = null;
  const visibleGaps: MasterGapLine[] = [];
  let activeTrade: ActiveMasterTradeView | null = null;
  const visibleTrades: MasterTrade[] = [];
  const visibleSkipped: MasterSkippedNote[] = [];
  let activeSkipped: { note: MasterSkippedNote; resolved: boolean; text: string } | null = null;
  let realizedClosed = 0;
  let realizedWins = 0;
  let realizedLosses = 0;
  let realizedNetR = 0;

  if (ledger) {
    // 1. Focus Zone (most recent zone already confirmed at <= confirmedCutoff)
    for (let i = 0; i < ledger.focusZones.length; i++) {
      const fz = ledger.focusZones[i];
      if (fz.endIdx > confirmedCutoff) break;
      if (fz.activeUntilIdx >= cursorIdx) {
        activeFocusZone = fz;
      }
    }

    // 2. Breakout Gap Lines (created <= confirmedCutoff, still open or closed within recent window)
    for (let i = 0; i < ledger.gaps.length; i++) {
      const g = ledger.gaps[i];
      if (g.createdIdx > confirmedCutoff) break;
      const bodyClosedAlready = g.bodyClosedIdx !== null && g.bodyClosedIdx <= confirmedCutoff;
      if (!bodyClosedAlready && cursorIdx - g.createdIdx <= 90) {
        visibleGaps.push(g);
      } else if (bodyClosedAlready && g.bodyClosedIdx !== null && cursorIdx - g.bodyClosedIdx <= 12 && g.createdIdx >= windowLeft - 20) {
        visibleGaps.push(g);
      }
    }

    // 3. Master Trades (strictly causal stage resolution!)
    const curClose = bars.c[cursorIdx] ?? bars.c[confirmedCutoff];
    for (let i = 0; i < ledger.trades.length; i++) {
      const tr = ledger.trades[i];
      if (tr.signalIdx > confirmedCutoff) break;

      if (tr.exitIdx <= confirmedCutoff) {
        realizedClosed++;
        realizedNetR += tr.rMult;
        if (tr.rMult > 0.12) realizedWins++;
        else realizedLosses++;
      }

      if (tr.exitIdx >= windowLeft - 5 || tr.signalIdx >= windowLeft) {
        visibleTrades.push(tr);
      }

      if (confirmedCutoff >= tr.signalIdx && cursorIdx <= tr.exitIdx + 4) {
        if (confirmedCutoff < tr.entryIdx) {
          activeTrade = {
            trade: tr,
            stage: 'STALKING',
            liveStopPx: tr.stopPx,
            trailed: false,
            scaledOut: false,
            addedOn: false,
            positionSize: 0,
            lockedR: 0,
            liveR: 0,
            liveThought: tr.stalkNote,
            stageLabel: tr.orderStyle === 'WAIT_CONFIRM' ? `观察信号 K · 多看 ${tr.waitBars} 根确认` : '信号 K 挂单等待触发',
            isNewBeat: barSettled && cursorIdx === tr.signalIdx,
          };
        } else if (confirmedCutoff < tr.exitIdx) {
          const pos = resolveCausalMasterStopAndR(tr, confirmedCutoff, curClose);
          let liveThought = tr.entryNote;
          let stageLabel = tr.side > 0 ? '实盘持多中' : '实盘持空中';
          let isNewBeat = barSettled && cursorIdx === tr.entryIdx;
          let latestBeatIdx = tr.entryIdx;

          if (tr.midHoldEvent && confirmedCutoff >= tr.midHoldEvent.idx && tr.midHoldEvent.idx >= latestBeatIdx) {
            liveThought = tr.midHoldEvent.note;
            stageLabel = '正常回踩 · 稳住结构止损';
            isNewBeat = barSettled && cursorIdx === tr.midHoldEvent.idx;
            latestBeatIdx = tr.midHoldEvent.idx;
          }
          if (tr.trailEvent && confirmedCutoff >= tr.trailEvent.idx && tr.trailEvent.idx >= latestBeatIdx) {
            liveThought = tr.trailEvent.note;
            stageLabel = '已移损护本 · 顺势持有';
            isNewBeat = barSettled && cursorIdx === tr.trailEvent.idx;
            latestBeatIdx = tr.trailEvent.idx;
          }
          if (tr.addOnEvent && confirmedCutoff >= tr.addOnEvent.idx && tr.addOnEvent.idx >= latestBeatIdx) {
            liveThought = tr.addOnEvent.note;
            stageLabel =
              barSettled && cursorIdx === tr.addOnEvent.idx
                ? '顺势滚仓 · 安全垫加半仓'
                : '滚仓持有 · 统一止损推进';
            isNewBeat = barSettled && cursorIdx === tr.addOnEvent.idx;
            latestBeatIdx = tr.addOnEvent.idx;
          }
          if (tr.scaleOutEvent && confirmedCutoff >= tr.scaleOutEvent.idx && tr.scaleOutEvent.idx >= latestBeatIdx) {
            liveThought = tr.scaleOutEvent.note;
            stageLabel =
              barSettled && cursorIdx === tr.scaleOutEvent.idx
                ? `分批止盈 · 先平 ${tr.scaleOutEvent.pct}%`
                : '余仓博波段 · 保本护利中';
            isNewBeat = barSettled && cursorIdx === tr.scaleOutEvent.idx;
            latestBeatIdx = tr.scaleOutEvent.idx;
          }

          activeTrade = {
            trade: tr,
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
          const isWin = tr.rMult > 0.12;
          const stageLabel =
            tr.scaleOutEvent && tr.addOnEvent
              ? '滚仓并分批 · 全程收尾'
              : tr.scaleOutEvent && tr.outcome === 'TARGET_HIT'
              ? '分批全胜 · 抵达远端目标'
              : tr.scaleOutEvent && (tr.outcome === 'TRAIL_WIN' || tr.outcome === 'BE')
              ? '先锁半仓 · 余仓保本收尾'
              : tr.addOnEvent && tr.outcome === 'TARGET_HIT'
              ? '顺势滚仓 · 协同抵达目标'
              : tr.outcome === 'TARGET_HIT'
              ? '抵达目标位 · 落袋收尾'
              : tr.outcome === 'TRAIL_WIN'
              ? '移动止损落袋'
              : tr.outcome === 'PREMISE_EXIT'
              ? '前提破坏 · 主动认错离场'
              : tr.outcome === 'STOP_LOSS'
              ? '触发结构止损 · 坦然翻篇'
              : isWin
              ? '动能放缓 · 顺手收网'
              : '横盘磨蹭 · 主动平仓';
          activeTrade = {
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
        }
      }
    }

    // 4. Master Skipped Traps
    for (let i = 0; i < ledger.skipped.length; i++) {
      const sk = ledger.skipped[i];
      if (sk.signalIdx > confirmedCutoff) break;
      if (sk.resolvedIdx >= windowLeft) {
        visibleSkipped.push(sk);
      }
      if (confirmedCutoff >= sk.signalIdx && cursorIdx <= sk.resolvedIdx + 3) {
        const resolved = confirmedCutoff >= sk.resolvedIdx;
        activeSkipped = {
          note: sk,
          resolved,
          text: resolved ? sk.passNote : sk.hesitateNote,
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
      archiveWinRatePct: ledger?.stats.winRatePct ?? 0,
      archiveTotalTrades: ledger?.stats.totalTrades ?? 0,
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
    if (mt && mt.isNewBeat) {
      isKeyBeat = true;
      postCloseHoldMs = Math.max(2400, Math.round(baseHoldMap[speed] * 4.2));
      if (speed >= 4) tickDurationMs = 560;
      paceLabel = `大师节点 · ${mt.stageLabel}`;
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
  const minIdx = Math.max(bundle.meta.warmupEndIdx, 210);
  const maxIdx = Math.max(minIdx + 10, bundle.meta.totalBars - 90);
  // Start ~8 bars before the first rich Master campaign so the learner immediately sees the Master's eye in action!
  const firstTrade = bundle.master?.trades.find((t) => t.signalIdx >= minIdx + 15 && t.signalIdx <= maxIdx);
  if (firstTrade) {
    return Math.max(minIdx, firstTrade.signalIdx - 8);
  }
  const target = bundle.events.find(
    (e) => e.confirmIdx >= minIdx + 30 && e.confirmIdx <= maxIdx && e.realm <= effectiveRealm,
  );
  if (target) {
    return Math.max(minIdx, target.confirmIdx - 6);
  }
  return minIdx + 30;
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

/**
 * Targeted Weakness Replay:
 * Jumps ~7 bars BEFORE the next real-market occurrence of `coreId` so the learner watches
 * the setup build naturally from left to right and practices muscle memory!
 */
export function pickTargetedCoreBar(
  bundle: PAMarketBundle,
  coreId: string,
  currentCursor: number,
): { barIdx: number; event: PAEvent } | null {
  const indices = bundle.eventsByCore[coreId];
  if (!indices || indices.length === 0) return null;

  const minIdx = Math.max(bundle.meta.warmupEndIdx, 210);
  const valid = indices
    .map((idx) => bundle.events[idx])
    .filter((e) => e && e.confirmIdx >= minIdx + 10 && e.confirmIdx < bundle.meta.totalBars - 30);

  if (valid.length === 0) return null;

  // Prefer an event ahead of current cursor; wrap around cleanly if at end
  const ahead = valid.find((e) => e.confirmIdx > currentCursor + 14);
  const chosen = ahead ?? valid[Math.floor(Math.random() * valid.length)];
  return {
    barIdx: Math.max(minIdx, chosen.confirmIdx - 7),
    event: chosen,
  };
}
