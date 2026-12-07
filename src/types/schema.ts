/**
 * PA All Day — Global Frozen Data & Content Schema (v1)
 * -----------------------------------------------------------------------------
 * Shared contract across:
 * 1. Offline causal PA + ICT real-market pipeline (`scripts/build_pa_markets.py`)
 * 2. Offline lossless PA Vault ETL (`scripts/build_pa_vault.py`)
 * 3. 120Hz Cinema Engine, Six-Realm Muscle Memory Progression, and 3 Training Dojos
 */

export type MarketSymbol = 'SPX' | 'NDX' | 'XAU' | 'BTC' | 'ETH' | 'EUR' | 'GBP' | 'JPY';

export type AppViewMode = 'CINEMA' | 'DOJO' | 'THEATER' | 'FLASHCARD' | 'VAULT';

export type TimeframeCode = '5m' | '15m' | '1H' | '4H' | '1D';

export type MarketBundleId =
  | `${Lowercase<MarketSymbol>}_${'5m' | '15m' | '1h' | '4h'}`
  | 'spx_1d'
  | 'ndx_1d'
  | 'xau_1d'
  | 'btc_1d';

export type BgmMode = 'jasmine_symphony' | 'jasmine_guzheng' | 'jasmine_rain' | 'zen_piano';

export type ThemeId = 'obsidian' | 'gallery' | 'paper' | 'sovereign';

export type PlaybackSpeed = 0.25 | 0.5 | 1 | 2 | 4;

export type PARealm = 1 | 2 | 3 | 4 | 5 | 6;

export type BiasDir = 1 | 0 | -1;

/**
 * Strictly causal Al Brooks Market Cycle encoding:
 *  3 = Bull Breakout / Spike (强多突破脉冲)
 *  2 = Tight Bull Channel    (紧多通道)
 *  1 = Broad Bull Channel    (宽多通道)
 *  0 = Trading Range         (震荡区间)
 *  9 = Tight TR / Barbwire   (紧密区间 / 铁丝网停手区)
 * -1 = Broad Bear Channel    (宽空通道)
 * -2 = Tight Bear Channel    (紧空通道)
 * -3 = Bear Breakout / Spike (强空突破脉冲)
 */
export type MarketCycleCode = 3 | 2 | 1 | 0 | 9 | -1 | -2 | -3;

/**
 * Per-bar Brooks candlestick anatomy:
 *  0 = Normal bar
 *  1 = Strong Bull Trend Bar
 * -1 = Strong Bear Trend Bar
 *  2 = Doji
 *  3 = Inside Bar (i)
 *  4 = Consecutive Inside Bars (ii)
 *  5 = Inside-Outside-Inside (ioi)
 *  6 = Outside Bar (o)
 */
export type BarAnatomyCode = 0 | 1 | -1 | 2 | 3 | 4 | 5 | 6;

/** 26 authentic Al Brooks PA + ICT empirical event kinds across 6 Realms */
export type PAEventKind =
  // Realm 1 · 识 K（单根与双根语言）
  | 'STRONG_TREND_BAR'
  | 'REVERSAL_BAR'
  | 'TWO_BAR_REVERSAL'
  | 'II_IOI_MODE'
  | 'OUTSIDE_BAR'
  // Realm 2 · 辨势（Always In 与市场周期）
  | 'ALWAYS_IN_FLIP'
  | 'SPIKE_LAUNCH'
  | 'MICRO_CHANNEL_BREAK'
  | 'TIGHT_TR_BARBWIRE'
  // Realm 3 · 数浪（回调计数、均线缺口与突破跟进）
  | 'H1_L1_PB'
  | 'H2_L2_PB'
  | 'TWENTY_GAP_BARS'
  | 'EMA_GAP_BAR'
  | 'BREAKOUT_FT_OK'
  | 'BREAKOUT_FT_WEAK'
  | 'MEASURING_GAP'
  // Realm 4 · 猎反（形态、磁力、高潮与反转陷阱）
  | 'FAILED_BREAKOUT_TRAP'
  | 'DOUBLE_TOP_BOTTOM'
  | 'WEDGE_THREE_PUSH'
  | 'CLIMAX_EXHAUSTION'
  | 'TRENDLINE_BREAK'
  | 'MTR_SETUP'
  // Realm 5 · 透视（ICT 双语对照滤镜）
  | 'ICT_LIQUIDITY_SWEEP'
  | 'ICT_FVG_RETEST'
  | 'ICT_MSS_DISPLACEMENT'
  // Realm 6 · 方程（日内磁力与概率执行直觉）
  | 'OPENING_MAGNET_TEST';

export interface PAMarketMeta {
  id: MarketBundleId;
  symbol: MarketSymbol;
  displayName: string;
  shortLabel: string;
  timeframe: TimeframeCode;
  tfMinutes: 5 | 15 | 60 | 240 | 1440;
  digits: number;
  tick: number;
  isRth: boolean;
  totalBars: number;
  warmupEndIdx: number;
  firstTime: number; // unix sec UTC
  lastTime: number;  // unix sec UTC
  eventCount: number;
  ictEventCount: number;
  minRealm: PARealm;
}

export interface PAColumnarBars {
  t: number[];           // unix sec UTC
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  ema20: number[];       // strictly causal EMA(20)
  ema200: number[];      // strictly causal EMA(200)
  atr: number[];         // strictly causal SMA(TR, 14)
  barKind: BarAnatomyCode[];
  alwaysIn: BiasDir[];
  regime: MarketCycleCode[];
  hCount: number[];      // causal H1..H4 counter (0 = none)
  lCount: number[];      // causal L1..L4 counter (0 = none)
}

export interface PAEvent {
  id: number;
  barIdx: number;        // anchor bar where pattern occurred
  confirmIdx: number;    // strictly causal confirmation bar (>= barIdx; NEVER shown before confirmIdx!)
  kind: PAEventKind;
  side: BiasDir;
  realm: PARealm;
  coreId: string;        // maps directly to one of the 39 Core PA Capabilities
  price: number;
  anchor: 'above' | 'below';
  shortLabel: string;
  score?: number;        // e.g. 7-point reversal bar score (1..7)
  count?: number;        // e.g. H2/L2 count, 20GB streak, climax #2
  bodyAtr?: number;
  closePos?: number;     // 0..1 (1 = closed at high, 0 = closed at low)
  emaDistAtr?: number;
  ictEquiv?: string;     // concise Brooks <-> ICT translation tag
  auxBars?: number[];    // auxiliary reference bar indices (<= confirmIdx)
  auxPrice?: number;     // auxiliary reference level (breakout/sweep/MM target)
}

export interface PASwingEvent {
  barIdx: number;
  confirmIdx: number;
  price: number;
  isHigh: boolean;
  tag: 'HH' | 'HL' | 'LH' | 'LL' | 'DT' | 'DB';
}

export interface PAFvgZone {
  id: number;
  startIdx: number;
  confirmIdx: number;
  endIdx: number;
  top: number;
  bottom: number;
  side: 1 | -1;
  isMeasuringGap: boolean;
  mitigatedIdx?: number;
}

export interface PATrendline {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  confirmIdx: number;
  endIdx: number;
  brokenIdx?: number;
  side: 1 | -1; // 1 = bull support TL, -1 = bear resistance TL
}

export interface PAMeasuredMove {
  id: number;
  aIdx: number;
  aPx: number;
  bIdx: number;
  bPx: number;
  cIdx: number;
  cPx: number;
  targetPx: number;
  confirmIdx: number;
  endIdx: number;
  side: 1 | -1;
}

export interface PADayMagnet {
  startIdx: number;
  endIdx: number;
  pdh: number;
  pdl: number;
  dayOpen: number;
}

export interface PAMarketBundle {
  schemaVersion: 1 | 2;
  meta: PAMarketMeta;
  bars: PAColumnarBars;
  events: PAEvent[];
  swings: PASwingEvent[];
  fvgs: PAFvgZone[];
  trendlines: PATrendline[];
  measuredMoves: PAMeasuredMove[];
  magnets: PADayMagnet[];
  /** Maps coreId -> event indices in `events[]` for instant Targeted Weakness Replay */
  eventsByCore: Record<string, number[]>;
}

// =============================================================================
// 2. PA Vault Lossless Assets (`public/data/vault/*.json`)
// =============================================================================

export type VaultBookId = 'trends' | 'ranges' | 'reversals' | 'course' | 'ict';

export interface VaultBookMeta {
  id: VaultBookId;
  no: number;
  short: string;
  book: string;
  bookEn: string;
  author: string;
  unitCount: number;
  quizCount: number;
  kchartCount: number;
}

export interface VaultCoreItem {
  id: string;
  name: string;
  desc: string;
  group: string;
  realm: PARealm;
  skillCount: number;
  unitIds: string[];
  caseCount: number;
  kchartCount: number;
  quizCount: number;
  eventKinds: PAEventKind[];
}

export interface VaultCoreGroup {
  group: string;
  cores: VaultCoreItem[];
}

export interface VaultTopic {
  id: string;
  title: string;
  coreLabel: string;
  coreId?: string;
  def: string;
  unitIds: string[];
  caseImgIds: string[];
  kchartIds: string[];
}

export interface VaultUnitIndexItem {
  id: string;
  book: VaultBookId;
  part: string;
  title: string;
  pages?: [number, number];
  mins?: number;
  coreIds: string[];
  kchartCount: number;
  quizCount: number;
  insightCount: number;
  caseCount: number;
  keyLead: string;
}

export interface VaultInsightBlock {
  kind: string; // 展开 / 纠偏 / 升华 / 实战 / 补充 / 对照 / 实测
  title: string;
  body: string;
}

export interface VaultUnitSection {
  heading: string;
  body: string;
  insights: VaultInsightBlock[];
}

export interface VaultUnitFull {
  id: string;
  book: VaultBookId;
  part: string;
  title: string;
  keyTakeaway: string;
  sections: VaultUnitSection[];
  kchartIds: string[];
  quizIds: string[];
  figIds: string[];
  links: string[];
}

export interface KChartMark {
  t: 'hline' | 'line' | 'tag' | 'zone' | 'note';
  p?: number;
  from?: number;
  to?: number;
  a?: [number, number];
  b?: [number, number];
  i?: number;
  text?: string;
  label?: string;
  pos?: 'above' | 'below';
  off?: number;
  color?: string;
  solid?: boolean;
  dash?: boolean;
  extend?: boolean;
  labelBelow?: boolean;
}

export interface KChartStep {
  n: number;
  title: string;
  text: string;
  marks?: KChartMark[];
}

export interface VaultKChart {
  id: string;
  unitId: string;
  unitTitle: string;
  book: VaultBookId;
  coreIds: string[];
  realm: PARealm;
  title: string;
  ema: number | false;
  emaSeed?: number;
  bars: [number, number, number, number][]; // [O, H, L, C]
  steps: KChartStep[];
}

export interface VaultCaseFlashcard {
  id: string;
  img: string;          // maps to media/enc/<imgId>m.webp (blind) & media/enc/<imgId>.webp (reveal)
  encTitle: string;     // Brooks official English title
  unitId: string;
  unitTitle: string;
  book: VaultBookId;
  coreId: string;
  skillId: string;
  realm: PARealm;
  q: string;
  o: string[];
  a: number;
  f: string;
}

export interface VaultConceptCard {
  id: string;
  zh: string;
  en: string;
  def: string;
  unitId: string;
  book: VaultBookId;
  coreId: string;
  realm: PARealm;
}

export interface VaultQuizQuestion {
  id: string;
  unitId: string;
  book: VaultBookId;
  coreId: string;
  skillId: string;
  q: string;
  o: string[];
  a: number;
  f: string;
  img?: string;
}

export interface VaultGlossaryItem {
  a: string;
  en: string;
  zh: string;
  d: string;
}

export interface VaultCatalog {
  generatedAt: string;
  stats: {
    books: number;
    units: number;
    cores: number;
    topics: number;
    kcharts: number;
    cases: number;
    cards: number;
    quizzes: number;
    glossary: number;
    insights: number;
  };
  books: VaultBookMeta[];
  coreGroups: VaultCoreGroup[];
  topics: VaultTopic[];
  units: VaultUnitIndexItem[];
  glossary: VaultGlossaryItem[];
}

// =============================================================================
// 3. Reflex Micro-Quizzes & 39-Core Muscle Memory State (NO Money / NO PnL)
// =============================================================================

export type ReflexQuizKind =
  | 'ALWAYS_IN'
  | 'MARKET_CYCLE'
  | 'SIGNAL_QUALITY'
  | 'PATTERN_COUNT'
  | 'ICT_TRANSLATE'
  | 'TRADERS_EQUATION';

export interface ReflexOption {
  id: string;
  label: string;
  shortHint?: string;
  tone?: 'bull' | 'bear' | 'accent' | 'neutral';
}

export interface ActiveReflexPrompt {
  key: string;
  kind: ReflexQuizKind;
  kindLabel: string;
  coreId: string;
  realm: PARealm;
  barIdx: number;
  promptText: string;
  options: ReflexOption[];
  expectedOptionId: string;
  explanation: string;
  keyTakeaway: string;
  /** Probabilistic lean summary (e.g. "约 60% 偏向多方延续 · 40% 横盘消化") */
  probLean?: string;
  /** Genuine opposing-side argument so learners absorb non-binary PA probability */
  counterCase?: string;
  /** Concrete cue to observe on the next 1–3 real candles upon resuming playback */
  watchNextHint?: string;
  event?: PAEvent;
}

export interface CoreMasteryRecord {
  attempts: number;
  correct: number;
  eventsSeen: number;
  casesDone: number;
  kchartsDone: number;
  lastPracticedAt: number;
}

export interface ReflexTypeStats {
  total: number;
  correct: number;
}

export interface BookmarkItem {
  id: string;
  kind: 'CINEMA_EVENT' | 'KCHART' | 'CASE' | 'UNIT';
  title: string;
  subtitle: string;
  coreId?: string;
  bundleId?: MarketBundleId;
  barIdx?: number;
  targetId?: string;
  createdAt: number;
}

export interface SRSRecord {
  /** Ladder step: 0 = new/reset, 1..5 -> [1, 3, 7, 16, 35] days */
  level: number;
  reviews: number;
  dueAt: number; // epoch ms (0 if graduated)
  lastRating: 0 | 1 | 2; // 0=没想起来, 1=有点模糊, 2=清楚记得
  graduated?: boolean;
  lastAt: number;
}

export interface DailyPracticeEntry {
  bars: number;
  quizzes: number;
  cases: number;
  cards: number;
  blitz: number;
  intuition: number;
  watchSec: number;
}

export interface IntuitionPulseStats {
  total: number;
  aligned: number;
  streak: number;
  bestStreak: number;
}

export interface BlitzStats {
  rounds: number;
  totalCards: number;
  totalCorrect: number;
  bestAvgMs: number;
  bestScore: number;
  /** Calm confidence calibration metrics (knowing what you actually know!) */
  highConfTotal?: number;
  highConfCorrect?: number;
  lowConfTotal?: number;
  lowConfCorrect?: number;
}

// =============================================================================
// 3B. Self-Contained Original Six-Volume PA + ICT Curriculum (Book- & Video-Free)
// =============================================================================

export type OriginalVolumeId = 'vol1' | 'vol2' | 'vol3' | 'vol4' | 'vol5' | 'vol6';

export interface OriginalChapterFigure {
  /** Legacy fallback path (optional in v4; liveChart takes full precedence) */
  imgPath?: string;
  blindPath?: string;
  caption: string;
  walkthrough: string;
  /** v4.0 100% Pure-Chinese interactive real-market chart payload */
  liveChart?: V4LiveChartSlice;
}

// =============================================================================
// 3C. v4.0 100% Chinese-Native Real-Market Interactive Studio Schemas
// =============================================================================

export interface V4ChartMark {
  t: 'hline' | 'line' | 'tag' | 'zone' | 'box' | 'arrow';
  /** 1-based bar index inside the local `bars` slice */
  i?: number;
  from?: number;
  to?: number;
  p?: number;
  p2?: number;
  a?: [number, number]; // [1-based barIdx, price]
  b?: [number, number];
  text?: string;
  label?: string;
  pos?: 'above' | 'below';
  tone?: 'bull' | 'bear' | 'accent' | 'ict' | 'muted' | 'ink';
  dash?: boolean;
  extend?: boolean;
  labelBelow?: boolean;
}

export interface V4LiveChartSlice {
  bundleId: MarketBundleId;
  symbolLabel: string; // e.g. "标普 500 · 5m"
  dateRange: string;   // e.g. "2024-11-14"
  digits: number;
  /** Compact [O, H, L, C] tuples from real market data */
  bars: [number, number, number, number][];
  /** Precomputed strictly causal EMA20 aligned 1:1 with bars */
  ema20: number[];
  /** Decision/cut index (1-based) where blind mode pauses before revealing aftermath */
  focusIdx: number;
  /** Marks visible BEFORE reveal (e.g. context trendline / magnet) */
  preMarks: V4ChartMark[];
  /** Marks revealed AFTER playback / decision */
  postMarks: V4ChartMark[];
  /** Optional headline tag shown on chart */
  badge?: string;
}

export interface V4TheaterCheckpoint {
  prompt: string;
  options: string[];
  correctIdx: number;
  feedback: string;
}

export interface V4TheaterAct {
  /** 1-based bar index to animate smoothly up to */
  endBar: number;
  stageTag: string;
  title: string;
  narration: string;
  keyInsight: string;
  marks: V4ChartMark[];
  checkpoint?: V4TheaterCheckpoint;
}

export interface V4TheaterEpisode {
  id: string;
  episodeNo: number;
  realm: PARealm;
  coreId: string;
  chapterId: string; // Direct link to Original Six Volumes e.g. "v1-04"
  bundleId: MarketBundleId;
  symbolLabel: string;
  dateLabel: string;
  digits: number;
  title: string;
  subtitle: string;
  introBrief: string;
  tags: string[];
  bars: [number, number, number, number][];
  ema20: number[];
  acts: V4TheaterAct[];
  epilogue: string;
}

export interface V4BlindDrill {
  id: string;
  realm: PARealm;
  coreId: string;
  coreName: string;
  chapterId: string;
  eventKind: PAEventKind;
  bundleId: MarketBundleId;
  symbolLabel: string;
  dateLabel: string;
  digits: number;
  /** Total bars = context (26..34) + aftermath (14..18) */
  bars: [number, number, number, number][];
  ema20: number[];
  /** 1-based bar index where blind decision freezes */
  cutIdx: number;
  /** Context reference lines visible before answering (no spoilers!) */
  contextMarks: V4ChartMark[];
  /** Rich Chinese overlays shown during & after dynamic aftermath replay */
  revealMarks: V4ChartMark[];
  prompt: string;
  options: string[];
  correctIdx: number;
  explanation: string;
  takeaway: string;
}

export interface V4ClickHunterDrill {
  id: string;
  realm: PARealm;
  coreId: string;
  coreName: string;
  chapterId: string;
  eventKind: PAEventKind;
  bundleId: MarketBundleId;
  symbolLabel: string;
  dateLabel: string;
  digits: number;
  bars: [number, number, number, number][];
  ema20: number[];
  /** Valid 1-based bar indices accepted as correct target (e.g. [24] or [23, 24] for 2-bar patterns) */
  targetBars: number[];
  /** Primary canonical target bar for highlight */
  primaryBar: number;
  /** Bars shown during hunt (before reveal); remaining bars play out after! */
  huntEndBar: number;
  prompt: string;
  hint: string;
  revealMarks: V4ChartMark[];
  explanation: string;
}

export interface V4ConceptCard {
  id: string;
  realm: PARealm;
  coreId: string;
  coreName: string;
  chapterId: string;
  chapterTitle: string;
  frontPrompt: string;
  termLabel: string;
  backCore: string;
  pitfall: string;
}

export interface OriginalChapterSection {
  heading: string;
  paragraphs: string[];
  callout?: {
    kind: '边界与例外' | '常见误读' | '实盘观察' | '概率视角' | 'ICT 对照';
    title: string;
    body: string;
  };
  figure?: OriginalChapterFigure;
}

export interface OriginalChapterQuestion {
  id: string;
  q: string;
  o: string[];
  a: number;
  f: string;
  coreId: string;
}

export interface OriginalChapter {
  id: string;              // e.g. "v1-01" .. "v6-10"
  volume: OriginalVolumeId;
  order: number;           // 1..60
  realm: PARealm;
  title: string;
  subtitle: string;
  coreIds: string[];
  readingMins: number;
  coreAnchor: string;      // 1-2 sentence distilled anchor (calm, non-hype)
  sections: OriginalChapterSection[];
  practiceExercise: string; // concrete self-contained chart drill on this app
  takeaways: string[];
  kchartIds: string[];     // verified ids in public/data/vault/kcharts.json
  questions: OriginalChapterQuestion[];
}

export interface OriginalVolumeMeta {
  id: OriginalVolumeId;
  no: number;
  realm: PARealm;
  short: string;
  title: string;
  subtitle: string;
  chapterCount: number;
}

export interface OriginalCurriculumIndex {
  generatedAt: string;
  totalChapters: number;
  totalChars: number;
  volumes: OriginalVolumeMeta[];
  chapters: {
    id: string;
    volume: OriginalVolumeId;
    order: number;
    realm: PARealm;
    title: string;
    subtitle: string;
    coreIds: string[];
    readingMins: number;
    coreAnchor: string;
    kchartCount: number;
    questionCount: number;
    figureCount: number;
  }[];
}

export interface UserPreferences {
  speed: PlaybackSpeed;
  smartDirector: boolean;
  liveTickSim: boolean;
  showEma20: boolean;
  showEma200: boolean;
  showOverlays: boolean;
  showBubbles: boolean;
  showSubtitles: boolean;
  ictLensEnabled: boolean;
  blindMode: boolean;
  quizEnabled: boolean;
  quizAutoRevealSec: 0 | 8 | 12;
  ttsEnabled: boolean;
  ttsVoiceName: string;
  soundEnabled: boolean;
  focusChart: boolean;
  sandboxMode: boolean; // false = Six-Realm focused progression; true = all realms unlocked freely
}

export interface UserProgressState {
  version: 1;
  theme: ThemeId;
  lastBundleId: MarketBundleId;
  lastCursorByBundle: Partial<Record<MarketBundleId, number>>;
  unlockedRealm: PARealm;
  seenCelebrations: string[];
  totalWatchSec: number;
  totalBarsWatched: number;
  totalEventsStudied: number;
  blindBoxRuns: number;
  reflexStreak: number;
  bestReflexStreak: number;
  reflexByType: Record<ReflexQuizKind, ReflexTypeStats>;
  coreMastery: Record<string, CoreMasteryRecord>;
  completedKChartIds: string[];
  completedCaseIds: string[];
  masteredCardIds: string[];
  readUnitIds: string[];
  answeredQuizIds: Record<string, boolean>; // quizId -> last correct
  bookmarks: BookmarkItem[];
  /** Ebbinghaus SRS schedules (1 / 3 / 7 / 16 / 35 days) */
  srsCards: Record<string, SRSRecord>;
  srsCases: Record<string, SRSRecord>;
  /** Daily practice heatmap keyed by YYYY-MM-DD */
  dailyLog: Record<string, DailyPracticeEntry>;
  /** Real-time 5-bar causal intuition voting tracker (pure probability feel, NO PnL!) */
  intuitionStats: IntuitionPulseStats;
  /** 60s Blitz pattern-reflex records */
  blitzStats: BlitzStats;
  preferences: UserPreferences;
}

// =============================================================================
// 4. Static Market Catalog (32 Real-Market PA Bundles across 8 Global Assets)
// =============================================================================

export interface MarketCatalogItem {
  id: MarketBundleId;
  symbol: MarketSymbol;
  assetClass: '历史日线' | '股指' | '贵金属' | '加密' | '外汇';
  displayName: string;
  shortLabel: string;
  timeframe: TimeframeCode;
  tfMinutes: 5 | 15 | 60 | 240 | 1440;
  minRealm: PARealm;
  characterNote: string;
}

export const MARKET_CATALOG: MarketCatalogItem[] = [
  // 20-Year Historic Daily Chronicles (with live Historical News Telegraph!)
  { id: 'spx_1d', symbol: 'SPX', assetClass: '历史日线', displayName: '标普 500 · 20年日线', shortLabel: 'SPX 20年日线', timeframe: '1D', tfMinutes: 1440, minRealm: 1, characterNote: '2006–2026 完整二十年日线编年史：次贷危机、熔断、加息熊市与 AI 牛市，同步触发历史财经电报' },
  { id: 'xau_1d', symbol: 'XAU', assetClass: '历史日线', displayName: '现货黄金 · 20年日线', shortLabel: '黄金 20年日线', timeframe: '1D', tfMinutes: 1440, minRealm: 1, characterNote: '横跨二十年黄金大周期：首破千关、十年大区间与历史新高主升浪，配同步财经电报' },
  { id: 'btc_1d', symbol: 'BTC', assetClass: '历史日线', displayName: '比特币 · 历史日线', shortLabel: 'BTC 历史日线', timeframe: '1D', tfMinutes: 1440, minRealm: 1, characterNote: '加密市场完整牛熊编年史：减半脉冲、暴雷清算、ETF 获批与抛物线高潮全景复盘' },
  { id: 'ndx_1d', symbol: 'NDX', assetClass: '历史日线', displayName: '纳指 100 · 20年日线', shortLabel: 'NDX 20年日线', timeframe: '1D', tfMinutes: 1440, minRealm: 2, characterNote: '科技成长指数二十年长卷：高弹性单边趋势、深度回撤与宏观冲击下的价格行为' },

  // Brooks Home Market: SPX (标普 500)
  { id: 'spx_5m', symbol: 'SPX', assetClass: '股指', displayName: '标普 500 · 5m', shortLabel: 'SPX 5m', timeframe: '5m', tfMinutes: 5, minRealm: 1, characterNote: 'Al Brooks 价格行为最经典主场周期，开盘形态与双边博弈最纯正' },
  { id: 'spx_15m', symbol: 'SPX', assetClass: '股指', displayName: '标普 500 · 15m', shortLabel: 'SPX 15m', timeframe: '15m', tfMinutes: 15, minRealm: 2, characterNote: '过滤 5m 微小噪音，观察通道结构与 ICT 15m 风向标高低点' },
  { id: 'spx_1h', symbol: 'SPX', assetClass: '股指', displayName: '标普 500 · 1H', shortLabel: 'SPX 1H', timeframe: '1H', tfMinutes: 60, minRealm: 3, characterNote: '跨日大波段结构，清晰呈现均线缺口、等距运动与多日区间' },
  { id: 'spx_4h', symbol: 'SPX', assetClass: '股指', displayName: '标普 500 · 4H', shortLabel: 'SPX 4H', timeframe: '4H', tfMinutes: 240, minRealm: 4, characterNote: '高信噪比大周期结构，看清主要趋势反转（MTR）全貌' },

  // ICT Home Market: NDX (纳指 100)
  { id: 'ndx_5m', symbol: 'NDX', assetClass: '股指', displayName: '纳指 100 · 5m', shortLabel: 'NDX 5m', timeframe: '5m', tfMinutes: 5, minRealm: 4, characterNote: 'ICT 2022 模型主场，高波动下的位移、FVG 与三推楔形对照样本' },
  { id: 'ndx_15m', symbol: 'NDX', assetClass: '股指', displayName: '纳指 100 · 15m', shortLabel: 'NDX 15m', timeframe: '15m', tfMinutes: 15, minRealm: 3, characterNote: '科技股动量显著，观察突破跟进与第二段陷阱' },
  { id: 'ndx_1h', symbol: 'NDX', assetClass: '股指', displayName: '纳指 100 · 1H', shortLabel: 'NDX 1H', timeframe: '1H', tfMinutes: 60, minRealm: 4, characterNote: '大波段与深回撤并存，辨析宽通道与震荡区间边界' },
  { id: 'ndx_4h', symbol: 'NDX', assetClass: '股指', displayName: '纳指 100 · 4H', shortLabel: 'NDX 4H', timeframe: '4H', tfMinutes: 240, minRealm: 5, characterNote: '跨月趋势与重要磁力位测试' },

  // Precious Metals: XAU (黄金)
  { id: 'xau_5m', symbol: 'XAU', assetClass: '贵金属', displayName: '现货黄金 · 5m', shortLabel: '黄金 5m', timeframe: '5m', tfMinutes: 5, minRealm: 2, characterNote: '欧盘与美盘时段流动性充沛，脉冲-通道与扫止损教科书' },
  { id: 'xau_15m', symbol: 'XAU', assetClass: '贵金属', displayName: '现货黄金 · 15m', shortLabel: '黄金 15m', timeframe: '15m', tfMinutes: 15, minRealm: 1, characterNote: '节奏舒展、实体饱满，最适合建立单 K 强弱与 H2 回调肌肉记忆' },
  { id: 'xau_1h', symbol: 'XAU', assetClass: '贵金属', displayName: '现货黄金 · 1H', shortLabel: '黄金 1H', timeframe: '1H', tfMinutes: 60, minRealm: 2, characterNote: '趋势延展性强，极易观察 20GB、测量缺口与楔形高潮' },
  { id: 'xau_4h', symbol: 'XAU', assetClass: '贵金属', displayName: '现货黄金 · 4H', shortLabel: '黄金 4H', timeframe: '4H', tfMinutes: 240, minRealm: 3, characterNote: '宏观波段大结构，锻炼持仓定力与大周期交易者方程直觉' },

  // Crypto: BTC & ETH
  { id: 'btc_5m', symbol: 'BTC', assetClass: '加密', displayName: '比特币 · 5m', shortLabel: 'BTC 5m', timeframe: '5m', tfMinutes: 5, minRealm: 3, characterNote: '24/7 高弹性行情，频繁上演假突破插针与连环空头回补' },
  { id: 'btc_15m', symbol: 'BTC', assetClass: '加密', displayName: '比特币 · 15m', shortLabel: 'BTC 15m', timeframe: '15m', tfMinutes: 15, minRealm: 1, characterNote: '高动能脉冲与深回调交替，极佳的 Always In 翻转练兵场' },
  { id: 'btc_1h', symbol: 'BTC', assetClass: '加密', displayName: '比特币 · 1H', shortLabel: 'BTC 1H', timeframe: '1H', tfMinutes: 60, minRealm: 2, characterNote: '加密趋势大浪最清晰周期，检验顺势与逆势证据预算' },
  { id: 'btc_4h', symbol: 'BTC', assetClass: '加密', displayName: '比特币 · 4H', shortLabel: 'BTC 4H', timeframe: '4H', tfMinutes: 240, minRealm: 3, characterNote: '经典多空周期演替，从紧通道到高潮反转一目了然' },

  { id: 'eth_5m', symbol: 'ETH', assetClass: '加密', displayName: '以太坊 · 5m', shortLabel: 'ETH 5m', timeframe: '5m', tfMinutes: 5, minRealm: 3, characterNote: '比 BTC 更锋利的脉冲与深回撤，锻炼第二段陷阱与扫损识别' },
  { id: 'eth_15m', symbol: 'ETH', assetClass: '加密', displayName: '以太坊 · 15m', shortLabel: 'ETH 15m', timeframe: '15m', tfMinutes: 15, minRealm: 2, characterNote: '极佳的高潮反转与急促假突破样本，磨砺逆势冷静度' },
  { id: 'eth_1h', symbol: 'ETH', assetClass: '加密', displayName: '以太坊 · 1H', shortLabel: 'ETH 1H', timeframe: '1H', tfMinutes: 60, minRealm: 3, characterNote: '大型区间突破与宽通道拉锯，验证 80% 突破失败律' },
  { id: 'eth_4h', symbol: 'ETH', assetClass: '加密', displayName: '以太坊 · 4H', shortLabel: 'ETH 4H', timeframe: '4H', tfMinutes: 240, minRealm: 4, characterNote: '跨周大波段趋势反转与多头/空头旗形演练' },

  // Major FX: EUR, GBP, JPY
  { id: 'eur_5m', symbol: 'EUR', assetClass: '外汇', displayName: '欧元/美元 · 5m', shortLabel: 'EUR 5m', timeframe: '5m', tfMinutes: 5, minRealm: 5, characterNote: '伦敦/纽约时段典型外汇区间，验证 ICT 伦敦高低点扫荡实测' },
  { id: 'eur_15m', symbol: 'EUR', assetClass: '外汇', displayName: '欧元/美元 · 15m', shortLabel: 'EUR 15m', timeframe: '15m', tfMinutes: 15, minRealm: 4, characterNote: '高比例区间震荡，专治区间手痒追突破，锤炼限价单直觉' },
  { id: 'eur_1h', symbol: 'EUR', assetClass: '外汇', displayName: '欧元/美元 · 1H', shortLabel: 'EUR 1H', timeframe: '1H', tfMinutes: 60, minRealm: 5, characterNote: '温和通道与反复回测，观察双顶双底与铁丝网停手区' },
  { id: 'eur_4h', symbol: 'EUR', assetClass: '外汇', displayName: '欧元/美元 · 4H', shortLabel: 'EUR 4H', timeframe: '4H', tfMinutes: 240, minRealm: 6, characterNote: '外汇大周期震荡与趋势转换全景样本' },

  { id: 'gbp_5m', symbol: 'GBP', assetClass: '外汇', displayName: '英镑/美元 · 5m', shortLabel: 'GBP 5m', timeframe: '5m', tfMinutes: 5, minRealm: 5, characterNote: '“欧盘扫荡之王”：长影线猎杀流动性与快速反拉教科书' },
  { id: 'gbp_15m', symbol: 'GBP', assetClass: '外汇', displayName: '英镑/美元 · 15m', shortLabel: 'GBP 15m', timeframe: '15m', tfMinutes: 15, minRealm: 4, characterNote: '波幅大于欧美，清晰呈现楔形反转与均线回测二次确认' },
  { id: 'gbp_1h', symbol: 'GBP', assetClass: '外汇', displayName: '英镑/美元 · 1H', shortLabel: 'GBP 1H', timeframe: '1H', tfMinutes: 60, minRealm: 5, characterNote: '宽通道与区间边界高赔率假突破频发' },
  { id: 'gbp_4h', symbol: 'GBP', assetClass: '外汇', displayName: '英镑/美元 · 4H', shortLabel: 'GBP 4H', timeframe: '4H', tfMinutes: 240, minRealm: 6, characterNote: '外汇波段大结构与等距目标（MM）精准验证' },

  { id: 'jpy_5m', symbol: 'JPY', assetClass: '外汇', displayName: '美元/日元 · 5m', shortLabel: 'JPY 5m', timeframe: '5m', tfMinutes: 5, minRealm: 4, characterNote: '外汇中趋势最流畅品种之一，常见紧密通道与 20GB 连发' },
  { id: 'jpy_15m', symbol: 'JPY', assetClass: '外汇', displayName: '美元/日元 · 15m', shortLabel: 'JPY 15m', timeframe: '15m', tfMinutes: 15, minRealm: 3, characterNote: '顺势脉冲延展极佳，最能体会“紧通道严禁逆势摸顶抄底”' },
  { id: 'jpy_1h', symbol: 'JPY', assetClass: '外汇', displayName: '美元/日元 · 1H', shortLabel: 'JPY 1H', timeframe: '1H', tfMinutes: 60, minRealm: 4, characterNote: '日美利差驱动的经典单边通道与深回调测试' },
  { id: 'jpy_4h', symbol: 'JPY', assetClass: '外汇', displayName: '美元/日元 · 4H', shortLabel: 'JPY 4H', timeframe: '4H', tfMinutes: 240, minRealm: 5, characterNote: '宏观趋势与高潮衰竭的典型实盘样本' },
];
