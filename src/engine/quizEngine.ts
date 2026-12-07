import type {
  ActiveReflexPrompt,
  PAEvent,
  PAMarketBundle,
  PARealm,
  ReflexOption,
  ReflexQuizKind,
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
 * Authentic Al Brooks Live-Tape Intuition Calibration Engine
 * -----------------------------------------------------------------------------
 * 1. Strictly causal: NEVER asks about unseen future follow-through before bar+1 closes.
 * 2. Zero ambiguity & zero generic boilerplate ("阳/阴线", "要么……要么……" banned!).
 *    Every prompt reads exact live OHLC, 20 EMA distance (×ATR), and 20-bar range percentile.
 * 3. Pure Al Brooks live-tape pedagogy:
 *    - Always In (永远在场法则) & 80% Inertia Rule (80% 惰性定律)
 *    - Reversal Bar context: Valid TR/With-Trend Signal vs First Minor Reversal vs Barbwire Noise
 *    - Strong Trend Bar context: Healthy Breakout vs Extended Climax (TBTL) vs TR Vacuum
 *    - Trapped Traders (谁被套在里面) & Next-Bar If-Then Stop-Order Anticipation
 * 4. Zero Option-1 bias: all multi-choice options deterministically shuffled.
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
  const isBeginner = effectiveRealm <= 2;

  // Priority 1: Authentic ICT <-> Brooks Bilingual Translation (Realm 5+ with ICT Lens)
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

  // Priority 3: Event-Specific Authentic Al Brooks Coaching Prompts
  if (ev) {
    // 3a. Follow-Through Verification ONLY after bar+1 closed!
    if (ev.kind === 'BREAKOUT_FT_OK' || ev.kind === 'BREAKOUT_FT_WEAK') {
      return buildFollowThroughReadPrompt(bundle, ev, cursorIdx, seed, isBeginner);
    }

    // 3b. Reversal Bar & Two-Bar Reversal — Al Brooks's #1 Live-Tape Decision!
    if (ev.kind === 'REVERSAL_BAR' || ev.kind === 'TWO_BAR_REVERSAL') {
      const modePick = (cursorIdx + ev.id) % 3;
      if (modePick === 2) {
        return buildTrappedTradersPrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
      }
      return buildReversalBarBrooksPrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
    }

    // 3c. Strong Trend Bar — Al Brooks's Classic "Breakout vs Climax vs TR Vacuum"!
    if (ev.kind === 'STRONG_TREND_BAR') {
      const modePick = (cursorIdx + ev.id) % 3;
      if (modePick === 2) {
        return buildNextBarScenarioPrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
      }
      return buildTrendBarBrooksPrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
    }

    // 3d. Outside Bar & ii/ioi Breakout Mode
    if (ev.kind === 'OUTSIDE_BAR' || ev.kind === 'II_IOI_MODE') {
      return buildOutsideOrBreakoutModePrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
    }

    // 3e. Trapped-trader perspective directly on Traps & Liquidity Sweeps
    if (ev.kind === 'FAILED_BREAKOUT_TRAP' || ev.kind === 'ICT_LIQUIDITY_SWEEP') {
      return buildTrappedTradersPrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
    }

    // 3f. Multi-bar PA structures (Realm 3+)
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
      return buildPatternCountPrompt(ev, cursorIdx, seed, isBeginner);
    }

    // 3g. Always In & Spike Launch (only if regime agrees with directional dominance)
    if ((ev.kind === 'ALWAYS_IN_FLIP' || ev.kind === 'SPIKE_LAUNCH') && snap.regime !== 0 && snap.regime !== 9) {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx, isBeginner);
    }

    if (ev.kind === 'TIGHT_TR_BARBWIRE') {
      return buildMarketCyclePrompt(bundle, snap, cursorIdx, seed, isBeginner);
    }
  }

  // Priority 4: Ambient Always In / Market Cycle Tape Check on non-event bars
  if (cursorIdx - ctx.lastQuizBar >= 24 && effectiveRealm >= 2) {
    if (cursorIdx % 2 === 0) {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx, isBeginner);
    }
    return buildMarketCyclePrompt(bundle, snap, cursorIdx, seed, isBeginner);
  }

  return null;
}

// -----------------------------------------------------------------------------
// 1. Always In ("如果此刻被迫持仓，你会站在哪一边？")
// -----------------------------------------------------------------------------
function buildAlwaysInPrompt(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const ai = snap.alwaysIn;
  const reg = snap.regime;
  const tel = inspectBarTelemetry(bundle, cursorIdx);
  const expectedId = reg === 0 || reg === 9 ? 'RANGE' : ai > 0 ? 'AIL' : ai < 0 ? 'AIS' : 'RANGE';
  const emaRel = tel.distEmaAtr >= 0 ? `上方 ${tel.emaAbsAtr}×ATR` : `下方 ${tel.emaAbsAtr}×ATR`;

  const explain =
    expectedId === 'AIL'
      ? `收盘站稳 20 EMA ${emaRel}，多头连续实体把价格一步步推离旧区。按 Al Brooks 的「Always In（永远在场）」视角，此刻多头握有主导权——宁可只找顺势回踩买点，也不急着逆势猜顶。`
      : expectedId === 'AIS'
      ? `收盘被压在 20 EMA ${emaRel}，空头连续实体主导下推。按 Al Brooks 的「Always In 空头」法则，在看到有力度的趋势线破位与二次测试之前，抄底大多只是半山腰接飞刀。`
      : `近几根 K 线围绕 20 EMA 来回穿插重叠，多空谁都没能把对方推出箱体。Al Brooks 管这种状态叫「Always In 未决 / 震荡区间」——此时双方都在低买高卖做短线，押大单边最容易反复被打止损。`;

  const probLean =
    expectedId === 'AIL'
      ? 'Al Brooks 概率倾向 · 约 60% 偏多延续 / 40% 横盘或回踩均线'
      : expectedId === 'AIS'
      ? 'Al Brooks 概率倾向 · 约 60% 偏空延续 / 40% 反抽测试均线'
      : 'Al Brooks 概率倾向 · 接近 50 / 50 双边剥头皮，无单边优势';

  const counterCase =
    expectedId === 'AIL'
      ? '若已经远离 20 EMA（超过 2×ATR）且连续走老，多头随时可能集中获利了结，引发 10 根两段式回踩（TBTL）。'
      : expectedId === 'AIS'
      ? '急跌远离均线后空头回补往往又快又猛，所以顺空也不能在情绪最低端盲追。'
      : '任何震荡区间总有约 20% 概率迎来真正的大实体突破——盯紧是否有连续两根实体彻底离开箱体边界。';

  return {
    key: `ai_${bundle.meta.id}_${cursorIdx}`,
    kind: 'ALWAYS_IN',
    kindLabel: isBeginner ? 'Al Brooks · Always In 方向感' : 'Al Brooks · Always In 永远在场',
    coreId: 'always-in',
    realm: 2,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? 'Al Brooks 看盘第一问：如果此刻必须立刻持仓（只能选一边，否则就承认在震荡），你会站在哪边？'
      : '按 Al Brooks 的 Always In 原则：此刻如果你被迫必须持仓，盘面主导权属于？',
    options: [
      { id: 'AIL', label: 'Always In 多 · 买方控盘 ▲', shortHint: '顺势找回踩做多', tone: 'bull' },
      { id: 'RANGE', label: '震荡区间 · 双边短线 ○', shortHint: 'BLSHS 低买高卖', tone: 'neutral' },
      { id: 'AIS', label: 'Always In 空 · 卖方控盘 ▼', shortHint: '顺势找反弹做空', tone: 'bear' },
    ],
    expectedOptionId: expectedId,
    explanation: explain,
    probLean,
    counterCase,
    watchNextHint: '继续播 3 根：看市场是顺着占优方推离均线，还是马上拉回重叠。',
    keyTakeaway: 'Always In 是 Brooks 体系的总开关：顺着主导方容错高，逆着主导方每一步都要更苛刻的证据。',
    event: snap.currentEvent ?? undefined,
  };
}

// -----------------------------------------------------------------------------
// 2. Market Cycle (Al Brooks 4-Phase: Breakout -> Tight/Broad Channel -> TR)
// -----------------------------------------------------------------------------
function buildMarketCyclePrompt(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const reg = snap.regime;
  const expectedId =
    Math.abs(reg) === 3 ? 'BREAKOUT' : Math.abs(reg) === 1 || Math.abs(reg) === 2 ? 'CHANNEL' : 'TR';

  const explain =
    expectedId === 'BREAKOUT'
      ? '连续大实体几乎无重叠地往同一方向急行军，这是市场周期中最强的「突破脉冲（Spike / Breakout）」——Al Brooks 的 80% 定律此时站在顺势方，逆势猜顶底代价最高。'
      : expectedId === 'CHANNEL'
      ? `价格沿 20 EMA 一侧走出有节奏的台阶（${Math.abs(reg) === 2 ? '紧密通道：回踩极浅，仍只顺势看' : '宽幅通道：已有两段深回踩，接近倾斜的震荡区间'}），节奏介于急行军与横盘之间。`
      : reg === 9
      ? '多根小实体与十字星挤在一起高度重叠，这就是 Al Brooks 最警惕的「铁丝网（Barbwire）」——在这里用止损单追突破，几乎就像抛硬币，耐心等大实体脱离才是唯一正期望。'
      : '价格反复穿越均线、上下影线互相打架，进入「震荡区间（Trading Range）」。Brooks 80% 规则提醒你：区间边缘 80% 的突破尝试都会失败并拉回内部。';

  const rawOptions: ReflexOption[] = [
    {
      id: 'BREAKOUT',
      label: isBeginner ? '突破急行军（大实体几乎不回头）' : '突破 / 脉冲阶段 (Breakout)',
      shortHint: '顺势动能最强，忌逆势摸顶底',
      tone: 'bull',
    },
    {
      id: 'CHANNEL',
      label: isBeginner ? '有序通道（进二退一沿均线走）' : '趋势通道阶段 (Channel)',
      shortHint: '顺势为主，随变宽防反转',
      tone: 'accent',
    },
    {
      id: 'TR',
      label: isBeginner ? '震荡箱体 / 铁丝网（来回重叠磨盘）' : '震荡区间 / 铁丝网 (TR / Barbwire)',
      shortHint: '80% 边缘突破会拉回',
      tone: 'neutral',
    },
  ];

  return {
    key: `cyc_${bundle.meta.id}_${cursorIdx}`,
    kind: 'MARKET_CYCLE',
    kindLabel: 'Al Brooks · 市场周期定位',
    coreId: reg === 9 ? 'triangles' : 'trend-life',
    realm: 2,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? '退后半步看最近 15–20 根 K 线：按照 Al Brooks 的市场周期，盘面此刻在哪一态？'
      : '扫一眼最近 15–20 根的重叠度与均线斜率，当前处于市场周期的哪一阶段？',
    options: deterministicShuffle(rawOptions, seed + 5),
    expectedOptionId: expectedId,
    explanation: explain,
    probLean:
      expectedId === 'BREAKOUT'
        ? '约 65%–70% 偏向顺势惯性，随后常减速转入通道'
        : expectedId === 'CHANNEL'
        ? '约 55%–62% 偏顺势，但通道越宽，双边拉锯越重'
        : '80% 惰性定律：约 80% 的区间边缘突破尝试会失败回归',
    counterCase:
      expectedId === 'TR'
        ? '每次震荡总有约 20% 概率迎来真正的大实体突破，所以边缘反看也必须盯紧是否出现连续实体离开箱体。'
        : 'Al Brooks 的周期演化律：突破 → 通道 → 震荡区间，任何强单边最终都会减速进入横盘。',
    watchNextHint: '继续看 3–5 根：盯紧相邻 K 线的重叠度是在继续缩小，还是开始变厚。',
    keyTakeaway: '先定周期，再看单 K：在突破期要敢跟，在铁丝网里要敢停手。',
    event: snap.currentEvent ?? undefined,
  };
}

// -----------------------------------------------------------------------------
// 3A. Causal Follow-Through Read (ONLY fires AFTER bar+1 closed!)
// -----------------------------------------------------------------------------
function buildFollowThroughReadPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const isOk = ev.kind === 'BREAKOUT_FT_OK';
  const expectedId = isOk ? 'CONFIRM' : 'DOUBT';
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const dirWord = ev.side > 0 ? '向上突破' : '向下突破';
  const sideWord = ev.side > 0 ? '多头' : '空头';

  const rawOptions: ReflexOption[] = [
    {
      id: 'CONFIRM',
      label: isBeginner
        ? `扎实跟进：${sideWord}继续收出同向实体，真突破概率大增`
        : `强跟进 K (Good FT) · ${sideWord}机构愿意继续接力`,
      shortHint: '偏向走出等距延续',
      tone: 'bull',
    },
    {
      id: 'DOUBT',
      label: isBeginner
        ? '跟进差：收弱 / 留长影或反吞，警惕演变为假突破'
        : '弱跟进 (Bad FT) · 突破信心打折，防拉回旧区间',
      shortHint: '警惕陷入双边整理',
      tone: 'bear',
    },
    {
      id: 'IGNORE_PREV',
      label: '前一根突破已成过去，这根跟进 K 对判断没有参考价值',
      shortHint: '孤立看单根',
      tone: 'neutral',
    },
  ];

  return {
    key: `ft_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: 'Al Brooks · 突破跟进验真',
    coreId: 'breakouts',
    realm: 3,
    barIdx: cursorIdx,
    promptText: `前一根刚刚完成${dirWord}，现在紧随其后的「跟进 K 线」已经收盘（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}%）。按 Al Brooks 的突破验真标准，你怎么读这根跟进？`,
    options: deterministicShuffle(rawOptions, seed + 11),
    expectedOptionId: expectedId,
    explanation: isOk
      ? `紧跟${dirWord}后的这根 K 线继续收出饱满的${sideWord}实体（收盘位 ${tel.closePosPct}%），这就是 Al Brooks 最看重的「好跟进（Good Follow-Through）」——说明机构不是在突破口获利了结，而是在真金白银加码，真突破与等距运动（Measured Move）的概率显著抬升。`
      : `前一根看似气势汹汹地完成了${dirWord}，但紧随其后的这根验真 K 线收弱（实体 ${tel.bodyPct}%、收盘位 ${tel.closePosPct}%）。Al Brooks 反复强调：「没有好跟进的突破，大概率会退回区间或演化为假突破陷阱。」`,
    probLean: isOk
      ? '好跟进将顺势延续概率抬升至约 60%–65%'
      : '弱跟进使拉回旧区间或转为震荡的概率升至 60%+',
    counterCase: isOk
      ? '哪怕连续两根强实体，市场也常在第 3–4 根温和回踩测试突破口（Breakout Test），并非每根都直线拉升。'
      : '极少数强单边里，1 根失望的跟进 K 后第 3 根仍会重新爆发——所以“跟进差”首先提醒你别盲追，而非无脑反做。',
    watchNextHint: '继续播 2–3 根：看价格能否守在前一根突破口之外（形成突破缺口）。',
    keyTakeaway: '突破 K 线本身只是“宣誓”，紧跟在后面的跟进 K 线（Follow-Through）才是机构真心的“验真”。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3B. Authentic Al Brooks Reversal Bar Diagnosis (ZERO ambiguous wording!)
// -----------------------------------------------------------------------------
function buildReversalBarBrooksPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const reg = snap.regime;
  const isBullRev = ev.side > 0;
  const revName = isBullRev
    ? ev.kind === 'TWO_BAR_REVERSAL'
      ? '多头两 K 反转'
      : '多头反转 K 线'
    : ev.kind === 'TWO_BAR_REVERSAL'
    ? '空头两 K 反转'
    : '空头反转 K 线';
  const triggerPhrase = isBullRev ? '高点上方突破触发做多' : '低点下方跌破触发做空';
  const oppTrendName = isBullRev ? '空头' : '多头';
  const flagName = isBullRev ? '空头旗形（下跌中继）' : '多头旗形（上涨中继）';
  const mtrName = isBullRev ? '更高低点双底 / HL MTR' : '更低高点双顶 / LH MTR';
  const closeDesc = isBullRev ? `收在全幅高位 ${tel.closePosPct}%` : `收在全幅低位 ${tel.closePosPct}%`;

  // Exact Brooks Ground Truth:
  // 1. Barbwire / Tight TR (reg === 9) -> NEVER trust a single reversal bar inside barbwire!
  // 2. Counter-trend against a strong/tight channel (reg === 2/3 for bear rev, -2/-3 for bull rev)
  //    -> Brooks 80% Rule: first reversal attempt is almost always MINOR (wait for 2nd entry / MTR)!
  // 3. With-trend pullback reversal OR TR boundary / broad channel edge -> Valid reversal signal to watch trigger!
  const isBarbwire = reg === 9;
  const isCounterStrong = (isBullRev && (reg === -2 || reg === -3)) || (!isBullRev && (reg === 2 || reg === 3));
  const isWithTrend = (isBullRev && (reg === 1 || reg === 2 || reg === 3)) || (!isBullRev && (reg === -1 || reg === -2 || reg === -3));

  let expectedId: 'VALID_TRIGGER' | 'MINOR_WAIT_2ND' | 'BARBWIRE_SKIP' = 'VALID_TRIGGER';
  let explanation = '';
  let probLean = '';
  let counterCase = '';

  if (isBarbwire) {
    expectedId = 'BARBWIRE_SKIP';
    explanation = `这根${revName}本身${closeDesc}、实体 ${tel.bodyPct}%，外观看着不错，但左侧正挤在高度重叠的「铁丝网（Barbwire）」里。Al Brooks 的硬戒律：铁丝网中一切单根反转 K 都极易沦为假触发，最聪明的选择是观望，等大实体真正走出箱体。`;
    probLean = '铁丝网内部单根反转胜率低且盈亏比差，观望最占优';
    counterCase = '只有紧贴宽幅箱体极最外沿的强反转才值得关注，箱体中轴的反转 K 几乎全是止损绞肉机。';
  } else if (isCounterStrong) {
    expectedId = 'MINOR_WAIT_2ND';
    explanation = `这根${revName}虽然${closeDesc}（实体 ${tel.bodyPct}%），但左侧正处在强劲的${oppTrendName}单边通道里！Al Brooks 最核心的 80% 定律就在这里生效：强趋势里的「第一次反转尝试」，80% 只是次级回调（Minor Reversal），最终会演变成${flagName}。老练的 PA 交易者不会凭这一根就硬猜大顶底，而是等破趋势线后的「二次确认（${mtrName}）」。`;
    probLean = `逆着强${oppTrendName}通道，单靠首次反转直接翻盘的概率偏低（约 30%–40%）`;
    counterCase = `少数情况下强趋势也会在关键磁力位走出 V 型急转，但长期坚持“等二次入场（Second Entry）”，容错率比猜第一下高得多。`;
  } else {
    expectedId = 'VALID_TRIGGER';
    explanation = isWithTrend
      ? `这根${revName}${closeDesc}（实体 ${tel.bodyPct}%），而且正顺着左侧大趋势回调完毕发力！按 Al Brooks 的视角，顺势背景下的合格反转信号 K 容错率最高——盯紧下一根能否果断越过${triggerPhrase}。`
      : `这根${revName}${closeDesc}（实体 ${tel.bodyPct}%），落在近期 20 根波段的${tel.posInRange20Pct >= 65 ? '偏高边界' : tel.posInRange20Pct <= 35 ? '偏低边界' : '关键测试位'}（${tel.posInRange20Pct}% 分位），且左侧并非强劲逆向紧通道。按 Al Brooks 的震荡区间 BLSHS（低买高卖）逻辑，这是清晰的有效反转信号——重点盯紧下一根是否触发${triggerPhrase}。`;
    probLean = isWithTrend
      ? '顺势背景 + 干净收盘，约 58%–65% 偏向触发顺势波段'
      : '清晰边界反转信号，约 52%–60% 偏向至少回摆至区间中轴或均线';
    counterCase = `即使信号清晰，Al Brooks 仍要求用「止损单思维」让下一根越过极值自己证明——如果下一根直接反向吞没本根，这根${revName}就立刻失效转化为陷阱。`;
  }

  const rawOptions: ReflexOption[] = [
    {
      id: 'VALID_TRIGGER',
      label: isBeginner
        ? `清晰反转线索 · 盯紧下一根${triggerPhrase}`
        : `有效反转信号 · 按止损单思维盯紧${triggerPhrase}`,
      shortHint: isWithTrend ? '顺势回调发力' : '震荡边界 BLSHS',
      tone: isBullRev ? 'bull' : 'bear',
    },
    {
      id: 'MINOR_WAIT_2ND',
      label: isBeginner
        ? `左侧${oppTrendName}惯性太强 · 首次反转多为停顿，等二次确认`
        : `逆强${oppTrendName}通道 · 首次反转多为次级，等 ${mtrName}`,
      shortHint: `80% 易沦为${flagName}`,
      tone: 'accent',
    },
    {
      id: 'BARBWIRE_SKIP',
      label: isBeginner
        ? '周围全是横盘重叠（铁丝网）· 单根反转不可靠，先观望'
        : '深陷铁丝网 (Barbwire) · 忽略单根反转，静候脱离',
      shortHint: '高重叠区忌猜方向',
      tone: 'neutral',
    },
  ];

  return {
    key: `rev_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: `Al Brooks · ${revName}语境研判`,
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: `刚收完一根${closeDesc}的「${revName}」（实体 ${tel.bodyPct}%）。把它放进左侧大背景里，按 Al Brooks 的实战思路，此刻你最倾向怎么对待它？`,
    options: deterministicShuffle(rawOptions, seed + 19),
    expectedOptionId: expectedId,
    explanation,
    probLean,
    counterCase,
    watchNextHint: `继续播 2–3 根：看下一根是干脆触发${triggerPhrase}，还是立刻反吞把它变成陷阱。`,
    keyTakeaway: '同样一根反转 K 线：顺势或箱体边界是好信号，逆紧通道多是中继，铁丝网里则是噪音。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3C. Authentic Al Brooks Strong Trend Bar ("Breakout vs Climax vs TR Vacuum!")
// -----------------------------------------------------------------------------
function buildTrendBarBrooksPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const reg = snap.regime;
  const isBull = ev.side > 0 || (ev.side === 0 && tel.isBull);
  const barWord = isBull ? '强多头大阳线' : '强空头大阴线';
  const climaxWord = isBull ? '买入高潮（Buy Climax）' : '卖出高潮（Sell Climax）';
  const chaseWord = isBull ? '顶部追多' : '底部追空';
  const emaPosText = tel.distEmaAtr >= 0 ? `20 EMA 上方 ${tel.emaAbsAtr}×ATR` : `20 EMA 下方 ${tel.emaAbsAtr}×ATR`;

  // Exact Brooks Ground Truth for Strong Trend Bars:
  // 1. Inside Trading Range / Barbwire (reg === 0 || reg === 9) -> TR Vacuum (80% breakout attempts fail!)
  // 2. Far extended from 20 EMA (> 2.2×ATR in trend direction) -> Buy/Sell Climax (expect TBTL pullback!)
  // 3. Near EMA / starting breakout / healthy channel -> Healthy Breakout / Continuation (Always In!)
  const isTradingRange = reg === 0 || reg === 9;
  const isClimaxExtended =
    !isTradingRange && ((isBull && tel.distEmaAtr > 2.2) || (!isBull && tel.distEmaAtr < -2.2));

  let expectedId: 'HEALTHY_BO' | 'CLIMAX_EXTENDED' | 'TR_VACUUM' = 'HEALTHY_BO';
  let explanation = '';
  let probLean = '';
  let counterCase = '';

  if (isTradingRange) {
    expectedId = 'TR_VACUUM';
    explanation = `这根${barWord}实体高达 ${tel.bodyPct}%、收盘在 ${tel.closePosPct}%，看起来极具爆发力，但左侧处于震荡区间（20 根区间分位 ${tel.posInRange20Pct}%）。Al Brooks 管区间边缘突然冲出的大实体叫「磁力真空效应（Vacuum）」：对手盘往往故意撤单让价格一口气撞向边界，好在极值反向成交——区间里 80% 的突破尝试都会拉回，此时切忌直接${chaseWord}，必须先等下一根扎实跟进！`;
    probLean = '区间边缘大实体约 60%–75% 概率遇阻拉回或转为弱跟进';
    counterCase = '每次震荡总有 20% 会演化成真突破启动——如果下一根继续收出饱满同向实体，则立刻修正为 Always In 突破。';
  } else if (isClimaxExtended) {
    expectedId = 'CLIMAX_EXTENDED';
    explanation = `这根${barWord}虽然实体 ${tel.bodyPct}% 极其醒目，但价格此时已远离均线，来到 ${emaPosText} 的高位延伸区！按 Al Brooks 的高潮法则，趋势走老后远离均线爆出的大实体，多半属于「${climaxWord}」——最后一波急躁资金冲入后，约 75% 概率会进入「TBTL（至少 10 根、两段式横盘或回踩均线）」，此时直接追单止损极宽、盈亏比很差。`;
    probLean = `远离均线 ${tel.emaAbsAtr}×ATR，约 65%–75% 概率转入横盘消化或两段回踩均线`;
    counterCase = '强单边偶尔会出现“高潮套高潮”再急冲 1–2 根，所以高潮意味着“别再盲目追单、保护利润”，而不是立刻重仓逆势摸顶底。';
  } else {
    expectedId = 'HEALTHY_BO';
    explanation = `这根${barWord}实体 ${tel.bodyPct}%、收盘在 ${tel.closePosPct}%，距离 20 EMA 仅 ${tel.emaAbsAtr}×ATR（尚未过度透支），且顺着当前${isBull ? '多头' : '空头'}结构推进。按 Al Brooks 的视角，这是高质量的「顺势突破 / 中继发力」，Always In 方向清晰，盯紧下一根能否给出好跟进并走出等距延续。`;
    probLean = '顺势健康发力，约 60%–65% 偏向走出至少一段等距延续';
    counterCase = '哪怕最标准的强趋势 K 线，也有约 35%–40% 概率紧接着走 1–2 根温和十字星停顿，再决定是否续推。';
  }

  const rawOptions: ReflexOption[] = [
    {
      id: 'HEALTHY_BO',
      label: isBeginner
        ? `健康顺势发力（Always In ${isBull ? '多' : '空'}）· 偏向走出延续`
        : `有效突破 / 中继发力 · Always In ${isBull ? '多' : '空'}主导`,
      shortHint: '距均线尚健康，盯下一根跟进',
      tone: isBull ? 'bull' : 'bear',
    },
    {
      id: 'CLIMAX_EXTENDED',
      label: isBeginner
        ? `已大幅远离均线的${climaxWord} · 慎防耗尽转入回踩`
        : `${climaxWord} · 远离均线走老，防 TBTL 两段回踩`,
      shortHint: '此时追单止损宽、盈亏比差',
      tone: 'accent',
    },
    {
      id: 'TR_VACUUM',
      label: isBeginner
        ? `震荡箱体里的真空诱多/诱空 · 80% 突破易拉回，别急着${chaseWord}`
        : `震荡区间磁力真空 (80% 规则) · 警惕拉回箱体内部`,
      shortHint: '必须先看下一根是否真跟进',
      tone: 'neutral',
    },
  ];

  return {
    key: `tb_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: `Al Brooks · ${isBull ? '强阳' : '强阴'}位置研判`,
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: `Al Brooks 常说「同样一根大实体 K 线，位置不同含义完全相反」。这根${barWord}（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}% · 位于 ${emaPosText}）结合左侧背景更像哪种？`,
    options: deterministicShuffle(rawOptions, seed + 19),
    expectedOptionId: expectedId,
    explanation,
    probLean,
    counterCase,
    watchNextHint: '继续播 2–3 根：看下一根是实打实同向续推，还是立刻转成滞涨/回拉。',
    keyTakeaway: '看见大阳/大阴先别激动：先问它在起点启动、在箱体撞墙，还是在远离均线的末端高潮？',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3D. Outside Bar & ii/ioi Breakout Mode (Classic Al Brooks Compression/Whipsaw)
// -----------------------------------------------------------------------------
function buildOutsideOrBreakoutModePrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const isII = ev.kind === 'II_IOI_MODE';

  if (isII) {
    const rawOptions: ReflexOption[] = [
      {
        id: 'BREAKOUT_MODE',
        label: isBeginner
          ? '多空正在极限压缩蓄力（突破模式）· 静候越过上下沿表态'
          : '突破模式 (Breakout Mode) · 双向 50/50 蓄势，等破位并防首次假破',
        shortHint: '微型三角形压缩口',
        tone: 'accent',
      },
      {
        id: 'ALREADY_REVERSED',
        label: '说明原趋势已经彻底终结，立刻重仓反向押注',
        shortHint: '把停顿误当反转',
        tone: 'bear',
      },
      {
        id: 'NO_MEANING',
        label: '纯属无意义的小蜡烛，突破之后也不会有任何波动',
        shortHint: '忽略波动率压缩',
        tone: 'neutral',
      },
    ];

    return {
      key: `ii_${ev.id}_${cursorIdx}`,
      kind: 'SIGNAL_QUALITY',
      kindLabel: 'Al Brooks · 突破模式 (ii / ioi)',
      coreId: ev.coreId,
      realm: 1,
      barIdx: cursorIdx,
      promptText: `连续收缩的「${ev.shortLabel}」刚刚收完。按照 Al Brooks 的价格行为学，看到这种连续内包压缩，你此刻的第一直觉应该是？`,
      options: deterministicShuffle(rawOptions, seed + 13),
      expectedOptionId: 'BREAKOUT_MODE',
      explanation:
        '在 Al Brooks 体系里，ii / ioi 就是浓缩在几根 K 线里的「微型三角形 / 突破模式（Breakout Mode）」。多空此刻完全平衡，谁突破外沿就先偏向谁——同时记住 Brooks 著名的经验：突破模式里约有 50% 的第一次破位会失败，并迅速反手走出更顺畅的一段行情！',
      probLean: '震荡中接近 50 / 50；若出现在清晰趋势中途，顺大势一侧破位胜率略高（约 55%–60%）',
      counterCase: '如果紧贴着强趋势出现窄幅 ii，有时它会直接顺势成为中继旗形（Final Flag 除外），并不一定先假破一次。',
      watchNextHint: '继续播 2–3 根：看价格先冲破哪一侧，以及破位后有没有实体跟进。',
      keyTakeaway: 'ii / ioi 本身不是方向，而是“马上要出方向”的弹簧压缩口；顺势优先，警惕首次假破。',
      event: ev,
    };
  }

  // Outside Bar (Strong directional engulf vs two-sided whipsaw)
  const isStrongDirectional = ev.side !== 0;
  const dirWord = ev.side > 0 ? '多头强势吞没' : '空头强势压制';
  const expectedId = isStrongDirectional ? 'STRONG_ENGULF' : 'TWO_SIDED_TR';

  const rawOptions: ReflexOption[] = [
    {
      id: 'TWO_SIDED_TR',
      label: isBeginner
        ? '单根上下双边洗盘（双向外包）· 未分胜负，静候下一根表态'
        : '1 分钟周期的微型震荡区间 · 双边扫止损后收在中部，暂观望',
      shortHint: '外包 K 本质是微型扩张三角形',
      tone: 'accent',
    },
    {
      id: 'STRONG_ENGULF',
      label: isBeginner
        ? `先洗对手盘再收在极值端（${isStrongDirectional ? dirWord : '单边接管'}）· 显露明显偏向`
        : `单边强外包趋势 K · 先扫止损再极端收盘，盯紧顺向延续`,
      shortHint: '被套对手盘止损成燃料',
      tone: ev.side > 0 ? 'bull' : 'bear',
    },
    {
      id: 'AUTO_FADE',
      label: '只要出现外包 K 线，不管收盘在哪都应该立刻反着做',
      shortHint: '机械猜反转',
      tone: 'neutral',
    },
  ];

  const isRangeMid = snap.regime === 0 || snap.regime === 9;

  return {
    key: `ob_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: 'Al Brooks · 外包 K 线透视',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: `刚刚收完一根宽幅吞没前 K 高低点的「${ev.shortLabel}」（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}%）。按 Al Brooks 的解剖方式，这根外包 K 传递的最核心信息是？`,
    options: deterministicShuffle(rawOptions, seed + 17),
    expectedOptionId: expectedId,
    explanation: isStrongDirectional
      ? `Al Brooks 认为外包 K 线本质是一根「微型震荡 / 扩张三角形」，但它最终${ev.side > 0 ? `强力收在顶部 ${tel.closePosPct}%` : `强力砸收在底部 ${tel.closePosPct}%`}，说明单根内先诱杀了对手盘、随后由${ev.side > 0 ? '买方' : '卖方'}彻底接管收盘。${isRangeMid ? '不过由于左侧偏震荡，仍需防下一根变成宽幅拉锯。' : '顺着极端收盘侧观察下一根跟进更有优势。'}`
      : `这根外包 K 线虽创出新高又破出新低（振幅 ${tel.rangeAtr}×ATR），但收盘停在中间区域（${tel.closePosPct}%），谁也没压倒谁。Al Brooks 提醒：区间中部的外包 K 大多是双边洗盘陷阱，追高追低都容易立刻挨巴掌，等下一根走出清晰收盘最稳妥。`,
    probLean: isStrongDirectional
      ? '强收盘外包 K 约 55%–60% 偏向顺收盘侧再测试一次极值'
      : '中部收盘的双边外包 K 偏向 50 / 50 拉锯，且易演变为 ioi',
    counterCase: '外包 K 线往往大幅拉宽止损距离——在 Brooks 体系里，振幅过大时即便看对方向，直接追单的盈亏比也会明显变差。',
    watchNextHint: '继续播 1–2 根：看它后面是否紧跟内包 K（组成 ioi 突破模式）或继续同向推进。',
    keyTakeaway: '外包 K = 微型双边区间：收在中部是洗盘噪音，收在极端才体现单边控盘。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3E. Next-Bar If-Then Stop-Order Anticipation (NO future spoiler!)
// -----------------------------------------------------------------------------
function buildNextBarScenarioPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const isBullBar = ev.side > 0 || (ev.side === 0 && tel.isBull);
  const sideText = isBullBar ? '多头' : '空头';
  const extText = isBullBar ? '高点上方' : '低点下方';
  const oppText = isBullBar ? '直接反吞回中点下方收阴' : '直接反包回中点上方收阳';

  const rawOptions: ReflexOption[] = [
    {
      id: 'FOLLOW_EXTREME',
      label: isBeginner
        ? `下一根越过本根${extText}，并收出同向实体接力`
        : `触发本根${extText}并收出同向跟进实体 (Good FT)`,
      shortHint: '止损单触发 + 机构续买/续卖',
      tone: isBullBar ? 'bull' : 'bear',
    },
    {
      id: 'ENGULF_FAIL',
      label: isBeginner
        ? `下一根立刻掉头，${oppText}`
        : `立刻反向吞没，${oppText}`,
      shortHint: '演变为单 K 假突破陷阱',
      tone: isBullBar ? 'bear' : 'bull',
    },
    {
      id: 'TINY_DOJI',
      label: '下一根缩成极小十字星，原地停顿不动',
      shortHint: '进入内包停顿，分歧未决',
      tone: 'neutral',
    },
  ];

  const isCounterTight = (isBullBar && snap.regime <= -2) || (!isBullBar && snap.regime >= 2);

  return {
    key: `nxt_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: 'Al Brooks · 次根 If-Then 预演',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: `本根「${ev.shortLabel}」（实体 ${tel.bodyPct}% · 收盘位 ${tel.closePosPct}%）刚收盘，右侧仍是空白。按 Al Brooks 的「跟进验真」思维，下一根走出哪种画面才真正印证${sideText}接管？`,
    options: deterministicShuffle(rawOptions, seed + 23),
    expectedOptionId: 'FOLLOW_EXTREME',
    explanation: `Al Brooks 从不把单根 K 线当成确定性预言，而总是提前预演「If-Then 剧本」：只有下一根果断越过本根${extText}并收出同向实体，才算获得机构跟进确认；一旦反向吞没，刚才漂亮的实体就立刻降级为诱多/诱空陷阱。`,
    probLean: isCounterTight
      ? '逆着强通道背景时，理想跟进出现的概率偏低（约 35%–40%），更要耐心等下一根证明'
      : '当前语境下约 55%–62% 偏向延续试探，仍需让下一根收盘亲自交卷',
    counterCase: '真实盘面经常走出第 2 或第 3 种剧本——高手的盘感不是“猜对未来”，而是提前想好“走出 A 顺势看，走出 B 马上认错抽身”。',
    watchNextHint: `点继续播放，亲眼看下一根能否站稳在本根${extText}！`,
    keyTakeaway: '看盘不要问“一定会涨还是跌”，要像 Al Brooks 一样问：“下一根走出什么画面，才证明我站对了边？”',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3F. Trapped Traders Empathy ("刚才这根，把谁套在了里面？")
// -----------------------------------------------------------------------------
function buildTrappedTradersPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const tel = inspectBarTelemetry(bundle, ev.barIdx);
  const bullSignal = ev.side > 0;
  const expectedId = bullSignal ? 'TRAPPED_SHORTS' : 'TRAPPED_LONGS';

  const rawOptions: ReflexOption[] = [
    {
      id: 'TRAPPED_SHORTS',
      label: isBeginner ? '刚在低位追空的卖方（价格被买盘强力拉回）' : '低位追空 / 押注下破的空头 (Trapped Bears)',
      shortHint: '止损买单正悬在高点上方',
      tone: 'bull',
    },
    {
      id: 'TRAPPED_LONGS',
      label: isBeginner ? '刚在高位追多的买方（冲高被砸回深套）' : '高位追多 / 押注上破的多头 (Trapped Bulls)',
      shortHint: '止损卖单正悬在低点下方',
      tone: 'bear',
    },
    {
      id: 'TRAPPED_NONE',
      label: '空仓观望、等待确认的场外资金',
      shortHint: '无持仓痛点',
      tone: 'neutral',
    },
  ];

  const isRange = snap.regime === 0 || snap.regime === 9;

  return {
    key: `trp_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: 'Al Brooks · 被套交易者透视',
    coreId: ev.coreId,
    realm: ev.realm,
    barIdx: cursorIdx,
    promptText: `盯紧刚收完的这根「${ev.shortLabel}」（收盘位 ${tel.closePosPct}% · ${bullSignal ? `下影 ${tel.lowerTailPct}%` : `上影 ${tel.upperTailPct}%`}）：按 Al Brooks 最看重的对手盘思维，此刻最坐立难安、止损单正准备引爆行情的是谁？`,
    options: deterministicShuffle(rawOptions, seed + 31),
    expectedOptionId: expectedId,
    explanation: bullSignal
      ? `价格向下刺探低位后迅速被买盘拉回（收在全幅 ${tel.closePosPct}%），刚在低端追空的「被套空头（Trapped Bears）」瞬间全部浮亏。一旦下一根越过本根高点，他们的止损平仓买单会叠加新多头一起推高价格。`
      : `价格向上刺探高位后迅速被卖压砸回（收在全幅 ${tel.closePosPct}%），刚在顶端追多的「被套多头（Trapped Bulls）」瞬间陷入浮亏。一旦下一根跌破本根低点，他们的止损卖单会推动一波干脆的回落。`,
    probLean: isRange
      ? '震荡边界约 60%+ 倾向触发被套盘回补，把价格推回箱体中轴'
      : '顺大势时被套止损往往迅速引爆一波顺势段；逆大势时被套方常还有机会等来二次测试解套',
    counterCase: '被套不等于下一秒必然崩盘——如果下一根没有越过触发位反而横向震荡，被套方会喘过气来重新组织反扑。',
    watchNextHint: `继续播放，看下一根是否越过本根${bullSignal ? '高点' : '低点'}点燃这批止损燃料。`,
    keyTakeaway: 'Al Brooks 读盘最深的直觉不是背形态名字，而是随时问一句：“刚才这一根，把谁套在了错误的一边？”',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 4. Multi-Bar PA Structure Recognition (Shuffled, Authentic Brooks Semantics)
// -----------------------------------------------------------------------------
function buildPatternCountPrompt(
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const catalog: Record<string, { label: string; explain: string; counter: string; takeaway: string }> = {
    H2_L2_PB: {
      label: ev.side > 0 ? 'H2 两段顺势回调（多头二次入场）' : 'L2 两段顺势反弹（空头二次入场）',
      explain:
        'Al Brooks 反复强调：趋势里的回调大多走两段（AB=CD / 两次尝试反转均告失败）。第二次顺势启动时，逆势方刚刚二次受挫，顺势方更容易走出干脆波段。',
      counter: '如果这两段回调深到跌破/冲破前起涨起跌点，结构就会从顺势旗形降级为宽幅震荡区间。',
      takeaway: '顺势回调喜欢走两段：等第二次尝试失败（H2 / L2），比急追第一下从容得多。',
    },
    TWENTY_GAP_BARS: {
      label: '20 缺口 K 线（20GB · 强趋势首碰 EMA20）',
      explain: `价格连续 ${ev.count ?? 20} 根不碰 20 均线，说明单边控盘极强。首次回踩 20 EMA 时，踏空机构通常会出手护盘，至少再测试一次旧极值。`,
      counter: '若首碰均线时砸出连续大反向实体，则意味着这波趋势本身在加速衰竭，需防演变为双顶/双底。',
      takeaway: '20GB 首碰 20 EMA 是强趋势里的经典护盘磁力点。',
    },
    EMA_GAP_BAR: {
      label: '均线缺口 K（MAG · 趋势成熟序幕）',
      explain:
        ev.side > 0
          ? '持续多头趋势后首次整根完全落在 20 EMA 下方（MAG）。短线多头仍常再试一次前高，但 Al Brooks 把它视作老趋势进入「主要反转前奏」的黄灯。'
          : '持续空头趋势后首次整根完全站上 20 EMA 上方（MAG）。短线空头仍常再探一次前低，但空头统治力已经开始松动。',
      counter: 'MAG 本身不是立刻抄底摸顶按钮——之后仍常见一次对旧极值的二次测试，若测试失败才构成真正 MTR。',
      takeaway: '第一根 MAG 既是老趋势的测试提醒，也是酝酿主要趋势反转（MTR）的序曲。',
    },
    WEDGE_THREE_PUSH: {
      label: '楔形三推（Wedge · 动能逐推收敛）',
      explain:
        '价格朝同一方向走了三推，且第三推延伸衰减。按 Al Brooks 的楔形统计，它大概率引发至少两段、约 10 根左右的反向修正（TBTL），第一磁力指向楔形起点。',
      counter: '强趋势中约有 25%–30% 的楔形会直接加速突破失败（Wedge Breakout），所以仍需看第三推是否收出反向信号 K。',
      takeaway: '数清三推：三推乏力后的第一目标，往往指向楔形起点。',
    },
    DOUBLE_TOP_BOTTOM: {
      label: ev.side > 0 ? '双底结构（DB · 二次下探获支撑）' : '双顶结构（DT · 二次上攻受阻）',
      explain:
        '市场天生喜欢二次测试（Second Test）。顺大势时双底/双顶是旗形中继，在区间边界或破趋势线后则构成经典反转底座。',
      counter: '若价格贴着颈线横盘不退，第三次的突破尝试成功率反而会上升。',
      takeaway: '市场很少一次定乾坤——几乎所有可靠反转，本质都是广义双顶或双底。',
    },
    CLIMAX_EXHAUSTION: {
      label: '高潮 / 衰竭大 K（Climax · 防 TBTL 回踩）',
      explain:
        '趋势远离均线走老后突然爆出异常巨幅实体，多为最后一批情绪化追单。按 Al Brooks 统计，之后常见 10 根左右、两段式的横盘或回踩整理（TBTL）。',
      counter: '高潮不等于立刻 V 型暴转，有时还会惯性再冲 1–2 根——重点是克制追单冲动，保护已有盈利。',
      takeaway: '末端最诱人的巨型趋势 K 线，往往风报比最差：先冷静，防进入横盘消化。',
    },
    MTR_SETUP: {
      label: '主要趋势反转（MTR · 破趋势线 + 二次测试）',
      explain:
        'Al Brooks 反转体系的皇冠：先由强反向段打破趋势线（第一票），再等原趋势二次测试极值无力（第二票）。胜率约 40%，但一旦走出常伴随 ≥ 2R 宽裕波段。',
      counter: '约 60% 的 MTR 最终仍会退回震荡区间或延续原趋势，因此绝不能用 40% 胜率去搏小剥头皮。',
      takeaway: 'MTR 靠“破趋势线 + 二次测试”两次投票，并且靠充裕波段空间支撑 40% 胜率。',
    },
    MICRO_CHANNEL_BREAK: {
      label: '微型通道首次被破（易遇顺势防守）',
      explain: `连续 ${ev.count ?? 6} 根几乎无回调的微型通道代表极强单边惯性。按 Al Brooks 的规律，第一次反向破位大多只是获利了结，顺势方通常会再推一次测试极值。`,
      counter: '若紧接着砸出连续两根大反向实体，则意味着微型通道本身就是高潮，会直接进入深幅两段回调。',
      takeaway: '强微型通道的第一次破位，多数只是喘口气，而非立刻 V 型翻转。',
    },
  };

  const correctEntry = catalog[ev.kind] ?? {
    label: ev.shortLabel,
    explain: '这是当前盘面刚定型的经典 Al Brooks 价格行为结构，请结合左侧背景与 20 EMA 位置体会它的发力节奏。',
    counter: '任何结构都只是概率倾斜，仍需盯紧接下来 1–3 根真实 K 线的回应。',
    takeaway: '结构必须放进左侧大背景里读。',
  };

  const distractorPool = Object.entries(catalog)
    .filter(([k]) => k !== ev.kind)
    .map(([k, v]) => ({ id: k, label: v.label }));

  const pickedDistractors = deterministicShuffle(distractorPool, seed).slice(0, 2);
  const options: ReflexOption[] = deterministicShuffle(
    [
      { id: ev.kind, label: correctEntry.label, tone: 'accent' as const },
      { id: pickedDistractors[0].id, label: pickedDistractors[0].label, tone: 'neutral' as const },
      { id: pickedDistractors[1].id, label: pickedDistractors[1].label, tone: 'neutral' as const },
    ],
    seed + 17,
  );

  return {
    key: `pat_${ev.id}_${cursorIdx}`,
    kind: 'PATTERN_COUNT',
    kindLabel: isBeginner ? 'Al Brooks · 经典结构辨认' : 'Al Brooks · 多 K 结构识别',
    coreId: ev.coreId,
    realm: ev.realm,
    barIdx: cursorIdx,
    promptText: '不看标签，扫一眼最近十余根 K 线的形态轮廓与均线关系，此刻刚定型的经典 Brooks 结构是？',
    options,
    expectedOptionId: ev.kind,
    explanation: correctEntry.explain,
    probLean: '经典结构给出约 55%–65% 的背景概率倾斜，具体执行仍盯紧次根触发',
    counterCase: correctEntry.counter,
    watchNextHint: '继续播 3–5 根，验证市场是否按该结构的概率预期展开。',
    keyTakeaway: correctEntry.takeaway,
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 5. ICT <-> Brooks Bilingual Translation (Strictly Restricted to ICT-Pair Kinds!)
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
      'ICT 说的「扫流动性收回（Liquidity Sweep）」本质就是 Al Brooks 的「失败突破与止损陷阱（FBO）」。单凭一次刺破机械反做期望偏低，它提供的是关键背景，仍需强反转收盘或二次测试配合。';
    counterCase = '强单边突破初期，刺破前高后看似短暂回落，往往只是突破回踩，随后直接继续单边加速。';
    takeaway: '扫流动性 = 失败突破：标出止损密集区，不自动保证立刻反转。';
  } else if (ev.kind === 'ICT_FVG_RETEST' || ev.kind === 'MEASURING_GAP') {
    expected = 'GAP';
    explanation =
      'ICT 的 FVG（三 K 不重叠失衡区）本质对应 Al Brooks 的「微型测量缺口 / 实体缺口」。价格回踩失衡区且守住中轴（CE 50%）以上，正是强突破后的健康首回踩。';
    counterCase = '若回踩时实体直接击穿缺口远端（演变为 IFVG），说明原位移已失效，主动权正在易手。';
    takeaway: 'FVG = 微型测量缺口：核心是强劲位移后的缺口防守。';
  } else {
    expected = 'MSS';
    explanation =
      'ICT 的「位移 + 市场结构转变（MSS）」本质对应 Al Brooks 的「强反转实体打破近期波段点，推动 Always In 易手」。软绵绵的刺破不算，必须有干脆的实体位移。';
    counterCase = '宽幅震荡区间内部也常出现看似强劲的破点，实则只是区间一端扫到另一端的双向拉锯。';
    takeaway: '位移 + MSS = 强反转破波段点与 Always In 易手门槛。';
  }

  const options = deterministicShuffle<ReflexOption>(
    [
      { id: 'FBO', label: '失败突破 / 陷阱（止损背景，非独立信号）', tone: 'accent' },
      { id: 'GAP', label: '微型测量缺口 / 强位移后首次回踩测试', tone: 'bull' },
      { id: 'MSS', label: '强反转破波段点 / Always In 易手候选', tone: 'bear' },
    ],
    seed + 9,
  );

  return {
    key: `ict_${ev.id}_${cursorIdx}`,
    kind: 'ICT_TRANSLATE',
    kindLabel: 'ICT ↔ Brooks 双语对照',
    coreId: 'calibration',
    realm: 5,
    barIdx: cursorIdx,
    promptText: '两套语言在描述同一段订单流：把刚刚这一幕翻译成 Al Brooks 价格行为本质，它对应？',
    options,
    expectedOptionId: expected,
    explanation,
    probLean: '术语外壳不同，底层都在衡量机构位移力度与被套止损位置',
    counterCase,
    watchNextHint: '继续播 1–2 根看实体跟进，而非单凭术语标签盲信。',
    keyTakeaway: takeaway,
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 6. Al Brooks Trader's Equation (Stop Order vs Limit Order vs Flat Skip)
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
      '铁丝网 / 紧震荡里向任意方向用止损单追破的胜率都低于 40%，交易者方程为负。Al Brooks 明确建议：此时最有正期望的决定反而是空仓观望，等强实体真正脱离。';
    counterCase = '只有极熟稔限价单分批的老手会在宽箱体最外沿做微幅回归，对大多数人而言停手最划算。';
  } else if (ev.kind === 'H2_L2_PB' || ev.kind === 'BREAKOUT_FT_OK') {
    expected = 'STOP_WITH_TREND';
    explanation =
      '顺着明确趋势的强跟进或 H2/L2 二段回调，胜率与动量站在同一边——Al Brooks 推崇在此用「止损单顺势触发（Stop Order）」，让市场先证明方向再入场。';
    counterCase = '若前期已连续急冲远离均线，止损距离会被拉宽，需防实际盈亏比缩水。';
  } else if (ev.kind === 'FAILED_BREAKOUT_TRAP') {
    expected = snap.regime === 0 || Math.abs(snap.regime) === 1 ? 'LIMIT_FADE' : 'FLAT_SKIP';
    explanation =
      expected === 'LIMIT_FADE'
        ? '震荡区间或宽通道边界的突破有高达 80% 概率拉回。在失败突破确认后反看回归中轴（BLSHS），比追破更具交易者方程优势。'
        : '虽然出现短暂刺破收回，但大环境处于强单边，逆势反做容错率低，不如先观望是否真正打破趋势线。';
    counterCase = '剩下的 20% 会演化为真突破启动，因此反看永远必须把失效底线放在极值之外。';
  } else {
    expected = 'STOP_WITH_TREND';
    explanation =
      'MTR 二次测试成立时胜率约 40%，必须配 ≥ 2R 的波段空间（0.4×2 − 0.6×1 = +0.2R）才满足交易者方程正期望；绝不能拿 40% 胜率去搏小幅剥头皮。';
    counterCase = '约六成 MTR 最终不会走出大反转而退回震荡，连遇两次止损完全属于正常概率分布。';
  }

  const rawOptions: ReflexOption[] = [
    { id: 'STOP_WITH_TREND', label: '止损单等破位触发 · 顺势或博取 ≥2R 波段', shortHint: '先让市场证明方向', tone: 'bull' },
    { id: 'LIMIT_FADE', label: '区间边缘反看回归 · 利用 80% 假破惯性', shortHint: 'BLSHS 低买高卖', tone: 'accent' },
    { id: 'FLAT_SKIP', label: '交易者方程无优势 · 空仓停手观望', shortHint: '避开铁丝网磨损', tone: 'neutral' },
  ];

  return {
    key: `eq_${ev.id}_${cursorIdx}`,
    kind: 'TRADERS_EQUATION',
    kindLabel: 'Al Brooks · 交易者方程',
    coreId: 'equation',
    realm: 6,
    barIdx: cursorIdx,
    promptText: '用 Al Brooks 的交易者方程（胜率 × 回报 > 败率 × 风险）衡量，此刻最克制的应对思路是？',
    options: deterministicShuffle(rawOptions, seed + 29),
    expectedOptionId: expected,
    explanation,
    probLean: '交易者方程从不追求每笔都对，只追求长期站在数学正期望一侧',
    counterCase,
    watchNextHint: '继续播 5 根，观察盘面给出的空间是否配得上初始止损距离。',
    keyTakeaway: '40% 胜率配 2R+ 是好交易，60% 胜率配 1R 也是好交易；最怕 40% 胜率还只拿小利。',
    event: ev,
  };
}
