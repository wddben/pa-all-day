import {
  MARKET_CATALOG,
  type MarketBundleId,
  type PARealm,
  type UserProgressState,
  type VaultCoreItem,
} from '../types/schema';

export interface RealmDef {
  realm: PARealm;
  badge: string;
  name: string;
  subtitle: string;
  requiredHours: number;
  requiredScore: number;
  mentorDirective: string;
  mentorLetter: string;
  unlockBullets: string[];
}

export const REALM_DEFS: RealmDef[] = [
  {
    realm: 1,
    badge: '一境',
    name: '识 K · 单根语言筑基',
    subtitle: '先静下心看清每一根 K 线的实体强弱、收盘位置、反转 K 五维解剖与内包外包',
    requiredHours: 0,
    requiredScore: 0,
    mentorDirective: '先忘掉复杂形态：盯紧每一根 K 线的收盘位置、实体与影线比例，体会“多空谁赢下了这一根”。',
    mentorLetter:
      '欢迎进入第一境「识 K」。价格行为大厦的地基只有一件事：读懂单根 K 线里的买卖压力。此刻画布已为你屏蔽一切高阶噪音，只点亮强趋势 K、反转 K 实时剖面解剖、两 K 反转与 ii/ioi 突破模式。',
    unlockBullets: [
      '聚焦高清晰度实盘样本：SPX 5m / 20年日线 · 黄金 15m / 20年日线 · BTC 15m / 历史日线',
      '图层点亮：强趋势 K / 反转 K 透明五维解剖 / 两 K 反转 / ii·ioi / 外包 K',
      '全量开放 24 场实盘交互剧场、纯中文动态盲图与点图猎手道场、原创独立六卷（60 篇）',
    ],
  },
  {
    realm: 2,
    badge: '二境',
    name: '辨势 · Always In 与市场周期',
    subtitle: '一眼分辨突破、紧通道、宽通道、震荡区间与铁丝网停手区，不再在错的环境做错的事',
    requiredHours: 3,
    requiredScore: 180,
    mentorDirective: '每换一段走势先问自己两个问题：此刻 Always In 是多是空？现在是脉冲、通道还是铁丝网？',
    mentorLetter:
      '进入第二境「辨势」。同一根漂亮的反转 K，在紧通道里是逆势自杀，在震荡区间边缘却可能是高赔率机会。现在为你点亮 EMA20、市场周期状态带、Always In 翻转、微型通道首破与铁丝网警告。',
    unlockBullets: [
      '点亮 Always In 翻转、多空脉冲、微通道首破与铁丝网停手区',
      '新增 SPX 15m、黄金 5m/1H、BTC 1H 真实行情',
      '盲读微测验新增「Always In 直觉」与「市场周期归类」',
    ],
  },
  {
    realm: 3,
    badge: '三境',
    name: '数浪 · 回调计数、20GB 与缺口',
    subtitle: '掌握 H1–H4 / L1–L4 两段式回调节奏，识别均线缺口与突破跟进真伪',
    requiredHours: 8,
    requiredScore: 480,
    mentorDirective: '趋势里的回调多半是两段式（H2/L2）；强趋势突破后重点盯紧下一根有没有真跟进与测量缺口。',
    mentorLetter:
      '进入第三境「数浪」。这一境为你解锁 Al Brooks 最具辨识度的读图语言：H1/H2 与 L1/L2 回调计数、20 根均线缺口（20GB）、第一根均线缺口 K（MAG）与突破跟进检验。',
    unlockBullets: [
      '点亮 H1/H2·L1/L2 回调计数、20GB、均线缺口 K 与突破跟进检验',
      '点亮 Brooks 测量缺口结构带',
      '开放 SPX 1H、黄金 4H、BTC 5m/4H 与 NDX 15m',
    ],
  },
  {
    realm: 4,
    badge: '四境',
    name: '猎反 · 形态、陷阱与 MTR 两次投票',
    subtitle: '看穿谁被套在错误一边，学会等待趋势线突破 + 极值测试失败的真正主要趋势反转',
    requiredHours: 16,
    requiredScore: 1000,
    mentorDirective: '80% 的趋势反转尝试会失败。牢记 MTR 两次投票：先破趋势线，再等二次测试失败才站到被套者对面。',
    mentorLetter:
      '进入第四境「猎反」。现在画布上正式开放波段高低点（HH/HL/LH/LL）、双顶双底、楔形三推、高潮衰竭、自动趋势线与破线、等距运动目标 MM、失败突破陷阱与 MTR 顶部/底部结构。',
    unlockBullets: [
      '点亮失败突破陷阱、双顶双底、楔形三推、高潮衰竭与 MTR 二次投票',
      '点亮自动趋势线与等距运动（MM）目标投影',
      '开放 NDX 5m/1H、SPX 4H 与 EUR 15m',
    ],
  },
  {
    realm: 5,
    badge: '五境',
    name: '透视 · ICT ↔ Brooks 同图双语滤镜',
    subtitle: '同一张活 K 线图，一键对照两种语言：用实证祛魅，把有效工具收归同一套认知框架',
    requiredHours: 28,
    requiredScore: 1800,
    mentorDirective: '打开顶部「ICT 滤镜」，在同一根 K 线上体会：扫流动性 = 失败突破、FVG = 测量缺口、MSS = Always In 翻转。',
    mentorLetter:
      '进入第五境「透视」。恭喜你打牢了纯正 Al Brooks 地基——现在引入 ICT 对照镜头不再会造成概念混乱。我们只保留可检验的结构工具（扫流动性、FVG、位移 MSS、前日高低点），并在每一幕附上本站真实数据实测结论。',
    unlockBullets: [
      '解锁顶部「ICT 同图双语滤镜」实时叠加开关',
      '点亮 BSL/SSL 扫流动性、未回补 FVG 区域与位移 MSS 事件',
      '新增「ICT ↔ Brooks 双语翻译」盲读反射测验，开放 EUR 5m/1H 与 NDX 4H',
    ],
  },
  {
    realm: 6,
    badge: '六境',
    name: '方程 · 概率直觉与无我盘感',
    subtitle: '将全套 PA + ICT 融会贯通为从容的交易者方程判断：值不值做、止损单还是限价单、前提在哪失效',
    requiredHours: 45,
    requiredScore: 3000,
    mentorDirective: '不追求单笔输赢，只守护正期望方程：40% 胜率配 ≥ 2R，60% 胜率顺势剥头皮，铁丝网里坦然空仓。',
    mentorLetter:
      '你已抵达第六境「方程」。全部 32 组多品种多周期行情、26 类 PA+ICT 实时结构、尊享黑金皮肤与个人 39 项 PA 盘感结业凭证现已完整开放。愿这副冷静的概率之眼陪伴你每一次看图。',
    unlockBullets: [
      '解锁「交易者方程与订单直觉」终极盲读反射',
      '点亮前日高低开（PDH/PDL/Open）日内磁力位测试',
      '解锁「尊享黑金 Sovereign」皮肤与可导出 SVG 盘感结业凭证',
    ],
  },
];

export interface MuscleScoreBreakdown {
  total: number;
  fromBars: number;
  fromEvents: number;
  fromReflex: number;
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
  const fromCases = p.completedCaseIds.length * 6;
  const fromKCharts = p.completedKChartIds.length * 14;
  const fromUnits = p.readUnitIds.length * 10;
  const bankAnswered = Object.keys(p.answeredQuizIds).length;
  const fromQuizzes = Math.round(bankAnswered * 2);

  return {
    total: fromBars + fromEvents + fromReflex + fromCases + fromKCharts + fromUnits + fromQuizzes,
    fromBars,
    fromEvents,
    fromReflex,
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
