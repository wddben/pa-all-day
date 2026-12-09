import {
  resolveValidMarketId,
  type BookmarkItem,
  type CoreMasteryRecord,
  type DailyPracticeEntry,
  type MarketBundleId,
  type PARealm,
  type ReflexQuizKind,
  type SRSRecord,
  type ThemeId,
  type UserProgressState,
} from '../types/schema';

export const SRS_LADDER_DAYS = [1, 3, 7, 16, 35] as const;

export function todayDateKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function bumpDaily(
  log: Record<string, DailyPracticeEntry>,
  patch: Partial<DailyPracticeEntry>,
): Record<string, DailyPracticeEntry> {
  const key = todayDateKey();
  const prev: DailyPracticeEntry = log[key] ?? {
    bars: 0,
    quizzes: 0,
    cases: 0,
    cards: 0,
    blitz: 0,
    intuition: 0,
    watchSec: 0,
  };
  return {
    ...log,
    [key]: {
      bars: prev.bars + (patch.bars ?? 0),
      quizzes: prev.quizzes + (patch.quizzes ?? 0),
      cases: prev.cases + (patch.cases ?? 0),
      cards: prev.cards + (patch.cards ?? 0),
      blitz: prev.blitz + (patch.blitz ?? 0),
      intuition: prev.intuition + (patch.intuition ?? 0),
      watchSec: prev.watchSec + (patch.watchSec ?? 0),
    },
  };
}

const STORAGE_KEY = 'pa_all_day_progress_v1';

const THEME_META_COLOR: Record<ThemeId, string> = {
  obsidian: '#0B0F17',
  gallery: '#FFFFFF',
  paper: '#FBF9F4',
  sovereign: '#090807',
};

const EMPTY_REFLEX_BY_TYPE: Record<ReflexQuizKind, { total: number; correct: number }> = {
  ALWAYS_IN: { total: 0, correct: 0 },
  MARKET_CYCLE: { total: 0, correct: 0 },
  SIGNAL_QUALITY: { total: 0, correct: 0 },
  PATTERN_COUNT: { total: 0, correct: 0 },
  ICT_TRANSLATE: { total: 0, correct: 0 },
  TRADERS_EQUATION: { total: 0, correct: 0 },
};

export function createDefaultProgress(): UserProgressState {
  return {
    version: 1,
    theme: 'obsidian',
    lastBundleId: 'spx_5m',
    lastCursorByBundle: {},
    unlockedRealm: 1,
    seenCelebrations: [],
    totalWatchSec: 0,
    totalBarsWatched: 0,
    totalEventsStudied: 0,
    blindBoxRuns: 0,
    reflexStreak: 0,
    bestReflexStreak: 0,
    reflexByType: structuredClone(EMPTY_REFLEX_BY_TYPE),
    coreMastery: {},
    completedKChartIds: [],
    completedCaseIds: [],
    masteredCardIds: [],
    readUnitIds: [],
    answeredQuizIds: {},
    bookmarks: [],
    srsCards: {},
    srsCases: {},
    dailyLog: {},
    intuitionStats: { total: 0, aligned: 0, streak: 0, bestStreak: 0 },
    blitzStats: { rounds: 0, totalCards: 0, totalCorrect: 0, bestAvgMs: 0, bestScore: 0 },
    preferences: {
      speed: 1,
      smartDirector: true,
      liveTickSim: true,
      showEma20: true,
      showEma200: false,
      showOverlays: true,
      pureNakedChart: true,
      showBubbles: true,
      showSubtitles: true,
      ictLensEnabled: false,
      blindMode: false,
      quizEnabled: false,
      quizAutoRevealSec: 0,
      ttsEnabled: false,
      ttsVoiceName: 'neural:zh-CN-YunyangNeural',
      soundEnabled: true,
      focusChart: false,
      sandboxMode: false,
    },
  };
}

export function applyThemeToDocument(theme: ThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLOR[theme] ?? '#0B0F17');
  }
}

export function loadProgress(): UserProgressState {
  const def = createDefaultProgress();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<UserProgressState>;
    return {
      ...def,
      ...parsed,
      lastBundleId: resolveValidMarketId(parsed.lastBundleId),
      reflexByType: {
        ...structuredClone(EMPTY_REFLEX_BY_TYPE),
        ...(parsed.reflexByType ?? {}),
      },
      coreMastery: parsed.coreMastery ?? {},
      lastCursorByBundle: parsed.lastCursorByBundle ?? {},
      completedKChartIds: parsed.completedKChartIds ?? [],
      completedCaseIds: parsed.completedCaseIds ?? [],
      masteredCardIds: parsed.masteredCardIds ?? [],
      readUnitIds: parsed.readUnitIds ?? [],
      answeredQuizIds: parsed.answeredQuizIds ?? {},
      bookmarks: parsed.bookmarks ?? [],
      srsCards: parsed.srsCards ?? {},
      srsCases: parsed.srsCases ?? {},
      dailyLog: parsed.dailyLog ?? {},
      intuitionStats: {
        ...def.intuitionStats,
        ...(parsed.intuitionStats ?? {}),
      },
      blitzStats: {
        ...def.blitzStats,
        ...(parsed.blitzStats ?? {}),
      },
      seenCelebrations: parsed.seenCelebrations ?? [],
      preferences: {
        ...def.preferences,
        ...(parsed.preferences ?? {}),
        pureNakedChart: parsed.preferences?.pureNakedChart ?? true,
        speed:
          parsed.preferences?.speed && [0.25, 0.5, 1, 2, 4].includes(parsed.preferences.speed)
            ? parsed.preferences.speed
            : 1,
      },
    };
  } catch {
    return def;
  }
}

export function saveProgress(state: UserProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / Safari private mode errors
  }
}

export function resetProgress(): UserProgressState {
  const fresh = createDefaultProgress();
  saveProgress(fresh);
  return fresh;
}

function bumpCore(
  map: Record<string, CoreMasteryRecord>,
  coreId: string,
  patch: Partial<CoreMasteryRecord>,
): Record<string, CoreMasteryRecord> {
  const prev: CoreMasteryRecord = map[coreId] ?? {
    attempts: 0,
    correct: 0,
    eventsSeen: 0,
    casesDone: 0,
    kchartsDone: 0,
    lastPracticedAt: 0,
  };
  return {
    ...map,
    [coreId]: {
      attempts: prev.attempts + (patch.attempts ?? 0),
      correct: prev.correct + (patch.correct ?? 0),
      eventsSeen: prev.eventsSeen + (patch.eventsSeen ?? 0),
      casesDone: prev.casesDone + (patch.casesDone ?? 0),
      kchartsDone: prev.kchartsDone + (patch.kchartsDone ?? 0),
      lastPracticedAt: Date.now(),
    },
  };
}

export function addWatchSeconds(p: UserProgressState, sec: number): UserProgressState {
  return {
    ...p,
    totalWatchSec: (p.totalWatchSec ?? 0) + sec,
    dailyLog: bumpDaily(p.dailyLog, { watchSec: sec }),
  };
}

export function updateBundleCursor(
  p: UserProgressState,
  bundleId: MarketBundleId,
  barIdx: number,
  watchedDelta = 0,
): UserProgressState {
  return {
    ...p,
    lastBundleId: bundleId,
    totalBarsWatched: p.totalBarsWatched + watchedDelta,
    lastCursorByBundle: {
      ...p.lastCursorByBundle,
      [bundleId]: barIdx,
    },
    dailyLog: watchedDelta > 0 ? bumpDaily(p.dailyLog, { bars: watchedDelta }) : p.dailyLog,
  };
}

export function recordEventStudied(p: UserProgressState, coreId: string): UserProgressState {
  return {
    ...p,
    totalEventsStudied: p.totalEventsStudied + 1,
    coreMastery: bumpCore(p.coreMastery, coreId, { eventsSeen: 1 }),
  };
}

export function recordReflexAnswer(
  p: UserProgressState,
  kind: ReflexQuizKind,
  coreId: string,
  isCorrect: boolean,
  timedOut: boolean,
): UserProgressState {
  if (timedOut) {
    return {
      ...p,
      coreMastery: bumpCore(p.coreMastery, coreId, { eventsSeen: 1 }),
    };
  }
  const prevStat = p.reflexByType[kind] ?? { total: 0, correct: 0 };
  const nextStreak = isCorrect ? p.reflexStreak + 1 : 0;
  return {
    ...p,
    reflexStreak: nextStreak,
    bestReflexStreak: Math.max(p.bestReflexStreak, nextStreak),
    reflexByType: {
      ...p.reflexByType,
      [kind]: {
        total: prevStat.total + 1,
        correct: prevStat.correct + (isCorrect ? 1 : 0),
      },
    },
    coreMastery: bumpCore(p.coreMastery, coreId, {
      attempts: 1,
      correct: isCorrect ? 1 : 0,
    }),
    dailyLog: bumpDaily(p.dailyLog, { quizzes: 1 }),
  };
}

export function computeNextSrsIntervalDays(prev: SRSRecord | undefined, rating: 0 | 1 | 2): number | null {
  if (rating === 2) {
    const nextLevel = prev && prev.reviews > 0 ? prev.level + 1 : 2;
    if (nextLevel > SRS_LADDER_DAYS.length) return null; // graduated!
    return SRS_LADDER_DAYS[nextLevel - 1];
  }
  return 1;
}

export function rateSrsItem(
  p: UserProgressState,
  kind: 'card' | 'case',
  itemId: string,
  rating: 0 | 1 | 2,
  coreId?: string,
): UserProgressState {
  const now = Date.now();
  const map = kind === 'card' ? p.srsCards : p.srsCases;
  const prev = map[itemId];
  let nextLevel = 0;
  let graduated = false;
  let dueAt = now + 86400_000;

  if (rating === 2) {
    nextLevel = prev && prev.reviews > 0 ? prev.level + 1 : 2;
    if (nextLevel > SRS_LADDER_DAYS.length) {
      graduated = true;
      dueAt = 0;
    } else {
      dueAt = now + SRS_LADDER_DAYS[nextLevel - 1] * 86400_000;
    }
  } else if (rating === 1) {
    nextLevel = Math.max(1, Math.min(prev?.level ?? 1, 2));
    dueAt = now + 86400_000;
  } else {
    nextLevel = 0;
    dueAt = now + 86400_000;
  }

  const nextRec: SRSRecord = {
    level: nextLevel,
    reviews: (prev?.reviews ?? 0) + 1,
    dueAt,
    lastRating: rating,
    graduated,
    lastAt: now,
  };

  if (kind === 'card') {
    const mastered =
      rating === 2 && !p.masteredCardIds.includes(itemId)
        ? [...p.masteredCardIds, itemId]
        : rating === 0
        ? p.masteredCardIds.filter((id) => id !== itemId)
        : p.masteredCardIds;
    return {
      ...p,
      masteredCardIds: mastered,
      srsCards: { ...p.srsCards, [itemId]: nextRec },
      dailyLog: bumpDaily(p.dailyLog, { cards: 1 }),
    };
  }

  const completed = p.completedCaseIds.includes(itemId) ? p.completedCaseIds : [...p.completedCaseIds, itemId];
  return {
    ...p,
    completedCaseIds: completed,
    srsCases: { ...p.srsCases, [itemId]: nextRec },
    coreMastery: coreId
      ? bumpCore(p.coreMastery, coreId, {
          attempts: 1,
          correct: rating === 2 ? 1 : 0,
          casesDone: p.completedCaseIds.includes(itemId) ? 0 : 1,
        })
      : p.coreMastery,
    dailyLog: bumpDaily(p.dailyLog, { cases: 1 }),
  };
}

export function recordIntuitionPulse(
  p: UserProgressState,
  aligned: boolean,
  coreId: string,
): UserProgressState {
  const prev = p.intuitionStats;
  const nextStreak = aligned ? prev.streak + 1 : 0;
  return {
    ...p,
    intuitionStats: {
      total: prev.total + 1,
      aligned: prev.aligned + (aligned ? 1 : 0),
      streak: nextStreak,
      bestStreak: Math.max(prev.bestStreak, nextStreak),
    },
    coreMastery: bumpCore(p.coreMastery, coreId, {
      attempts: 1,
      correct: aligned ? 1 : 0,
    }),
    dailyLog: bumpDaily(p.dailyLog, { intuition: 1 }),
  };
}

export function recordBlitzRound(
  p: UserProgressState,
  score: number,
  total: number,
  avgMs: number,
  conf?: { highTotal: number; highCorrect: number; lowTotal: number; lowCorrect: number },
): UserProgressState {
  const prev = p.blitzStats;
  const bestAvgMs =
    score >= Math.ceil(total * 0.6) && avgMs > 0
      ? prev.bestAvgMs === 0
        ? avgMs
        : Math.min(prev.bestAvgMs, avgMs)
      : prev.bestAvgMs;
  return {
    ...p,
    blitzStats: {
      rounds: prev.rounds + 1,
      totalCards: prev.totalCards + total,
      totalCorrect: prev.totalCorrect + score,
      bestAvgMs,
      bestScore: Math.max(prev.bestScore, score),
      highConfTotal: (prev.highConfTotal ?? 0) + (conf?.highTotal ?? 0),
      highConfCorrect: (prev.highConfCorrect ?? 0) + (conf?.highCorrect ?? 0),
      lowConfTotal: (prev.lowConfTotal ?? 0) + (conf?.lowTotal ?? 0),
      lowConfCorrect: (prev.lowConfCorrect ?? 0) + (conf?.lowCorrect ?? 0),
    },
    dailyLog: bumpDaily(p.dailyLog, { blitz: 1, cases: total }),
  };
}

export function exportProgressJson(p: UserProgressState): string {
  return JSON.stringify(p, null, 2);
}

export function importProgressJson(raw: string): UserProgressState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<UserProgressState>;
    if (!parsed || typeof parsed !== 'object') return null;
    const def = createDefaultProgress();
    const merged: UserProgressState = {
      ...def,
      ...parsed,
      reflexByType: { ...def.reflexByType, ...(parsed.reflexByType ?? {}) },
      intuitionStats: { ...def.intuitionStats, ...(parsed.intuitionStats ?? {}) },
      blitzStats: { ...def.blitzStats, ...(parsed.blitzStats ?? {}) },
      preferences: {
        ...def.preferences,
        ...(parsed.preferences ?? {}),
        pureNakedChart: parsed.preferences?.pureNakedChart ?? true,
      },
    };
    saveProgress(merged);
    return merged;
  } catch {
    return null;
  }
}

export function recordCaseFlashcard(
  p: UserProgressState,
  caseId: string,
  coreId: string,
  isCorrect: boolean,
): UserProgressState {
  const already = p.completedCaseIds.includes(caseId);
  return {
    ...p,
    completedCaseIds: already ? p.completedCaseIds : [...p.completedCaseIds, caseId],
    answeredQuizIds: { ...p.answeredQuizIds, [caseId]: isCorrect },
    coreMastery: bumpCore(p.coreMastery, coreId, {
      attempts: 1,
      correct: isCorrect ? 1 : 0,
      casesDone: already ? 0 : 1,
    }),
  };
}

export function recordKChartCompleted(
  p: UserProgressState,
  kchartId: string,
  coreId: string,
): UserProgressState {
  if (p.completedKChartIds.includes(kchartId)) return p;
  return {
    ...p,
    completedKChartIds: [...p.completedKChartIds, kchartId],
    coreMastery: bumpCore(p.coreMastery, coreId, { kchartsDone: 1 }),
  };
}

export function toggleCardMastered(p: UserProgressState, cardId: string): UserProgressState {
  const exists = p.masteredCardIds.includes(cardId);
  return {
    ...p,
    masteredCardIds: exists
      ? p.masteredCardIds.filter((id) => id !== cardId)
      : [...p.masteredCardIds, cardId],
  };
}

export function markUnitRead(p: UserProgressState, unitId: string): UserProgressState {
  if (p.readUnitIds.includes(unitId)) return p;
  return {
    ...p,
    readUnitIds: [...p.readUnitIds, unitId],
  };
}

export function recordBankQuizAnswer(
  p: UserProgressState,
  quizId: string,
  coreId: string,
  isCorrect: boolean,
): UserProgressState {
  return {
    ...p,
    answeredQuizIds: { ...p.answeredQuizIds, [quizId]: isCorrect },
    coreMastery: bumpCore(p.coreMastery, coreId, {
      attempts: 1,
      correct: isCorrect ? 1 : 0,
    }),
  };
}

export function recordBlindBoxRun(p: UserProgressState): UserProgressState {
  return { ...p, blindBoxRuns: p.blindBoxRuns + 1 };
}

export function toggleBookmark(p: UserProgressState, item: Omit<BookmarkItem, 'createdAt'>): UserProgressState {
  const exists = p.bookmarks.some((b) => b.id === item.id);
  return {
    ...p,
    bookmarks: exists
      ? p.bookmarks.filter((b) => b.id !== item.id)
      : [{ ...item, createdAt: Date.now() }, ...p.bookmarks].slice(0, 120),
  };
}

export function setRealmUnlocked(p: UserProgressState, realm: PARealm, celebrationKey?: string): UserProgressState {
  const seen = celebrationKey
    ? Array.from(new Set([...p.seenCelebrations, celebrationKey]))
    : p.seenCelebrations;
  return {
    ...p,
    unlockedRealm: Math.max(p.unlockedRealm, realm) as PARealm,
    seenCelebrations: seen,
  };
}
