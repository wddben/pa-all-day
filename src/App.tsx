import { Award, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveReflexPrompt,
  BookmarkItem,
  MarketBundleId,
  OriginalCurriculumIndex,
  PAMarketBundle,
  PARealm,
  ThemeId,
  UserPreferences,
  UserProgressState,
  V4BlindDrill,
  V4ClickHunterDrill,
  V4ConceptCard,
  V4TheaterEpisode,
  VaultCatalog,
} from './types/schema';
import {
  loadCurriculumIndex,
  loadMarketBundle,
  loadV4Cards,
  loadV4Drills,
  loadV4Theaters,
  loadVaultCatalog,
} from './engine/dataLoader';
import {
  addWatchSeconds,
  applyThemeToDocument,
  loadProgress,
  markUnitRead,
  rateSrsItem,
  recordBankQuizAnswer,
  recordBlindBoxRun,
  recordCaseFlashcard,
  recordReading,
  recordContrast,
  recordEventStudied,
  recordKChartCompleted,
  recordReflexAnswer,
  resetProgress,
  saveProgress,
  setRealmUnlocked,
  toggleBookmark,
  updateBundleCursor,
} from './engine/progressStore';
import { soundEngine } from './engine/soundEngine';
import { bgmEngine } from './engine/bgmEngine';
import {
  findCrossedHistoricalNews,
  getBundleHistoricalMilestones,
  getPastHistoricalNews,
  type HistoricalNewsEvent,
} from './data/historicalNews';
import type { SketchTool } from './canvas/paChartRenderer';
import {
  computeEarnedRealm,
  getEffectiveRealm,
  getRealmDef,
  isIctLensUnlocked,
  isMarketUnlocked,
  isSovereignUnlocked,
} from './engine/progressionEngine';
import {
  analyzeHtfContext,
  extractTradingSessions,
  getCausalSessionContext,
  resolveHtfTarget,
  type HtfLensPreference,
} from './engine/multiTimeframe';
import {
  computeDirectorPacing,
  getCausalFrameSnapshot,
  pickDefaultOpeningBar,
  pickRandomPAStart,
  pickTargetedCoreBar,
} from './engine/replayController';
import { evaluateMasterApprenticePause, type ReflexScheduleContext } from './engine/quizEngine';
import { composeBubbleInsight, composeLivePACommentary } from './engine/commentaryComposer';
import { TopMasthead, type StudioView } from './components/TopMasthead';
import { CinemaStage } from './components/CinemaStage';
import type { AnchoredBubbleSignal } from './components/CinemaBubbleLayer';
import { nextSpeed, PlaybackDock } from './components/PlaybackDock';
import { MicroQuizBar } from './components/MicroQuizBar';
import { MentorPanel } from './components/MentorPanel';
import { MasteryDrawer } from './components/MasteryDrawer';
import { ProfileModal } from './components/ProfileModal';
import type { DojoMode } from './components/FlashcardDojoView';
import type { DojoSubTab } from './components/DojoHubView';
import { CommandPalette } from './components/CommandPalette';
import { HistoricalNewsBanner } from './components/HistoricalNewsBanner';

const MicroTheaterView = lazy(() =>
  import('./components/MicroTheaterView').then((m) => ({ default: m.MicroTheaterView })),
);
const FlashcardDojoView = lazy(() =>
  import('./components/FlashcardDojoView').then((m) => ({ default: m.FlashcardDojoView })),
);
const VaultLibraryView = lazy(() =>
  import('./components/VaultLibraryView').then((m) => ({ default: m.VaultLibraryView })),
);
const DojoHubView = lazy(() =>
  import('./components/DojoHubView').then((m) => ({ default: m.DojoHubView })),
);

export default function App() {
  const [storedProgress, setProgress] = useState<UserProgressState>(() => loadProgress());
  const [autoWatch, setAutoWatch] = useState<boolean>(false);
  const progress = useMemo<UserProgressState>(
    () =>
      autoWatch
        ? {
            ...storedProgress,
            preferences: {
              ...storedProgress.preferences,
              quizEnabled: false,
              blindMode: false,
              focusChart: false,
            },
          }
        : storedProgress,
    [storedProgress, autoWatch],
  );
  const [activeView, setActiveView] = useState<StudioView>(() => {
    const init = loadProgress();
    const isFreshLearner =
      init.totalBarsWatched === 0 &&
      init.readUnitIds.length === 0 &&
      init.completedKChartIds.length === 0 &&
      init.completedCaseIds.length === 0;
    return isFreshLearner ? 'LABS' : 'CINEMA';
  });
  const [dismissedCinemaTip, setDismissedCinemaTip] = useState<boolean>(false);

  const [bundleId, setBundleId] = useState<MarketBundleId>(() => {
    const init = loadProgress();
    return isMarketUnlocked(init.lastBundleId, init) ? init.lastBundleId : 'spx_5m';
  });
  const [bundle, setBundle] = useState<PAMarketBundle | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cursorIdx, setCursorIdx] = useState<number>(230);
  const [settledCursorKey, setSettledCursorKey] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // v4.0 Pure-Chinese Interactive Studio Assets
  const [catalog, setCatalog] = useState<VaultCatalog | null>(null);
  const [curriculum, setCurriculum] = useState<OriginalCurriculumIndex | null>(null);
  const [theaters, setTheaters] = useState<V4TheaterEpisode[]>([]);
  const [blindDrills, setBlindDrills] = useState<V4BlindDrill[]>([]);
  const [hunterDrills, setHunterDrills] = useState<V4ClickHunterDrill[]>([]);
  const [cards, setCards] = useState<V4ConceptCard[]>([]);

  // Cross-view navigation deep-links
  const [targetTheaterId, setTargetTheaterId] = useState<string | null>(null);
  const [targetUnitId, setTargetUnitId] = useState<string | null>(null);
  const [targetCoreVaultId, setTargetCoreVaultId] = useState<string | null>(null);
  const [targetGlossaryReq, setTargetGlossaryReq] = useState<{ term: string; tick: number } | null>(null);
  const [targetDojoCoreId, setTargetDojoCoreId] = useState<string | null>(null);
  const [targetDojoRealm, setTargetDojoRealm] = useState<PARealm | null>(null);
  const [targetDojoMode, setTargetDojoMode] = useState<DojoMode>('GAME');
  const [targetDojoSub, setTargetDojoSub] = useState<'SINGLE' | 'PAIR'>('SINGLE');
  const [targetLabsTab, setTargetLabsTab] = useState<DojoSubTab>('PRESCRIPTION');
  const [practiceNotice, setPracticeNotice] = useState<string | null>(null);
  const [targetedReplayCoreId, setTargetedReplayCoreId] = useState<string | null>(null);
  const pendingTargetCoreRef = useRef<string | null>(null);

  // Historical Financial News Telegraph state (strictly causal!)
  const [activeNewsEvent, setActiveNewsEvent] = useState<HistoricalNewsEvent | null>(null);
  const [newsArchiveOpen, setNewsArchiveOpen] = useState<boolean>(false);
  const shownNewsIdsRef = useRef<Set<string>>(new Set());
  const lastNewsTrackRef = useRef<{ bundleId: string; ts: number } | null>(null);

  // Overlays & modals
  const [masteryOpen, setMasteryOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [lockedHint, setLockedHint] = useState<string | null>(null);
  const [celebrationRealm, setCelebrationRealm] = useState<PARealm | null>(null);

  // Canvas sketch state
  const [sketchTool, setSketchTool] = useState<SketchTool>('none');

  // Blind reflex quiz state
  const [activeQuiz, setActiveQuiz] = useState<ActiveReflexPrompt | null>(null);
  const [quizAnswered, setQuizAnswered] = useState<boolean>(false);

  const progressRef = useRef(storedProgress);
  progressRef.current = storedProgress;
  const lastActivityRef = useRef<number>(Date.now());
  const pendingJumpRef = useRef<{ bundleId: MarketBundleId; barIdx: number; autoPlay: boolean } | null>(null);
  const handledQuizKeysRef = useRef<Set<string>>(new Set());
  const countedEventIdsRef = useRef<Set<string>>(new Set());
  const quizScheduleRef = useRef<ReflexScheduleContext>({ lastQuizBar: -999, recentKinds: [] });

  const effectiveRealm = getEffectiveRealm(progress);
  const ictUnlocked = isIctLensUnlocked(progress);
  const ictLensActive = progress.preferences.ictLensEnabled && ictUnlocked;

  // Sync theme & tactile sound engine
  useLayoutEffect(() => {
    applyThemeToDocument(progress.theme);
  }, [progress.theme]);

  useEffect(() => {
    soundEngine.setEnabled(progress.preferences.soundEnabled !== false);
  }, [progress.preferences.soundEnabled]);

  // Keep <640px mobile single-chart by default when entering narrow mobile viewport
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onViewportChange = (ev: MediaQueryListEvent | MediaQueryList) => {
      if (ev.matches) {
        setProgress((prev) =>
          (prev.preferences.htfLens ?? 'PRIMARY') === 'OFF'
            ? prev
            : { ...prev, preferences: { ...prev.preferences, htfLens: 'OFF' } },
        );
      }
    };
    if (mq.matches) onViewportChange(mq);
    mq.addEventListener('change', onViewportChange);
    return () => mq.removeEventListener('change', onViewportChange);
  }, []);

  // Global hotkeys: Cmd/Ctrl+K (Search Palette) & M (Toggle Jasmine Ambient Music)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (masteryOpen) setMasteryOpen(false);
        if (profileOpen) setProfileOpen(false);
        if (newsArchiveOpen) setNewsArchiveOpen(false);
        return;
      }
      if (masteryOpen || profileOpen || paletteOpen || newsArchiveOpen || celebrationRealm !== null) {
        return;
      }
      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'm' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        bgmEngine.toggle();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [masteryOpen, profileOpen, paletteOpen, newsArchiveOpen, celebrationRealm]);

  const [saveFailed, setSaveFailed] = useState<boolean>(false);

  // Debounced persistence (persists storedProgress only, never temporary Auto-Watch overrides)
  useEffect(() => {
    if (!isPlaying) {
      setSaveFailed(!saveProgress(storedProgress));
      return;
    }
    const id = window.setTimeout(() => setSaveFailed(!saveProgress(progressRef.current)), 1200);
    return () => window.clearTimeout(id);
  }, [storedProgress, isPlaying]);

  useEffect(() => {
    const flush = () => saveProgress(progressRef.current);
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
    };
  }, []);

  // Honest active study time tracker (+5s every 5s when active & tab visible)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const idle = Date.now() - lastActivityRef.current;
      if ((isPlaying && idle < 300_000) || idle < 50_000) {
        setProgress((prev) => addWatchSeconds(prev, 5));
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Load Catalog, Original Six-Volume Index, and v4 Pure-Chinese Theaters once on startup
  useEffect(() => {
    loadVaultCatalog()
      .then((c) => setCatalog(c))
      .catch(() => {});
    loadCurriculumIndex()
      .then((idx) => setCurriculum(idx))
      .catch(() => {});
    loadV4Theaters()
      .then((list) => setTheaters(list))
      .catch(() => {});
  }, []);

  // Lazy-load v4 Pure-Chinese Drills & 120 Original Cards when user visits Dojo or Growth Workshop
  useEffect(() => {
    if ((activeView === 'DOJO' || activeView === 'LABS') && blindDrills.length === 0) {
      Promise.all([loadV4Drills(), loadV4Cards()])
        .then(([dr, cd]) => {
          setBlindDrills(dr.blindDrills);
          setHunterDrills(dr.hunterDrills);
          setCards(cd);
        })
        .catch(() => {});
    }
    if (activeView !== 'CINEMA') {
      setIsPlaying(false);
      setAutoWatch(false);
    }
  }, [activeView, blindDrills.length]);

  // Load active real-market PA bundle on demand
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    setIsPlaying(false);
    setActiveQuiz(null);
    setQuizAnswered(false);

    quizScheduleRef.current = { lastQuizBar: -999, recentKinds: [] };
    loadMarketBundle(bundleId)
      .then((data) => {
        if (cancelled) return;
        setBundle(data);
        const pendingCore = pendingTargetCoreRef.current;
        const pending = pendingJumpRef.current;
        if (pendingCore) {
          pendingTargetCoreRef.current = null;
          const hit = pickTargetedCoreBar(data, pendingCore, data.meta.warmupEndIdx);
          const barIdx = hit?.barIdx ?? pickDefaultOpeningBar(data, getEffectiveRealm(progressRef.current));
          if (hit && hit.event.realm > getEffectiveRealm(progressRef.current)) {
            setProgress((p) => ({
              ...p,
              preferences: {
                ...p.preferences,
                sandboxMode: true,
                ...(hit.event.realm === 5 ? { ictLensEnabled: true } : {}),
              },
            }));
          }
          setTargetedReplayCoreId(pendingCore);
          setCursorIdx(barIdx);
          setSettledCursorKey(`${data.meta.id}_${barIdx}`);
          setIsPlaying(true);
        } else if (pending && pending.bundleId === bundleId) {
          pendingJumpRef.current = null;
          const clamped = Math.max(data.meta.warmupEndIdx, Math.min(data.meta.totalBars - 1, pending.barIdx));
          setCursorIdx(clamped);
          setSettledCursorKey(`${data.meta.id}_${clamped}`);
          setIsPlaying(pending.autoPlay);
        } else {
          const saved = progressRef.current.lastCursorByBundle[bundleId];
          const initIdx =
            saved !== undefined && saved >= data.meta.warmupEndIdx && saved < data.meta.totalBars - 4
              ? saved
              : pickDefaultOpeningBar(data, getEffectiveRealm(progressRef.current));
          setCursorIdx(initIdx);
          setSettledCursorKey(`${data.meta.id}_${initIdx}`);
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : '行情数据包加载失败');
      });

    return () => {
      cancelled = true;
    };
  }, [bundleId]);

  // Check Six-Realm promotion milestones (defer celebration modal while Auto-Watch is running)
  useEffect(() => {
    if (autoWatch) return;
    const earned = computeEarnedRealm(progress);
    const key = `realm_${earned}`;
    if (earned > progress.unlockedRealm && !progress.seenCelebrations.includes(key)) {
      setIsPlaying(false);
      setCelebrationRealm(earned);
      soundEngine.playMilestone();
      setProgress((prev) => setRealmUnlocked(prev, earned, key));
    }
  }, [
    autoWatch,
    progress.totalWatchSec,
    progress.totalBarsWatched,
    progress.totalEventsStudied,
    progress.completedCaseIds.length,
    progress.completedKChartIds.length,
    progress.readUnitIds.length,
    progress.forwardReadings?.length,
    progress.contrastRounds?.length,
    progress.unlockedRealm,
    progress.seenCelebrations,
  ]);

  const cursorKey = bundle ? `${bundle.meta.id}_${cursorIdx}` : '';
  const barSettled = !progress.preferences.liveTickSim || settledCursorKey === cursorKey;

  const handleBarSettled = useCallback((key: string) => {
    setSettledCursorKey(key);
  }, []);

  const snap = useMemo(() => {
    if (!bundle) return null;
    return getCausalFrameSnapshot(bundle, cursorIdx, barSettled, effectiveRealm, ictLensActive);
  }, [bundle, cursorIdx, barSettled, effectiveRealm, ictLensActive]);

  const htfLens: HtfLensPreference = progress.preferences.htfLens ?? 'PRIMARY';
  const htfTarget = useMemo(
    () => (bundle ? resolveHtfTarget(bundle.meta, htfLens) : null),
    [bundle, htfLens],
  );
  const sessions = useMemo(() => (bundle ? extractTradingSessions(bundle) : []), [bundle]);
  const htfContext = useMemo(
    () => (bundle && htfTarget ? analyzeHtfContext(bundle, cursorIdx, htfTarget, barSettled) : null),
    [bundle, cursorIdx, htfTarget, barSettled],
  );
  const sessionContext = useMemo(
    () => (bundle ? getCausalSessionContext(bundle, cursorIdx, barSettled) : null),
    [bundle, cursorIdx, barSettled],
  );

  const quizMaskActive = activeQuiz !== null && !quizAnswered;

  const pacing = useMemo(() => {
    if (!snap) {
      return { tickDurationMs: 1100, postCloseHoldMs: 500, delayMs: 1600, paceLabel: '准备中', isKeyBeat: false };
    }
    return computeDirectorPacing(snap, progress.preferences.speed, progress.preferences.smartDirector && !progress.preferences.blindMode);
  }, [snap, progress.preferences.speed, progress.preferences.smartDirector, progress.preferences.blindMode]);

  const commentary = useMemo(() => {
    if (!bundle || !snap) return null;
    return composeLivePACommentary(
      bundle,
      snap,
      ictLensActive,
      curriculum?.chapters ?? [],
      progress.readUnitIds,
    );
  }, [bundle, snap, ictLensActive, curriculum?.chapters, progress.readUnitIds]);

  // Strictly causal Historical Financial News Telegraph watcher
  const curBarTs = bundle ? bundle.bars.t[barSettled ? cursorIdx : Math.max(0, cursorIdx - 1)] ?? 0 : 0;
  const pastNewsEvents = useMemo(() => {
    if (!bundle || !curBarTs) return [];
    return getPastHistoricalNews(bundle.meta.symbol, curBarTs);
  }, [bundle, curBarTs]);

  const bundleNewsMilestones = useMemo(() => {
    if (!bundle) return [];
    return getBundleHistoricalMilestones(bundle.meta.symbol, bundle.meta.firstTime, bundle.meta.lastTime);
  }, [bundle]);

  useEffect(() => {
    if (!bundle || !curBarTs) return;
    const prev = lastNewsTrackRef.current;
    if (!prev || prev.bundleId !== bundle.meta.id) {
      lastNewsTrackRef.current = { bundleId: bundle.meta.id, ts: curBarTs };
      setActiveNewsEvent(null);
      return;
    }
    if (curBarTs > prev.ts) {
      const hit = findCrossedHistoricalNews(bundle.meta.symbol, prev.ts, curBarTs, shownNewsIdsRef.current);
      if (hit) {
        shownNewsIdsRef.current.add(hit.id);
        setActiveNewsEvent(hit);
      }
    }
    lastNewsTrackRef.current = { bundleId: bundle.meta.id, ts: curBarTs };
  }, [bundle, curBarTs]);

  const handleJumpToHistoricalTimestamp = useCallback(
    (targetTs: number) => {
      if (!bundle) return;
      const tArr = bundle.bars.t;
      let idx = bundle.meta.warmupEndIdx;
      for (let i = bundle.meta.warmupEndIdx; i < tArr.length; i++) {
        if (tArr[i] >= targetTs) {
          idx = i;
          break;
        }
      }
      // Land 8 bars BEFORE the milestone so the learner experiences the buildup + dispatch live!
      const preIdx = Math.max(bundle.meta.warmupEndIdx, idx - 8);
      shownNewsIdsRef.current.clear();
      setActiveNewsEvent(null);
      setActiveQuiz(null);
      setQuizAnswered(false);
      setCursorIdx(preIdx);
      setSettledCursorKey(`${bundle.meta.id}_${preIdx}`);
      lastNewsTrackRef.current = { bundleId: bundle.meta.id, ts: tArr[preIdx] ?? 0 };
      setIsPlaying(true);
    },
    [bundle],
  );

  // Resolve any unit/chapter link cleanly to an Original Six-Volume chapter ID
  const openChapterOrLegacyUnit = useCallback(
    (uid: string) => {
      setTargetCoreVaultId(null);
      setTargetGlossaryReq(null);
      if (curriculum?.chapters.some((c) => c.id === uid)) {
        setTargetUnitId(uid);
        setActiveView('VAULT');
        return;
      }
      const legacyUnit = catalog?.units.find((u) => u.id === uid);
      const primaryCore = legacyUnit?.coreIds[0];
      const matched =
        (primaryCore ? curriculum?.chapters.find((c) => c.coreIds.includes(primaryCore)) : null) ??
        curriculum?.chapters[0];
      if (matched) setTargetUnitId(matched.id);
      setActiveView('VAULT');
    },
    [curriculum, catalog],
  );

  // Count studied PA events cleanly & play subtle resonance chime on live confirmation
  useEffect(() => {
    if (activeView !== 'CINEMA' || !bundle || !snap?.currentEvent || progress.preferences.blindMode) return;
    const key = `${bundle.meta.id}_${snap.currentEvent.id}`;
    if (!countedEventIdsRef.current.has(key)) {
      countedEventIdsRef.current.add(key);
      setProgress((p) => recordEventStudied(p, snap.currentEvent!.coreId));
      if (isPlaying && !progress.preferences.quizEnabled) {
        const tone =
          snap.currentEvent.realm === 5
            ? 'ict'
            : snap.currentEvent.side > 0
            ? 'bull'
            : snap.currentEvent.side < 0
            ? 'bear'
            : 'accent';
        soundEngine.playEventPulse(tone);
      }
    }
  }, [activeView, bundle, snap?.currentEvent, isPlaying, progress.preferences.blindMode, progress.preferences.quizEnabled]);

  // Trigger Anti-Formula PA Reflex Quiz cleanly AFTER candle settles
  useEffect(() => {
    if (
      activeView !== 'CINEMA' ||
      !bundle ||
      !snap ||
      !isPlaying ||
      !barSettled ||
      activeQuiz ||
      celebrationRealm !== null
    ) {
      return;
    }
    if (!progress.preferences.quizEnabled || progress.preferences.blindMode) return;
    if (cursorIdx < quizScheduleRef.current.lastQuizBar) quizScheduleRef.current.lastQuizBar = -999;

    const prompt = evaluateMasterApprenticePause(
      bundle,
      snap,
      quizScheduleRef.current,
    );
    if (prompt && !handledQuizKeysRef.current.has(prompt.key)) {
      handledQuizKeysRef.current.add(prompt.key);
      quizScheduleRef.current.lastQuizBar = cursorIdx;
      quizScheduleRef.current.recentKinds = [...quizScheduleRef.current.recentKinds.slice(-3), prompt.kind];
      setIsPlaying(false);
      setQuizAnswered(false);
      setActiveQuiz(prompt);
    }
  }, [
    activeView,
    bundle,
    snap,
    isPlaying,
    barSettled,
    activeQuiz,
    celebrationRealm,
    progress.preferences.quizEnabled,
    effectiveRealm,
    ictLensActive,
    cursorIdx,
  ]);

  // Advance Cinema playback cursor cleanly after candle finishes growing + postCloseHoldMs
  useEffect(() => {
    if (activeView !== 'CINEMA' || !bundle || !isPlaying || activeQuiz || celebrationRealm !== null) return;
    if (!barSettled) return;

    if (cursorIdx >= bundle.meta.totalBars - 2) {
      setIsPlaying(false);
      return;
    }

    const id = window.setTimeout(() => {
      setCursorIdx((prev) => {
        const next = Math.min(bundle.meta.totalBars - 1, prev + 1);
        setProgress((p) => updateBundleCursor(p, bundle.meta.id, next, 1));
        return next;
      });
    }, Math.max(60, pacing.postCloseHoldMs));

    return () => window.clearTimeout(id);
  }, [
    activeView,
    bundle,
    isPlaying,
    activeQuiz,
    celebrationRealm,
    barSettled,
    cursorIdx,
    pacing.postCloseHoldMs,
  ]);

  // Latest anchored SVG callout bubble signal (prioritizes authentic wise-elder Master thoughts!)
  const latestBubble = useMemo<AnchoredBubbleSignal | null>(() => {
    if (!bundle || !snap || progress.preferences.blindMode || quizMaskActive || activeQuiz !== null) return null;
    const ms = snap.masterState;
    const at = ms.activeTrade;
    if (at && at.isNewBeat) {
      const tr = at.trade;
      const tone: AnchoredBubbleSignal['tone'] =
        at.stage === 'JUST_CLOSED'
          ? at.trade.rMult > 0.10
            ? 'bull'
            : 'bear'
          : tr.side > 0
          ? 'bull'
          : 'bear';
      const anchorBar =
        at.stage === 'JUST_CLOSED'
          ? at.trade.exitIdx
          : at.scaledOut && tr.scaleOutEvent && snap.cursorIdx === tr.scaleOutEvent.idx
          ? tr.scaleOutEvent.idx
          : at.addedOn && tr.addOnEvent && snap.cursorIdx === tr.addOnEvent.idx
          ? tr.addOnEvent.idx
          : at.trailed && tr.trailEvent && snap.cursorIdx === tr.trailEvent.idx
          ? tr.trailEvent.idx
          : tr.midHoldEvent && snap.cursorIdx === tr.midHoldEvent.idx
          ? tr.midHoldEvent.idx
          : tr.entryIdx;
      const anchorPx = tr.side > 0 ? bundle.bars.l[anchorBar] : bundle.bars.h[anchorBar];
      const dg = bundle.meta.digits;
      return {
        key: `mbub_${bundle.meta.id}_${tr.id}_${at.stage}_${anchorBar}`,
        bundleId: bundle.meta.id,
        barIdx: anchorBar,
        price: anchorPx ?? bundle.bars.c[snap.cursorIdx],
        anchor: tr.side > 0 ? 'below' : 'above',
        badge: `模拟交易 · ${at.stageLabel}`,
        text: at.liveThought,
        watchNext:
          at.stage === 'OPEN' && at.scaledOut && tr.scaleOutEvent && snap.cursorIdx === tr.scaleOutEvent.idx
            ? `已平 ${tr.scaleOutEvent.pct}% 锁 +${tr.scaleOutEvent.lockedR.toFixed(2)}R · 保护价 ${tr.scaleOutEvent.newStopPx.toFixed(dg)} → 目标 ${tr.targetPx.toFixed(dg)}`
            : at.stage === 'OPEN' && at.addedOn && tr.addOnEvent && snap.cursorIdx === tr.addOnEvent.idx
            ? `在 ${tr.addOnEvent.price.toFixed(dg)} 顺势加仓半仓，两笔止损统一调整至 ${tr.addOnEvent.newStopPx.toFixed(dg)}，跳空仍可能扩大损失。`
            : at.stage === 'OPEN'
            ? `止损 ${at.liveStopPx.toFixed(dg)}（${(tr.stopBasis ?? '结构止损').replace(/^计划 · /, '')}） · ${
                tr.tp1Px !== undefined && !at.scaledOut
                  ? `一目标减半 ${tr.tp1Px.toFixed(dg)} → 远端 ${tr.targetPx.toFixed(dg)}`
                  : `目标 ${tr.targetPx.toFixed(dg)}（${(tr.targetBasis ?? '结构目标').replace(/^计划 · /, '')}）`
              }`
            : tr.exitBasis
            ? `${tr.exitBasis}（${tr.rMult >= 0 ? '+' : ''}${tr.rMult.toFixed(2)}R）`
            : `本笔模拟结果 ${at.trade.rMult >= 0 ? '+' : ''}${at.trade.rMult.toFixed(2)}R · 已平仓。`,
        tone,
        ttlMs: 13000,
      };
    }

    const pp = ms.pendingPlan;
    if (pp && snap.barSettled && snap.cursorIdx === pp.signalIdx) {
      const dg = bundle.meta.digits;
      return {
        key: `mpbub_${bundle.meta.id}_${pp.signalIdx}_${pp.setup}`,
        bundleId: bundle.meta.id,
        barIdx: pp.signalIdx,
        price: pp.side > 0 ? bundle.bars.l[pp.signalIdx] : bundle.bars.h[pp.signalIdx],
        anchor: pp.side > 0 ? 'below' : 'above',
        badge: `待触发挂单 · ${pp.setupLabel}`,
        text: pp.stalkNote || `在 ${pp.plannedEntry.toFixed(dg)} 预挂${pp.orderStyle === 'STOP' ? '突破' : '限价'}单，静待触发。`,
        watchNext: `${pp.orderStyle === 'STOP' ? '触发' : '限价'} ${pp.plannedEntry.toFixed(dg)} · 止损 ${pp.stopPx.toFixed(dg)} · 目标 ${pp.targetPx.toFixed(dg)}`,
        tone: pp.side > 0 ? 'bull' : 'bear',
        ttlMs: 11000,
      };
    }

    const sk = ms.activeSkipped;
    if (sk && snap.barSettled && (snap.cursorIdx === sk.note.signalIdx || snap.cursorIdx === sk.note.resolvedIdx)) {
      const bIdx = snap.cursorIdx;
      return {
        key: `mskbub_${bundle.meta.id}_${sk.note.id}_${sk.resolved ? 'done' : 'wait'}`,
        bundleId: bundle.meta.id,
        barIdx: bIdx,
        price: sk.note.side > 0 ? bundle.bars.l[bIdx] : bundle.bars.h[bIdx],
        anchor: sk.note.side > 0 ? 'below' : 'above',
        badge: `规则观望 · ${sk.note.reasonTag}`,
        text: sk.text,
        watchNext: sk.resolved ? '模棱两可的位置按住手，把耐心留给下一个干净结构。' : '先多看一两根，跟进拖泥带水就直接放过。',
        tone: 'accent',
        ttlMs: 11000,
      };
    }

    if (!snap.currentEvent) return null;
    const ev = snap.currentEvent;
    const tone: AnchoredBubbleSignal['tone'] =
      ev.realm === 5 ? 'ict' : ev.side > 0 ? 'bull' : ev.side < 0 ? 'bear' : 'accent';
    const pair = composeBubbleInsight(ev);
    return {
      key: `bub_${bundle.meta.id}_${ev.id}`,
      bundleId: bundle.meta.id,
      barIdx: ev.barIdx,
      price: ev.price,
      anchor: ev.anchor,
      badge: pair.title,
      text: pair.lookAt,
      watchNext: pair.watchNext,
      tone,
      ttlMs: 10000,
    };
  }, [bundle, snap, quizMaskActive, activeQuiz, progress.preferences.blindMode]);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    if (patch.blindMode === true || patch.quizEnabled === true || patch.focusChart === true) {
      setAutoWatch(false);
    }
    setProgress((p) => ({
      ...p,
      preferences: { ...p.preferences, ...patch },
    }));
  }, []);

  const handleToggleAutoWatch = useCallback(() => {
    setActiveQuiz(null);
    setQuizAnswered(false);
    setSketchTool('none');
    if (!autoWatch) {
      if (bundle && cursorIdx >= bundle.meta.totalBars - 2) {
        const restartIdx = bundle.meta.warmupEndIdx;
        setCursorIdx(restartIdx);
        setSettledCursorKey(`${bundle.meta.id}_${restartIdx}`);
      }
      setAutoWatch(true);
      setIsPlaying(true);
    } else {
      setAutoWatch(false);
      setIsPlaying(false);
    }
  }, [autoWatch, bundle, cursorIdx]);

  const handleTogglePlay = useCallback(() => {
    if (activeQuiz && !quizAnswered) return;
    if (activeQuiz && quizAnswered) {
      setActiveQuiz(null);
      setQuizAnswered(false);
    }
    setIsPlaying((v) => !v);
  }, [activeQuiz, quizAnswered]);

  const handleStep = useCallback(
    (delta: number) => {
      if (!bundle) return;
      setIsPlaying(false);
      setActiveQuiz(null);
      setQuizAnswered(false);
      setCursorIdx((prev) => {
        const next = Math.max(bundle.meta.warmupEndIdx, Math.min(bundle.meta.totalBars - 1, prev + delta));
        setSettledCursorKey(`${bundle.meta.id}_${next}`);
        setProgress((p) => updateBundleCursor(p, bundle.meta.id, next, delta > 0 ? 1 : 0));
        const isBull = bundle.bars.c[next] >= bundle.bars.o[next];
        const isStrong = Math.abs(bundle.bars.barKind[next]) === 1;
        soundEngine.playBarTick(isBull, isStrong);
        return next;
      });
    },
    [bundle],
  );

  const handleJumpToBar = useCallback(
    (barIdx: number, autoPlay = false) => {
      if (!bundle) return;
      const clamped = Math.max(bundle.meta.warmupEndIdx, Math.min(bundle.meta.totalBars - 1, barIdx));
      setActiveQuiz(null);
      setQuizAnswered(false);
      setCursorIdx(clamped);
      setSettledCursorKey(`${bundle.meta.id}_${clamped}`);
      setProgress((p) => updateBundleCursor(p, bundle.meta.id, clamped, 0));
      setIsPlaying(autoPlay);
    },
    [bundle],
  );

  const handleRandomBlindBox = useCallback(() => {
    if (!bundle) return;
    setActiveQuiz(null);
    setQuizAnswered(false);
    const target = targetedReplayCoreId
      ? pickTargetedCoreBar(bundle, targetedReplayCoreId, cursorIdx)?.barIdx ??
        pickRandomPAStart(bundle, effectiveRealm, ictLensActive)
      : pickRandomPAStart(bundle, effectiveRealm, ictLensActive);
    setCursorIdx(target);
    setSettledCursorKey(`${bundle.meta.id}_${target}`);
    setProgress((p) => recordBlindBoxRun(updateBundleCursor(p, bundle.meta.id, target, 0)));
    setIsPlaying(true);
  }, [bundle, targetedReplayCoreId, cursorIdx, effectiveRealm, ictLensActive]);

  const handleTargetCoreInCinema = useCallback(
    (coreId: string) => {
      const INTRADAY_ONLY_CORES = new Set(['opening', 'sessions', 'day-types']);
      if (bundle && bundle.meta.tfMinutes >= 1440 && INTRADAY_ONLY_CORES.has(coreId)) {
        const intradayMap: Partial<Record<MarketBundleId, MarketBundleId>> = {
          spx_1d: 'spx_5m',
          ndx_1d: 'ndx_5m',
          xau_1d: 'xau_15m',
          btc_1d: 'btc_15m',
        };
        const nextBundleId = intradayMap[bundle.meta.id] ?? 'spx_5m';
        pendingTargetCoreRef.current = coreId;
        setPracticeNotice('已自动切换至日内周期，便于观察开盘首小时、昨日高低点磁力与时段结构。');
        setActiveView('CINEMA');
        setBundleId(nextBundleId);
        return;
      }

      const hit = bundle && pickTargetedCoreBar(bundle, coreId, cursorIdx);
      if (!hit) {
        setTargetedReplayCoreId(null);
        setIsPlaying(false);
        if (activeView === 'VAULT') {
          setPracticeNotice('当前行情暂无该主题的可回放标注，可结合本篇交互图例或切换至 SPX 5m 日内行情体验。');
          return;
        }
        const ch = curriculum?.chapters.find(c => c.coreIds[0] === coreId)
          ?? curriculum?.chapters.find(c => c.coreIds.includes(coreId));
        if (ch) openChapterOrLegacyUnit(ch.id);
        setPracticeNotice(ch ? '当前行情没有该主题的可回放标注，已打开关联章节，可用文中图例练习。'
          : '当前行情没有该主题的可回放标注。');
        return;
      }
      setPracticeNotice(null);
      setTargetedReplayCoreId(coreId);
      setActiveView('CINEMA');
      setActiveQuiz(null);
      setQuizAnswered(false);
      if (hit.event.realm > effectiveRealm) {
        updatePrefs({ sandboxMode: true, ...(hit.event.realm === 5 ? { ictLensEnabled: true } : {}) });
      } else if (hit.event.realm === 5 && !ictLensActive) {
        updatePrefs({ ictLensEnabled: true });
      }
      setCursorIdx(hit.barIdx);
      setSettledCursorKey(`${bundle.meta.id}_${hit.barIdx}`);
      setIsPlaying(true);
    },
    [activeView, bundle, cursorIdx, effectiveRealm, ictLensActive, updatePrefs, curriculum, openChapterOrLegacyUnit],
  );

  const handleCycleTheme = useCallback(() => {
    const list: ThemeId[] = isSovereignUnlocked(progress)
      ? ['obsidian', 'gallery', 'paper', 'sovereign']
      : ['obsidian', 'gallery', 'paper'];
    const next = list[(list.indexOf(progress.theme) + 1) % list.length];
    setProgress((p) => ({ ...p, theme: next }));
  }, [progress]);

  // Global Cinema Keyboard Shortcuts
  useEffect(() => {
    if (activeView !== 'CINEMA' || masteryOpen || profileOpen || paletteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (activeQuiz) return; // MicroQuizBar handles 1/2/3/Enter/Space
      if (e.key === ' ') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStep(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStep(-1);
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleToggleAutoWatch();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRandomBlindBox();
      } else if (e.key === 'b' || e.key === 'B') {
        updatePrefs({ blindMode: !progress.preferences.blindMode });
      } else if (e.key === 'f' || e.key === 'F') {
        updatePrefs({ focusChart: !progress.preferences.focusChart });
      } else if (e.key === 'n' || e.key === 'N') {
        updatePrefs({ pureNakedChart: !(progress.preferences.pureNakedChart ?? true), showOverlays: true });
      } else if (e.key === 'h' || e.key === 'H') {
        const order: HtfLensPreference[] = ['OFF', 'PRIMARY', 'SECONDARY'];
        const nextHtf = order[(order.indexOf(htfLens) + 1) % order.length];
        updatePrefs({ htfLens: nextHtf });
      } else if ((e.key === '[' || e.key === ']') && sessions.length > 0) {
        e.preventDefault();
        let curSessIdx = -1;
        for (let si = 0; si < sessions.length; si++) {
          if (sessions[si].startIdx <= cursorIdx) curSessIdx = si;
          else break;
        }
        const targetSessIdx =
          e.key === '['
            ? Math.max(0, curSessIdx <= 0 ? 0 : curSessIdx - 1)
            : Math.min(sessions.length - 1, curSessIdx + 1);
        handleJumpToBar(sessions[targetSessIdx].startIdx, false);
      } else if (e.key === 't' || e.key === 'T') {
        handleCycleTheme();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeView,
    masteryOpen,
    profileOpen,
    paletteOpen,
    activeQuiz,
    handleTogglePlay,
    handleToggleAutoWatch,
    handleStep,
    handleRandomBlindBox,
    handleJumpToBar,
    handleCycleTheme,
    updatePrefs,
    htfLens,
    sessions,
    cursorIdx,
    progress.preferences.blindMode,
    progress.preferences.focusChart,
    progress.preferences.pureNakedChart,
  ]);

  const targetedCoreName = useMemo(() => {
    if (!targetedReplayCoreId || !catalog) return null;
    for (const g of catalog.coreGroups) {
      const f = g.cores.find((c) => c.id === targetedReplayCoreId);
      if (f) return f.name;
    }
    return targetedReplayCoreId;
  }, [targetedReplayCoreId, catalog]);

  const currentBookmarkId = bundle ? `cin_${bundle.meta.id}_${cursorIdx}` : '';
  const isCurrentBookmarked = progress.bookmarks.some((b) => b.id === currentBookmarkId);

  const handleToggleCurrentBookmark = () => {
    if (!bundle || !commentary) return;
    setProgress((p) =>
      toggleBookmark(p, {
        id: currentBookmarkId,
        kind: 'CINEMA_EVENT',
        title: commentary.headline,
        subtitle: `${bundle.meta.displayName} · #${cursorIdx} · ${commentary.badge}`,
        coreId: commentary.coreId,
        bundleId: bundle.meta.id,
        barIdx: cursorIdx,
      }),
    );
  };

  const handleOpenBookmark = (bm: BookmarkItem) => {
    if (bm.kind === 'CINEMA_EVENT' && bm.bundleId && bm.barIdx !== undefined) {
      setActiveView('CINEMA');
      if (bm.bundleId === bundleId) {
        setIsPlaying(false);
        setCursorIdx(bm.barIdx);
        setSettledCursorKey(`${bm.bundleId}_${bm.barIdx}`);
      } else {
        pendingJumpRef.current = { bundleId: bm.bundleId, barIdx: bm.barIdx, autoPlay: false };
        setBundleId(bm.bundleId);
      }
    } else if (bm.kind === 'UNIT' && bm.targetId) {
      setTargetUnitId(bm.targetId);
      setActiveView('VAULT');
    } else if (bm.kind === 'KCHART' && bm.targetId) {
      setTargetTheaterId(bm.targetId);
      setActiveView('THEATER');
    }
  };

  const quizNode = activeQuiz ? (
    <MicroQuizBar
      key={activeQuiz.key}
      prompt={activeQuiz}
      autoRevealSec={progress.preferences.quizAutoRevealSec}
      onResolve={(_chosen, isCorrect, timedOut) => {
        setQuizAnswered(true);
        setProgress((p) => recordReflexAnswer(p, activeQuiz.kind, activeQuiz.coreId, isCorrect, timedOut));
        if (!timedOut) soundEngine.playTick();
      }}
      onContinue={() => {
        setActiveQuiz(null);
        setQuizAnswered(false);
        setIsPlaying(true);
        if (bundle && cursorIdx < bundle.meta.totalBars - 2) {
          const next = cursorIdx + 1;
          setCursorIdx(next);
          setProgress((p) => updateBundleCursor(p, bundle.meta.id, next, 1));
        }
      }}
    />
  ) : null;

  return (
    <div className="workspace-shell">
      {saveFailed && (
        <div
          className="type-meta"
          role="alert"
          style={{
            padding: '8px 16px',
            color: 'var(--bear)',
            backgroundColor: 'var(--bg-elevated)',
            borderBottom: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span>浏览器本地存储未能写入进度（可能是隐私模式或空间已满），关闭页面前请在右上角设置中导出 JSON 备份。</span>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="ui-interactive type-meta"
            style={{
              padding: '3px 9px',
              borderRadius: '6px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            打开设置导出
          </button>
        </div>
      )}
      <TopMasthead
        activeView={activeView}
        onChangeView={(v) => {
          setPracticeNotice(null);
          if (v === 'DOJO') {
            setTargetDojoRealm(null);
            setTargetDojoCoreId(null);
          }
          setActiveView(v);
        }}
        bundleId={bundleId}
        onSelectBundle={(id) => {
          setTargetedReplayCoreId(null);
          setBundleId(id);
        }}
        onLockedHint={(msg) => {
          setLockedHint(msg);
          setMasteryOpen(true);
        }}
        progress={progress}
        effectiveRealm={effectiveRealm}
        onOpenMastery={() => {
          setLockedHint(null);
          setMasteryOpen(true);
        }}
        onOpenProfile={() => setProfileOpen(true)}
      />

      {practiceNotice && (
        <div
          className="type-meta"
          role="status"
          style={{
            padding: '8px 16px',
            color: 'var(--ink-primary)',
            backgroundColor: 'var(--bg-surface)',
            borderBottom: '1px solid var(--border-hairline)',
            borderLeft: '3px solid var(--accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <span>{practiceNotice}</span>
          <button
            type="button"
            onClick={() => setPracticeNotice(null)}
            className="ui-interactive type-meta"
            style={{
              padding: '3px 9px',
              borderRadius: '6px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            关闭提示
          </button>
        </div>
      )}

      {/* VIEW 1: LIVE 120Hz PA+ICT REAL-MARKET CINEMA */}
      {activeView === 'CINEMA' && (
        <main className={`workspace-main ${progress.preferences.focusChart ? 'is-focus' : ''}`}>
          {loadError ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--bear)' }}>
              {loadError}
            </div>
          ) : !bundle || !snap || !commentary ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-muted)' }}>
              正在载入真实 PA 因果行情影院…
            </div>
          ) : (
            <>
              <CinemaStage
                bundle={bundle}
                snap={snap}
                theme={progress.theme}
                effectiveRealm={effectiveRealm}
                isPlaying={isPlaying}
                tickDurationMs={pacing.tickDurationMs}
                liveTickSim={progress.preferences.liveTickSim}
                showEma20={progress.preferences.showEma20}
                showEma200={progress.preferences.showEma200}
                showOverlays={progress.preferences.showOverlays}
                pureNakedChart={progress.preferences.pureNakedChart ?? true}
                showBubbles={progress.preferences.showBubbles && activeQuiz === null}
                ictLensEnabled={ictLensActive}
                blindMode={progress.preferences.blindMode}
                htfLens={htfLens}
                onChangeHtfLens={(next) => updatePrefs({ htfLens: next })}
                sessions={sessions}
                sessionContext={sessionContext}
                onJumpToBar={handleJumpToBar}
                quizMaskActive={quizMaskActive || progress.preferences.blindMode}
                latestBubble={latestBubble}
                targetedCoreLabel={targetedCoreName}
                sketchTool={sketchTool}
                onChangeSketchTool={(t) => {
                  if (t !== 'none') setIsPlaying(false);
                  setSketchTool(t);
                }}
                onClearTargetCore={() => setTargetedReplayCoreId(null)}
                onToggleBlindMode={() => updatePrefs({ blindMode: !progress.preferences.blindMode })}
                onBarSettled={handleBarSettled}
                onOpenCore={(cid) => {
                  setTargetCoreVaultId(cid);
                  setActiveView('VAULT');
                }}
                onTargetCore={handleTargetCoreInCinema}
              >
                {/* Gentle Beginner Ramp Tip when entering Cinema with 0 foundation */}
                {!autoWatch &&
                  !dismissedCinemaTip &&
                  !isPlaying &&
                  !quizMaskActive &&
                  progress.totalBarsWatched < 12 &&
                  progress.readUnitIds.length === 0 &&
                  !progress.preferences.sandboxMode && (
                    <div
                      className="hidden md:flex cinema-fade cinema-top-toast"
                      style={{
                        zIndex: 20,
                        justifyContent: 'center',
                        pointerEvents: 'none',
                      }}
                    >
                      <div
                        style={{
                          pointerEvents: 'auto',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                          padding: '6px 11px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--bg-dock)',
                          backdropFilter: 'blur(14px)',
                          border: '1px solid var(--accent)',
                          boxShadow: 'var(--shadow-dock)',
                        }}
                      >
                        <span className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '12px' }}>
                          刚接触价格行为？建议先花 1 分钟体验 K 线沙盘，或直接按播放纯观摩
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTargetLabsTab('SANDBOX');
                            setActiveView('LABS');
                          }}
                          className="ui-interactive type-meta"
                          style={{
                            padding: '3px 9px',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: 'var(--accent)',
                            color: 'var(--bg-canvas)',
                            fontWeight: 650,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          去玩 K 线沙盘
                        </button>
                        <button
                          type="button"
                          onClick={() => setDismissedCinemaTip(true)}
                          aria-label="收起新手引导"
                          style={{
                            border: 'none',
                            background: 'none',
                            color: 'var(--ink-muted)',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'inline-flex',
                          }}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                {/* Floating Sync Card ONLY when focusChart hides the right MentorPanel — works across desktop AND mobile/tablet! */}
                {quizNode && progress.preferences.focusChart && (
                  <div
                    style={{
                      position: 'absolute',
                      left: '12px',
                      bottom: '86px',
                      width: 'min(420px, calc(100% - 24px))',
                      maxHeight: 'calc(100% - 140px)',
                      overflowY: 'auto',
                      zIndex: 26,
                    }}
                  >
                    {quizNode}
                  </div>
                )}

                <HistoricalNewsBanner
                  event={activeNewsEvent}
                  pastEvents={pastNewsEvents}
                  allBundleMilestones={bundleNewsMilestones}
                  archiveOpen={newsArchiveOpen}
                  suppressed={quizMaskActive || progress.preferences.blindMode}
                  onOpenArchive={() => {
                    setIsPlaying(false);
                    setNewsArchiveOpen(true);
                  }}
                  onCloseArchive={() => setNewsArchiveOpen(false)}
                  onDismiss={() => setActiveNewsEvent(null)}
                  onPauseForReading={() => setIsPlaying(false)}
                  onJumpToTimestamp={handleJumpToHistoricalTimestamp}
                />

                <PlaybackDock
                  isPlaying={isPlaying}
                  autoWatch={autoWatch}
                  speed={progress.preferences.speed}
                  smartDirector={progress.preferences.smartDirector}
                  quizEnabled={progress.preferences.quizEnabled}
                  pureNakedChart={progress.preferences.pureNakedChart ?? true}
                  sketchActive={sketchTool !== 'none'}
                  blindMode={progress.preferences.blindMode}
                  ictLensActive={ictLensActive}
                  ictUnlocked={ictUnlocked}
                  hasNewsMilestones={bundleNewsMilestones.length > 0}
                  focusChart={progress.preferences.focusChart}
                  onTogglePlay={handleTogglePlay}
                  onToggleAutoWatch={handleToggleAutoWatch}
                  onStepPrev={() => handleStep(-1)}
                  onStepNext={() => handleStep(1)}
                  onCycleSpeed={() => updatePrefs({ speed: nextSpeed(progress.preferences.speed) })}
                  onToggleDirector={() => updatePrefs({ smartDirector: !progress.preferences.smartDirector })}
                  onRandomBlindBox={handleRandomBlindBox}
                  onToggleQuiz={() => updatePrefs({ quizEnabled: !progress.preferences.quizEnabled })}
                  onTogglePureNaked={() => {
                    const cur = progress.preferences.pureNakedChart ?? true;
                    updatePrefs({ pureNakedChart: !cur, showOverlays: true });
                  }}
                  onToggleSketch={() => {
                    setSketchTool((cur) => {
                      const next = cur === 'none' ? 'trendline' : 'none';
                      if (next !== 'none') setIsPlaying(false);
                      return next;
                    });
                  }}
                  onToggleBlindMode={() => updatePrefs({ blindMode: !progress.preferences.blindMode })}
                  onToggleIctLens={() => {
                    if (!ictUnlocked) {
                      setLockedHint('「ICT 同图双语滤镜」在五境「透视」开放，也可在六境面板一键开启自由沙盒体验');
                      setMasteryOpen(true);
                      return;
                    }
                    updatePrefs({ ictLensEnabled: !progress.preferences.ictLensEnabled });
                  }}
                  onOpenNewsArchive={() => {
                    setIsPlaying(false);
                    setNewsArchiveOpen(true);
                  }}
                  onToggleFocusChart={() => updatePrefs({ focusChart: !progress.preferences.focusChart })}
                />
              </CinemaStage>

              <MentorPanel
                bundle={bundle}
                snap={snap}
                commentary={commentary}
                recentEvents={snap.visibleEvents}
                progress={progress}
                htfContext={htfContext}
                sessionContext={sessionContext}
                autoWatch={autoWatch}
                onToggleAutoWatch={handleToggleAutoWatch}
                blindMode={progress.preferences.blindMode}
                quizMaskActive={quizMaskActive || progress.preferences.blindMode}
                mobileQuizSlot={progress.preferences.focusChart ? null : quizNode}
                isCurrentBookmarked={isCurrentBookmarked}
                onToggleBookmark={handleToggleCurrentBookmark}
                onJumpToBar={(idx) => handleJumpToBar(idx, false)}
                onOpenUnit={openChapterOrLegacyUnit}
                onTargetCore={handleTargetCoreInCinema}
                onOpenMastery={() => {
                  setLockedHint(null);
                  setMasteryOpen(true);
                }}
              />
            </>
          )}
        </main>
      )}

      <Suspense
        fallback={
          <div
            className="type-meta"
            role="status"
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-muted)' }}
          >
            正在载入模块…
          </div>
        }
      >
      {/* VIEW 2: GROWTH WORKSHOP — SIX-REALM PATH, CANDLE ANATOMY SANDBOX, EQUATION & CYCLE LABS */}
      {activeView === 'LABS' && (
        <DojoHubView
          blindDrills={blindDrills}
          hunterDrills={hunterDrills}
          cards={cards}
          theaters={theaters}
          curriculum={curriculum}
          catalog={catalog}
          progress={progress}
          initialSubTab={targetLabsTab}
          onTargetCoreInCinema={handleTargetCoreInCinema}
          onSelectMarketInCinema={(id) => {
            if (!isMarketUnlocked(id, progress)) {
              updatePrefs({ sandboxMode: true });
            }
            setTargetedReplayCoreId(null);
            setBundleId(id);
            setActiveView('CINEMA');
          }}
          onEnterCinemaObserve={() => {
            setActiveQuiz(null);
            setQuizAnswered(false);
            setSketchTool('none');
            setAutoWatch(true);
            setActiveView('CINEMA');
            setIsPlaying(true);
          }}
          onOpenDojoMode={(m, realm, sub) => {
            setTargetDojoMode(m);
            if (sub) setTargetDojoSub(sub);
            setTargetDojoRealm(realm ?? null);
            setTargetDojoCoreId(null);
            setActiveView('DOJO');
          }}
          onOpenTheater={(epId) => {
            setTargetTheaterId(epId);
            setActiveView('THEATER');
          }}
          onOpenChapter={openChapterOrLegacyUnit}
        />
      )}

      {/* VIEW 3: 24 ORIGINAL REAL-MARKET INTERACTIVE MOVIE THEATERS */}
      {activeView === 'THEATER' && (
        <MicroTheaterView
          theaters={theaters}
          theme={progress.theme}
          progress={progress}
          initialEpisodeId={targetTheaterId}
          onCompleteTheater={(epId, coreId) => setProgress((p) => recordKChartCompleted(p, epId, coreId))}
          onOpenChapter={openChapterOrLegacyUnit}
          onJumpToDojo={(coreId) => {
            setTargetDojoMode('BLIND');
            setTargetDojoCoreId(coreId);
            setTargetDojoRealm(null);
            setActiveView('DOJO');
          }}
        />
      )}

      {/* VIEW 4: 100% PURE-CHINESE BLIND REPLAY + CLICK-HUNTER + 120 ORIGINAL CONCEPT CARDS */}
      {activeView === 'DOJO' && (
        <FlashcardDojoView
          blindDrills={blindDrills}
          hunterDrills={hunterDrills}
          cards={cards}
          theme={progress.theme}
          progress={progress}
          initialCoreFilter={targetDojoCoreId}
          initialRealmFilter={targetDojoRealm}
          initialMode={targetDojoMode}
          initialGameSub={targetDojoSub}
          onReading={reading => setProgress(p => recordReading(p, reading))}
          onContrast={round => setProgress(p => recordContrast(p, round))}
          onModeChange={setTargetDojoMode}
          onRecordDrill={(did, coreId, ok) => setProgress((p) => recordCaseFlashcard(p, did, coreId, ok))}
          onRateSrs={(kind, itemId, rating) =>
            setProgress((p) => rateSrsItem(p, kind, itemId, rating))
          }
          onOpenChapter={openChapterOrLegacyUnit}
          onTargetCoreInCinema={handleTargetCoreInCinema}
        />
      )}

      {/* VIEW 5: ORIGINAL SIX-VOLUME SELF-CONTAINED CURRICULUM (60 CHAPTERS WITH PURE-CHINESE LIVE CHARTS) */}
      {activeView === 'VAULT' && (
        <VaultLibraryView
          curriculum={curriculum}
          catalog={catalog}
          theaters={theaters}
          theme={progress.theme}
          progress={progress}
          initialUnitId={targetUnitId}
          initialCoreId={targetCoreVaultId}
          initialGlossaryRequest={targetGlossaryReq}
          onMarkUnitRead={(cid) => setProgress((p) => markUnitRead(p, cid))}
          onRecordQuiz={(qid, cid, ok) => setProgress((p) => recordBankQuizAnswer(p, qid, cid, ok))}
          onLaunchTheater={(epId) => {
            setTargetTheaterId(epId);
            setActiveView('THEATER');
          }}
          onTargetCoreInCinema={handleTargetCoreInCinema}
        />
      )}
      </Suspense>

      {/* Six-Realm Mastery & 39-Core Radar Slide-Over Drawer */}
      <MasteryDrawer
        open={masteryOpen}
        onClose={() => setMasteryOpen(false)}
        progress={progress}
        catalog={catalog}
        lockedReasonBanner={lockedHint}
        onToggleSandbox={() => updatePrefs({ sandboxMode: !progress.preferences.sandboxMode })}
        onTargetCore={handleTargetCoreInCinema}
        onOpenCoreInVault={(cid) => {
          setTargetDojoCoreId(cid);
          setTargetCoreVaultId(cid);
          setTargetGlossaryReq(null);
          setActiveView('VAULT');
        }}
        onOpenBookmark={handleOpenBookmark}
        onRemoveBookmark={(id) =>
          setProgress((p) => ({ ...p, bookmarks: p.bookmarks.filter((b) => b.id !== id) }))
        }
      />

      {/* Settings, Ambient Music, Reflex Stats & Backup Modal */}
      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        progress={storedProgress}
        onUpdatePrefs={updatePrefs}
        onSelectTheme={(t) => setProgress((p) => ({ ...p, theme: t }))}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onImportProgress={(imported) => {
          setProgress(imported);
          setBundleId(imported.lastBundleId);
        }}
        onResetProgress={() => {
          setProgress(resetProgress());
          setTargetedReplayCoreId(null);
        }}
      />

      {/* Global Cmd+K / Ctrl+K Synonym-Aware PA Teleport Palette */}
      <CommandPalette
        open={paletteOpen}
        curriculum={curriculum}
        catalog={catalog}
        theaters={theaters}
        onClose={() => setPaletteOpen(false)}
        onSelectMarket={(id) => {
          if (!isMarketUnlocked(id, progress)) {
            updatePrefs({ sandboxMode: true });
          }
          setTargetedReplayCoreId(null);
          setBundleId(id);
          setActiveView('CINEMA');
        }}
        onTargetCore={handleTargetCoreInCinema}
        onOpenUnit={openChapterOrLegacyUnit}
        onOpenGlossary={(term) => {
          setTargetUnitId(null);
          setTargetCoreVaultId(null);
          setTargetGlossaryReq((prev) => ({ term, tick: (prev?.tick ?? 0) + 1 }));
          setActiveView('VAULT');
        }}
        onLaunchTheater={(epId) => {
          setTargetTheaterId(epId);
          setActiveView('THEATER');
        }}
        onOpenDojoTab={(tab) => {
          setTargetLabsTab(tab);
          setActiveView('LABS');
        }}
      />

      {/* Six-Realm Promotion Letter Celebration */}
      {celebrationRealm !== null && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 75,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px',
            backgroundColor: 'var(--bg-overlay)',
          }}
        >
          {(() => {
            const def = getRealmDef(celebrationRealm);
            return (
              <div
                className="cinema-fade"
                style={{
                  width: 'min(480px, 100%)',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--accent)',
                  borderRadius: '14px',
                  padding: '22px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  boxShadow: 'var(--shadow-dock)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Award size={16} />
                    境界晋升 · {def.badge}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCelebrationRealm(null)}
                    style={{ border: 'none', background: 'none', color: 'var(--ink-muted)', cursor: 'pointer' }}
                  >
                    <X size={18} />
                  </button>
                </div>
                <h3 className="type-serif-heading" style={{ margin: 0, color: 'var(--ink-primary)' }}>
                  {def.name}
                </h3>
                <p className="type-body" style={{ margin: 0, color: 'var(--ink-secondary)' }}>
                  {def.mentorLetter}
                </p>
                <button
                  type="button"
                  onClick={() => setCelebrationRealm(null)}
                  className="ui-interactive type-meta"
                  style={{
                    marginTop: '6px',
                    padding: '9px 16px',
                    borderRadius: '9px',
                    border: 'none',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--bg-canvas)',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  开启新图层继续修炼 →
                </button>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
