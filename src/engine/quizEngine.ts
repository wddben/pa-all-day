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
  let s = seed >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Anti-Formulaic PA Muscle-Memory Reflex Generator
 * -----------------------------------------------------------------------------
 * 1. Strictly gated on `barSettled === true` (ZERO intra-bar spoiler).
 * 2. While unanswered, CinemaStage activates the Blind-Reading Veil to hide
 *    current-bar labels, callout bubbles, and Mentor verdict.
 * 3. Covers all 6 authentic PA reflex axes (NO fake PnL, pure reading intuition):
 *    ALWAYS_IN / MARKET_CYCLE / SIGNAL_QUALITY / PATTERN_COUNT / ICT_TRANSLATE / TRADERS_EQUATION
 */
export function evaluatePAReflexQuizAtBar(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  effectiveRealm: PARealm,
  ictLensEnabled: boolean,
  ctx: ReflexScheduleContext,
): ActiveReflexPrompt | null {
  const { cursorIdx } = snap;
  if (cursorIdx - ctx.lastQuizBar < 11) return null;

  const ev = snap.currentEvent;
  const seed = cursorIdx * 31 + (ev?.id ?? 7);

  // Priority 1: ICT <-> Brooks Bilingual Translation (when ICT lens active & ICT event fires)
  if (
    ev &&
    ictLensEnabled &&
    effectiveRealm >= 5 &&
    (ev.realm === 5 || ev.ictEquiv) &&
    ctx.recentKinds[ctx.recentKinds.length - 1] !== 'ICT_TRANSLATE'
  ) {
    return buildIctTranslatePrompt(ev, cursorIdx, seed);
  }

  // Priority 2: Trader's Equation & Order Execution Reflex (Realm 6 or MTR/Breakout/Trap/H2)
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
    return buildTradersEquationPrompt(ev, snap, cursorIdx);
  }

  // Priority 3: Specific PA Event Reflex (Signal Quality vs Pattern/Count Recognition)
  if (ev) {
    if (
      ev.kind === 'REVERSAL_BAR' ||
      ev.kind === 'TWO_BAR_REVERSAL' ||
      ev.kind === 'STRONG_TREND_BAR' ||
      ev.kind === 'BREAKOUT_FT_WEAK' ||
      ev.kind === 'II_IOI_MODE'
    ) {
      return buildSignalQualityPrompt(ev, snap, cursorIdx);
    }

    if (
      ev.kind === 'H2_L2_PB' ||
      ev.kind === 'TWENTY_GAP_BARS' ||
      ev.kind === 'EMA_GAP_BAR' ||
      ev.kind === 'WEDGE_THREE_PUSH' ||
      ev.kind === 'DOUBLE_TOP_BOTTOM' ||
      ev.kind === 'CLIMAX_EXHAUSTION' ||
      ev.kind === 'FAILED_BREAKOUT_TRAP' ||
      ev.kind === 'MTR_SETUP' ||
      ev.kind === 'MICRO_CHANNEL_BREAK'
    ) {
      return buildPatternCountPrompt(ev, cursorIdx, seed);
    }

    if (ev.kind === 'ALWAYS_IN_FLIP' || ev.kind === 'SPIKE_LAUNCH') {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx);
    }

    if (ev.kind === 'TIGHT_TR_BARBWIRE') {
      return buildMarketCyclePrompt(bundle, snap, cursorIdx);
    }
  }

  // Priority 4: Ambient Blind-Reading Check (Always In or Market Cycle on clean non-event bars!)
  // This prevents formulaic "quiz only pops when an event fires" habits!
  if (cursorIdx - ctx.lastQuizBar >= 24 && effectiveRealm >= 2) {
    if (cursorIdx % 2 === 0) {
      return buildAlwaysInPrompt(bundle, snap, cursorIdx);
    }
    return buildMarketCyclePrompt(bundle, snap, cursorIdx);
  }

  return null;
}

function buildAlwaysInPrompt(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
): ActiveReflexPrompt {
  const ai = snap.alwaysIn;
  const reg = snap.regime;
  const expectedId = reg === 0 || reg === 9 ? 'RANGE' : ai > 0 ? 'AIL' : ai < 0 ? 'AIS' : 'RANGE';
  const closePx = bundle.bars.c[cursorIdx];
  const ema20 = bundle.bars.ema20[cursorIdx];
  const rel = closePx >= ema20 ? '上方' : '下方';

  const explain =
    expectedId === 'AIL'
      ? `收盘位于 EMA20 ${rel}，连续多头实体或向上有效突破已确立多头控制（Always In Long）。此时优先找顺势买点，不做逆势 L1/L2 空单。`
      : expectedId === 'AIS'
      ? `收盘位于 EMA20 ${rel}，连续空头实体或向下有效破位已确立空头控制（Always In Short）。此时严禁手痒抄底，只顺势寻找反弹卖点。`
      : `近期 K 线在 EMA20 附近反复交错重叠，多空都缺乏决定性跟进。此刻属于双向震荡环境，Always In 不明确，切忌追单。`;

  return {
    key: `ai_${bundle.meta.id}_${cursorIdx}`,
    kind: 'ALWAYS_IN',
    kindLabel: 'Always In 直觉',
    coreId: 'always-in',
    realm: 2,
    barIdx: cursorIdx,
    promptText: '本根 K 线刚收盘。如果此刻被迫必须持仓，盘面的 Always In 方向属于？',
    options: [
      { id: 'AIL', label: 'Always In 多 ▲', shortHint: '多头控盘', tone: 'bull' },
      { id: 'RANGE', label: '双向 / 不明确 ○', shortHint: '区间拉锯', tone: 'neutral' },
      { id: 'AIS', label: 'Always In 空 ▼', shortHint: '空头控盘', tone: 'bear' },
    ],
    expectedOptionId: expectedId,
    explanation: explain,
    keyTakeaway: '先定 Always In，再谈信号 K：方向看反，再漂亮的信号 K 也是陷阱。',
    event: snap.currentEvent ?? undefined,
  };
}

function buildMarketCyclePrompt(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
): ActiveReflexPrompt {
  const reg = snap.regime;
  const expectedId =
    Math.abs(reg) === 3 ? 'BREAKOUT' : Math.abs(reg) === 1 || Math.abs(reg) === 2 ? 'CHANNEL' : 'TR';

  const explain =
    expectedId === 'BREAKOUT'
      ? '近 5 根中出现连续同向强趋势 K 且几乎无反向实体，属于「突破 / 脉冲阶段」。此处顺势动能最强，只顺势不逆势。'
      : expectedId === 'CHANNEL'
      ? `价格稳定沿 EMA20 单侧推进（${Math.abs(reg) === 2 ? '紧密通道' : '宽幅通道'}），回踩有秩序。紧通道只顺势，宽通道开始出现双边博弈。`
      : reg === 9
      ? '近 8 根振幅极窄且十字星/重叠扎堆，进入「紧密震荡区间 / 铁丝网」。Brooks 铁律：紧密区间压过一切理由，停手等待有效突破。'
      : '价格反复穿越均线、影线重叠，处于标准「震荡区间」。80% 的区间突破尝试会失败，切忌在边缘追单。';

  return {
    key: `cyc_${bundle.meta.id}_${cursorIdx}`,
    kind: 'MARKET_CYCLE',
    kindLabel: '市场周期归类',
    coreId: reg === 9 ? 'triangles' : 'trend-life',
    realm: 2,
    barIdx: cursorIdx,
    promptText: '不看标签，观察最近 15–20 根 K 线的重叠度与均线斜率，当前处于市场周期的哪一格？',
    options: [
      { id: 'BREAKOUT', label: '突破 / 脉冲阶段', shortHint: '连续大实体', tone: 'bull' },
      { id: 'CHANNEL', label: '趋势通道阶段', shortHint: '单侧有序推进', tone: 'accent' },
      { id: 'TR', label: '震荡区间 / 铁丝网', shortHint: '重叠拉锯', tone: 'neutral' },
    ],
    expectedOptionId: expectedId,
    explanation: explain,
    keyTakeaway: '市场永远在「突破 → 紧通道 → 宽通道 → 震荡区间」四态循环，环境决定策略。',
    event: snap.currentEvent ?? undefined,
  };
}

function buildSignalQualityPrompt(
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
): ActiveReflexPrompt {
  const isWithTrend = ev.side !== 0 && ev.side === snap.alwaysIn;
  let expectedId = 'PASS';
  let explanation = '';

  if (ev.kind === 'BREAKOUT_FT_WEAK') {
    expectedId = 'TRAP';
    explanation =
      '突破 K 线后的下一根未能顺势延续，反而收出反向实体或回落至突破 K 中点以内——典型的“跟进差”警告，追突破者随时可能被套。';
  } else if (ev.kind === 'II_IOI_MODE') {
    expectedId = 'WAIT_BO';
    explanation =
      '连续内包（ii）或内外内（ioi）代表多空进入极短周期的“突破模式”。本身不是方向结论，规则是等有效突破方向或配合左侧趋势使用。';
  } else if (ev.kind === 'REVERSAL_BAR' && !isWithTrend && (ev.score ?? 5) < 6) {
    expectedId = 'TRAP';
    explanation = `尽管本根满足反转 K 质检 ${ev.score ?? 5}/7，但当前处于逆 Always In 方向。Brooks 铁律：越逆势越需要强证据（先破趋势线 + 二次测试），切忌见一根反转 K 就盲目摸顶抄底。`;
  } else {
    expectedId = 'PASS';
    explanation = `本根收盘定型干净（实体 ${ev.bodyAtr ?? 1.0}×ATR、收盘位于全幅 ${Math.round((ev.closePos ?? 0.8) * 100)}%），与当前位置匹配度高，属于值得重点留意的合格信号 K。`;
  }

  return {
    key: `sig_${ev.id}_${cursorIdx}`,
    kind: 'SIGNAL_QUALITY',
    kindLabel: '信号 K 线质检',
    coreId: ev.coreId,
    realm: 1,
    barIdx: cursorIdx,
    promptText: '盯紧刚收盘的这根关键 K 线（实体、影线、收盘位与左侧背景），按 Brooks 证据预算它属于？',
    options: [
      { id: 'PASS', label: '合格信号 K', shortHint: '位置与收盘均站得住', tone: 'bull' },
      { id: 'WAIT_BO', label: '平衡压缩 / 等破位', shortHint: '突破模式未表态', tone: 'accent' },
      { id: 'TRAP', label: '跟进差 / 逆势诱单', shortHint: '证据不足宜放弃', tone: 'bear' },
    ],
    expectedOptionId: expectedId,
    explanation,
    keyTakeaway: '越顺势，信号 K 长什么样越不重要；越逆势，越需要强反转 K + 趋势线突破。',
    event: ev,
  };
}

function buildPatternCountPrompt(
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  const catalog: Record<string, { label: string; explain: string; takeaway: string }> = {
    H2_L2_PB: {
      label: ev.side > 0 ? 'H2 两段式顺势回调' : 'L2 两段式顺势反弹',
      explain: '趋势中的回调大多走出两段（ABC / H2·L2）。第二次尝试顺势恢复时，逆势方二次失败，胜率显著高于仓促追第一根。',
      takeaway: '趋势回调等两段：H2 / L2 是 Brooks 顺势接力的黄金节拍。',
    },
    TWENTY_GAP_BARS: {
      label: '20GB（长期离均线后首碰 EMA20）',
      explain: `价格已连续 ${ev.count ?? 20} 根未触碰 20 均线，首次回踩 EMA20 时顺势买盘/卖盘通常至少推动一次对原极值的测试。`,
      takeaway: '20GB 首次触碰均线是顺势测试高/低点的高概率位置。',
    },
    EMA_GAP_BAR: {
      label: '均线缺口 K（MAG · 走势成熟信号）',
      explain: '强趋势走了很长一段后，第一根完全收在均线另一侧的 K 线。虽常先回测原极值，但它预示趋势动能已开始松动，随后常演变为 MTR 或大两段修正。',
      takeaway: '第一根均线缺口 K 既是顺势测试点，也是主趋势老化的预警钟。',
    },
    WEDGE_THREE_PUSH: {
      label: '楔形三推（动能逐推衰减）',
      explain: '三次依次推进但第三推超出幅度收敛，代表追单动能衰减。强趋势中常是楔形旗形，趋势末段则常触发至少两段反向修正，第一目标测试楔形起点。',
      takeaway: '数清三推：楔形顶/底成功时，第一磁力目标是测试楔形底部/顶部。',
    },
    DOUBLE_TOP_BOTTOM: {
      label: ev.side > 0 ? '双底结构（二次下探测试）' : '双顶结构（二次上攻测试）',
      explain: '市场两次尝试突破同一极值区域未果。顺大趋势方向时它是双底/双顶旗形；在区间边界或破趋势线后，它就是最广义的反转底座。',
      takeaway: '所有反转本质上都是广义双顶或双底——市场喜欢两次确认。',
    },
    CLIMAX_EXHAUSTION: {
      label: '远离均线的异常大 K（高潮 / 衰竭警告）',
      explain: '趋势走了一段后远离 EMA20 却突然拉出超大实体 K，往往不是新趋势起点，而是最后一批急躁资金被套进去的高潮。高潮之后多半进入至少 10 根两段修正或区间。',
      takeaway: '高潮不等于立刻反转，但意味着“别再追，防两段回调或进入区间”。',
    },
    FAILED_BREAKOUT_TRAP: {
      label: '失败突破 / 陷阱（被套者的止损燃料）',
      explain: '刚刺破近 20 根极值，下一根立刻强势收回突破位内并吞没前 K 极值——追突破的一方已被套牢，他们的止损平仓将推动反向走势。',
      takeaway: '80% 的区间突破会失败：认出谁被套了，站到被套者的对面。',
    },
    MTR_SETUP: {
      label: '主要趋势反转（MTR · 两次投票）',
      explain: '先出现有效趋势线突破（第一票：证明逆势方有实力），随后原趋势二次测试旧极值失败（第二票）。MTR 胜率约 40%，但一旦成立常带来 ≥ 2R 的反向大波段。',
      takeaway: 'MTR 必须满足两次投票，且只值得用 ≥ 2R 的波段回报去匹配 40% 胜率。',
    },
    MICRO_CHANNEL_BREAK: {
      label: '微型通道首次被破（逆势多半失败）',
      explain: `连续 ${ev.count ?? 5} 根毫无回调的微型通道代表高周期大趋势 K。第一次被反向跌破/突破通常只是止盈盘，逆势追单极易成为顺势方的绝佳接力点。`,
      takeaway: '强微通道的第一次反向突破，大概率以失败告终。',
    },
  };

  const correctEntry = catalog[ev.kind] ?? {
    label: ev.shortLabel,
    explain: '这是当前盘面刚确认的核心价格行为结构，请结合左侧背景与均线位置反复体会。',
    takeaway: '结构必须放在背景里读，永远先看左侧。',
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
    kindLabel: 'PA 结构瞬时识别',
    coreId: ev.coreId,
    realm: ev.realm,
    barIdx: cursorIdx,
    promptText: '遮住标注，扫一眼最近十余根 K 线，此刻刚刚定型的 PA 经典结构属于哪一项？',
    options,
    expectedOptionId: ev.kind,
    explanation: correctEntry.explain,
    keyTakeaway: correctEntry.takeaway,
    event: ev,
  };
}

function buildIctTranslatePrompt(
  ev: PAEvent,
  cursorIdx: number,
  seed: number,
): ActiveReflexPrompt {
  let expected = 'FBO';
  let prompt = 'ICT 视角标出了刚刚这一幕，翻译成 Al Brooks 的价格行为本质与实证结论，它属于？';
  let explanation = '';
  let takeaway = '';

  if (ev.kind === 'ICT_LIQUIDITY_SWEEP' || ev.kind === 'FAILED_BREAKOUT_TRAP') {
    expected = 'FBO';
    explanation =
      'ICT 说的「扫流动性收回」= Brooks 的「失败突破与陷阱」。但本站真实数据实测证明：光凭一次刺破收回机械反向做，期望值接近零——它是背景，不是独立信号，仍需强反转 K / 位移 / 二次测试确认。';
    takeaway: '扫流动性 = 失败突破：只告诉你止损在哪，不自动保证立刻反转。';
  } else if (ev.kind === 'ICT_FVG_RETEST' || ev.kind === 'MEASURING_GAP') {
    expected = 'GAP';
    explanation =
      'ICT 的 FVG（三 K 不重叠失衡区）直接对应 Brooks 的「实体缺口 / 微型测量缺口」。价格回踩 FVG 且守住外沿，本质就是强突破后的第一次回调测试。';
    takeaway: 'FVG = 微型测量缺口：强位移后的首次回踩才具备顺势意义。';
  } else {
    expected = 'MSS';
    explanation =
      'ICT 的「位移 + 市场结构转变（MSS）」= Brooks 的「强趋势 K 跌破/突破近期波段点，推动 Always In 翻转」。ICT 自己也强调：疲软的破位不算，必须像大象掉进泳池一样有力度。';
    takeaway: '位移 + MSS = 强反转破波段点与 Always In 翻转门槛。';
  }

  const options = deterministicShuffle<ReflexOption>(
    [
      { id: 'FBO', label: '失败突破 / 陷阱（只是背景，非单独信号）', tone: 'accent' },
      { id: 'GAP', label: '微型测量缺口 / 强突破后首次回踩测试', tone: 'bull' },
      { id: 'MSS', label: '强反转破波段点 / Always In 翻转候选', tone: 'bear' },
    ],
    seed + 9,
  );

  return {
    key: `ict_${ev.id}_${cursorIdx}`,
    kind: 'ICT_TRANSLATE',
    kindLabel: 'ICT ↔ Brooks 双语反射',
    coreId: 'calibration',
    realm: 5,
    barIdx: cursorIdx,
    promptText: prompt,
    options,
    expectedOptionId: expected,
    explanation,
    keyTakeaway: takeaway,
    event: ev,
  };
}

function buildTradersEquationPrompt(
  ev: PAEvent,
  snap: CausalPAFrameSnapshot,
  cursorIdx: number,
): ActiveReflexPrompt {
  let expected: 'STOP_WITH_TREND' | 'LIMIT_FADE' | 'FLAT_SKIP' = 'FLAT_SKIP';
  let explanation = '';

  if (ev.kind === 'TIGHT_TR_BARBWIRE') {
    expected = 'FLAT_SKIP';
    explanation =
      '紧密区间 / 铁丝网中向任意方向突破的概率最多约 55%，用止损单追单会反复被打止损，交易者方程为负。此时唯一正期望的动作是空仓等待。';
  } else if (ev.kind === 'H2_L2_PB' || ev.kind === 'BREAKOUT_FT_OK') {
    expected = 'STOP_WITH_TREND';
    explanation =
      '顺着明确 Always In 趋势的突破跟进或 H2/L2 二段回调，具备相对高胜率与顺势动量——适合用「止损单」顺势入场，让市场先证明方向再成交，避开限价单逆向选择。';
  } else if (ev.kind === 'FAILED_BREAKOUT_TRAP' && snap.regime === 0) {
    expected = 'LIMIT_FADE';
    explanation =
      '震荡区间边缘 80% 的突破尝试会失败。区间老手往往在极值外用限价单反做失败突破（或等确认反转 K 反向做），目标先看区间中点或对侧边缘。';
  } else {
    expected = 'STOP_WITH_TREND';
    explanation =
      'MTR 二次测试成立时胜率约 40%，但只要用止损单顺反转方向进场、将前提止损锚在极值外并追求 ≥ 2R 波段回报，交易者方程（0.4×2 − 0.6×1 = +0.2R）依然显著为正。';
  }

  return {
    key: `eq_${ev.id}_${cursorIdx}`,
    kind: 'TRADERS_EQUATION',
    kindLabel: '交易者方程直觉',
    coreId: 'equation',
    realm: 6,
    barIdx: cursorIdx,
    promptText: '不谈金额，只凭交易者方程（胜率 × 回报 − 败率 × 风险），此刻更合理的执行哲学是？',
    options: [
      { id: 'STOP_WITH_TREND', label: '止损单顺势 / 博 ≥ 2R 波段', shortHint: '先证方向再成交', tone: 'bull' },
      { id: 'LIMIT_FADE', label: '区间边缘反做 / 剥头皮回归', shortHint: '80% 突破失败逻辑', tone: 'accent' },
      { id: 'FLAT_SKIP', label: '方程无优势 · 空仓观望', shortHint: '铁丝网/噪音停手', tone: 'neutral' },
    ],
    expectedOptionId: expected,
    explanation,
    keyTakeaway: '好交易不是每笔都赢，而是每一笔入场前都站在正期望方程的一侧。',
    event: ev,
  };
}
