import {
  MARKET_CATALOG,
  type MarketBundleId,
  type PARealm,
  type UserProgressState,
  type VaultCoreItem,
} from '../types/schema';

export const TOTAL_PA_BUDGET_HOURS = 48;

export interface RealmDef {
  realm: PARealm;
  badge: string;
  name: string;
  subtitle: string;
  requiredHours: number;
  budgetHours: number;
  hourRangeLabel: string;
  requiredScore: number;
  mentorDirective: string;
  mentorLetter: string;
  unlockBullets: string[];
}

export const REALM_DEFS: RealmDef[] = [
  {
    realm: 1,
    badge: '一境',
    name: '识 K · 单根语言与均线筑基',
    subtitle: '看清每一根 K 线的实体强弱、收盘位置、反转 K 解剖、内外包与 20 EMA 距离',
    requiredHours: 0,
    budgetHours: 5,
    hourRangeLabel: '第 1–5 小时',
    requiredScore: 0,
    mentorDirective: '先忘掉复杂形态：盯紧收盘位置、实体与影线比例、以及相对 20 EMA 的远近，体会谁赢下了这一根。',
    mentorLetter:
      '欢迎进入第一境「识 K」（48 小时精修第 1–5 小时）。价格行为的地基就是单根 K 线的买卖压力及价格与 20 EMA 的位置关系。画布已为你保留 20 EMA 均线，并点亮强趋势 K、反转 K、两 K 反转、外包 K 与 ii/ioi 突破模式。',
    unlockBullets: [
      '全程配备 20 EMA / 200 EMA 自由开关，从第一根 K 线建立均线空间感',
      '10 大经典日内与 20 年日线战场全部直达（SPX / NDX / 黄金 / 欧美 / BTC）',
      '全量开放历史数据模拟交易、24 场交互剧场与原创独立六卷（60 篇）',
    ],
  },
  {
    realm: 2,
    badge: '二境',
    name: '辨势 · Always In 与市场周期',
    subtitle: '一眼分辨突破、紧通道、宽通道、震荡区间与铁丝网停手区，不在错的环境做错的事',
    requiredHours: 5,
    budgetHours: 7,
    hourRangeLabel: '第 6–12 小时',
    requiredScore: 120,
    mentorDirective: '每换一段走势先问两件事：此刻 Always In 是多是空？现在是脉冲、通道还是铁丝网？',
    mentorLetter:
      '进入第二境「辨势」（第 6–12 小时）。同一根漂亮的反转 K，在紧通道里是逆势冒险，在震荡区间边界却可能是高赔率线索。现在点亮市场周期背景带、Always In 翻转、微型通道首破与铁丝网停手提示。',
    unlockBullets: [
      '点亮 Always In 翻转、多空脉冲、微通道首破与铁丝网停手区',
      '配合模拟「左侧关注区间」标尺，直观对照趋势通道与震荡箱体',
      '实盘影院可开启「先判断」，在计划和观望节点对照规则',
    ],
  },
  {
    realm: 3,
    badge: '三境',
    name: '数浪 · 回调计数、20GB 与缺口',
    subtitle: '掌握 H1/H2 与 L1/L2 两段式回调节奏，验真突破跟进与 20 EMA 缺口结构',
    requiredHours: 12,
    budgetHours: 9,
    hourRangeLabel: '第 13–21 小时',
    requiredScore: 360,
    mentorDirective: '趋势里的回调多走两段（H2/L2）；强趋势突破后重点盯紧下一根有没有真跟进与测量缺口。',
    mentorLetter:
      '进入第三境「数浪」（第 13–21 小时）。本阶段点亮 Al Brooks 最具辨识度的顺势工具：H1/H2 与 L1/L2 回调计数、20 根均线缺口（20GB）、均线缺口 K（MAG）与突破跟进验真。',
    unlockBullets: [
      '点亮 H1/H2·L1/L2 回调计数、20GB、均线缺口 K 与突破跟进验真',
      '点亮 Brooks 测量缺口与模拟交易突破缺口防守线',
      '在模拟交易中重点精看「均线回调」与「缺口接力」战例',
    ],
  },
  {
    realm: 4,
    badge: '四境',
    name: '猎反 · 陷阱、楔形与 MTR 二次投票',
    subtitle: '看穿谁被套在错误一边，学会等待破趋势线 + 二次测试失败的主要趋势反转',
    requiredHours: 21,
    budgetHours: 10,
    hourRangeLabel: '第 22–31 小时',
    requiredScore: 750,
    mentorDirective: '逆势尝试可能只带来一段回调。牢记 MTR 两次投票：先破趋势线，再等二次测试失败。',
    mentorLetter:
      '进入第四境「猎反」（第 22–31 小时）。画布正式点亮波段结构（HH/HL/LH/LL）、双顶双底、楔形三推、高潮衰竭、自动趋势线、等距运动目标 MM、失败突破陷阱与 MTR 顶部/底部。',
    unlockBullets: [
      '点亮失败突破陷阱、双顶双底、楔形三推、高潮衰竭与 MTR 二次投票',
      '点亮自动趋势线与等距运动（MM）目标投影',
      '在模拟交易足迹中专题回看「多等 1–2 根确认」与「躲过陷阱」',
    ],
  },
  {
    realm: 5,
    badge: '五境',
    name: '透视 · ICT ↔ Brooks 同图对照',
    subtitle: '同一张活 K 线图一键对照两派语言：祛除玄学，把有效结构收归同一框架',
    requiredHours: 31,
    budgetHours: 9,
    hourRangeLabel: '第 32–40 小时',
    requiredScore: 1250,
    mentorDirective: '开启「ICT 滤镜」，在同一根 K 线上体会：扫流动性后是否收回？FVG 是否具备测量条件？MSS 后的跟进足以改变持仓方向吗？',
    mentorLetter:
      '进入第五境「透视」（第 32–40 小时）。打牢纯正 Al Brooks 地基后，再叠加 ICT 对照视角不会混淆概念：只保留可检验结构（扫流动性、FVG、位移 MSS），并用实盘统计保持清醒。',
    unlockBullets: [
      '解锁「ICT 同图双语滤镜」实时叠加开关',
      '点亮 BSL/SSL 扫流动性、未回补 FVG 区域与位移 MSS 结构',
      '把 ICT 常见形态与 Brooks 价格行为第一性原理收归同一画布',
    ],
  },
  {
    realm: 6,
    badge: '六境',
    name: '方程 · 交易者方程与 48h 收官',
    subtitle: '最后 8 小时将全套方法收束为冷静的交易者方程：止损单还是限价单、空间够不够、在哪认错',
    requiredHours: 40,
    budgetHours: 8,
    hourRangeLabel: '第 41–48 小时',
    requiredScore: 1800,
    mentorDirective: '不追求单笔输赢，只守护正期望方程：40% 胜率配 ≥ 2R，60% 胜率顺势拿一段，铁丝网里坦然空仓。',
    mentorLetter:
      '欢迎进入终境「方程」（第 41–48 小时收官阶段）。全部 10 大经典日内与 20 年日线实盘战场、历史行情模拟案例、26 类 PA+ICT 结构与尊享黑金皮肤已完整开放。完成最后 8 小时沉浸复盘，即可圆满收官 48 小时精修。',
    unlockBullets: [
      '解锁「交易者方程」与止损单/限价单执行校准',
      '点亮前日高低开（PDH/PDL/Open）日内磁力位交互',
      '解锁「尊享黑金 Sovereign」皮肤与 48 小时盘感结业凭证',
    ],
  },
];

export interface MuscleScoreBreakdown {
  total: number;
  fromBars: number;
  fromEvents: number;
  fromReflex: number;
  fromForward: number;
  fromContrast: number;
  fromCases: number;
  fromKCharts: number;
  fromUnits: number;
  fromQuizzes: number;
}

export function computeMuscleScore(p: UserProgressState): MuscleScoreBreakdown {
  const fromBars = Math.round(p.totalBarsWatched * 0.05);
  const fromEvents = Math.round(p.totalEventsStudied * 1.5);
  let rCorrect = 0;
  let rWrong = 0;
  for (const st of Object.values(p.reflexByType)) {
    rCorrect += st.correct;
    rWrong += Math.max(0, st.total - st.correct);
  }
  const fromReflex = rCorrect * 10 + rWrong * 3;
  const fromForward = Math.min(400, (Array.isArray(p.forwardReadings) ? p.forwardReadings.length : 0) * 15);
  const fromContrast = Math.min(500, (Array.isArray(p.contrastRounds) ? p.contrastRounds.length : 0) * 25);
  const fromCases = p.completedCaseIds.length * 6;
  const fromKCharts = p.completedKChartIds.length * 14;
  const fromUnits = p.readUnitIds.length * 10;
  const bankAnswered = Object.keys(p.answeredQuizIds).filter(id => !/^(bd|ht)-/.test(id)).length;
  const fromQuizzes = Math.round(bankAnswered * 2);

  return {
    total: fromBars + fromEvents + fromReflex + fromForward + fromContrast + fromCases + fromKCharts + fromUnits + fromQuizzes,
    fromBars,
    fromEvents,
    fromReflex,
    fromForward,
    fromContrast,
    fromCases,
    fromKCharts,
    fromUnits,
    fromQuizzes,
  };
}

export function computeEarnedRealm(p: UserProgressState): PARealm {
  const hours = (p.totalWatchSec ?? 0) / 3600;
  const score = computeMuscleScore(p).total;
  let earned: PARealm = 1;
  for (const r of REALM_DEFS) {
    if (hours >= r.requiredHours && score >= r.requiredScore) {
      earned = r.realm;
    }
  }
  return Math.max(earned, p.unlockedRealm || 1) as PARealm;
}

export function getEffectiveRealm(p: UserProgressState): PARealm {
  if (p.preferences.sandboxMode) return 6;
  return computeEarnedRealm(p);
}

export function getRealmDef(realm: PARealm): RealmDef {
  return REALM_DEFS.find((r) => r.realm === realm) ?? REALM_DEFS[0];
}

export function isMarketUnlocked(id: MarketBundleId, p: UserProgressState): boolean {
  if (p.preferences.sandboxMode) return true;
  const item = MARKET_CATALOG.find((m) => m.id === id);
  if (!item) return true;
  return getEffectiveRealm(p) >= item.minRealm;
}

export function isIctLensUnlocked(p: UserProgressState): boolean {
  return p.preferences.sandboxMode || computeEarnedRealm(p) >= 5;
}

export function isSovereignUnlocked(p: UserProgressState): boolean {
  return p.preferences.sandboxMode || computeEarnedRealm(p) >= 6;
}

export function formatWatchDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h === 0) return `${m} 分钟`;
  return `${h} 小时 ${m} 分`;
}

export interface ProgressToNextRealm {
  current: RealmDef;
  next: RealmDef | null;
  hoursNow: number;
  scoreNow: number;
  hoursPct: number;
  scorePct: number;
  overallPct: number;
}

export function getProgressToNextRealm(p: UserProgressState): ProgressToNextRealm {
  const earned = computeEarnedRealm(p);
  const current = getRealmDef(earned);
  const next = earned < 6 ? getRealmDef((earned + 1) as PARealm) : null;
  const hoursNow = (p.totalWatchSec ?? 0) / 3600;
  const scoreNow = computeMuscleScore(p).total;
  if (!next) {
    return { current, next: null, hoursNow, scoreNow, hoursPct: 100, scorePct: 100, overallPct: 100 };
  }
  const hSpan = Math.max(0.5, next.requiredHours - current.requiredHours);
  const sSpan = Math.max(50, next.requiredScore - current.requiredScore);
  const hoursPct = Math.max(0, Math.min(100, ((hoursNow - current.requiredHours) / hSpan) * 100));
  const scorePct = Math.max(0, Math.min(100, ((scoreNow - current.requiredScore) / sSpan) * 100));
  return {
    current,
    next,
    hoursNow,
    scoreNow,
    hoursPct,
    scorePct,
    overallPct: Math.min(hoursPct, scorePct),
  };
}

export interface CoreRadarSnapshot {
  core: VaultCoreItem;
  masteryPct: number;
  accuracyPct: number | null;
  attempts: number;
  exposure: number;
  status: 'UNTOUCHED' | 'BLIND_SPOT' | 'BUILDING' | 'SOLID';
}

/**
 * Evaluates mastery across all 39 PA Core Capabilities and surfaces Top Cognitive Blind Spots
 * so the learner can trigger one-tap Targeted Weakness Replay in the Cinema!
 */
export function evaluateCoreRadar(
  allCores: VaultCoreItem[],
  p: UserProgressState,
): {
  items: CoreRadarSnapshot[];
  blindSpots: CoreRadarSnapshot[];
  solidCount: number;
} {
  const items: CoreRadarSnapshot[] = allCores.map((core) => {
    const rec = p.coreMastery[core.id];
    const attempts = rec?.attempts ?? 0;
    const correct = rec?.correct ?? 0;
    const exposure = (rec?.eventsSeen ?? 0) + (rec?.casesDone ?? 0) * 2 + (rec?.kchartsDone ?? 0) * 3;
    const accuracyPct = attempts > 0 ? Math.round((correct / attempts) * 100) : null;

    // Combine accuracy (65%) + real screen exposure volume (35%) into honest 0..100 mastery
    const expScore = Math.min(35, Math.round(exposure * 2.5));
    const accScore = attempts > 0 ? Math.round((correct / attempts) * 65 * Math.min(1, attempts / 6)) : 0;
    const masteryPct = Math.min(100, expScore + accScore);

    let status: CoreRadarSnapshot['status'] = 'UNTOUCHED';
    if (attempts >= 3 && accuracyPct !== null && accuracyPct < 62) {
      status = 'BLIND_SPOT';
    } else if (masteryPct >= 72 && (accuracyPct === null || accuracyPct >= 70)) {
      status = 'SOLID';
    } else if (attempts > 0 || exposure > 0) {
      status = 'BUILDING';
    }

    return { core, masteryPct, accuracyPct, attempts, exposure, status };
  });

  // Prioritize genuine weak spots (tried & missed), then high-priority realm cores with low exposure
  const blindSpots = [...items]
    .filter((x) => x.core.eventKinds.length > 0)
    .sort((a, b) => {
      const aWeak = a.status === 'BLIND_SPOT' ? 0 : 1;
      const bWeak = b.status === 'BLIND_SPOT' ? 0 : 1;
      if (aWeak !== bWeak) return aWeak - bWeak;
      if (a.accuracyPct !== null && b.accuracyPct !== null && a.accuracyPct !== b.accuracyPct) {
        return a.accuracyPct - b.accuracyPct;
      }
      return a.masteryPct - b.masteryPct;
    })
    .slice(0, 4);

  const solidCount = items.filter((x) => x.status === 'SOLID').length;
  return { items, blindSpots, solidCount };
}

export function getWeakestCores(
  allCores: VaultCoreItem[],
  p: UserProgressState,
  limit = 3,
): VaultCoreItem[] {
  return evaluateCoreRadar(allCores, p)
    .blindSpots.slice(0, limit)
    .map((s) => s.core);
}
