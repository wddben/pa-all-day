import type {
  PAEvent,
  PAFvgZone,
  PAMarketBundle,
  PAMeasuredMove,
  PASwingEvent,
  PATrendline,
} from '../types/schema';
import { PA_EVENT_SCRIPTS } from '../content/paNarratives';
import { formatPrice } from '../engine/commentaryComposer';

export type PAHotspotKind = 'EVENT' | 'FVG' | 'TRENDLINE' | 'MM' | 'SWING';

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

export interface PATeachingCard {
  id: string;
  kindLabel: string;
  title: string;
  tone: PAChartHotspot['tone'];
  metrics: { label: string; value: string }[];
  anatomy?: LiveBarAnatomy;
  checks?: LiveDiagnosticCheck[];
  contextVerdict?: { tone: 'good' | 'caution' | 'danger'; text: string };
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

  // Strictly causal lookback (bars[max(0,i-10) .. i-1])
  const prevStart = Math.max(0, i - 10);
  let prevHi = h;
  let prevLo = l;
  for (let k = prevStart; k < i; k++) {
    if (b.h[k] > prevHi) prevHi = b.h[k];
    if (b.l[k] < prevLo) prevLo = b.l[k];
  }
  const dir = side !== 0 ? side : c >= o ? 1 : -1;
  const priorSwingAtr = dir > 0 ? (prevHi - l) / atr : (h - prevLo) / atr;
  const nearKeyLevel =
    dir > 0
      ? l <= prevLo + 0.25 * atr || Math.abs(l - e20) <= 0.45 * atr
      : h >= prevHi - 0.25 * atr || Math.abs(h - e20) <= 0.45 * atr;
  const goodClose = dir > 0 ? closePos >= 0.62 : closePos <= 0.38;
  const favTailPct = dir > 0 ? anatomy.lowerTailPct : anatomy.upperTailPct;
  const oppTailPct = dir > 0 ? anatomy.upperTailPct : anatomy.lowerTailPct;
  const prevH = i > 0 ? b.h[i - 1] : h;
  const prevL = i > 0 ? b.l[i - 1] : l;
  const overlap = Math.max(0, Math.min(h, prevH) - Math.max(l, prevL)) / rng;

  const checks: LiveDiagnosticCheck[] = [
    {
      label: '① 背景动能',
      detail:
        priorSwingAtr >= 2.0
          ? `左侧已走出 ${priorSwingAtr.toFixed(1)}×ATR 推进，具备清晰博弈结构`
          : `左侧振幅仅 ${priorSwingAtr.toFixed(1)}×ATR，偏窄幅震荡需防假动作`,
      status: priorSwingAtr >= 2.0 ? 'pass' : 'warn',
    },
    {
      label: '② 关键位置',
      detail: nearKeyLevel ? '精准触及近 10 根极值或 20 EMA 磁力区' : '位于区间中段，边缘优势不足',
      status: nearKeyLevel ? 'pass' : 'warn',
    },
    {
      label: '③ 收盘站位',
      detail: goodClose
        ? `收盘落于全幅 ${anatomy.closePosPct}%（${dir > 0 ? '强势收高' : '强势收低'}）`
        : `收盘落于全幅 ${anatomy.closePosPct}%，偏向居中犹豫`,
      status: goodClose ? 'pass' : 'warn',
    },
    {
      label: '④ 影线与拒斥',
      detail:
        oppTailPct <= 24
          ? `${dir > 0 ? '下' : '上'}影 ${favTailPct}% / 反向影线仅 ${oppTailPct}%，尾端干净`
          : `反向影线偏长（${oppTailPct}%），说明对手盘仍有反扑阻力`,
      status: oppTailPct <= 24 ? 'pass' : 'warn',
    },
    {
      label: '⑤ 重叠与套牢',
      detail:
        overlap <= 0.55
          ? `与前一根仅重叠 ${Math.round(overlap * 100)}%，价格脱离干脆`
          : `与前一根重叠高达 ${Math.round(overlap * 100)}%，警惕双边拉锯`,
      status: overlap <= 0.55 ? 'pass' : 'warn',
    },
  ];

  // Context Verdict based on strictly causal Always In + Market Cycle
  let contextVerdict: { tone: 'good' | 'caution' | 'danger'; text: string };
  if (reg === 9) {
    contextVerdict = {
      tone: 'danger',
      text: '铁丝网 / 紧密区间预警：此处高重叠、低赔率，单根形态极易失效，优先观望。',
    };
  } else if ((dir > 0 && (reg === -3 || reg === -2)) || (dir < 0 && (reg === 3 || reg === 2))) {
    contextVerdict = {
      tone: 'danger',
      text: '逆紧通道 / 逆脉冲高危背景：第一次反转尝试常变顺势旗形，务必先等趋势线破位与二次确认。',
    };
  } else if ((dir > 0 && ai === 1) || (dir < 0 && ai === -1)) {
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

export function buildPATeachingCard(hs: PAChartHotspot, bundle: PAMarketBundle): PATeachingCard {
  const digits = bundle.meta.digits;

  if (hs.event) {
    const ev = hs.event;
    const sc = PA_EVENT_SCRIPTS[ev.kind];
    const dir = ev.side > 0 ? '多头' : ev.side < 0 ? '空头' : '双边';
    const live = buildLiveAnatomyAndChecks(bundle, ev.barIdx, ev.side);

    const metrics: { label: string; value: string }[] = [
      { label: '锚定价', value: formatPrice(ev.price, digits) },
      { label: '方向', value: dir },
      { label: '振幅', value: `${live.anatomy.atrRatio.toFixed(2)}×ATR` },
      { label: '实体占比', value: `${live.anatomy.bodyPct}%` },
    ];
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
      whyHere: '第 1 根与第 3 根 K 线影线互不重叠，说明中间位移 K 线动能极强，盘中出现了机构急迫扫单的价格真空。',
      howToUse: '未回补的强位移缺口往往充当支撑/阻力与测量中点；价格回踩缺口内并守住外沿收出顺势信号 K 时，Brooks 与 ICT 达成共振。',
      pitfall: '脱离强位移与背景去画震荡区间里的小缺口——历史样本实测显示随机小缺口同日回碰率本就很高，本身并无神秘吸力。',
      ictBridge: 'ICT FVG = Brooks 实体缺口 / 微型测量缺口。',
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
        { label: '锚点2', value: formatPrice(tl.y2, digits) },
        { label: '状态', value: tl.brokenIdx ? '已被有效破位' : '延续有效' },
      ],
      whyHere: '连接最近两个严格因果确认的抬高低点（或降低高点），客观刻画当前通道斜率。',
      howToUse: '趋势线未破前不急着逆势猜顶底；趋势线被有效收盘突破后，才是等待 MTR 二次测试的第一张门票。',
      pitfall: '把一次微弱的趋势线突破当成立刻反转信号直接重仓——大多数首次破线后原趋势还会再测一次旧极值。',
      bookRef: '卷四·猎反 第 37 篇 · 趋势线与通道线',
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
      title: m.side > 0 ? '多头 AB = CD 等距投影' : '空头 AB = CD 等距投影',
      tone: m.side > 0 ? 'bull' : 'bear',
      metrics: [
        { label: '第一段幅度', value: formatPrice(Math.abs(m.bPx - m.aPx), digits) },
        { label: '回调锚 C', value: formatPrice(m.cPx, digits) },
        { label: '目标价 D', value: formatPrice(m.targetPx, digits) },
      ],
      whyHere: '价格经常走出幅度近似的两段推进：把第一段 A→B 的垂直高度从回调结束点 C 投射出去，形成高共识磁力位。',
      howToUse: '作为顺势波段的止盈参考磁力位，以及提前警惕“到位后获利盘集中兑现导致回调”的预警线。',
      pitfall: '机械认为到目标价必反手——强趋势中达到第一等距后常继续走扩展段，仍须看抵达处的反转 K 与二次测试。',
      bookRef: '卷四·猎反 第 40 篇 · 等距运动与目标投影',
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
    whyHere: '严格等待右侧 4 根 K 线收盘后才确认标注，零未来函数泄漏。',
    howToUse: '串联最近 3 个波段高/低点即可一眼判别通道方向、双顶双底与三推楔形；波段极值外也是最集中的保护止损池。',
    pitfall: '用事后视角以为波段点在当根就能一眼认出——实盘里波段点天然滞后几根，必须结合实时 Always In 与回调计数。',
    bookRef: '卷二·辨势 第 14 篇 · 波段结构与高低点序列',
    coreId: 'channels',
    anchorX: hs.anchorX,
    anchorY: hs.anchorY,
  };
}
