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
 * Probabilistic PA Intuition Calibration Engine
 * -----------------------------------------------------------------------------
 * 1. Strictly causal: NEVER asks about unseen future follow-through before bar+1 closes.
 * 2. Zero option-1 bias: every multi-choice calibration deterministically shuffles slots 1/2/3.
 * 3. Non-binary Al Brooks mindset: every debrief states BOTH the primary probability lean
 *    AND the genuine opposing-side argument + what to watch on the next 1–3 real bars.
 * 4. Beginner-friendly tiered wording: Realms 1–2 speak plain visual Chinese without jargon walls;
 *    Realms 3–6 transition naturally into canonical Al Brooks & ICT terminology.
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

  // Priority 1: Authentic ICT <-> Brooks Bilingual Translation (only genuine ICT-paired events!)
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

  // Priority 3: Specific PA Event Intuition Calibration
  if (ev) {
    // 3a. Follow-Through Verification ONLY when the follow-through bar JUST closed!
    if (ev.kind === 'BREAKOUT_FT_OK' || ev.kind === 'BREAKOUT_FT_WEAK') {
      return buildFollowThroughReadPrompt(ev, cursorIdx, seed, isBeginner);
    }

    // 3b. Single/2-Bar Signal Anatomy, Next-Bar If-Then Anticipation, & Trapped-Trader Empathy
    if (
      ev.kind === 'REVERSAL_BAR' ||
      ev.kind === 'TWO_BAR_REVERSAL' ||
      ev.kind === 'STRONG_TREND_BAR' ||
      ev.kind === 'OUTSIDE_BAR' ||
      ev.kind === 'II_IOI_MODE'
    ) {
      const modePick = (cursorIdx + ev.id) % 3;
      if (modePick === 1 && ev.kind !== 'II_IOI_MODE') {
        return buildNextBarScenarioPrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
      }
      if (modePick === 2 && (ev.kind === 'REVERSAL_BAR' || ev.kind === 'TWO_BAR_REVERSAL' || ev.kind === 'OUTSIDE_BAR')) {
        return buildTrappedTradersPrompt(ev, snap, cursorIdx, seed, isBeginner);
      }
      return buildCurrentContextEvidencePrompt(bundle, ev, snap, cursorIdx, seed, isBeginner);
    }

    // 3c. Trapped-trader perspective directly on Traps & Sweeps
    if (ev.kind === 'FAILED_BREAKOUT_TRAP' || ev.kind === 'ICT_LIQUIDITY_SWEEP') {
      return buildTrappedTradersPrompt(ev, snap, cursorIdx, seed, isBeginner);
    }

    // 3d. Multi-bar PA structures (Realm 3+)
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

    // 3e. Always In & Spike Launch (only if regime does not contradict ev.side!)
    if ((ev.kind === 'ALWAYS_IN_FLIP' || ev.kind === 'SPIKE_LAUNCH') && snap.regime !== 0 && snap.regime !== 9) {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx, isBeginner);
    }

    if (ev.kind === 'TIGHT_TR_BARBWIRE') {
      return buildMarketCyclePrompt(bundle, snap, cursorIdx, seed, isBeginner);
    }
  }

  // Priority 4: Ambient Force Balance / Market Cycle Check on non-event bars
  if (cursorIdx - ctx.lastQuizBar >= 24 && effectiveRealm >= 2) {
    if (cursorIdx % 2 === 0) {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx, isBeginner);
    }
    return buildMarketCyclePrompt(bundle, snap, cursorIdx, seed, isBeginner);
  }

  return null;
}

// -----------------------------------------------------------------------------
// 1. Force Balance / Always In Intuition (Symmetric 3-way: Bull / Balanced / Bear)
// -----------------------------------------------------------------------------
function buildAlwaysInPrompt(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const ai = snap.alwaysIn;
  const reg = snap.regime;
  const expectedId = reg === 0 || reg === 9 ? 'RANGE' : ai > 0 ? 'AIL' : ai < 0 ? 'AIS' : 'RANGE';
  const closePx = bundle.bars.c[cursorIdx];
  const ema20 = bundle.bars.ema20[cursorIdx];
  const rel = closePx >= ema20 ? '上方' : '下方';

  const explain =
    expectedId === 'AIL'
      ? `收盘站稳均线${rel}，多方连续实体把价格一步步推离旧区。在价格行为学里，这叫「Always In 多头」——顺着买方这股劲观察，容错率明显更高。`
      : expectedId === 'AIS'
      ? `收盘被压在均线${rel}，空方连续主导向下推进。在价格行为学里，这叫「Always In 空头」——在出现明显反攻前，急着抄底往往容易撞上惯性。`
      : `近几根 K 线在均线附近来回穿插重叠，谁都没能真正把对方推开。此刻市场属于双向拉锯，强行押单边优势很小。`;

  const probLean =
    expectedId === 'AIL'
      ? '主流倾向 · 约 60% 偏多主导 / 40% 进入停顿消化'
      : expectedId === 'AIS'
      ? '主流倾向 · 约 60% 偏空主导 / 40% 反抽修复'
      : '主流倾向 · 接近 50 / 50 双边拉锯，缺乏单边优势';

  const counterCase =
    expectedId === 'AIL'
      ? '若走老远离均线或紧接着收出长上影阴线，短线获利了结盘也会随时制造深度回撤。'
      : expectedId === 'AIS'
      ? '急跌远离均线后，空头回补随时会拉出凶猛反抽，所以顺势也不宜在情绪极端处盲追。'
      : '区间随时可能被一根连续大实体强行打破——盯紧是否有实体彻底脱离箱体边缘。';

  return {
    key: `ai_${bundle.meta.id}_${cursorIdx}`,
    kind: 'ALWAYS_IN',
    kindLabel: isBeginner ? '多空拔河直觉' : 'Always In 力量天平',
    coreId: 'always-in',
    realm: 2,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? '把多空双方看成拔河：刚收完这一根后，此刻绳子更偏向被谁拉着走？'
      : '此刻盘面的主导权天平（Always In）更偏向哪一侧？',
    options: [
      { id: 'AIL', label: isBeginner ? '买方占上风 ▲' : '偏多主导 (Always In 多)', shortHint: '顺势推高', tone: 'bull' },
      { id: 'RANGE', label: isBeginner ? '原地拔河拉锯 ○' : '双边均衡 / 暂不明朗', shortHint: '来回重叠', tone: 'neutral' },
      { id: 'AIS', label: isBeginner ? '卖方占上风 ▼' : '偏空主导 (Always In 空)', shortHint: '顺势压低', tone: 'bear' },
    ],
    expectedOptionId: expectedId,
    explanation: explain,
    probLean,
    counterCase,
    watchNextHint: '继续播放 3 根：看新 K 线是顺着占优方继续离开，还是立刻折返重叠。',
    keyTakeaway: '先感受多空拔河偏向哪边，再细看单根蜡烛——方向逆了，漂亮信号也很脆弱。',
    event: snap.currentEvent ?? undefined,
  };
}

// -----------------------------------------------------------------------------
// 2. Market Cycle Intuition (Plain-Chinese in R1–R2, Canonical 4-Phase in R3+)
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
      ? '连续大实体几乎不回头地往同一侧推进，属于「突破脉冲」阶段——顺势动能最强，逆势猜顶底代价最大。'
      : expectedId === 'CHANNEL'
      ? `价格沿均线一侧有节奏地进二退一（${Math.abs(reg) === 2 ? '紧密通道' : '宽幅通道'}），既不是直线暴走，也没有完全横盘。`
      : reg === 9
      ? '几根小实体与十字星挤在一起高度重叠（铁丝网/紧震荡），在这里猜方向就像抛硬币，耐心等价格自己脱离最划算。'
      : '价格反复穿越均线、影线互相交错，处于「震荡区间」——大部分边缘试探都会被拉回中轴。';

  const rawOptions: ReflexOption[] = [
    {
      id: 'BREAKOUT',
      label: isBeginner ? '单边急行军（大实体连推）' : '突破 / 脉冲阶段',
      shortHint: '单边动能最强',
      tone: 'bull',
    },
    {
      id: 'CHANNEL',
      label: isBeginner ? '进二退一走台阶（有序通道）' : '趋势通道阶段',
      shortHint: '顺势带回调',
      tone: 'accent',
    },
    {
      id: 'TR',
      label: isBeginner ? '原地打转拉锯（重叠磨盘）' : '震荡区间 / 铁丝网',
      shortHint: '双边高重叠',
      tone: 'neutral',
    },
  ];

  return {
    key: `cyc_${bundle.meta.id}_${cursorIdx}`,
    kind: 'MARKET_CYCLE',
    kindLabel: isBeginner ? '盘面节奏感' : '市场周期语境',
    coreId: reg === 9 ? 'triangles' : 'trend-life',
    realm: 2,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? '退后半步看最近十几根 K 线，市场此刻走得更像哪一种节奏？'
      : '观察最近 15–20 根的重叠度与均线斜率，当前最贴近市场周期的哪一态？',
    options: deterministicShuffle(rawOptions, seed + 5),
    expectedOptionId: expectedId,
    explanation: explain,
    probLean:
      expectedId === 'BREAKOUT'
        ? '约 65%–70% 偏顺势惯性，30% 转入急回调或通道'
        : expectedId === 'CHANNEL'
        ? '约 55%–62% 偏顺势，随通道变宽双边博弈加重'
        : '约 80% 的区间边缘突破尝试最终会回归内部',
    counterCase:
      expectedId === 'TR'
        ? '每次震荡总有约 20% 概率迎来真正的大实体突破，所以边缘反看也必须盯紧是否出现连续实体离开。'
        : '所有突破最终都会放缓成通道，所有通道最终都会演变成区间——节奏本身一直在平滑过渡。',
    watchNextHint: '留意接下来 3–5 根的重叠度是在放大还是缩小。',
    keyTakeaway: '同一根 K 线放在“急行军”和“原地拉锯”里，含义几乎完全相反。',
    event: snap.currentEvent ?? undefined,
  };
}

// -----------------------------------------------------------------------------
// 3A. Causal Follow-Through Read (ONLY fires AFTER the follow-through bar closed!)
// -----------------------------------------------------------------------------
function buildFollowThroughReadPrompt(
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const isOk = ev.kind === 'BREAKOUT_FT_OK';
  const expectedId = isOk ? 'CONFIRM' : 'DOUBT';

  const rawOptions: ReflexOption[] = [
    {
      id: 'CONFIRM',
      label: isBeginner ? '接力站稳：新力量愿意继续跟进' : '跟进扎实 · 突破获得机构接力',
      shortHint: '顺向实体延续',
      tone: 'bull',
    },
    {
      id: 'DOUBT',
      label: isBeginner ? '接力犹豫：收弱或折返，突破存疑' : '跟进乏力 · 警惕演变为假突破',
      shortHint: '实体转弱或回吐',
      tone: 'bear',
    },
    {
      id: 'NEUTRAL_WAIT',
      label: isBeginner ? '完全无关：前一根突破与本根没关系' : '属于极窄铁丝网，与前突破无关',
      shortHint: '忽略前根语境',
      tone: 'neutral',
    },
  ];

  return {
    key: `ft_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: isBeginner ? '接力验真直觉' : '突破跟进验真',
    coreId: 'breakouts',
    realm: 3,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? '前一根刚刚冲破了近期边界，现在这根紧跟在后的 K 线已经收盘——市场给出了什么态度？'
      : '前一根创出阶段突破，盯紧刚刚收完的这根跟进 K 线，市场最真实的反馈是？',
    options: deterministicShuffle(rawOptions, seed + 11),
    expectedOptionId: expectedId,
    explanation: isOk
      ? `紧跟突破后的这根 K 线继续朝同方向收出扎实实体（收盘位 ${Math.round((ev.closePos ?? 0.7) * 100)}%），说明场外资金愿意在突破位之外继续接力，真突破概率显著抬升。`
      : `前一根看似气势汹汹地突破了边界，但这根紧随其后的 K 线却没能顺势延续（收出反向实体、十字星或深幅回吐）。在价格行为学里，这叫「跟进差」——真突破的把握明显下降。`,
    probLean: isOk
      ? '约 60%–65% 偏向走出至少一段等距延续'
      : '约 60%+ 概率退回旧区间或转为复杂双边整理',
    counterCase: isOk
      ? '即便跟进良好，连续两根大实体后也常出现 1–3 根温和回踩测试突破口（并非立刻直线起飞）。'
      : '少数强趋势里，1 根弱跟进后第 3 根仍可能重新发力——所以它代表“谨慎减预期”，而非立刻无脑反做。',
    watchNextHint: '看接下来 2 根是否守住前一根突破位不失。',
    keyTakeaway: '突破本身只是“宣誓”，紧跟在后面的那 1–2 根跟进 K 线才是“验真”。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3B. Creative Mode: Next-Bar If-Then Scenario Anticipation (NO future spoiler!)
// -----------------------------------------------------------------------------
function buildNextBarScenarioPrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const b = bundle.bars;
  const isBullBar = ev.side > 0 || (ev.side === 0 && b.c[ev.barIdx] >= b.o[ev.barIdx]);
  const sideText = isBullBar ? '买方' : '卖方';
  const extText = isBullBar ? '高点上方' : '低点下方';
  const oppText = isBullBar ? '吞回中点下方收阴' : '反包回中点上方收阳';

  const rawOptions: ReflexOption[] = [
    {
      id: 'FOLLOW_EXTREME',
      label: isBeginner
        ? `下一根越过本根${extText}，继续收出同向实体`
        : `触发本根${extText}并收出同向跟进实体`,
      shortHint: '动量接力验证',
      tone: 'bull',
    },
    {
      id: 'ENGULF_FAIL',
      label: isBeginner
        ? `下一根立刻掉头，${oppText}`
        : `立刻反向吞没，${oppText}`,
      shortHint: '对手盘反扑信号',
      tone: 'bear',
    },
    {
      id: 'TINY_DOJI',
      label: isBeginner
        ? '下一根缩成极小十字星，停在原地不动'
        : '缩幅收成十字星，转入原地停顿',
      shortHint: '分歧未决',
      tone: 'neutral',
    },
  ];

  const isCounterTight = (isBullBar && snap.regime <= -2) || (!isBullBar && snap.regime >= 2);

  return {
    key: `nxt_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: isBeginner ? '下一根剧本预演' : 'If-Then 次根预判',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? `刚收盘这根 K 线显露了${sideText}动作，下一根还没走出来——你觉得下一根怎么走，才最能印证${sideText}真的站稳了？`
      : `本根「${ev.shortLabel}」刚收盘，右侧仍是空白。哪种次根走势最能把单根外观升级为有效${sideText}接力？`,
    options: deterministicShuffle(rawOptions, seed + 23),
    expectedOptionId: 'FOLLOW_EXTREME',
    explanation: `单根 K 线本身永远只是「线索」而不是「判决」。真正确认${sideText}接管的画面，是下一根果断越过本根${extText}并收出同向实体；如果反吞回来，刚才的信号就降级为陷阱。`,
    probLean: isCounterTight
      ? `当前逆着强通道背景，本根单靠自身翻盘的概率偏低（约 35%–40%），更需要次根强确认`
      : `当前语境下约 55%–60% 偏向延续试探，仍需让下一根自己开口证明`,
    counterCase: `即便你预演对了理想剧本，市场也常走出第 2 或第 3 种画面——高手的直觉不是“猜中未来”，而是提前想好“如果出现 A 怎么看，出现 B 立刻放弃”。`,
    watchNextHint: `点继续播放，紧盯下一根收盘是否真的站稳在本根${extText}！`,
    keyTakeaway: '看盘不要问“一定会涨还是跌”，要习惯问“下一根走出什么画面，我才相信它”。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3C. Creative Mode: Trapped Traders Empathy ("谁此刻最难受？")
// -----------------------------------------------------------------------------
function buildTrappedTradersPrompt(
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const bullSignal = ev.side > 0;
  const expectedId = bullSignal ? 'TRAPPED_SHORTS' : 'TRAPPED_LONGS';

  const rawOptions: ReflexOption[] = [
    {
      id: 'TRAPPED_SHORTS',
      label: isBeginner ? '刚在低位追着卖出的空头' : '低位追空 / 押注下破的卖方',
      shortHint: '价格反拉陷入浮亏',
      tone: 'bull',
    },
    {
      id: 'TRAPPED_LONGS',
      label: isBeginner ? '刚在高位追着买入的多头' : '高位追多 / 押注上破的买方',
      shortHint: '冲高回落陷入浮亏',
      tone: 'bear',
    },
    {
      id: 'TRAPPED_NONE',
      label: isBeginner ? '空仓观望的场外旁观者' : '未入场且等待确认的观望资金',
      shortHint: '无持仓压力',
      tone: 'neutral',
    },
  ];

  const isRange = snap.regime === 0 || snap.regime === 9;

  return {
    key: `trp_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: isBeginner ? '换位读盘 · 谁最难受' : '对手盘痛点透视',
    coreId: ev.coreId,
    realm: ev.realm,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? '盯紧刚刚收完这根带影线/反包的 K 线：此刻盘面上最坐立难安、随时想砍仓的是哪一拨人？'
      : '结合刚刚收完的这根拒斥/收回动作，此刻仓位最被动、止损盘可能成为反向燃料的是？',
    options: deterministicShuffle(rawOptions, seed + 31),
    expectedOptionId: expectedId,
    explanation: bullSignal
      ? '价格向下刺探低位后迅速被买盘拉回收盘，刚刚在最低端追空的人瞬间全部陷入浮亏。一旦下一根向上越过本根高点，他们的平仓买单会叠加新多头一起推高价格。'
      : '价格向上刺探高位后迅速被抛压砸回收盘，刚刚在最高端追多的人瞬间陷入浮亏。一旦下一根向下跌破本根低点，他们的止损卖单会推动一波干脆的回落。',
    probLean: isRange
      ? '震荡边界约 60%+ 倾向出现向区间内部回归的止损回补'
      : '若顺大势，被套者止损往往迅速引爆顺势波段；若逆大势，被套者往往还能等来二次测试解套',
    counterCase: '被套并不等于下一秒必然单边暴走——如果下一根没有越过触发位反而继续横盘，被套方会获得喘息甚至重新夺回主动权。',
    watchNextHint: `继续播放，看下一根有没有越过本根${bullSignal ? '高点' : '低点'}触发这批被套单。`,
    keyTakeaway: '价格行为最深的直觉不是背形态名字，而是随时问一句：“刚才这一根，把谁套在了里面？”',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 3D. Observable Current-Bar × Left-Context Evidence Weighting (ZERO "跟进差"!)
// -----------------------------------------------------------------------------
function buildCurrentContextEvidencePrompt(
  bundle: PAMarketBundle,
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const reg = snap.regime;
  const ai = snap.alwaysIn;
  const isCounterTight =
    (ev.side > 0 && (reg === -2 || reg === -3)) || (ev.side < 0 && (reg === 2 || reg === 3));
  const isWithTrend = ev.side !== 0 && (ev.side === ai || (ev.side > 0 && reg > 0 && reg !== 9) || (ev.side < 0 && reg < 0));
  const isCompression = ev.kind === 'II_IOI_MODE' || (ev.kind === 'OUTSIDE_BAR' && ev.side === 0) || reg === 9;

  const b = bundle.bars;
  const cPx = b.c[ev.barIdx];
  const e20 = b.ema20[ev.barIdx];
  const atr = Math.max(1e-9, b.atr[ev.barIdx]);
  const distE = Math.abs(cPx - e20) / atr;
  const isExtendedTr = ev.kind === 'STRONG_TREND_BAR' && (reg === 0 || distE > 2.3);

  let expectedId: 'ALIGNED' | 'WAIT_BREAK' | 'CAUTION_CTX' = 'ALIGNED';
  let explanation = '';
  let probLean = '';
  let counterCase = '';

  if (isCompression) {
    expectedId = 'WAIT_BREAK';
    explanation =
      ev.kind === 'II_IOI_MODE'
        ? '连续内包（ii / ioi）说明波动被压缩到极窄，多空正在蓄力但还没分出胜负——它本身不是方向，而是等待破位的“蓄势窗口”。'
        : reg === 9
        ? '当前处于高度重叠的紧密震荡/铁丝网区域，单根 K 线的外观很容易骗人，最稳妥的做法是等强实体彻底走出箱体。'
        : '这根双边外包 K 线虽然振幅很大，但实体居中未形成明确单边压制，属于双向洗盘，宜等待下一根表态。';
    probLean = '多空接近 50 / 50，突破前不宜抢跑猜方向';
    counterCase = '如果紧贴着强劲大趋势中途出现窄幅 ii，顺大势一侧破位的成功概率会略高于逆势一侧。';
  } else if (isCounterTight || isExtendedTr) {
    expectedId = 'CAUTION_CTX';
    explanation = isCounterTight
      ? '单看这根 K 线外形似乎不错，但它正逆着左侧强劲的单边通道——左侧动能很强时，第一次反向表态约有六成以上会沦为中继休息，宜多一分警惕，等待二次确认。'
      : '这根阳/阴线虽然实体很大，但要么处在震荡区间边缘（80% 突破容易回落），要么已经大幅远离均线走老，直接追单的盈亏比并不划算。';
    probLean = '逆势孤信号或末端追单的顺畅延续概率偏低（约 35%–45%）';
    counterCase = '市场偶尔也会走出 V 型突发翻转，但长期来看，宁可错过第一次、等破趋势线后的二次测试，稳定性高得多。';
  } else {
    expectedId = 'ALIGNED';
    explanation = isWithTrend
      ? `本根收盘站位干净（位于全幅 ${Math.round((ev.closePos ?? 0.75) * 100)}%），而且顺着左侧主导方向与均线结构，属于“形态与背景互相支撑”的清晰线索。`
      : `本根在关键波段位置给出了干脆的收盘表态（位于全幅 ${Math.round((ev.closePos ?? 0.75) * 100)}%），左侧没有强劲逆向紧通道阻挡，值得重点盯紧下一根能否接力。`;
    probLean = isWithTrend
      ? '形态与大背景同频，约 58%–65% 偏向顺势延续'
      : '边界反转线索较清晰，约 50%–58% 偏向向中轴或对侧回摆';
    counterCase = '哪怕最标准的顺势线索，也总有约 35%–40% 概率进入横盘或深度二次回踩——永远给对立面留出心理预期。';
  }

  const rawOptions: ReflexOption[] = [
    {
      id: 'ALIGNED',
      label: isBeginner ? '形态与背景共振，偏向清晰线索' : '位置与背景匹配 · 值得盯紧触发',
      shortHint: '顺势或清晰边界',
      tone: 'bull',
    },
    {
      id: 'WAIT_BREAK',
      label: isBeginner ? '原地蓄势压缩，方向尚未表态' : '平衡压缩 / 双向洗盘 · 静候破位',
      shortHint: '胜负未分',
      tone: 'accent',
    },
    {
      id: 'CAUTION_CTX',
      label: isBeginner ? '背景偏逆或追高风险大，宜保持谨慎' : '逆强通道或远离均线 · 单根证据偏弱',
      shortHint: '警惕中继或回抽',
      tone: 'bear',
    },
  ];

  return {
    key: `sig_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: isBeginner ? '单 K 与背景直觉' : '信号 × 背景证据权重',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: isBeginner
      ? '把刚收盘的这根蜡烛放进左侧大背景里一起看，你此刻最直观的感觉更贴近哪一种？'
      : '只看当前已走出的左侧背景与刚收盘的这根 K 线，此刻的盘面证据更偏向？',
    options: deterministicShuffle(rawOptions, seed + 19),
    expectedOptionId: expectedId,
    explanation,
    probLean,
    counterCase,
    watchNextHint: '继续播放 2–3 根，亲眼验证市场最终偏向了哪一种概率。',
    keyTakeaway: 'K 线从来不能孤立看：越顺大势，容错越高；越逆强势，越需要更多证据与耐心。',
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 4. Multi-Bar PA Structure Recognition (Shuffled, Zero Jargon Wall in R1–2)
// -----------------------------------------------------------------------------
function buildPatternCountPrompt(
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
  isBeginner: boolean,
): ActiveReflexPrompt {
  const catalog: Record<string, { label: string; explain: string; counter: string; takeaway: string }> = {
    H2_L2_PB: {
      label: ev.side > 0 ? '两段式顺势回调 (H2)' : '两段式顺势反弹 (L2)',
      explain: '趋势中的休息大多会走两段（两次试探反方向未果）。第二次尝试恢复原方向时，逆势方刚刚二次受挫，顺势接力往往更干脆。',
      counter: '若两段回调幅度过深并跌破前起涨点，也可能从顺势旗形演变为宽幅震荡区间。',
      takeaway: '趋势回调常走两段：等第二段结束再跟随，比急着追第一下更从容。',
    },
    TWENTY_GAP_BARS: {
      label: '20GB（长期离均线后首碰 EMA20）',
      explain: `价格已连续 ${ev.count ?? 20} 根没有碰过 20 均线，说明趋势极有韧性。首次回踩均线时，踏空资金通常至少推动一次对原极值的测试。`,
      counter: '如果碰均线那根是巨幅反向实体砸穿，首碰防守会变弱，需防转为深回调。',
      takeaway: '连续 20 根不碰均线的强趋势，首次回踩 20 EMA 往往是顺势方的必争之地。',
    },
    EMA_GAP_BAR: {
      label: '均线缺口 K（MAG · 走势成熟预警）',
      explain:
        ev.side > 0
          ? '持续多头趋势后，首次出现整根完全落于 20 EMA 下方的 K 线。短线买盘常先试图反抽测试前高，但结构上已亮起趋势老化的黄灯。'
          : '持续空头趋势后，首次出现整根完全站上 20 EMA 上方的 K 线。短线卖盘常先试图回探前低，但空头主导权已开始松动。',
      counter: 'MAG 不是立刻抄底摸顶按钮——之后仍常见一次测试旧极值，若二次测试失败才构成更扎实的反转。',
      takeaway: '第一根均线缺口 K 既是老趋势的测试提醒，也是酝酿主要反转的序幕。',
    },
    WEDGE_THREE_PUSH: {
      label: '楔形三推（动能逐推收敛）',
      explain: '价格连续三次朝同一方向推进，但第三推的延伸力度较前两推收敛，说明追单动能递减，容易引发至少两段反向修正。',
      counter: '强趋势里的楔形有约 25%–30% 概率向上/向下直接加速突破（楔形失败），所以仍需看第三推处是否出现反向收盘。',
      takeaway: '数清三推：动能递减的三推结构，第一磁力目标常指向楔形起点。',
    },
    DOUBLE_TOP_BOTTOM: {
      label: ev.side > 0 ? '双底结构（二次下探测试）' : '双顶结构（二次上攻测试）',
      explain: '市场两次测试同一极值区域未能真正走远。顺大势时它是中继旗形，在区间边界或破趋势线后它就是经典反转底座。',
      counter: '若价格紧贴颈线横盘不退，第三次的突破尝试成功率反而会上升。',
      takeaway: '市场喜欢两次确认——绝大多数可靠反转，本质上都是广义双顶或双底。',
    },
    CLIMAX_EXHAUSTION: {
      label: '高潮 / 衰竭大 K（远离均线警告）',
      explain: '趋势走了很久并远离均线后突然爆出异常巨幅实体，往往是最后一批急躁资金情绪化冲入。之后常见 10 根左右的横盘整理或两段回调。',
      counter: '高潮不等于立刻 V 型暴跌/暴涨——有时还会再惯性冲 1–2 根才进入整理，重点是“别在此刻情绪化追单”。',
      takeaway: '末端巨幅大 K 线看起来最诱人，实则风报比最差：先冷静，防进入区间整理。',
    },
    MTR_SETUP: {
      label: '主要趋势反转 (MTR · 二次投票)',
      explain: '先有有力度的趋势线突破（第一票：逆势方亮出实力），随后原趋势二次测试旧极值无力（第二票）。胜率约 40%，但一旦走出常伴随充裕的反向波段。',
      counter: '约 60% 的 MTR 尝试最终仍会演变成震荡区间甚至恢复原趋势，所以绝不能抱有“必成”心态。',
      takeaway: 'MTR 靠的是“趋势线破位 + 二次测试”两次投票，并且用宽裕波段空间来匹配 40% 胜率。',
    },
    MICRO_CHANNEL_BREAK: {
      label: '微型通道首次被破（易遇顺势防守）',
      explain: `连续 ${ev.count ?? 6} 根几乎无回调的微型通道代表极强惯性。第一次被反向跌破/刺破往往只是短线获利了结，顺势方常借机接力再测极值。`,
      counter: '如果紧接着连续砸出两根大反向实体，则意味着微型通道本身也是高潮，会直接进入深回调。',
      takeaway: '强劲微型通道的第一次反向刺破，多数时候只是喘口气而非立刻反转。',
    },
  };

  const correctEntry = catalog[ev.kind] ?? {
    label: ev.shortLabel,
    explain: '这是当前盘面刚定型的经典价格行为结构，请结合左侧背景与均线位置感受它的发力节拍。',
    counter: '任何结构都只在概率上倾斜，需盯紧接下来 1–3 根真实 K 线的回应。',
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
    kindLabel: isBeginner ? '经典结构辨认' : 'PA 结构直觉识别',
    coreId: ev.coreId,
    realm: ev.realm,
    barIdx: cursorIdx,
    promptText: '不看标签，扫一眼最近十余根 K 线的走势轮廓，此刻刚定型的结构最像哪一种？',
    options,
    expectedOptionId: ev.kind,
    explanation: correctEntry.explain,
    probLean: '经典结构给出约 55%–65% 的背景倾向，具体仍看次根跟进',
    counterCase: correctEntry.counter,
    watchNextHint: '继续播放 3–5 根，观察盘面是顺着结构预期展开，还是转入拉锯。',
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
      'ICT 说的「扫流动性收回」= Brooks 的「失败突破与陷阱」。但实盘统计反复证明：光凭一次刺破收回机械反向做期望接近零——它是重要背景，仍需强反转收盘或二次测试配合。';
    counterCase = '在强单边突破初期，刺破前高后看似短暂回落，往往只是突破回踩，随后直接继续单边拉升。';
    takeaway: '扫流动性 = 失败突破：告诉你止损密集在哪，不自动保证立刻反转。';
  } else if (ev.kind === 'ICT_FVG_RETEST' || ev.kind === 'MEASURING_GAP') {
    expected = 'GAP';
    explanation =
      'ICT 的 FVG（三 K 不重叠失衡区）本质对应 Brooks 的「微型测量缺口 / 实体缺口」。价格回踩失衡区且守住中轴（CE 50%）以上，正是强突破后的健康首回踩。';
    counterCase = '如果回踩时实体直接击穿缺口远端（演变为 IFVG），说明原位移已失效，动能正在移交对手盘。';
    takeaway: 'FVG = 微型测量缺口：必须配合强劲位移，且观察回踩时是否守住缺口边界。';
  } else {
    expected = 'MSS';
    explanation =
      'ICT 的「位移 + 市场结构转变（MSS）」= Brooks 的「强反转实体打破近期波段点，推动 Always In 方向易手」。软绵绵的破位不算，必须有干脆的实体位移力度。';
    counterCase = '震荡大区间内部也常出现看似强劲的位移破点，实则只是从区间一端扫到另一端的宽幅拉锯。';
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
    promptText: '两套语言在描述同一段订单流：把刚刚这一幕翻译成 Brooks 价格行为本质，它对应？',
    options,
    expectedOptionId: expected,
    explanation,
    probLean: '两派术语不同，但底层都在衡量机构位移力度与被套止损位置',
    counterCase,
    watchNextHint: '继续播放看下一两根能否给出实体确认，而非单凭术语标签盲信。',
    keyTakeaway: takeaway,
    event: ev,
  };
}

// -----------------------------------------------------------------------------
// 6. Trader's Equation Execution Philosophy (Shuffled + Fixed FBO Branch!)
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
      '紧密区间 / 铁丝网中向任意方向追单的胜率都偏低，交易者方程为负。此刻最有正期望的决定反而是空仓等待价格真正脱离箱体。';
    counterCase = '只有经验极丰富的限价单老手偶尔会在极宽箱体最外沿做微幅回归，对大多数学习者而言停手最划算。';
  } else if (ev.kind === 'H2_L2_PB' || ev.kind === 'BREAKOUT_FT_OK') {
    expected = 'STOP_WITH_TREND';
    explanation =
      '顺着明确趋势的突破跟进或 H2/L2 二段回调，胜率与动量都站在一侧——适合用「止损单顺势触发」，让市场先证明方向再成交。';
    counterCase = '若前期已连续暴走远离均线，顺势追单的止损空间会变宽，需防盈亏比被压缩。';
  } else if (ev.kind === 'FAILED_BREAKOUT_TRAP') {
    expected = snap.regime === 0 || Math.abs(snap.regime) === 1 ? 'LIMIT_FADE' : 'FLAT_SKIP';
    explanation =
      expected === 'LIMIT_FADE'
        ? '震荡区间或宽通道边界的突破有高达 80% 概率回落。在边缘失败突破确认后反看回归中轴，比追破更具方程优势。'
        : '虽然出现了短暂刺破收回，但整体处于较强单边环境，逆势反做的容错偏低，宜谨慎观察是否真正破趋势线。';
    counterCase = '剩下的 20% 会演化为真正的突破启动，因此区间反看永远必须把失效边界放在极值之外。';
  } else {
    expected = 'STOP_WITH_TREND';
    explanation =
      'MTR 二次测试成立时胜率约 40%，必须配 ≥ 2R 的波段空间（0.4×2 − 0.6×1 = +0.2R）才具备正期望；绝不能拿 40% 胜率去博小幅剥头皮。';
    counterCase = '约六成 MTR 最终不会走成大反转而会退回区间，因此连遇两次止损完全属于正常概率分布。';
  }

  const rawOptions: ReflexOption[] = [
    { id: 'STOP_WITH_TREND', label: '等方向触发 · 博取顺势或 ≥2R 波段', shortHint: '先证方向再跟随', tone: 'bull' },
    { id: 'LIMIT_FADE', label: '边界反看回归 · 利用假突破惯性', shortHint: '区间边缘高赔率', tone: 'accent' },
    { id: 'FLAT_SKIP', label: '方程暂无优势 · 保持观望停手', shortHint: '避开低赔率磨损', tone: 'neutral' },
  ];

  return {
    key: `eq_${ev.id}_${cursorIdx}`,
    kind: 'TRADERS_EQUATION',
    kindLabel: '交易者方程直觉',
    coreId: 'equation',
    realm: 6,
    barIdx: cursorIdx,
    promptText: '从「胜率 × 回报 − 败率 × 风险」的概率方程出发，此刻更克制的应对思路是？',
    options: deterministicShuffle(rawOptions, seed + 29),
    expectedOptionId: expected,
    explanation,
    probLean: '交易者方程从不追求 100% 猜中，只追求长期站在正期望一侧',
    counterCase,
    watchNextHint: '继续播放 5 根，观察盘面给出的空间是否配得上止损距离。',
    keyTakeaway: '好的判断不是每根都看对，而是每一笔思路背后都有清晰的概率与空间支撑。',
    event: ev,
  };
}
