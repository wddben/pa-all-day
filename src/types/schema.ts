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

export type MasterSetupKind =
  | 'BO_PULLBACK'
  | 'EMA_BOUNCE'
  | 'M2B_PB'
  | 'M2S_PB'
  | 'H1_L1_SCALP'
  | 'GAP_HOLD'
  | 'BO_FOLLOW_THROUGH'
  | 'MICRO_CH_PB'
  | 'TWENTY_GB'
  | 'II_BREAKOUT'
  | 'TR_EDGE_BLSHS'
  | 'TWO_BAR_REV'
  | 'WEDGE_REV'
  | 'DB_DT_TEST'
  | 'MTR_REVERSAL';

export function mapMasterSetupToCoreId(setup: MasterSetupKind): string {
  switch (setup) {
    case 'BO_PULLBACK':
    case 'BO_FOLLOW_THROUGH':
      return 'breakouts';
    case 'EMA_BOUNCE':
    case 'TWENTY_GB':
      return 'ema';
    case 'M2B_PB':
    case 'M2S_PB':
      return 'pullbacks';
    case 'MICRO_CH_PB':
      return 'channels';
    case 'GAP_HOLD':
      return 'gaps';
    case 'II_BREAKOUT':
      return 'triangles';
    case 'TWO_BAR_REV':
      return 'signal-bars';
    case 'WEDGE_REV':
      return 'wedges';
    case 'DB_DT_TEST':
      return 'tests';
    case 'MTR_REVERSAL':
      return 'reversals';
    case 'TR_EDGE_BLSHS':
      return 'ranges';
    case 'H1_L1_SCALP':
      return 'pullbacks';
    default:
      return 'bar-count';
  }
}

export interface MasterFocusZone {
  id: number;
  startIdx: number;
  endIdx: number;
  activeUntilIdx: number;
  highPx: number;
  lowPx: number;
  kind: 'TREND_UP' | 'TREND_DOWN' | 'CHANNEL_UP' | 'CHANNEL_DOWN' | 'RANGE' | 'BARBWIRE';
  label: string;
  note: string;
  criteria?: string[];
  gapLevel?: number;
  gapIdx?: number;
}

export interface MasterGapLine {
  id: number;
  createdIdx: number;
  refIdx: number;
  level: number;
  bodyLevel: number;
  side: 1 | -1;
  closedIdx: number | null;
  bodyClosedIdx: number | null;
}

export interface MasterSkippedNote {
  id: number;
  signalIdx: number;
  resolvedIdx: number;
  side: 1 | -1;
  setupLabel: string;
  price: number;
  reasonTag: string;
  hesitateNote: string;
  passNote: string;
}

export interface MasterTrade {
  id: number;
  setup: MasterSetupKind;
  setupLabel: string;
  tradeStyle?: 'SCALP' | 'SWING';
  side: 1 | -1;
  orderStyle: 'STOP' | 'LIMIT' | 'DIRECT_CLOSE' | 'WAIT_CONFIRM';
  waitBars: 0 | 1 | 2;
  signalIdx: number;
  entryIdx: number;
  exitIdx: number;
  entryPx: number;
  stopPx: number;
  targetPx: number;
  exitPx: number;
  rMult: number;
  outcome: 'TARGET_HIT' | 'TRAIL_WIN' | 'STOP_LOSS' | 'PREMISE_EXIT' | 'TIME_EXIT' | 'BE';
  focusRange: {
    startIdx: number;
    endIdx: number;
    highPx: number;
    lowPx: number;
    kind: 'TREND' | 'CHANNEL' | 'RANGE' | 'WEDGE';
    label: string;
    criteria?: string[];
  };
  gapAnchor?: { idx: number; price: number };
  trailEvent?: { idx: number; newStopPx: number; note: string };
  midHoldEvent?: { idx: number; note: string };
  tp1Px?: number;
  tp1Basis?: string;
  mmGuide?: {
    aIdx: number;
    aPx: number;
    bIdx: number;
    bPx: number;
    cIdx: number;
    cPx: number;
    dPx: number;
    label: string;
    mode?: 'SYMMETRY_50_100' | 'LEG1_LEG2';
    mmKind?: 'GAP_MM' | 'BOX_MM' | 'SPIKE_MM' | 'LEG1_LEG2' | 'DTDB_MM';
  };
  targetReacted?: boolean;
  /** True when intrabar OHLC ordering between entry, stop, and target is unresolved (settled conservatively). */
  ambiguous?: boolean;
  scaleOutEvent?: {
    idx: number;
    price: number;
    pct: number;
    closeSize: number;
    lockedR: number;
    newStopPx: number;
    basis: string;
    note: string;
  };
  addOnEvent?: {
    idx: number;
    price: number;
    addSize: number;
    newStopPx: number;
    basis: string;
    note: string;
  };
  stalkNote: string;
  entryNote: string;
  reviewNote: string;
  reasons: string[];
  entryBasis?: string;
  entryReason?: string;
  stopBasis?: string;
  stopReason?: string;
  targetBasis?: string;
  targetReason?: string;
  exitBasis?: string;
}

/** Signal-bar information. Resolution belongs to a later candle. */
export interface OrderPlan {
  signalIdx: number;
  validUntil: number;
  setup: MasterSetupKind;
  setupLabel: string;
  side: 1 | -1;
  orderStyle: 'STOP' | 'LIMIT';
  plannedEntry: number;
  stopPx: number;
  targetPx: number;
  stalkNote?: string;
  reasons?: string[];
}

export interface BarPlanOption {
  label: string;
  side: 1 | -1;
  style: 'STOP' | 'LIMIT' | 'DIRECT_CLOSE';
  horizon: 'SCALP' | 'SWING';
  entry: number;
  stop: number;
  target: number;
  rr: number;
  status: 'SELECTED' | 'ALT';
}

export interface BarPlanRejection {
  label: string;
  side: 1 | -1;
  reason: string;
  detail: string;
}

export interface BarPlanSummary {
  blocked: boolean;
  items: BarPlanOption[];
  rejected: BarPlanRejection[];
}

export interface PAMasterLedger {
  plans?: (OrderPlan & { resolvedIdx?: number; filled?: boolean })[];
  /** Concise causal per-bar alternative setups and structural rejections for cinema observation. */
  barPlans?: Record<string, BarPlanSummary>;
  version: 1;
  stats: {
    totalTrades: number;
    wins: number;
    losses: number;
    winRatePct: number;
    avgR: number;
    profitFactor: number;
    skippedCount: number;
    waitConfirmCount: number;
    scalpCount?: number;
    swingCount?: number;
    scaleOutCount?: number;
    addOnCount?: number;
  };
  trades: MasterTrade[];
  skipped: MasterSkippedNote[];
  focusZones: MasterFocusZone[];
  gaps: MasterGapLine[];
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
  /** 20-Year Price Action Master Mind Ledger (strictly causal playback footprints) */
  master?: PAMasterLedger;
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
  pureNakedChart?: boolean;
  htfLens?: 'OFF' | 'PRIMARY' | 'SECONDARY';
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

export type ForwardContext = '趋势延续' | '区间来回' | '反转尝试' | '尚不明确';
export type ForwardOutcome = '上移' | '小变动' | '下移';
export type ForwardAction = '等突破' | '等回调' | '先观望';
export type ForwardConfidence = 40 | 60 | 80;

export interface ForwardReading {
  context: ForwardContext;
  prediction: ForwardOutcome;
  action: ForwardAction;
  confidence: ForwardConfidence;
  market: MarketBundleId;
  timestamp: number;
  actual: ForwardOutcome;
  madeAt: number;
}

export type ContrastSide = 1 | -1;
export type ContrastRegimeKey = 'U' | 'D' | 'R' | 'V' | 'X';
export type ContrastReason = '顺势回调' | '突破延续' | '边缘反转' | '逆势太强' | '空间受限' | '区间混战';
export type ContrastInvalidation = '收破锚点' | '两收逆向' | '两根无跟进';
export type ContrastDecision = '按计划做' | '等确认' | '放弃';
export type ContrastProbability = 30 | 50 | 70;

export interface ContrastPlan {
  side: ContrastSide;
  regime: ContrastRegimeKey;
  reason: ContrastReason;
  stop: number;
  barrier: number;
  goal: 1 | 2;
  thesis: ContrastInvalidation;
  decision: ContrastDecision;
  probability: ContrastProbability;
}

export interface ContrastRound {
  id: string;
  at: number;
  plans: ContrastPlan[];
  retry?: boolean;
  reflection?: string;
}

export interface UserProgressState {
  forwardReadings?: ForwardReading[];
  contrastRounds?: ContrastRound[];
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
// 4. Curated Classic Market Catalog (10 Iconic Intraday + 20-Year Daily PA Battlefields)
// =============================================================================

export interface MarketCatalogItem {
  id: MarketBundleId;
  symbol: MarketSymbol;
  assetClass: '20年长河' | '日内经典' | '波段经典';
  displayName: string;
  shortLabel: string;
  timeframe: TimeframeCode;
  tfMinutes: 5 | 15 | 60 | 240 | 1440;
  minRealm: PARealm;
  characterNote: string;
}

export const MARKET_CATALOG: MarketCatalogItem[] = [
  // Intraday Classics (5m / 15m — Brooks & Institutional Price Action Home Arenas)
  { id: 'spx_5m', symbol: 'SPX', assetClass: '日内经典', displayName: '标普 500 · 5m 日内', shortLabel: 'SPX 5m', timeframe: '5m', tfMinutes: 5, minRealm: 1, characterNote: 'Al Brooks 一生最核心的主场周期：开盘博弈、均线回调与通道节拍最纯正' },
  { id: 'ndx_5m', symbol: 'NDX', assetClass: '日内经典', displayName: '纳指 100 · 5m 日内', shortLabel: 'NDX 5m', timeframe: '5m', tfMinutes: 5, minRealm: 1, characterNote: '高弹性指数日内战场：突破缺口、强脉冲跟进与三推楔形清晰锐利' },
  { id: 'xau_15m', symbol: 'XAU', assetClass: '日内经典', displayName: '现货黄金 · 15m 日内', shortLabel: '黄金 15m', timeframe: '15m', tfMinutes: 15, minRealm: 1, characterNote: '实体饱满、通道舒展，极佳的回调二次入场与假突破陷阱样本' },
  { id: 'eur_15m', symbol: 'EUR', assetClass: '日内经典', displayName: '欧元/美元 · 15m 日内', shortLabel: 'EUR 15m', timeframe: '15m', tfMinutes: 15, minRealm: 1, characterNote: '经典外汇震荡箱体与通道转换，最能体会箱体中段空仓、外沿 1R 紧损高抛低吸与突破回踩' },
  { id: 'btc_15m', symbol: 'BTC', assetClass: '日内经典', displayName: '比特币 · 15m 日内', shortLabel: 'BTC 15m', timeframe: '15m', tfMinutes: 15, minRealm: 1, characterNote: '24/7 高动能与深回撤交替，锤炼 Always In 翻转与结构止损定力' },

  // 20-Year Historic Daily Chronicles (Master's 20-Year Swing Archive)
  { id: 'spx_1d', symbol: 'SPX', assetClass: '20年长河', displayName: '标普期货 ES · 日线', shortLabel: 'ES 日线', timeframe: '1D', tfMinutes: 1440, minRealm: 1, characterNote: '2006–2026 二十年波段长河：次贷危机、熔断深V、加息通道与牛市主升，同步财经电报' },
  { id: 'ndx_1d', symbol: 'NDX', assetClass: '20年长河', displayName: '纳指期货 NQ · 日线', shortLabel: 'NQ 日线', timeframe: '1D', tfMinutes: 1440, minRealm: 1, characterNote: '2006–2026 科技指数二十年长卷：单边趋势、深度回调与大级别 MTR 典范' },
  { id: 'xau_1d', symbol: 'XAU', assetClass: '20年长河', displayName: '黄金期货 GC · 日线', shortLabel: 'GC 日线', timeframe: '1D', tfMinutes: 1440, minRealm: 1, characterNote: '2006–2026 黄金二十年大周期：十年宽幅大箱体与突破缺口主升浪全景' },
  { id: 'btc_1d', symbol: 'BTC', assetClass: '20年长河', displayName: '比特币 · 14年日线', shortLabel: 'BTC 14年日线', timeframe: '1D', tfMinutes: 1440, minRealm: 1, characterNote: '2013–2026 完整牛熊编年史：买卖高潮、测量缺口与大型双底反转实录' },

  // Classic FX Swing
  { id: 'eur_1h', symbol: 'EUR', assetClass: '波段经典', displayName: '欧元/美元 · 1H 波段', shortLabel: 'EUR 1H', timeframe: '1H', tfMinutes: 60, minRealm: 1, characterNote: '跨日温和通道与大型震荡边界，适合慢节奏品味模拟持仓管理' },
];

const ACTIVE_MARKET_SET = new Set<string>(MARKET_CATALOG.map((m) => m.id));

export function resolveValidMarketId(id?: string | null): MarketBundleId {
  if (id && ACTIVE_MARKET_SET.has(id)) return id as MarketBundleId;
  if (!id) return 'spx_5m';
  if (id.startsWith('spx_')) return id.endsWith('1d') ? 'spx_1d' : 'spx_5m';
  if (id.startsWith('ndx_')) return id.endsWith('1d') ? 'ndx_1d' : 'ndx_5m';
  if (id.startsWith('xau_')) return id.endsWith('1d') ? 'xau_1d' : 'xau_15m';
  if (id.startsWith('btc_') || id.startsWith('eth_')) return id.endsWith('1d') ? 'btc_1d' : 'btc_15m';
  if (id.startsWith('eur_') || id.startsWith('gbp_') || id.startsWith('jpy_')) return id.endsWith('1h') || id.endsWith('4h') ? 'eur_1h' : 'eur_15m';
  return 'spx_5m';
}
