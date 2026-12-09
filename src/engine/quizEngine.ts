import {
  mapMasterSetupToCoreId,
  type ActiveReflexPrompt,
  type PAEvent,
  type PAMarketBundle,
  type PARealm,
  type ReflexOption,
  type ReflexQuizKind,
} from '../types/schema';
import type { CausalPAFrameSnapshot } from './replayController';

export interface ReflexScheduleContext {
  lastQuizBar: number;
  recentKinds: ReflexQuizKind[];
}

interface BarTelemetry {
  isBull: boolean;
  bodyPct: number;
  closePosPct: number;
  upperTailPct: number;
  lowerTailPct: number;
  rangeAtr: number;
  distEmaAtr: number; // signed: >0 above EMA20, <0 below EMA20
  emaAbsAtr: number;
  posInRange20Pct: number; // 0..100 position inside recent 20-bar range
}

function inspectBarTelemetry(bundle: PAMarketBundle, idx: number): BarTelemetry {
  const b = bundle.bars;
  const i = Math.max(0, Math.min(b.c.length - 1, idx));
  const o = b.o[i];
  const h = b.h[i];
  const l = b.l[i];
  const c = b.c[i];
  const rng = Math.max(1e-9, h - l);
  const atr = Math.max(1e-9, b.atr[i] || rng);
  const e20 = b.ema20[i];

  const isBull = c >= o;
  const bodyPct = Math.round((Math.abs(c - o) / rng) * 100);
  const closePosPct = Math.round(((c - l) / rng) * 100);
  const upperTailPct = Math.round(((h - Math.max(o, c)) / rng) * 100);
  const lowerTailPct = Math.round(((Math.min(o, c) - l) / rng) * 100);
  const rangeAtr = Number((rng / atr).toFixed(2));
  const distEmaAtr = Number(((c - e20) / atr).toFixed(1));
  const emaAbsAtr = Math.abs(distEmaAtr);

  const lookStart = Math.max(0, i - 19);
  let lo20 = Infinity;
  let hi20 = -Infinity;
  for (let k = lookStart; k <= i; k++) {
    if (b.l[k] < lo20) lo20 = b.l[k];
    if (b.h[k] > hi20) hi20 = b.h[k];
  }
  const span20 = Math.max(1e-9, hi20 - lo20);
  const posInRange20Pct = Math.round(((c - lo20) / span20) * 100);

  return {
    isBull,
    bodyPct,
    closePosPct,
    upperTailPct,
    lowerTailPct,
    rangeAtr,
    distEmaAtr,
    emaAbsAtr,
    posInRange20Pct,
  };
}

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const ICT_PAIR_KINDS = new Set<PAEvent['kind']>([
  'ICT_LIQUIDITY_SWEEP',
  'FAILED_BREAKOUT_TRAP',
  'ICT_FVG_RETEST',
  'MEASURING_GAP',
  'ICT_MSS_DISPLACEMENT',
  'ALWAYS_IN_FLIP',
]);

/**
 * Poker-Faced Al Brooks Live-Tape Intuition Calibration Engine
 * -----------------------------------------------------------------------------
 * 1. ZERO answer leaks in prompt text (no label/telemetry spoilers before answering!).
 * 2. ZERO shortHint cheat captions & ZERO cartoonish strawman distractors.
 *    All 3 options are equal-length, serious, real-world Brooks trading hypotheses.
 * 3. Strictly causal: Follow-Through is ONLY tested AFTER bar+1 closes.
 * 4. Post-answer debrief cites exact live OHLC, 20 EMA distance (×ATR), and 20-bar range percentile.
 */
export function evaluatePAReflexQuizAtBar(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  effectiveRealm: PARealm,
  ictLensEnabled: boolean,
  ctx: ReflexScheduleContext,
): ActiveReflexPrompt | null {
  const { cursorIdx } = snap;
  if (cursorIdx - ctx.lastQuizBar < 12) return null;

  const ev = snap.currentEvent;
  const seed = cursorIdx * 37 + (ev?.id ?? 13) * 17;

  // Priority 1: ICT <-> Brooks Bilingual Translation (Realm 5+ with ICT Lens)
  if (
    ev &&
    ictLensEnabled &&
    effectiveRealm >= 5 &&
    ICT_PAIR_KINDS.has(ev.kind) &&
    ctx.recentKinds[ctx.recentKinds.length - 1] !== 'ICT_TRANSLATE'
  ) {
    return buildIctTranslatePrompt(ev, cursorIdx, seed);
  }

  // Priority 2: Trader's Equation & Order Execution Philosophy (Realm 6)
  if (
    ev &&
    effectiveRealm >= 6 &&
    (ev.kind === 'MTR_SETUP' ||
      ev.kind === 'FAILED_BREAKOUT_TRAP' ||
      ev.kind === 'H2_L2_PB' ||
      ev.kind === 'TIGHT_TR_BARBWIRE' ||
      ev.kind === 'BREAKOUT_FT_OK') &&
    ctx.recentKinds[ctx.recentKinds.length - 1] !== 'TRADERS_EQUATION'
  ) {
    return buildTradersEquationPrompt(ev, snap, cursorIdx, seed);
  }

  // Priority 3: Event-Specific Poker-Faced Brooks Coaching
  if (ev) {
    if (ev.kind === 'BREAKOUT_FT_OK' || ev.kind === 'BREAKOUT_FT_WEAK') {
      return buildFollowThroughReadPrompt(bundle, ev, cursorIdx, seed);
    }

    if (ev.kind === 'REVERSAL_BAR' || ev.kind === 'TWO_BAR_REVERSAL') {
      const modePick = (cursorIdx + ev.id) % 3;
      if (modePick === 2) {
        return buildTrappedTradersPrompt(bundle, ev, snap, cursorIdx, seed);
      }
      return buildReversalBarBrooksPrompt(bundle, ev, snap, cursorIdx, seed);
    }

    if (ev.kind === 'STRONG_TREND_BAR') {
      return buildTrendBarBrooksPrompt(bundle, ev, snap, cursorIdx, seed);
    }

    if (ev.kind === 'OUTSIDE_BAR' || ev.kind === 'II_IOI_MODE') {
      return buildOutsideOrBreakoutModePrompt(bundle, ev, snap, cursorIdx, seed);
    }

    if (ev.kind === 'FAILED_BREAKOUT_TRAP' || ev.kind === 'ICT_LIQUIDITY_SWEEP') {
      return buildTrappedTradersPrompt(bundle, ev, snap, cursorIdx, seed);
    }

    if (
      ev.kind === 'H2_L2_PB' ||
      ev.kind === 'TWENTY_GAP_BARS' ||
      ev.kind === 'EMA_GAP_BAR' ||
      ev.kind === 'WEDGE_THREE_PUSH' ||
      ev.kind === 'DOUBLE_TOP_BOTTOM' ||
      ev.kind === 'CLIMAX_EXHAUSTION' ||
      ev.kind === 'MTR_SETUP' ||
      ev.kind === 'MICRO_CHANNEL_BREAK'
    ) {
      return buildPatternCountPrompt(ev, cursorIdx, seed);
    }

    if ((ev.kind === 'ALWAYS_IN_FLIP' || ev.kind === 'SPIKE_LAUNCH') && snap.regime !== 0 && snap.regime !== 9) {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx);
    }

    if (ev.kind === 'TIGHT_TR_BARBWIRE') {
      return buildMarketCyclePrompt(bundle, snap, cursorIdx, seed);
    }
  }

  // Priority 4: Ambient Always In / Market Cycle check
  if (cursorIdx - ctx.lastQuizBar >= 24 && effectiveRealm >= 2) {
    if (cursorIdx % 2 === 0) {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx);
    }
    return buildMarketCyclePrompt(bundle, snap, cursorIdx, seed);
  }

  return null;
}

// -----------------------------------------------------------------------------
// 1. Always In (Symmetric 3-way — zero hint bias)
// -----------------------------------------------------------------------------
function buildAlwaysInPrompt(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
): ActiveReflexPrompt {
  const ai = snap.alwaysIn;
  const reg = snap.regime;
  const tel = inspectBarTelemetry(bundle, cursorIdx);
  const expectedId = reg === 0 || reg === 9 ? 'RANGE' : ai > 0 ? 'AIL' : ai < 0 ? 'AIS' : 'RANGE';
  const emaRel = tel.distEmaAtr >= 0 ? `上方约 ${tel.emaAbsAtr} 根 K 线` : `下方约 ${tel.emaAbsAtr} 根 K 线`;

  const explain =
    expectedId === 'AIL'
      ? `收盘站稳 20 EMA ${emaRel}，多头连续实体把价格逐步推离旧区。按 Al Brooks 的「Always In」视角，买方此刻握有主导权，顺多找回调容错更高。`
      : expectedId === 'AIS'
      ? `收盘被压在 20 EMA ${emaRel}，空头连续实体主导下推。按「Always In 空头」法则，未出现强破线与二次测试前，逆势抄底容错偏低。`
      : `近几根 K 线围绕 20 EMA 反复穿插重叠，多空谁都没能把对方推出箱体。此刻属于震荡区间，双方以高抛低吸短线为主，押单边优势不足。`;

  const probLean =
    expectedId === 'AIL'
      ? '约 60% 偏多延续 / 40% 横盘或回踩均线'
      : expectedId === 'AIS'
      ? '约 60% 偏空延续 / 40% 反抽测试均线'
      : '接近 50 / 50 双边博弈，缺乏单边优势';

  const counterCase =
    expectedId === 'AIL'
      ? '若趋势已步入中后段且远离 20 EMA 超过 2 根 K 线，多头获利了结随时会引发十根两段回踩（TBTL）。'
      : expectedId === 'AIS'
      ? '急跌远离均线后空头回补往往猛烈，顺空同样不宜在极端低位盲追。'
      : '区间总有约 20% 概率迎来真突破——盯紧是否出现连续两根大实体彻底离开箱体。';

  return {
    key: `ai_${bundle.meta.id}_${cursorIdx}`,
    kind: 'ALWAYS_IN',
    kindLabel: 'Always In 研判',
    coreId: 'always-in',
    realm: 2,
    barIdx: cursorIdx,
    promptText: '结合左侧走势与 20 EMA：如果此刻必须持仓（否则承认处于震荡），盘面主导权更偏向？',
    options: [
      { id: 'AIL', label: 'Always In 多 · 买方占优，顺多观察回调' },
      { id: 'RANGE', label: '震荡区间 · 双边高抛低吸，无单边主导' },
      { id: 'AIS', label: 'Always In 空 · 卖方占优，顺空观察反弹' },
    ],
    expectedOptionId: expectedId,
    explanation: explain,
    probLean,
    counterCase,
    watchNextHint: '继续播 3 根，验证新 K 线是继续推离 20 EMA 还是立刻折返重叠。',
    keyTakeaway: '先定 Always In，再评估单 K 信号——方向站对，普通形态也能发挥作用。',
    event: snap.currentEvent ?? undefined,
  };
}

// -----------------------------------------------------------------------------
// 2. Market Cycle (3 clean poker-faced options)
// -----------------------------------------------------------------------------
function buildMarketCyclePrompt(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const reg = snap.regime;
  const expectedId =
    Math.abs(reg) === 3 ? 'BREAKOUT' : Math.abs(reg) === 1 || Math.abs(reg) === 2 ? 'CHANNEL' : 'TR';

  const explain =
    expectedId === 'BREAKOUT'
      ? '连续大实体几乎不重叠地向同侧推进，处于「突破脉冲（Breakout）」阶段——顺势动能最强，逆势摸顶抄底的胜率最低。'
      : expectedId === 'CHANNEL'
      ? `价格沿 20 EMA 一侧走出进二退一的台阶（${Math.abs(reg) === 2 ? '紧密通道，回踩极浅仍以顺势为主' : '宽幅通道，回调较深并接近倾斜震荡'}）。`
      : reg === 9
      ? '多根小实体与十字星挤在 20 EMA 附近高度重叠，属于「铁丝网（Barbwire）」——止损单追破胜率偏低，等待强实体脱离最划算。'
      : '价格反复穿越均线、影线交错，属于「震荡区间（Trading Range）」。按 Brooks 80% 定律，大多数边缘突破尝试会拉回区间内部。';

  const rawOptions: ReflexOption[] = [
    { id: 'BREAKOUT', label: '突破脉冲 · 连续大实体单边推进，回调极浅' },
    { id: 'CHANNEL', label: '趋势通道 · 沿均线有序进二退一，带节奏回踩' },
    { id: 'TR', label: '震荡区间 / 铁丝网 · 反复穿均线，重叠显著' },
  ];

  return {
    key: `cyc_${bundle.meta.id}_${cursorIdx}`,
    kind: 'MARKET_CYCLE',
    kindLabel: '市场周期定位',
    coreId: reg === 9 ? 'triangles' : 'trend-life',
    realm: 2,
    barIdx: cursorIdx,
    promptText: '退后半步看最近 15–20 根 K 线与 20 EMA 的关系，此刻盘面最贴近周期哪一态？',
    options: deterministicShuffle(rawOptions, seed + 5),
    expectedOptionId: expectedId,
    explanation: explain,
    probLean:
      expectedId === 'BREAKOUT'
        ? '约 65%–70% 偏顺势惯性，随后逐步减速过渡为通道'
        : expectedId === 'CHANNEL'
        ? '约 55%–62% 偏顺势，通道越宽双边拉锯越重'
        : '约 80% 的区间边缘突破尝试会回拉至箱体内部',
    counterCase:
      expectedId === 'TR'
        ? '震荡终究有约 20% 概率迎来真突破，边缘反看必须盯紧是否出现连续大实体脱离。'
        : '周期永远平滑过渡：突破放缓为通道，通道走宽为区间，不存在永恒的单边直线。',
    watchNextHint: '继续看 3–5 根，留意相邻 K 线重叠度是在收窄还是增厚。',
    keyTakeaway: '先定市场周期，再读单根 K 线——同样一根棒子在不同周期含义相反。',
    event: snap.currentEvent ?? undefined,
  };
}

// -----------------------------------------------------------------------------
// 3A. Causal Follow-Through Read (ONLY fires AFTER bar+1 closed! Zero spoilers!)
// -----------------------------------------------------------------------------
function buildFollowThroughReadPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const isOk = ev.kind === 'BREAKOUT_FT_OK';
  const expectedId = isOk ? 'CONFIRM' : 'DOUBT';
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const dirWord = ev.side > 0 ? '向上突破' : '向下突破';
  const sideWord = ev.side > 0 ? '多头' : '空头';

  const rawOptions: ReflexOption[] = [
    { id: 'CONFIRM', label: '跟进实体扎实，资金愿意在突破口外继续接力' },
    { id: 'DOUBT', label: '跟进收弱或回吐，真突破把握打折需防拉回' },
    { id: 'STALL_II', label: '缩幅停顿在突破口内，构成内包蓄势等待第三根' },
  ];

  return {
    key: `ft_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: '突破跟进验真',
    coreId: 'breakouts',
    realm: 3,
    barIdx: cursorIdx,
    promptText: '前一根刚打破近期波段边界，紧随其后的这根验真 K 线已收盘——盘面给出的态度更贴近？',
    options: deterministicShuffle(rawOptions, seed + 11),
    expectedOptionId: expectedId,
    explanation: isOk
      ? `紧跟${dirWord}后的这根 K 线继续收出饱满${sideWord}实体（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}%），属于标准的「好跟进（Good Follow-Through）」——机构在突破位外继续承接，走出等距延续的概率显著抬升。`
      : `前一根虽完成${dirWord}，但这根跟进 K 线收弱（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}%），属于「弱跟进（Bad Follow-Through）」。Brooks 强调：没有好跟进的突破，高概率退回旧区间或转为复杂双边整理。`,
    probLean: isOk
      ? '好跟进将顺势延续概率抬升至约 60%–65%'
      : '弱跟进使退回旧区间或震荡的概率升至 60%+',
    counterCase: isOk
      ? '即便连续两根强实体，第 3–4 根也常温和回踩测试突破口，再决定是否续推。'
      : '少数强单边里，1 根弱跟进后第 3 根仍可能再度发力——弱跟进意味着收敛追单预期，而非机械反做。',
    watchNextHint: '继续播 2–3 根，看价格能否守在前一根突破口外侧不失。',
    keyTakeaway: '突破本身只是宣誓，紧跟在后的跟进 K 线才是机构真心的验真。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3B. Poker-Faced Al Brooks Reversal Bar Context Judgment (Zero label/telemetry leak!)
// -----------------------------------------------------------------------------
function buildReversalBarBrooksPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const reg = snap.regime;
  const isBullRev = ev.side > 0;
  const revName = isBullRev
    ? ev.kind === 'TWO_BAR_REVERSAL'
      ? '多头两 K 反转'
      : '多头反转 K'
    : ev.kind === 'TWO_BAR_REVERSAL'
    ? '空头两 K 反转'
    : '空头反转 K';
  const triggerPhrase = isBullRev ? '高点上方触发做多' : '低点下方触发做空';
  const oppTrendName = isBullRev ? '空头' : '多头';
  const flagName = isBullRev ? '空头旗形' : '多头旗形';
  const closeDesc = isBullRev ? `收在全幅高位 ${tel.closePosPct}%` : `收在全幅低位 ${tel.closePosPct}%`;

  const isBarbwire = reg === 9;
  const isCounterStrong = (isBullRev && (reg === -2 || reg === -3)) || (!isBullRev && (reg === 2 || reg === 3));
  const isWithTrend =
    (isBullRev && (reg === 1 || reg === 2 || reg === 3)) || (!isBullRev && (reg === -1 || reg === -2 || reg === -3));

  let expectedId: 'VALID_TRIGGER' | 'MINOR_WAIT_2ND' | 'BARBWIRE_SKIP' = 'VALID_TRIGGER';
  let explanation = '';
  let probLean = '';
  let counterCase = '';

  if (isBarbwire) {
    expectedId = 'BARBWIRE_SKIP';
    explanation = `这根${revName}虽${closeDesc}（实体 ${tel.bodyPct}%），但左侧正深陷高度重叠的「铁丝网（Barbwire）」。铁丝网中单根反转 K 极易沦为双边假触发，优先空仓观望，等大实体脱离箱体。`;
    probLean = '铁丝网内部单根反转胜率与盈亏比均偏弱，观望占优';
    counterCase = '只有极宽箱体的最外边界强反转才有博弈价值，中轴重叠区几乎全是止损损耗。';
  } else if (isCounterStrong) {
    expectedId = 'MINOR_WAIT_2ND';
    explanation = `这根${revName}${closeDesc}（实体 ${tel.bodyPct}%），但左侧处于强劲的${oppTrendName}单边通道中。按 Al Brooks 80% 规则：强趋势中的首次反向尝试，大概率只是次级回调并演变为${flagName}——宜等破趋势线后的二次测试（双顶/双底或 MTR）。`;
    probLean = `逆强${oppTrendName}通道，首次反转直接翻盘概率偏低（约 30%–40%）`;
    counterCase = '极少数关键磁力位会出现 V 型急转，但长期坚持等二次确认，稳定度显著高于猜第一下。';
  } else {
    expectedId = 'VALID_TRIGGER';
    explanation = isWithTrend
      ? `这根${revName}${closeDesc}（实体 ${tel.bodyPct}%），顺着左侧大趋势回调完毕发力。顺势背景下的反转信号 K 容错率最高——按止损单思维盯紧下一根能否${triggerPhrase}。`
      : `这根${revName}${closeDesc}（实体 ${tel.bodyPct}%），位于近期 20 根波段的 ${tel.posInRange20Pct}% 分位边界，且左侧并非强劲逆向紧通道。按震荡区间低买高卖（BLSHS）思路，这是清晰的有效反转信号，重点盯紧下一根是否${triggerPhrase}。`;
    probLean = isWithTrend
      ? '顺势背景 + 干脆收盘，约 58%–65% 偏向触发顺势延续'
      : '清晰边界反转，约 52%–60% 偏向至少回摆至中轴或 20 EMA';
    counterCase = `任何信号 K 都需下一根越过极值自证——若次根立刻反吞本根，刚才的${revName}就转为陷阱。`;
  }

  // Strictly poker-faced, equal-length, direction-neutral options!
  const rawOptions: ReflexOption[] = [
    { id: 'VALID_TRIGGER', label: '位置与背景匹配，盯紧次根越过极值触发' },
    { id: 'MINOR_WAIT_2ND', label: '左侧惯性过强，首反多为次级，等二次确认' },
    { id: 'BARBWIRE_SKIP', label: '身处重叠铁丝网区，忽略单根外观先观望' },
  ];

  return {
    key: `rev_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: '反转 K 语境研判',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: '结合左侧走势与 20 EMA，刚收完的这根反向 K 线在 Al Brooks 体系里更适合怎么对待？',
    options: deterministicShuffle(rawOptions, seed + 19),
    expectedOptionId: expectedId,
    explanation,
    probLean,
    counterCase,
    watchNextHint: `继续播 2–3 根，看下一根是干脆${triggerPhrase}，还是立刻反吞失效。`,
    keyTakeaway: '同样一根反转 K：顺势或箱体边界是线索，逆紧通道多是旗形，铁丝网里则是噪音。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3C. Poker-Faced Strong Trend Bar ("Breakout vs Climax vs TR Vacuum")
// -----------------------------------------------------------------------------
function buildTrendBarBrooksPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const reg = snap.regime;
  const isBull = ev.side > 0 || (ev.side === 0 && tel.isBull);
  const barWord = isBull ? '强多头阳线' : '强空头阴线';
  const climaxWord = isBull ? '买入高潮（Buy Climax）' : '卖出高潮（Sell Climax）';
  const emaPosText = tel.distEmaAtr >= 0 ? `20 EMA 上方约 ${tel.emaAbsAtr} 根 K 线` : `20 EMA 下方约 ${tel.emaAbsAtr} 根 K 线`;

  const isTradingRange = reg === 0 || reg === 9;
  const isCounterTrend =
    !isTradingRange &&
    ((isBull && (reg < 0 || tel.distEmaAtr < -0.35)) || (!isBull && (reg > 0 || tel.distEmaAtr > 0.35)));
  const isClimaxExtended =
    !isTradingRange && !isCounterTrend && ((isBull && tel.distEmaAtr > 2.2) || (!isBull && tel.distEmaAtr < -2.2));

  let expectedId: 'HEALTHY_BO' | 'CLIMAX_EXTENDED' | 'TR_VACUUM' = 'HEALTHY_BO';
  let explanation = '';
  let probLean = '';
  let counterCase = '';

  if (isTradingRange || isCounterTrend) {
    expectedId = 'TR_VACUUM';
    explanation = isCounterTrend
      ? `这根${barWord}虽实体达 ${tel.bodyPct}%（收盘位 ${tel.closePosPct}%），但它正逆着左侧${isBull ? '空头' : '多头'}节奏且位于 ${emaPosText}。逆势孤棒往往面临旧趋势防守压制，需盯紧次根能否继续收出强同向实体站回均线另一侧，否则极易沦为顺势旗形反弹/回踩。`
      : `这根${barWord}实体 ${tel.bodyPct}%、收盘位 ${tel.closePosPct}%，但左侧属于震荡箱体（20K 分位 ${tel.posInRange20Pct}%）。区间边缘突出的大实体常源于「磁力真空效应」——80% 的区间突破尝试会回拉，宜先等次根扎实跟进再定夺。`;
    probLean = isCounterTrend
      ? '逆势首根强实体常遇旧势防守，约 60% 概率回吐或转入二次测试'
      : '区间边缘大实体约 60%–75% 概率遇阻拉回或转为弱跟进';
    counterCase = isCounterTrend
      ? '极少数强势反转会连续拉出两三根大实体直接翻转 Always In——所以看次根跟进永远是核心分水岭。'
      : '震荡总有约 20% 会启动真突破：一旦下一根继续收出饱满同向实体，立刻修正为顺势看。';
  } else if (isClimaxExtended) {
    expectedId = 'CLIMAX_EXTENDED';
    explanation = `这根${barWord}实体 ${tel.bodyPct}% 很醒目，但此时已冲至 ${emaPosText} 的延伸区。趋势步入中后段且远离均线后的大实体多属「${climaxWord}」，约 75% 概率转入横盘或两段回踩（TBTL），直接追单的止损空间与盈亏比都偏劣。`;
    probLean = `远离 20 EMA 约 ${tel.emaAbsAtr} 根 K 线，约 65%–75% 概率进入横盘消化或两段回踩`;
    counterCase = '强趋势偶尔会连冲 1–2 根高潮——识别高潮是为了克制追单、保护利润，而非立刻裸猜顶底。';
  } else {
    expectedId = 'HEALTHY_BO';
    explanation = `这根${barWord}实体 ${tel.bodyPct}%、收盘位 ${tel.closePosPct}%，位于 ${emaPosText} 且顺着左侧${isBull ? '多头' : '空头'}结构健康发力（尚未过度透支），属于高质量顺势突破或中继推进，重点盯紧次根跟进。`;
    probLean = '顺势健康发力，约 60%–65% 偏向走出至少一段等距延续';
    counterCase = '即便健康强趋势 K，也有约 35%–40% 概率紧接着走 1–2 根温和十字星停顿后再推进。';
  }

  // Strictly poker-faced, equal-length, zero spoiler!
  const rawOptions: ReflexOption[] = [
    { id: 'HEALTHY_BO', label: '健康顺势发力或新突破启动，重点看次根跟进' },
    { id: 'CLIMAX_EXTENDED', label: '远离均线的末端高潮，防耗尽后转入两段回踩' },
    { id: 'TR_VACUUM', label: '箱体边缘或逆势孤棒冲刺，警惕遇阻拉回消化' },
  ];

  return {
    key: `tb_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: '大实体趋势 K 定性',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: '同样一根大实体 K 线，出现在不同位置含义截然相反。结合左侧结构与 20 EMA，刚收完这一根更像？',
    options: deterministicShuffle(rawOptions, seed + 19),
    expectedOptionId: expectedId,
    explanation,
    probLean,
    counterCase,
    watchNextHint: '继续播 2–3 根，看次根是顺向续推，还是立刻滞涨拉回。',
    keyTakeaway: '看大实体先问位置：是均线附近启动、箱体边缘撞墙，还是趋势末端的衰竭高潮？',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3D. Poker-Faced Outside Bar & ii/ioi Breakout Mode (Zero strawmen, zero leaks!)
// -----------------------------------------------------------------------------
function buildOutsideOrBreakoutModePrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const isII = ev.kind === 'II_IOI_MODE';

  if (isII) {
    const rawOptions: ReflexOption[] = [
      { id: 'BREAKOUT_MODE', label: '收敛进入突破模式，静候破外沿并防首次假破' },
      { id: 'TREND_OVER', label: '波动骤缩意味动能衰竭，优先准备反向波段' },
      { id: 'DIRECT_ENTRY', label: '顺势结构未遭破坏，不等破位提前市价顺势' },
    ];

    return {
      key: `ii_${ev.id}_${cursorIdx}`,
      kind: 'SIGNAL_QUALITY',
      kindLabel: '突破模式研判',
      coreId: ev.coreId,
      realm: 1,
      barIdx: cursorIdx,
      promptText: '右侧末端出现连续收缩的内包结构，结合左侧走势，此刻更贴合 Al Brooks 思路的定性是？',
      options: deterministicShuffle(rawOptions, seed + 13),
      expectedOptionId: 'BREAKOUT_MODE',
      explanation:
        '连续内包（ii / ioi）是浓缩在几根 K 线里的微型三角形，Brooks 称为「突破模式（Breakout Mode）」。多空短暂平衡，宜等实体越过上下沿再跟随，同时牢记约有 50% 的首次破位会失败反手。',
      probLean: '震荡中接近 50 / 50；清晰趋势中途顺势破位略占优（约 55%–60%）',
      counterCase: '强趋势里的窄幅 ii 有时会直接顺势起飞而不先假破，但提早猜方向依然缺乏价格确认。',
      watchNextHint: '继续播 2–3 根，看价格先破哪一侧，以及破位后有没有实体跟进。',
      keyTakeaway: 'ii / ioi 是波动率弹簧压缩口：不提前猜边，等破位并防首次假破。',
      event: ev,
    };
  }

  // Outside Bar — 3 genuinely plausible, mutually exclusive Brooks interpretations!
  const isRangeMid = snap.regime === 0 || snap.regime === 9;
  let expectedId: 'STRONG_ENGULF' | 'TWO_SIDED_TR' | 'TR_WHIPSAW' = 'TWO_SIDED_TR';
  let explanation = '';
  let probLean = '';

  if (ev.side === 0) {
    expectedId = 'TWO_SIDED_TR';
    explanation = `这根外包 K 线虽创出新高又破新低（振幅约 ${tel.rangeAtr} 倍均幅），但收盘回到中段（收盘位 ${tel.closePosPct}% · 实体 ${tel.bodyPct}%），多空未分胜负。宜把它看作双边洗盘，静候下一根明确表态。`;
    probLean = '中部收盘的双边外包偏向 50 / 50 拉锯，常紧接内包转为 ioi';
  } else if (isRangeMid) {
    expectedId = 'TR_WHIPSAW';
    explanation = `这根外包 K 线虽收偏一侧（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}%），但它出现在震荡箱体内部。Brooks 提醒：区间内的宽幅外包本质是小周期扩张三角形，极易立刻转为双向拉锯或宽幅 ioi，不宜直接追破。`;
    probLean = '箱体内部的外包 K 延续性偏弱，且大幅拉宽止损距离';
  } else {
    expectedId = 'STRONG_ENGULF';
    explanation = `这根外包 K 线先扫掉对手盘再强力收在${ev.side > 0 ? '高位' : '低位'}（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}%），且处于非重叠趋势结构中，短线偏向顺收盘侧再测试一次极值。`;
    probLean = '趋势语境下的强收盘外包约 55%–60% 偏向顺收盘侧延续测试';
  }

  const rawOptions: ReflexOption[] = [
    { id: 'STRONG_ENGULF', label: '先扫止损再收于极值端，短线偏向顺收盘延续' },
    { id: 'TWO_SIDED_TR', label: '双向扫荡后收于中段，胜负未分宜等次根表态' },
    { id: 'TR_WHIPSAW', label: '箱体内部的宽幅扩张，易转为拉锯不宜急追' },
  ];

  return {
    key: `ob_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: '外包 K 线透视',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: '刚收完这根宽幅吞没前 K 高低点的外包蜡烛，结合收盘位置与左侧背景，你更倾向哪种定性？',
    options: deterministicShuffle(rawOptions, seed + 17),
    expectedOptionId: expectedId,
    explanation,
    probLean,
    counterCase: '外包 K 线总会瞬间拉宽初始止损距离——即便方向判断正确，也要评估盈亏比是否划算。',
    watchNextHint: '继续播 1–2 根，看后面是否紧跟内包 K（形成 ioi）还是继续顺向推进。',
    keyTakeaway: '外包 K 是放大的小周期区间：看收盘是否贴近极值，更看它是不是陷在震荡箱体里。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3E. Trapped Traders Empathy (Zero "bystander" strawman!)
// -----------------------------------------------------------------------------
function buildTrappedTradersPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const bullSignal = ev.side > 0;
  const expectedId = ev.side === 0 ? 'TRAPPED_BOTH' : bullSignal ? 'TRAPPED_SHORTS' : 'TRAPPED_LONGS';

  const rawOptions: ReflexOption[] = [
    { id: 'TRAPPED_SHORTS', label: '低位追空、已被买盘迅速拉回套住的卖方' },
    { id: 'TRAPPED_LONGS', label: '高位追多、已被抛压迅速砸回套住的买方' },
    { id: 'TRAPPED_BOTH', label: '上下两头同时被扫，多空暂未形成单边深套' },
  ];

  const isRange = snap.regime === 0 || snap.regime === 9;

  return {
    key: `trp_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: '对手盘痛点透视',
    coreId: ev.coreId,
    realm: ev.realm,
    barIdx: cursorIdx,
    promptText: '盯紧刚收完的这根 K 线实体与影线：此刻仓位最被动、止损盘一触即发的是哪一方？',
    options: deterministicShuffle(rawOptions, seed + 31),
    expectedOptionId: expectedId,
    explanation:
      expectedId === 'TRAPPED_SHORTS'
        ? `价格下探低位后迅速拉回（收盘位 ${tel.closePosPct}% · 下影 ${tel.lowerTailPct}%），刚在低端追空的卖方瞬间浮亏。一旦次根越过本根高点，平仓买单会叠加新买盘一起推高。`
        : expectedId === 'TRAPPED_LONGS'
        ? `价格上冲高位后迅速被砸回（收盘位 ${tel.closePosPct}% · 上影 ${tel.upperTailPct}%），刚在顶端追多的买方瞬间浮亏。一旦次根跌破本根低点，止损卖单往往推动干脆回落。`
        : `本根上下双向扫荡且收在中段（收盘位 ${tel.closePosPct}%），多空短线单两头挨打，暂未形成一边倒的止损单燃料。`,
    probLean: isRange
      ? '震荡边界约 60%+ 倾向触发被套盘回补，把价格拉回区间中轴'
      : '顺大势时被套止损往往迅速引爆顺势段；逆大势时被套方常还有二次测试解套机会',
    counterCase: '被套并不等于下一秒必走单边——若次根未越过触发位反而横盘，被套方会重新组织防守。',
    watchNextHint: `继续播 1–2 根，看价格是否越过本根${bullSignal ? '高点' : '低点'}点燃止损盘。`,
    keyTakeaway: '看图不只看形状，随时问一句：“刚才这一根，把谁套在了错误的一边？”',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 4. Multi-Bar PA Structure Recognition (Poker-Faced, Zero Tag Leaks)
// -----------------------------------------------------------------------------
function buildPatternCountPrompt(
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const catalog: Record<string, { label: string; explain: string; counter: string; takeaway: string }> = {
    H2_L2_PB: {
      label: ev.side > 0 ? 'H2 两段顺势回调（多头二次入场）' : 'L2 两段顺势反弹（空头二次入场）',
      explain:
        '趋势里的回调大多走两段（两次反向尝试均告失败）。第二次顺势启动时，逆势方二次受挫，顺势方更容易走出清晰波段。',
      counter: '若两段回调深到跌破/冲破前起涨起跌点，结构会从顺势旗形演变为宽幅震荡区间。',
      takeaway: '顺势回调常走两段：等第二次尝试失败（H2 / L2），比急追第一下更从容。',
    },
    TWENTY_GAP_BARS: {
      label: '20 缺口 K 线（20GB · 强趋势首碰均线）',
      explain: `价格连续 ${ev.count ?? 20} 根未碰 20 EMA，说明单边控盘极强。首次回踩均线时，踏空机构常出手承接，至少再测试一次旧极值。`,
      counter: '若首碰均线伴随连续大反向实体砸穿，则提示趋势正在加速老化，需防转成双顶/双底。',
      takeaway: '20GB 首碰 20 EMA 是强趋势里的经典护盘观察位。',
    },
    EMA_GAP_BAR: {
      label: '均线缺口 K（MAG · 走势成熟预警）',
      explain:
        ev.side > 0
          ? '持续多头趋势后首次整根完全落于 20 EMA 下方（MAG）。短线常先反抽测前高，但已亮起趋势老化与酝酿 MTR 的黄灯。'
          : '持续空头趋势后首次整根完全站上 20 EMA 上方（MAG）。短线常先回探测前低，但空头统治力已开始松动。',
      counter: 'MAG 不是立刻抄底摸顶按钮——之后仍常见一次测试旧极值，测试失败才构成真正反转。',
      takeaway: '第一根 MAG 既是老趋势的测试提醒，也是酝酿主要趋势反转（MTR）的前奏。',
    },
    WEDGE_THREE_PUSH: {
      label: '楔形三推（Wedge · 动能逐推收敛）',
      explain:
        '价格朝同方向走出三推且第三推延伸减弱。按 Brooks 楔形统计，之后常见至少两段、约十根左右的反向修正（TBTL），第一磁力指向楔形起点。',
      counter: '强趋势中约 25%–30% 的楔形会直接加速突破失败，仍需盯紧第三推是否出现反向收盘。',
      takeaway: '数清三推：三推乏力后的第一参考目标，往往指向楔形起点。',
    },
    DOUBLE_TOP_BOTTOM: {
      label: ev.side > 0 ? '双底结构（DB · 二次下探企稳）' : '双顶结构（DT · 二次上攻受阻）',
      explain:
        '市场天生偏好二次测试（Second Test）。顺大势时双底/双顶是旗形中继，在区间边界或破趋势线后则构成可靠反转底座。',
      counter: '若价格紧贴颈线横盘不退，第三次的突破尝试成功率反而会抬升。',
      takeaway: '市场很少一次定乾坤——大多数可靠反转，本质上都是广义双顶或双底。',
    },
    CLIMAX_EXHAUSTION: {
      label: '高潮衰竭大 K（Climax · 防两段回踩）',
      explain:
        '趋势远离 20 EMA 步入中后段后突然爆出异常巨幅实体，多属最后一批急躁资金冲入。之后常见约十根、两段式的横盘或回踩整理（TBTL）。',
      counter: '高潮不等于立刻 V 型暴转，有时还会惯性冲 1–2 根——重点是克制追单冲动。',
      takeaway: '末端最诱人的巨型趋势 K，往往风报比最差：先冷静，防进入横盘整理。',
    },
    MTR_SETUP: {
      label: '主要趋势反转（MTR · 破线后二次测试）',
      explain:
        '先由强反向段打破趋势线（第一票），再等原趋势二次测试极值无力（第二票）。胜率约 40%，需匹配 ≥ 2R 波段空间获得正期望。',
      counter: '约 60% 的 MTR 尝试最终仍退回震荡区间或恢复原趋势，绝不能拿它搏小幅剥头皮。',
      takeaway: 'MTR 靠“破趋势线 + 二次测试”两次投票，并靠宽裕波段空间覆盖 40% 胜率。',
    },
    MICRO_CHANNEL_BREAK: {
      label: '微型通道首次被破（易遇顺势防守）',
      explain: `连续 ${ev.count ?? 6} 根几乎无回调的微型通道代表极强惯性。首次反向破位多属短线获利了结，顺势方常借机接力再测极值。`,
      counter: '若紧接着砸出连续两根大反向实体，则微型通道本身就是高潮，会直接进入深回调。',
      takeaway: '强微型通道的第一次反向刺破，多数只是喘口气而非立刻反转。',
    },
  };

  const correctEntry = catalog[ev.kind] ?? {
    label: ev.shortLabel,
    explain: '这是当前盘面刚定型的经典价格行为结构，请结合左侧走势与 20 EMA 感受它的发力节拍。',
    counter: '任何结构都只在概率上倾斜，需盯紧接下来 1–3 根真实 K 线的回应。',
    takeaway: '结构必须放进左侧大背景里读。',
  };

  const distractorPool = Object.entries(catalog)
    .filter(([k]) => k !== ev.kind)
    .map(([k, v]) => ({ id: k, label: v.label }));

  const pickedDistractors = deterministicShuffle(distractorPool, seed).slice(0, 2);
  const options: ReflexOption[] = deterministicShuffle(
    [
      { id: ev.kind, label: correctEntry.label },
      { id: pickedDistractors[0].id, label: pickedDistractors[0].label },
      { id: pickedDistractors[1].id, label: pickedDistractors[1].label },
    ],
    seed + 17,
  );

  return {
    key: `pat_${ev.id}_${cursorIdx}`,
    kind: 'PATTERN_COUNT',
    kindLabel: '多 K 结构辨认',
    coreId: ev.coreId,
    realm: ev.realm,
    barIdx: cursorIdx,
    promptText: '不看标签，扫一眼最近十余根 K 线的形态轮廓与 20 EMA 关系，此刻刚定型的结构是？',
    options,
    expectedOptionId: ev.kind,
    explanation: correctEntry.explain,
    probLean: '经典结构给出约 55%–65% 的背景倾向，具体执行仍盯紧次根触发',
    counterCase: correctEntry.counter,
    watchNextHint: '继续播 3–5 根，观察盘面是否顺着结构预期展开。',
    keyTakeaway: correctEntry.takeaway,
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 5. ICT <-> Brooks Bilingual Translation (Poker-Faced, Equal Length)
// -----------------------------------------------------------------------------
function buildIctTranslatePrompt(
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  let expected = 'FBO';
  let explanation = '';
  let counterCase = '';
  let takeaway = '';

  if (ev.kind === 'ICT_LIQUIDITY_SWEEP' || ev.kind === 'FAILED_BREAKOUT_TRAP') {
    expected = 'FBO';
    explanation =
      'ICT 的「扫流动性收回（Liquidity Sweep）」对应 Brooks 的「失败突破与止损陷阱（FBO）」。它标出止损盘位置，但单凭刺破机械反做期望不高，仍需强反转收盘或二次测试配合。';
    counterCase = '强单边突破初期，刺破前极值后的短暂回落往往只是突破回踩，随后直接继续加速。';
    takeaway: '扫流动性 = 失败突破：提供止损背景，不自动保证立刻反转。';
  } else if (ev.kind === 'ICT_FVG_RETEST' || ev.kind === 'MEASURING_GAP') {
    expected = 'GAP';
    explanation =
      'ICT 的 FVG（三 K 不重叠失衡区）对应 Brooks 的「微型测量缺口 / 实体缺口」。价格回踩失衡区并守住边界，正是强突破后的健康首回踩。';
    counterCase = '若回踩时实体直接击穿缺口远端（转为 IFVG），说明原位移失效，主动权正在易手。';
    takeaway: 'FVG = 微型测量缺口：核心是强劲位移后的缺口防守。';
  } else {
    expected = 'MSS';
    explanation =
      'ICT 的「位移 + 市场结构转变（MSS）」对应 Brooks 的「强反转实体打破近期波段点，推动 Always In 易手」。必须有干脆实体位移力度。';
    counterCase = '宽幅震荡区间内部也常出现看似强劲的破点，实则只是区间一端扫到另一端的拉锯。';
    takeaway: '位移 + MSS = 强反转破波段点与 Always In 易手门槛。';
  }

  const options = deterministicShuffle<ReflexOption>(
    [
      { id: 'FBO', label: '失败突破与陷阱（止损背景，非独立反转）' },
      { id: 'GAP', label: '微型测量缺口（强位移后的首次回踩带）' },
      { id: 'MSS', label: '强实体破波段点（Always In 易手候选）' },
    ],
    seed + 9,
  );

  return {
    key: `ict_${ev.id}_${cursorIdx}`,
    kind: 'ICT_TRANSLATE',
    kindLabel: 'ICT ↔ Brooks 对照',
    coreId: 'calibration',
    realm: 5,
    barIdx: cursorIdx,
    promptText: '两套语言在描述同一段订单流：把刚刚这一幕翻译成 Brooks 价格行为本质，它对应？',
    options,
    expectedOptionId: expected,
    explanation,
    probLean: '术语外壳不同，底层都在衡量机构位移力度与被套止损位置',
    counterCase,
    watchNextHint: '继续播 1–2 根看实体跟进，而非单凭标签盲信。',
    keyTakeaway: takeaway,
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 6. Al Brooks Trader's Equation (Poker-Faced Execution Choice)
// -----------------------------------------------------------------------------
function buildTradersEquationPrompt(
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  let expected: 'STOP_WITH_TREND' | 'LIMIT_FADE' | 'FLAT_SKIP' = 'FLAT_SKIP';
  let explanation = '';
  let counterCase = '';

  if (ev.kind === 'TIGHT_TR_BARBWIRE') {
    expected = 'FLAT_SKIP';
    explanation =
      '铁丝网 / 紧震荡里向任意方向追破的胜率偏低，交易者方程为负。此时最有正期望的决定是空仓等待强实体真正脱离箱体。';
    counterCase = '只有极熟稔限价单分批的交易者偶尔在宽箱体最外沿做微幅回归，大多数时候停手最划算。';
  } else if (ev.kind === 'H2_L2_PB' || ev.kind === 'BREAKOUT_FT_OK') {
    expected = 'STOP_WITH_TREND';
    explanation =
      '顺着明确趋势的强跟进或 H2/L2 二段回调，胜率与动量站在一边——适合用止损单顺势触发，让市场先证明方向再跟随。';
    counterCase = '若前期已连续急冲远离均线，止损距离会被拉宽，需防实际盈亏比缩水。';
  } else if (ev.kind === 'FAILED_BREAKOUT_TRAP') {
    expected = snap.regime === 0 || Math.abs(snap.regime) === 1 ? 'LIMIT_FADE' : 'FLAT_SKIP';
    explanation =
      expected === 'LIMIT_FADE'
        ? '震荡区间或宽通道边界的突破约有 80% 概率拉回。失败突破确认后反看回归中轴，比追破更具交易者方程优势。'
        : '虽有短暂刺破收回，但整体处于强单边环境，逆势反做容错率低，宜先观察是否真正打破趋势线。';
    counterCase = '剩下的 20% 会演化为真突破启动，反看永远必须把失效底线放在极值之外。';
  } else {
    expected = 'STOP_WITH_TREND';
    explanation =
      'MTR 二次测试成立时胜率约 40%，必须配 ≥ 2R 的波段空间（0.4×2 − 0.6×1 = +0.2R）才满足正期望；绝不能拿 40% 胜率搏小幅剥头皮。';
    counterCase = '约六成 MTR 最终不会走出大反转而退回震荡，连遇两次止损完全属于正常概率分布。';
  }

  const rawOptions: ReflexOption[] = [
    { id: 'STOP_WITH_TREND', label: '止损单等破位触发，顺势或博取 ≥2R 波段' },
    { id: 'LIMIT_FADE', label: '区间边缘反看回归，利用假突破回拉惯性' },
    { id: 'FLAT_SKIP', label: '方程暂无明显优势，保持空仓等待脱离' },
  ];

  return {
    key: `eq_${ev.id}_${cursorIdx}`,
    kind: 'TRADERS_EQUATION',
    kindLabel: '交易者方程',
    coreId: 'equation',
    realm: 6,
    barIdx: cursorIdx,
    promptText: '从「胜率 × 回报 − 败率 × 风险」的交易者方程衡量，此刻更克制的应对思路是？',
    options: deterministicShuffle(rawOptions, seed + 29),
    expectedOptionId: expected,
    explanation,
    probLean: '交易者方程不求每笔猜中，只求长期站在正期望一侧',
    counterCase,
    watchNextHint: '继续播 5 根，观察盘面给出的空间是否配得上止损距离。',
    keyTakeaway: '40% 胜率配 2R+ 与 60% 胜率配 1R 都是好交易；最怕低胜率只拿小利。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 7. v5.0 Master Apprentice Sync Pause (ZERO Punishment, ZERO Quant Trap!)
// -----------------------------------------------------------------------------
export function evaluateMasterApprenticePause(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  ctx: ReflexScheduleContext,
): ActiveReflexPrompt | null {
  const { cursorIdx, masterState } = snap;
  if (cursorIdx - ctx.lastQuizBar < 16) return null;

  const at = masterState.activeTrade;
  if (at && at.trade.signalIdx === cursorIdx && snap.barSettled) {
    const tr = at.trade;
    const expectedId = tr.orderStyle === 'WAIT_CONFIRM' ? 'PASS' : tr.side > 0 ? 'LONG' : 'SHORT';
    const orderDesc =
      tr.orderStyle === 'WAIT_CONFIRM'
        ? `大师此刻盯上了「${tr.setupLabel}」，但还不急着冲——打算先多看 ${tr.waitBars} 根确认跟进再动手。`
        : tr.orderStyle === 'DIRECT_CLOSE'
        ? `大师此刻盯上了「${tr.setupLabel}」，因为跟进实体扎实，准备直接顺势切入。`
        : tr.orderStyle === 'LIMIT'
        ? `大师此刻盯上了「${tr.setupLabel}」，准备在关键支撑/阻力位提前放好限价单，静候回踩成交。`
        : `大师此刻盯上了「${tr.setupLabel}」，准备在信号 K 极值放一张 Stop 突破单等市场触发。`;

    return {
      key: `msync_tr_${bundle.meta.id}_${tr.id}`,
      kind: 'ALWAYS_IN',
      kindLabel: '师徒同频 · 大师正在权衡',
      coreId: mapMasterSetupToCoreId(tr.setup),
      realm: 1,
      barIdx: cursorIdx,
      promptText: '走到这根 K 线了——结合左侧画出的参考区间与 20 EMA，如果此刻由你掌舵，你的第一直觉更倾向？',
      options: [
        { id: 'LONG', label: '顺着结构或边界，偏向寻找做多机会' },
        { id: 'PASS', label: '位置还不够舒服，先空仓多看一两根' },
        { id: 'SHORT', label: '顺着结构或边界，偏向寻找做空机会' },
      ],
      expectedOptionId: expectedId,
      explanation: `${orderDesc}\n「${tr.stalkNote}」`,
      probLean: `左侧依据：${tr.reasons.join(' · ')}`,
      counterCase: '不要把大师当成神——连二十年老手也有近两成单子会看走眼，继续播几根看市场怎么回应。',
      watchNextHint: '点「继续陪看」，看大师接下来是顺利进场拿波段，还是被市场教育认错。',
      keyTakeaway: '看清左侧背景与止损逻辑，比单次猜中结果重要得多。',
    };
  }

  const sk = masterState.activeSkipped;
  if (sk && !sk.resolved && sk.note.signalIdx === cursorIdx && snap.barSettled) {
    return {
      key: `msync_sk_${bundle.meta.id}_${sk.note.id}`,
      kind: 'MARKET_CYCLE',
      kindLabel: '师徒同频 · 进退抉择',
      coreId: 'discipline',
      realm: 1,
      barIdx: cursorIdx,
      promptText: '这根刚收完，盘面似乎有点动静——退后半步看左侧结构与均线，此刻你会怎么选？',
      options: [
        { id: 'LONG', label: '顺着结构或边界，偏向寻找做多机会' },
        { id: 'PASS', label: '位置还不够舒服，先空仓多看一两根' },
        { id: 'SHORT', label: '顺着结构或边界，偏向寻找做空机会' },
      ],
      expectedOptionId: 'PASS',
      explanation: `大师此刻选择了【按住手先观察】。\n「${sk.note.hesitateNote}」`,
      probLean: '高胜率的秘密往往不是每根都看懂，而是含糊的地方愿意空仓',
      counterCase: '偶尔错过一笔强行启动的行情很正常，市场天天都在，只吃自己看得舒服的那几段。',
      watchNextHint: '继续播 2 根，看这根模棱两可的信号最后走成了什么样。',
      keyTakeaway: '宁可错过，不做心里打鼓的单子。',
    };
  }

  return null;
}
