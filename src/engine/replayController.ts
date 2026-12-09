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
  let crosses = 0;
  for (let k = s; k <= cutoff; k++) {
    if (bars.h[k] > hiPx) hiPx = bars.h[k];
    if (bars.l[k] < loPx) loPx = bars.l[k];
    const isAbove = bars.c[k] >= bars.ema20[k];
    if (isAbove) above++;
    if (k > s) {
      const prevAbove = bars.c[k - 1] >= bars.ema20[k - 1];
      if (isAbove !== prevAbove) crosses++;
    }
  }
  const below = winBars - above;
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

  const pick = (opts: string[]) => opts[stretchStart % opts.length];
  const d = meta.digits;
  const loStr = loPx.toFixed(d);
  const hiStr = hiPx.toFixed(d);
  const gapStr = openSameGap ? openSameGap.level.toFixed(d) : null;

  let label: string;
  let note: string;
  let criteria: string[];

  if (kind === 'BARBWIRE') {
    label = '铁丝网重叠停手区';
    note = pick([
      '注意眼前这一小块：几根小实体和十字星挤在 20 EMA 旁边互相重叠。这是典型的铁丝网，多空都在犹豫，我也把手放在键盘外面，安静等着。',
      '上下影线来回扫，谁也没把谁推出去。铁丝网里空仓就是最稳的交易，等市场先走出离开这里的实体再看。',
      '波动缩得很紧，贴着均线左右晃。我希望市场先走出两根脱离这里的扎实 K 线，在那之前，什么都不做。',
    ]);
    criteria = [`左侧 ${winBars}K`, `均线旁重叠 ${ovPct}%`, `窄幅压缩 · 约 ${spanBars.toFixed(1)} 根 K 高`];
  } else if (kind === 'TREND_UP') {
    label = '多头脉冲推进区';
    note = pick([
      `看眼前左侧这十来根：阳线实体连续推离 20 EMA，回调很浅。${gapStr ? `下方 ${gapStr} 那个突破缺口还敞开着，多头控盘很稳。` : '这种时候别猜顶，耐心等一个浅回踩。'}`,
      '买盘愿意在相对高位继续接力，空头连两根像样的阴线都凑不齐。我希望接下来能有一个小停顿，给我顺手接多的落脚点。',
      '左边走得很干脆，回调几乎不怎么重叠。此刻脑子里只留顺多思路，哪怕错过第一下也不去逆势摸顶。',
    ]);
    criteria = [`左侧 ${winBars}K`, `${above}/${winBars} 站 20EMA 上`, openSameGap ? '突破缺口未补' : `穿均线仅 ${crosses} 次`];
  } else if (kind === 'TREND_DOWN') {
    label = '空头脉冲下推区';
    note = pick([
      `看眼前左侧这一段急跌：阴线实体扎实，反抽很弱。${gapStr ? `上方 ${gapStr} 的缺口一直没补上，卖盘没有松手。` : '顺着这股劲儿，只等反弹遇阻再空，不去盲目接刀。'}`,
      '空头连续把收盘压在低端，左侧早抄底的多头基本被套住了。我希望后面走一两根弱反抽，让我用舒服的结构止损顺空。',
      '单边下推阶段，第一次反向阳线大概率只是空头短线落袋。先尊重空头，耐心等均线一带的卖压表态。',
    ]);
    criteria = [`左侧 ${winBars}K`, `${below}/${winBars} 压 20EMA 下`, openSameGap ? '突破缺口未补' : `穿均线仅 ${crosses} 次`];
  } else if (kind === 'CHANNEL_UP') {
    label = '左侧多头通道';
    note = pick([
      `退后半步看左边这段：价格沿着 20 EMA 稳步抬高高低点（${loStr}–${hiStr}）。通道里追高容易挨回踩，等靠拢均线或前低再看。`,
      '典型的进二退一上涨通道。空头偶尔拉出一两根阴线，但很快又被买盘兜回来。我把视线放在均线附近，等一个干净的 H1 或 H2 回调。',
      '左侧多头通道有节奏地往上爬。做这种盘面不用急，回调到位时用信号 K 紧损顺势接一段 ≥1:1 短波或波段，容错率最高。',
    ]);
    criteria = [`左侧 ${winBars}K`, `${above}/${winBars} 站 20EMA 上`, `穿线 ${crosses} 次${openSameGap ? ' · 缺口未补' : ''}`];
  } else if (kind === 'CHANNEL_DOWN') {
    label = '左侧空头通道';
    note = pick([
      `看左边这段：高点一次比一次低，价格稳稳压在 20 EMA 下方（${loStr}–${hiStr}）。别在底沿追空，等反抽靠拢均线再看卖压。`,
      '持续压制的下跌通道，多头反弹往往走不远就受阻。我把注意力留在上沿和 20 EMA 一带，希望下一段反抽给出干净的 L1/L2 信号。',
      '每次反弹都有套牢盘趁机解套离场，高点不断下移。稳住节奏，只等反弹乏力后的顺空机会。',
    ]);
    criteria = [`左侧 ${winBars}K`, `${below}/${winBars} 压 20EMA 下`, `穿线 ${crosses} 次${openSameGap ? ' · 缺口未补' : ''}`];
  } else {
    label = '左侧震荡箱体';
    note = pick([
      `把左侧这二十根框起来看：${loStr} 到 ${hiStr} 之间反复穿均线，缺口也留不住。箱体中间三分之一一律空仓，只盯上下沿外 1/3 的假破与清晰拒斥。`,
      '这里明显走成了双向震荡：涨上去有人卖，跌下来有人接。在这种背景里追突破八成吃回拉的亏，只等摸到箱体边界、盈亏比满足 ≥1:1 时再做边缘高抛低吸。',
      '影线来回交错，市场暂时没有单边共识。箱体中段安安静静空仓，只有贴近上下沿且走出干脆拒斥 K 线时，我才会用 1R 紧损拿一段回中轴或对侧短波。',
    ]);
    criteria = [`左侧 ${winBars}K`, `反复穿 20EMA ${crosses} 次`, `箱高约 ${spanBars.toFixed(1)} 根 K 线`];
  }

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
    // 1. Breakout Gap Lines (created <= confirmedCutoff, still open or closed within recent window)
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

    // 2. Live Dynamic Sliding Focus Zone (tracks every new candle strictly causally!)
    activeFocusZone = buildLiveDynamicFocusZone(bundle, confirmedCutoff, visibleGaps);

    // 3. Master Trades (strictly causal stage resolution!)
    const curClose = bars.c[cursorIdx] ?? bars.c[confirmedCutoff];
    for (let i = 0; i < ledger.trades.length; i++) {
      const tr = ledger.trades[i];
      if (tr.signalIdx > confirmedCutoff) break;

      if (tr.exitIdx <= confirmedCutoff) {
        realizedClosed++;
        realizedNetR += tr.rMult;
        if (tr.rMult > 0.10) realizedWins++;
        else realizedLosses++;
      }

      if (tr.exitIdx >= windowLeft - 5 || tr.signalIdx >= windowLeft) {
        visibleTrades.push(tr);
      }

      if (confirmedCutoff >= tr.signalIdx && cursorIdx <= tr.exitIdx + 4) {
        if (confirmedCutoff < tr.entryIdx) {
          // Do not overwrite an exact exit-bar JUST_CLOSED celebration/review card with a next-bar STALKING signal
          if (activeTrade?.stage === 'JUST_CLOSED' && activeTrade.trade.exitIdx === confirmedCutoff) {
            continue;
          }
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
            stageLabel:
              tr.orderStyle === 'WAIT_CONFIRM'
                ? `观察信号 K · 多看 ${tr.waitBars} 根确认`
                : tr.orderStyle === 'LIMIT'
                ? '关键位限价挂单等待回踩'
                : '信号 K 挂单等待触发',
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
          const isWin = tr.rMult > 0.10;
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
              ? tr.exitIdx === tr.entryIdx
                ? '进场当根达标 · 干脆落袋'
                : '抵达目标位 · 落袋收尾'
              : tr.outcome === 'TRAIL_WIN'
              ? '移动止损落袋'
              : tr.outcome === 'PREMISE_EXIT'
              ? '前提破坏 · 主动认错离场'
              : tr.outcome === 'STOP_LOSS'
              ? tr.exitIdx === tr.entryIdx
                ? '进场当根止损 · 坦然翻篇'
                : '触发结构止损 · 坦然翻篇'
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
