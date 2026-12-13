import {
  mapMasterSetupToCoreId,
  type MasterSkippedNote,
  type OrderPlan,
  type PAEvent,
  type PAFvgZone,
  type PAMarketBundle,
  type PAMeasuredMove,
  type PASwingEvent,
  type PATrendline,
} from '../types/schema';
import { PA_EVENT_SCRIPTS } from '../content/paNarratives';
import { formatPrice } from '../engine/commentaryComposer';
import { resolveCausalMasterStopAndR, type FrameTrade } from '../engine/replayController';

export type PAHotspotKind =
  | 'EVENT'
  | 'FVG'
  | 'TRENDLINE'
  | 'MM'
  | 'SWING'
  | 'MASTER_TRADE'
  | 'MASTER_SKIP'
  | 'MASTER_PLAN';

export interface PAChartHotspot {
  id: string;
  kind: PAHotspotKind;
  priority: number;
  x: number;
  y: number;
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  tone: 'bull' | 'bear' | 'accent' | 'ict' | 'neutral';
  shortTitle: string;
  event?: PAEvent;
  fvg?: PAFvgZone;
  trendline?: PATrendline;
  mm?: PAMeasuredMove;
  swing?: PASwingEvent;
  masterTrade?: FrameTrade;
  masterSkip?: MasterSkippedNote;
  masterPlanOrder?: OrderPlan;
}

export interface LiveBarAnatomy {
  isBull: boolean;
  bodyPct: number;       // 0..100
  upperTailPct: number;  // 0..100
  lowerTailPct: number;  // 0..100
  closePosPct: number;   // 0..100 (100 = high, 0 = low)
  openNorm: number;      // 0..1 from bottom
  closeNorm: number;     // 0..1 from bottom
  atrRatio: number;
}

export interface LiveDiagnosticCheck {
  label: string;
  detail: string;
  status: 'pass' | 'warn' | 'danger';
}

export interface MasterTradePlanCard {
  directionLabel: string;
  styleLabel: string;
  isEntered: boolean;
  isClosed: boolean;
  isWin: boolean;
  entryPx: string;
  stopLabel: string;
  stopPx: string;
  targetPx: string;
  exitPx?: string;
  rText?: string;
  stalkNote: string;
  waitPlanText?: string;
  entryBasis: string;
  entryReason: string;
  stopBasis: string;
  stopReason: string;
  trailNote?: string;
  midHoldNote?: string;
  targetBasis: string;
  targetReason: string;
  focusCriteria?: string[];
  addOn?: {
    price: string;
    addSize: number;
    newStopPx: string;
    basis: string;
    note: string;
  };
  scaleOut?: {
    price: string;
    pct: number;
    lockedR: string;
    newStopPx: string;
    basis: string;
    note: string;
  };
  exitBasis?: string;
  exitIsDiscretionary?: boolean;
  exitNote?: string;
}

export interface PATeachingCard {
  id: string;
  kindLabel: string;
  title: string;
  tone: PAChartHotspot['tone'];
  metrics: { label: string; value: string }[];
  anatomy?: LiveBarAnatomy;
  checks?: LiveDiagnosticCheck[];
  contextVerdict?: { tone: 'good' | 'caution' | 'danger'; text: string };
  masterPlan?: MasterTradePlanCard;
  sectionLabels?: [string, string, string];
  whyHere: string;
  howToUse: string;
  pitfall: string;
  ictBridge?: string;
  bookRef: string;
  coreId: string;
  anchorX: number;
  anchorY: number;
}

export function hitTestPAHotspots(
  hotspots: PAChartHotspot[],
  px: number,
  py: number,
  isTouch = false,
): PAChartHotspot | null {
  const pad = isTouch ? 12 : 6;
  let best: PAChartHotspot | null = null;
  let bestScore = -1e9;

  for (let i = 0; i < hotspots.length; i++) {
    const hs = hotspots[i];
    if (px >= hs.x - pad && px <= hs.x + hs.w + pad && py >= hs.y - pad && py <= hs.y + hs.h + pad) {
      const cx = hs.x + hs.w * 0.5;
      const cy = hs.y + hs.h * 0.5;
      const dist = Math.hypot(px - cx, py - cy);
      const score = hs.priority * 100 - dist * 0.15;
      if (score > bestScore) {
        bestScore = score;
        best = hs;
      }
    }
  }
  return best;
}

/**
 * Strictly causal live physical anatomy + transparent 5-dimension checks for any real bar.
 * Replaces opaque legacy "5/7 score" with visible, inspectable chart facts!
 */
function buildLiveAnatomyAndChecks(
  bundle: PAMarketBundle,
  barIdx: number,
  side: 1 | 0 | -1,
  kind?: PAEvent['kind'],
): {
  anatomy: LiveBarAnatomy;
  checks: LiveDiagnosticCheck[];
  contextVerdict: { tone: 'good' | 'caution' | 'danger'; text: string };
} {
  const b = bundle.bars;
  const i = Math.max(0, Math.min(b.t.length - 1, barIdx));
  const o = b.o[i];
  const h = b.h[i];
  const l = b.l[i];
  const c = b.c[i];
  const rng = Math.max(1e-9, h - l);
  const body = Math.abs(c - o);
  const upTail = h - Math.max(o, c);
  const dnTail = Math.min(o, c) - l;
  const closePos = (c - l) / rng;
  const atr = Math.max(1e-9, b.atr[i]);
  const e20 = b.ema20[i];
  const ai = b.alwaysIn[i];
  const reg = b.regime[i];

  const anatomy: LiveBarAnatomy = {
    isBull: c >= o,
    bodyPct: Math.round((body / rng) * 100),
    upperTailPct: Math.round((upTail / rng) * 100),
    lowerTailPct: Math.round((dnTail / rng) * 100),
    closePosPct: Math.round(closePos * 100),
    openNorm: (o - l) / rng,
    closeNorm: closePos,
    atrRatio: Number((rng / atr).toFixed(2)),
  };

  // Strictly causal prior-10 lookback (bars[max(0,i-10) .. i-1], NEVER seeded with bar i!)
  const prevStart = Math.max(0, i - 10);
  let prevHi = -Infinity;
  let prevLo = Infinity;
  for (let k = prevStart; k < i; k++) {
    if (b.h[k] > prevHi) prevHi = b.h[k];
    if (b.l[k] < prevLo) prevLo = b.l[k];
  }
  if (!Number.isFinite(prevHi)) prevHi = h;
  if (!Number.isFinite(prevLo)) prevLo = l;

  const dir = side !== 0 ? side : c >= o ? 1 : -1;
  const priorSwingAtr = dir > 0 ? Math.max(0, (prevHi - l) / atr) : Math.max(0, (h - prevLo) / atr);
  const nearKeyLevel =
    dir > 0
      ? l <= prevLo + 0.3 * atr || Math.abs(l - e20) <= 0.45 * atr
      : h >= prevHi - 0.3 * atr || Math.abs(h - e20) <= 0.45 * atr;
  const goodClose = dir > 0 ? closePos >= 0.62 : closePos <= 0.38;
  const favTailPct = dir > 0 ? anatomy.lowerTailPct : anatomy.upperTailPct;
  const oppTailPct = dir > 0 ? anatomy.upperTailPct : anatomy.lowerTailPct;
  const prevH = i > 0 ? b.h[i - 1] : h;
  const prevL = i > 0 ? b.l[i - 1] : l;
  const prevRng = Math.max(1e-9, prevH - prevL);
  const overlap = Math.max(0, Math.min(h, prevH) - Math.max(l, prevL)) / Math.max(rng, prevRng);

  const isTrendKind =
    kind === 'STRONG_TREND_BAR' ||
    kind === 'BREAKOUT_FT_OK' ||
    kind === 'BREAKOUT_FT_WEAK' ||
    kind === 'SPIKE_LAUNCH' ||
    kind === 'ALWAYS_IN_FLIP' ||
    kind === 'ICT_MSS_DISPLACEMENT' ||
    kind === 'MEASURING_GAP' ||
    kind === 'CLIMAX_EXHAUSTION';
  const isCompressionKind =
    kind === 'II_IOI_MODE' ||
    kind === 'TIGHT_TR_BARBWIRE' ||
    (kind === 'OUTSIDE_BAR' && side === 0);

  let checks: LiveDiagnosticCheck[];

  if (isTrendKind) {
    const bodyStrong = anatomy.bodyPct >= 55;
    const extClose = dir > 0 ? anatomy.closePosPct >= 75 : anatomy.closePosPct <= 25;
    const healthySize = anatomy.atrRatio >= 0.75 && anatomy.atrRatio <= 2.35;
    const emaSideOk = (dir > 0 && c >= e20) || (dir < 0 && c <= e20);
    checks = [
      {
        label: '① 实体占比',
        detail: bodyStrong
          ? `实体占全幅 ${anatomy.bodyPct}%，主动市价单占主导`
          : `实体仅占 ${anatomy.bodyPct}%，影线干扰偏多`,
        status: bodyStrong ? 'pass' : 'warn',
      },
      {
        label: '② 极值收盘',
        detail: extClose
          ? `收盘位于全幅 ${anatomy.closePosPct}%（紧贴${dir > 0 ? '顶端' : '底端'}无回吐）`
          : `收盘落于 ${anatomy.closePosPct}%，尾盘出现一定反拉`,
        status: extClose ? 'pass' : 'warn',
      },
      {
        label: '③ 相对振幅',
        detail:
          anatomy.atrRatio > 2.35
            ? `振幅约 ${anatomy.atrRatio.toFixed(1)} 倍平均 K 线，体量异常偏大需防高潮回抽`
            : healthySize
            ? `振幅约 ${anatomy.atrRatio.toFixed(1)} 倍平均 K 线，力度饱满且止损可控`
            : `振幅仅 ${anatomy.atrRatio.toFixed(1)} 倍平均 K 线，动能相对温和`,
        status: healthySize ? 'pass' : 'warn',
      },
      {
        label: '④ 脱离重叠',
        detail:
          overlap <= 0.5
            ? `与前根重叠仅 ${Math.round(overlap * 100)}%，价格脱离干脆`
            : `与前根重叠 ${Math.round(overlap * 100)}%，仍在旧区换手`,
        status: overlap <= 0.5 ? 'pass' : 'warn',
      },
      {
        label: '⑤ 均线与大势',
        detail: emaSideOk
          ? `收盘站稳 20 EMA ${dir > 0 ? '上方' : '下方'}，结构方向明确`
          : `仍处在 20 EMA 反向一侧，需盯紧次根跟进验真伪`,
        status: emaSideOk ? 'pass' : 'warn',
      },
    ];
  } else if (isCompressionKind) {
    const tightRisk = anatomy.atrRatio <= 1.1;
    const emaDist = Math.abs(c - e20) / atr;
    checks = [
      {
        label: '① 振幅与压缩',
        detail: tightRisk
          ? `当前振幅约 ${anatomy.atrRatio.toFixed(1)} 倍均幅，属于窄幅蓄势（止损距离小）`
          : `当前振幅约 ${anatomy.atrRatio.toFixed(1)} 倍均幅，宽幅拉锯止损偏宽`,
        status: tightRisk ? 'pass' : 'warn',
      },
      {
        label: '② 均线粘合度',
        detail:
          emaDist <= 0.65
            ? `紧贴 20 EMA（偏离约 ${emaDist.toFixed(1)} 根 K 线），多空均衡`
            : `远离 20 EMA（偏离约 ${emaDist.toFixed(1)} 根 K 线），谨防演变为最后旗形`,
        status: emaDist <= 0.65 ? 'pass' : 'warn',
      },
      {
        label: '③ 实体表态',
        detail:
          anatomy.bodyPct <= 25
            ? `十字星（实体 ${anatomy.bodyPct}%），方向完全未决`
            : `实体占 ${anatomy.bodyPct}%，收盘位于全幅 ${anatomy.closePosPct}%`,
        status: anatomy.bodyPct <= 25 ? 'warn' : 'pass',
      },
      {
        label: '④ 重叠结构',
        detail: `与前根重叠 ${Math.round(overlap * 100)}%，属于典型双边平衡区`,
        status: reg === 9 ? 'danger' : 'warn',
      },
      {
        label: '⑤ 执行边界',
        detail:
          reg === 9
            ? '处于铁丝网停手区：禁止在内部追单，必须等强实体脱离箱体'
            : '突破模式未分胜负：等待次根明确越过边界并收出实体再顺势跟随',
        status: reg === 9 ? 'danger' : 'pass',
      },
    ];
  } else {
    checks = [
      {
        label: '① 左侧摆动',
        detail:
          priorSwingAtr >= 1.8
            ? `左侧已走出约 ${priorSwingAtr.toFixed(1)} ATR 空间，具备真实可博弈幅度`
            : `左侧波幅仅约 ${priorSwingAtr.toFixed(1)} ATR，空间有限需防区间拉锯`,
        status: priorSwingAtr >= 1.8 ? 'pass' : 'warn',
      },
      {
        label: '② 关键位置',
        detail: nearKeyLevel ? '触及近 10 根波段极值或 20 EMA 支撑/阻力带' : '位于区间中段，边界位置优势较弱',
        status: nearKeyLevel ? 'pass' : 'warn',
      },
      {
        label: '③ 收盘站位',
        detail: goodClose
          ? `收盘落于全幅 ${anatomy.closePosPct}%（${dir > 0 ? '偏强收高' : '偏强收低'}）`
          : `收盘落于全幅 ${anatomy.closePosPct}%，偏向中段犹豫`,
        status: goodClose ? 'pass' : 'warn',
      },
      {
        label: '④ 影线拒斥',
        detail:
          oppTailPct <= 24
            ? `${dir > 0 ? '下' : '上'}影 ${favTailPct}% / 反向影线仅 ${oppTailPct}%，尾端干净`
            : `反向影线偏长（${oppTailPct}%），说明对手盘阻力犹存`,
        status: oppTailPct <= 24 ? 'pass' : 'warn',
      },
      {
        label: '⑤ 语境匹配',
        detail:
          (dir > 0 && ai === 1) || (dir < 0 && ai === -1)
            ? `与当前 Always In ${dir > 0 ? '多头' : '空头'}大方向同频`
            : ai === 0
            ? '当前处于双向震荡期，宜只做区间外沿高赔率边界'
            : '属于逆当前主势方向，必须配合趋势线破位或二次测试确认',
        status:
          (dir > 0 && ai === 1) || (dir < 0 && ai === -1)
            ? 'pass'
            : (dir > 0 && reg <= -2) || (dir < 0 && reg >= 2)
            ? 'danger'
            : 'warn',
      },
    ];
  }

  // Context Verdict based on strictly causal Always In + Market Cycle
  let contextVerdict: { tone: 'good' | 'caution' | 'danger'; text: string };
  if (kind === 'EMA_GAP_BAR') {
    contextVerdict = {
      tone: 'caution',
      text:
        side > 0
          ? '多头趋势首次整根落于均线下方（MAG）：短线常先反抽测试前高，但已亮起趋势老化与潜在 MTR 见顶黄灯。'
          : '空头趋势首次整根站上均线上方（MAG）：短线常先回探前低，但已亮起空头松动与潜在 MTR 见底黄灯。',
    };
  } else if (kind === 'CLIMAX_EXHAUSTION') {
    contextVerdict = {
      tone: 'caution',
      text: '趋势行至中后段的巨幅高潮警告：不代表立刻 V 型反转，但严禁情绪化追单，防范进入两段式修正或震荡区间。',
    };
  } else if (reg === 9) {
    contextVerdict = {
      tone: 'danger',
      text: '铁丝网 / 紧密区间预警：此处高重叠、低赔率，单根形态极易失效，优先观望。',
    };
  } else if (side !== 0 && ((dir > 0 && (reg === -3 || reg === -2)) || (dir < 0 && (reg === 3 || reg === 2)))) {
    contextVerdict = {
      tone: 'danger',
      text: '逆紧通道 / 逆脉冲高危背景：第一次反转尝试常变顺势旗形，务必先等趋势线破位与二次确认。',
    };
  } else if (side !== 0 && ((dir > 0 && ai === 1) || (dir < 0 && ai === -1))) {
    contextVerdict = {
      tone: 'good',
      text: `顺应 Always In ${dir > 0 ? '多头' : '空头'}大背景：顺势信号容错度较高，盯紧次根触发与跟进。`,
    };
  } else {
    contextVerdict = {
      tone: 'caution',
      text: '双向换手 / 转换过渡背景：适合按区间边界或等待二次测试确认后再定调。',
    };
  }

  return { anatomy, checks, contextVerdict };
}

export function buildPATeachingCard(
  hs: PAChartHotspot,
  bundle: PAMarketBundle,
  cursorIdx?: number,
): PATeachingCard {
  const digits = bundle.meta.digits;
  const cutoff = cursorIdx ?? bundle.meta.totalBars - 1;

  if (hs.masterPlanOrder) {
    const plan = hs.masterPlanOrder;
    const isLong = plan.side > 0;
    const risk = Math.max(1e-9, Math.abs(plan.plannedEntry - plan.stopPx));
    const rr = (Math.abs(plan.targetPx - plan.plannedEntry) / risk).toFixed(2);
    const waitPlanText =
      plan.orderStyle === 'LIMIT'
        ? `尚未成交：在关键结构位 ${formatPrice(plan.plannedEntry, digits)} 挂限价单等回踩（有效至 #${plan.validUntil}），若开盘跳过目标或破坏前提即撤销。`
        : `尚未成交：在信号 K ${isLong ? '高点上方' : '低点下方'} ${formatPrice(plan.plannedEntry, digits)} 挂 Stop 突破单（有效至 #${plan.validUntil}），等待价格自己触发。`;
    return {
      id: hs.id,
      kindLabel: '模拟计划 · 待触发挂单',
      title: plan.setupLabel,
      tone: isLong ? 'bull' : 'bear',
      metrics: [
        { label: '方向', value: isLong ? '拟做多' : '拟做空' },
        { label: '挂单方式', value: `${plan.orderStyle === 'LIMIT' ? '限价' : '突破'} ${formatPrice(plan.plannedEntry, digits)}` },
        { label: '结构止损', value: formatPrice(plan.stopPx, digits) },
        { label: '预设目标', value: `${formatPrice(plan.targetPx, digits)} (${rr}R)` },
        { label: '有效窗口', value: `至 #${plan.validUntil}` },
      ],
      contextVerdict: {
        tone: 'caution',
        text: plan.reasons?.length ? `信号依据 · ${plan.reasons.join(' · ')}` : waitPlanText,
      },
      masterPlan: {
        directionLabel: isLong ? '做多' : '做空',
        styleLabel: plan.orderStyle === 'LIMIT' ? '限价回测' : '突破触发',
        isEntered: false,
        isClosed: false,
        isWin: false,
        entryPx: formatPrice(plan.plannedEntry, digits),
        stopLabel: '结构止损',
        stopPx: formatPrice(plan.stopPx, digits),
        targetPx: formatPrice(plan.targetPx, digits),
        stalkNote: plan.stalkNote ?? waitPlanText,
        waitPlanText,
        entryBasis: plan.orderStyle === 'LIMIT' ? '计划 · 关键位限价挂单' : '计划 · Stop 单突破触发',
        entryReason: plan.stalkNote ?? waitPlanText,
        stopBasis: '计划 · 结构极值外止损',
        stopReason: `结构止损设在 ${formatPrice(plan.stopPx, digits)}，守住此处说明前提尚在。`,
        targetBasis: '计划 · 结构目标',
        targetReason: `预设目标 ${formatPrice(plan.targetPx, digits)}（计划赔率约 ${rr}R）。`,
      },
      whyHere: plan.stalkNote ?? waitPlanText,
      howToUse: waitPlanText,
      pitfall: '信号出现后仍可能未触发而撤销，或跳空改变实际成交价。触发前不要把挂单当作必成交易。',
      bookRef: `信号棒 #${plan.signalIdx} · 有效至 #${plan.validUntil}`,
      coreId: mapMasterSetupToCoreId(plan.setup),
      anchorX: hs.anchorX,
      anchorY: hs.anchorY,
    };
  }

  if (hs.masterTrade) {
    const tr = hs.masterTrade;
    const closed = tr.exitIdx !== undefined && cutoff >= tr.exitIdx;
    const refPx = closed ? tr.exitPx : bundle.bars.c[Math.min(bundle.bars.c.length - 1, cutoff)] ?? tr.entryPx;
    const pos = resolveCausalMasterStopAndR(tr, closed ? tr.exitIdx : cutoff, refPx);
    const trailed = pos.trailed;
    const scaledOut = pos.scaledOut;
    const addedOn = pos.addedOn;
    const liveStop = pos.liveStopPx;
    const isWin = closed && tr.rMult > 0.10;
    const orderText =
      tr.orderStyle === 'DIRECT_CLOSE'
        ? '强跟进直接顺势切入'
        : tr.orderStyle === 'LIMIT'
        ? `关键位限价单（${formatPrice(tr.entryPx, digits)}）候回踩成交`
        : '信号 K 极值 Stop 单触发';

    const styleLabel =
      tr.tradeStyle === 'SCALP' ? '短波 Scalp' : tr.tp1Px !== undefined ? '分批波段' : '波段 Swing';
    const stopLabel = addedOn ? '统一止损' : scaledOut ? '保本止损' : trailed ? '移动止损' : '结构止损';

    const metrics: { label: string; value: string }[] = [
      { label: '方向', value: tr.side > 0 ? '做多' : '做空' },
      { label: '开单', value: formatPrice(tr.entryPx, digits) },
      { label: stopLabel, value: formatPrice(liveStop, digits) },
      { label: '盈利目标', value: formatPrice(tr.targetPx, digits) },
      ...(closed
        ? [
            {
              label: '实际平仓',
              value: `${formatPrice(tr.exitPx, digits)} (${tr.rMult >= 0 ? '+' : ''}${tr.rMult.toFixed(2)}R)`,
            },
          ]
        : []),
    ];

    const defaultEntryBasis =
      tr.orderStyle === 'DIRECT_CLOSE'
        ? '计划 · 强跟进收盘直进'
        : tr.orderStyle === 'LIMIT'
        ? '计划 · 关键位限价接回踩'
        : '计划 · Stop 单突破触发';
    const defaultTargetBasis = tr.mmGuide
      ? tr.mmGuide.mode === 'LEG1_LEG2' || tr.mmGuide.mmKind === 'LEG1_LEG2'
        ? '计划 · Leg1=Leg2 等距目标'
        : tr.mmGuide.mmKind === 'DTDB_MM'
        ? '计划 · 双顶/底颈线等距'
        : tr.mmGuide.mmKind === 'BOX_MM'
        ? '计划 · 箱体破位等距'
        : tr.mmGuide.mmKind === 'GAP_MM'
        ? '计划 · 测量缺口等距'
        : '计划 · 强脉冲等距目标'
      : '计划 · 结构盈亏比目标';
    const defaultExitBasis =
      tr.outcome === 'TARGET_HIT'
        ? tr.targetReacted
          ? '计划平仓 · 触及目标价 · 出现反向影线'
          : '计划平仓 · 抵达预设目标'
        : tr.outcome === 'TRAIL_WIN'
        ? '移动止损 · 回撤触发止损'
        : tr.outcome === 'STOP_LOSS'
        ? '计划止损 · 触及预设结构线'
        : tr.outcome === 'PREMISE_EXIT'
        ? '交易逻辑失效 · 连续两根强反向 K 线，提前平仓'
        : tr.outcome === 'BE' ? '触发止损 · 接近保本' : '持仓期或回放结束 · 收盘平仓';
    const exitIsDiscretionary = tr.outcome === 'PREMISE_EXIT' || tr.outcome === 'TIME_EXIT';

    const masterPlan: MasterTradePlanCard = {
      directionLabel: tr.side > 0 ? '做多' : '做空',
      styleLabel,
      isEntered: true,
      isClosed: closed,
      isWin,
      entryPx: formatPrice(tr.entryPx, digits),
      stopLabel,
      stopPx: formatPrice(liveStop, digits),
      targetPx: formatPrice(tr.targetPx, digits),
      exitPx: closed ? formatPrice(tr.exitPx, digits) : undefined,
      rText: closed ? `${tr.rMult >= 0 ? '+' : ''}${tr.rMult.toFixed(2)}R` : undefined,
      stalkNote: tr.stalkNote,
      entryBasis: tr.entryBasis ?? defaultEntryBasis,
      entryReason: tr.entryReason ?? tr.entryNote,
      stopBasis: tr.stopBasis ?? '计划 · 结构极值外止损',
      stopReason: tr.stopReason ?? `结构止损安在 ${formatPrice(tr.stopPx, digits)}，未打穿此处说明原始交易前提仍在。`,
      trailNote: trailed && tr.trailEvent ? tr.trailEvent.note : undefined,
      midHoldNote: !closed && tr.midHoldEvent && cutoff >= tr.midHoldEvent.idx ? tr.midHoldEvent.note : undefined,
      targetBasis: tr.targetBasis ?? defaultTargetBasis,
      targetReason: tr.targetReason ?? `结合左侧关键极值与交易者方程，将目标位定在 ${formatPrice(tr.targetPx, digits)}。`,
      focusCriteria: tr.focusRange.criteria,
      addOn:
        addedOn && tr.addOnEvent
          ? {
              price: formatPrice(tr.addOnEvent.price, digits),
              addSize: tr.addOnEvent.addSize,
              newStopPx: formatPrice(tr.addOnEvent.newStopPx, digits),
              basis: tr.addOnEvent.basis,
              note: tr.addOnEvent.note,
            }
          : undefined,
      scaleOut:
        scaledOut && tr.scaleOutEvent
          ? {
              price: formatPrice(tr.scaleOutEvent.price, digits),
              pct: tr.scaleOutEvent.pct,
              lockedR: `+${tr.scaleOutEvent.lockedR.toFixed(2)}R`,
              newStopPx: formatPrice(tr.scaleOutEvent.newStopPx, digits),
              basis: tr.scaleOutEvent.basis,
              note: tr.scaleOutEvent.note,
            }
          : undefined,
      exitBasis: closed ? (tr.exitBasis ?? defaultExitBasis) : undefined,
      exitIsDiscretionary: closed ? exitIsDiscretionary : undefined,
      exitNote: closed ? tr.reviewNote : undefined,
    };

    return {
      id: hs.id,
      kindLabel: closed ? `模拟交易 · ${styleLabel} 已平仓` : `模拟交易 · ${styleLabel} 持仓中`,
      title: tr.setupLabel,
      tone: closed ? (isWin ? 'bull' : 'bear') : tr.side > 0 ? 'bull' : 'bear',
      metrics,
      contextVerdict: {
        tone: closed ? (isWin ? 'good' : 'danger') : 'caution',
        text: `${orderText} · ${tr.reasons.join(' · ')}`,
      },
      masterPlan,
      whyHere: tr.stalkNote,
      howToUse: tr.entryNote,
      pitfall: closed ? tr.reviewNote : '交易推进中，紧盯结构前提与价格真实反应。',
      bookRef: `模拟关注区：${tr.focusRange.label}（#${tr.focusRange.startIdx}–#${tr.focusRange.endIdx}）`,
      coreId: mapMasterSetupToCoreId(tr.setup),
      anchorX: hs.anchorX,
      anchorY: hs.anchorY,
    };
  }

  if (hs.masterSkip) {
    const sk = hs.masterSkip;
    const resolved = cutoff >= sk.resolvedIdx;
    return {
      id: hs.id,
      kindLabel: '模拟空仓足迹 · 耐心跳过',
      title: `${sk.reasonTag}（${sk.setupLabel}）`,
      tone: 'accent',
      metrics: [
        { label: '观察位', value: formatPrice(sk.price, digits) },
        { label: '最终动作', value: resolved ? '按住手 · 空仓跳过' : '先多看 1–2 根' },
      ],
      sectionLabels: ['为何先按住手', '后续盘面印证', '空仓心法'],
      whyHere: sk.hesitateNote,
      howToUse: resolved ? sk.passNote : '观察后续一两根有没有扎实跟进。',
      pitfall: '高胜率并不是每根 K 线都猜对，而是在模棱两可的位置舍得空仓，只把子弹留给干净的共振结构。',
      bookRef: '空仓的艺术 · 宁可错过，不做含糊单',
      coreId: 'discipline',
      anchorX: hs.anchorX,
      anchorY: hs.anchorY,
    };
  }

  if (hs.event) {
    const ev = hs.event;
    const sc = PA_EVENT_SCRIPTS[ev.kind];
    const dir = ev.side > 0 ? '多头' : ev.side < 0 ? '空头' : '双边';
    const live = buildLiveAnatomyAndChecks(bundle, ev.barIdx, ev.side, ev.kind);

    const metrics: { label: string; value: string }[] = [
      { label: '锚定价', value: formatPrice(ev.price, digits) },
      { label: '方向', value: dir },
      { label: '相对均幅', value: `${live.anatomy.atrRatio.toFixed(1)}×` },
      { label: '实体占比', value: `${live.anatomy.bodyPct}%` },
    ];
    if (ev.barIdx < ev.confirmIdx) metrics.push({ label: '结构 → 确认', value: `#${ev.barIdx} → #${ev.confirmIdx}` });
    if (ev.count !== undefined) metrics.push({ label: '计数', value: `#${ev.count}` });

    return {
      id: hs.id,
      kindLabel: ev.realm === 5 ? 'PA × ICT 双语对照' : `第 ${ev.realm} 境 · PA 结构解剖`,
      title: `${ev.shortLabel} · ${sc.title}`,
      tone: hs.tone,
      metrics,
      anatomy: live.anatomy,
      checks: live.checks,
      contextVerdict: live.contextVerdict,
      whyHere: sc.variants[0].lead(ev, dir),
      howToUse: sc.keyRule,
      pitfall: sc.commonPitfall,
      ictBridge: sc.ictBridge ?? ev.ictEquiv,
      bookRef: sc.bookRef,
      coreId: ev.coreId,
      anchorX: hs.anchorX,
      anchorY: hs.anchorY,
    };
  }

  if (hs.fvg) {
    const z = hs.fvg;
    const mid = 0.5 * (z.top + z.bottom);
    return {
      id: hs.id,
      kindLabel: z.isMeasuringGap ? 'Brooks 测量缺口 / ICT FVG' : 'ICT 公允价值缺口 (FVG)',
      title: z.side > 0 ? '看涨失衡缺口区' : '看跌失衡缺口区',
      tone: z.side > 0 ? 'bull' : 'bear',
      metrics: [
        { label: '上沿', value: formatPrice(z.top, digits) },
        { label: 'CE 中点', value: formatPrice(mid, digits) },
        { label: '下沿', value: formatPrice(z.bottom, digits) },
      ],
      whyHere: '连续 3 根 K 线在中间大实体推进下完全不重叠，属于单边紧迫失衡区（仅靠静态 OHLC 无法判断具体成交账户）。',
      howToUse: '观察价格首次回踩该缺口（尤其 CE 中点或外沿）时收盘能否守住不破，并看是否重新打出同向跟进。',
      pitfall: '回到缺口、守住缺口和从缺口出发到达测量目标，是三个需要逐步验证的判断；若直接实体收穿远端，缺口失效。',
      ictBridge: '三根 K 线形成的 FVG 可以与测量缺口重叠，测量用途还需要趋势和位置依据。',
      bookRef: '卷五·透视 第 44 篇 · FVG 与测量缺口',
      coreId: 'gaps',
      anchorX: hs.anchorX,
      anchorY: hs.anchorY,
    };
  }

  if (hs.trendline) {
    const tl = hs.trendline;
    return {
      id: hs.id,
      kindLabel: '自动趋势线 (Trendline)',
      title: tl.side > 0 ? '多头上升趋势线' : '空头下降趋势线',
      tone: tl.side > 0 ? 'bull' : 'bear',
      metrics: [
        { label: '起点', value: formatPrice(tl.y1, digits) },
        { label: '第二个端点', value: formatPrice(tl.y2, digits) },
        { label: '状态', value: tl.brokenIdx ? '已被有效破位' : '延续有效' },
      ],
      whyHere: '连接最近两个严格因果确认的抬高低点（或降低高点），客观刻画当前通道斜率。',
      howToUse: '趋势线未破前不急着逆势猜顶底；趋势线被有效收盘突破后，才是等待 MTR 二次测试的第一张门票。',
      pitfall: '把一次微弱的趋势线突破当成立刻反转信号直接重仓——大多数首次破线后原趋势还会再测一次旧极值。',
      bookRef: '卷四·猎反 第 31 篇 · 趋势线与通道线',
      coreId: 'lines',
      anchorX: hs.anchorX,
      anchorY: hs.anchorY,
    };
  }

  if (hs.mm) {
    const m = hs.mm;
    return {
      id: hs.id,
      kindLabel: '等距运动目标 (Measured Move)',
      title: m.side > 0 ? '多头等距投射（0%→50%→100% 对称目标）' : '空头等距投射（0%→50%→100% 对称目标）',
      tone: m.side > 0 ? 'bull' : 'bear',
      metrics: [
        { label: '第一段幅度', value: formatPrice(Math.abs(m.bPx - m.aPx), digits) },
        { label: '回调锚 C', value: formatPrice(m.cPx, digits) },
        { label: '目标价 D', value: formatPrice(m.targetPx, digits) },
      ],
      whyHere: '价格经常走出幅度近似的两段推进：把第一段 A→B 的垂直高度从回调结束点 C 投射出去，形成高共识磁力位。',
      howToUse: '作为顺势波段的止盈参考磁力位，以及提前警惕“到位后获利盘集中兑现导致回调”的预警线。',
      pitfall: '机械认为到目标价必反手——强趋势中达到第一等距后常继续走扩展段，仍须看抵达处的反转 K 与二次测试。',
      bookRef: '卷四·猎反 第 33 篇 · 等距运动与目标投影',
      coreId: 'measured-moves',
      anchorX: hs.anchorX,
      anchorY: hs.anchorY,
    };
  }

  const sw = hs.swing!;
  const tagMap: Record<PASwingEvent['tag'], string> = {
    HH: '更高高点（HH）· 多头结构延续',
    HL: '更高低点（HL）· 多头健康回调低点',
    LH: '更低高点（LH）· 空头反弹受阻高点',
    LL: '更低低点（LL）· 空头结构延续',
    DT: '双顶（DT）· 二次上攻前高遇阻',
    DB: '双底（DB）· 二次下探前低受撑',
  };
  return {
    id: hs.id,
    kindLabel: '因果波段点 (Swing Point)',
    title: tagMap[sw.tag],
    tone: hs.tone,
    metrics: [
      { label: '极值价', value: formatPrice(sw.price, digits) },
      { label: '标签', value: sw.tag },
    ],
    whyHere: `极值位于 #${sw.barIdx}，等到 #${sw.confirmIdx} 收盘才确认。右侧共使用 ${sw.confirmIdx - sw.barIdx} 根。`,
    howToUse: '串联最近 3 个波段高/低点即可一眼判别通道方向、双顶双底与三推楔形；波段极值外也是保护性止损单可能集中的区域。',
    pitfall: '用事后视角以为波段点在当根就能一眼认出——实盘里波段点天然滞后几根，必须结合实时 Always In 与回调计数。',
    bookRef: '卷四·猎反 第 32 篇 · 波段结构与高低点序列',
    coreId: 'channels',
    anchorX: hs.anchorX,
    anchorY: hs.anchorY,
  };
}
