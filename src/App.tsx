import { Award, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  recordEventStudied,
  recordIntuitionPulse,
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
import type { IntuitionPin, SketchTool } from './canvas/paChartRenderer';
import {
  computeEarnedRealm,
  getEffectiveRealm,
  getRealmDef,
  isIctLensUnlocked,
  isMarketUnlocked,
  isSovereignUnlocked,
} from './engine/progressionEngine';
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
import { MicroTheaterView } from './components/MicroTheaterView';
import { FlashcardDojoView, type DojoMode } from './components/FlashcardDojoView';
import { VaultLibraryView } from './components/VaultLibraryView';
import { DojoHubView, type DojoSubTab } from './components/DojoHubView';
import { CommandPalette } from './components/CommandPalette';
import { HistoricalNewsBanner } from './components/HistoricalNewsBanner';

export default function App() {
  const [progress, setProgress] = useState<UserProgressState>(() => loadProgress());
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
  const [targetDojoCoreId, setTargetDojoCoreId] = useState<string | null>(null);
  const [targetDojoRealm, setTargetDojoRealm] = useState<PARealm | null>(null);
  const [targetDojoMode, setTargetDojoMode] = useState<DojoMode>('BLIND');
  const [targetLabsTab, setTargetLabsTab] = useState<DojoSubTab>('PRESCRIPTION');
  const [targetedReplayCoreId, setTargetedReplayCoreId] = useState<string | null>(null);

  // Historical Financial News Telegraph state (strictly causal!)
  const [activeNewsEvent, setActiveNewsEvent] = useState<HistoricalNewsEvent | null>(null);
  const [newsArchiveTick, setNewsArchiveTick] = useState<number>(0);
  const shownNewsIdsRef = useRef<Set<string>>(new Set());
  const lastNewsTrackRef = useRef<{ bundleId: string; ts: number } | null>(null);

  // Overlays & modals
  const [masteryOpen, setMasteryOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [lockedHint, setLockedHint] = useState<string | null>(null);
  const [celebrationRealm, setCelebrationRealm] = useState<PARealm | null>(null);

  // v2 Canvas Sketch & 5-Bar Intuition Pulse Verification State
  const [sketchTool, setSketchTool] = useState<SketchTool>('none');
  const [intuitionPin, setIntuitionPin] = useState<IntuitionPin | null>(null);

  // Blind reflex quiz state
  const [activeQuiz, setActiveQuiz] = useState<ActiveReflexPrompt | null>(null);
  const [quizAnswered, setQuizAnswered] = useState<boolean>(false);

  const progressRef = useRef(progress);
  progressRef.current = progress;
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
  }, [masteryOpen, profileOpen]);

  // Debounced persistence
  useEffect(() => {
    if (!isPlaying) {
      saveProgress(progress);
      return;
    }
    const id = window.setTimeout(() => saveProgress(progressRef.current), 1200);
    return () => window.clearTimeout(id);
  }, [progress, isPlaying]);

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
    }
  }, [activeView, blindDrills.length]);

  // Load active real-market PA bundle on demand
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    setIsPlaying(false);
    setActiveQuiz(null);
    setQuizAnswered(false);

    loadMarketBundle(bundleId)
      .then((data) => {
        if (cancelled) return;
        setBundle(data);
        const pending = pendingJumpRef.current;
        if (pending && pending.bundleId === bundleId) {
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

  // Check Six-Realm promotion milestones
  useEffect(() => {
    const earned = computeEarnedRealm(progress);
    const key = `realm_${earned}`;
    if (earned > progress.unlockedRealm && !progress.seenCelebrations.includes(key)) {
      setIsPlaying(false);
      setCelebrationRealm(earned);
      soundEngine.playMilestone();
      setProgress((prev) => setRealmUnlocked(prev, earned, key));
    }
  }, [
    progress.totalWatchSec,
    progress.totalBarsWatched,
    progress.totalEventsStudied,
    progress.completedCaseIds.length,
    progress.completedKChartIds.length,
    progress.readUnitIds.length,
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

  const quizMaskActive = activeQuiz !== null && !quizAnswered;

  const pacing = useMemo(() => {
    if (!snap) {
      return { tickDurationMs: 1100, postCloseHoldMs: 500, delayMs: 1600, paceLabel: '准备中', isKeyBeat: false };
    }
    return computeDirectorPacing(snap, progress.preferences.speed, progress.preferences.smartDirector);
  }, [snap, progress.preferences.speed, progress.preferences.smartDirector]);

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
  const curBarTs = bundle ? bundle.bars.t[cursorIdx] ?? 0 : 0;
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
    if (!bundle || !snap?.currentEvent) return;
    const key = `${bundle.meta.id}_${snap.currentEvent.id}`;
    if (!countedEventIdsRef.current.has(key)) {
      countedEventIdsRef.current.add(key);
      setProgress((p) => recordEventStudied(p, snap.currentEvent!.coreId));
      if (isPlaying) {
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
  }, [bundle, snap?.currentEvent, isPlaying]);

  // Strictly Causal 5-Bar Intuition Pulse Verification Engine
  useEffect(() => {
    if (!bundle || !intuitionPin || intuitionPin.status !== 'PENDING') return;
    if (intuitionPin.bundleId !== bundle.meta.id) return;
    if (cursorIdx < intuitionPin.targetBarIdx) return;

    const aIdx = intuitionPin.anchorBarIdx;
    const tIdx = Math.min(bundle.meta.totalBars - 1, intuitionPin.targetBarIdx);
    const aClose = bundle.bars.c[aIdx];
    const tClose = bundle.bars.c[tIdx];
    const atr = Math.max(1e-9, bundle.bars.atr[aIdx] || Math.abs(bundle.bars.h[aIdx] - bundle.bars.l[aIdx]));
    const deltaAtr = (tClose - aClose) / atr;
    const tRegime = bundle.bars.regime[tIdx];

    let aligned = false;
    let summary = '';
    if (intuitionPin.vote === 'LONG') {
      aligned = deltaAtr >= 0.35 || (deltaAtr > 0 && tRegime >= 2);
      summary = aligned
        ? `随后 5 根净推进约 +${deltaAtr.toFixed(1)} 根 K 线，多头订单流与你的直觉高度同频；请记住刚才那组实体与收盘位置的视觉质感。`
        : `随后 5 根变动约 ${deltaAtr >= 0 ? '+' : ''}${deltaAtr.toFixed(1)} 根 K 线，未能走出有效多头延续——回看锚点处是否存在重叠过多、靠近阻力或缺乏跟进。`;
    } else if (intuitionPin.vote === 'SHORT') {
      aligned = deltaAtr <= -0.35 || (deltaAtr < 0 && tRegime <= -2);
      summary = aligned
        ? `随后 5 根净下探约 ${deltaAtr.toFixed(1)} 根 K 线，空头压制与你的直觉一致；记住此刻贴近低端收盘的紧迫感。`
        : `随后 5 根变动约 ${deltaAtr >= 0 ? '+' : ''}${deltaAtr.toFixed(1)} 根 K 线，空头缺乏延续或遭遇买盘反拉——检查左侧是否仍处多头主导或区间下沿。`;
    } else {
      aligned = Math.abs(deltaAtr) <= 0.85 || tRegime === 0 || tRegime === 9;
      summary = aligned
        ? `随后 5 根波幅收敛在约 ${Math.abs(deltaAtr).toFixed(1)} 根 K 线内（拉锯震荡），你的“管住手观望”直觉避开了一轮无优势磨损！`
        : `随后 5 根爆发了约 ${Math.abs(deltaAtr).toFixed(1)} 根 K 线的单边位移——复盘那根真正打破平衡的强趋势突破 K 线长什么样。`;
    }

    if (aligned) soundEngine.playCorrect();
    else soundEngine.playWrong();

    setIntuitionPin((prev) =>
      prev ? { ...prev, status: aligned ? 'ALIGNED' : 'MISALIGNED', summary } : null,
    );
    setProgress((p) => recordIntuitionPulse(p, aligned, commentary?.coreId ?? 'always-in'));
  }, [bundle, cursorIdx, intuitionPin, commentary?.coreId]);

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
    if (!progress.preferences.quizEnabled) return;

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
    if (!bundle || !snap || quizMaskActive || activeQuiz !== null) return null;
    const ms = snap.masterState;
    const at = ms.activeTrade;
    if (at && at.isNewBeat) {
      const tr = at.trade;
      const tone: AnchoredBubbleSignal['tone'] =
        at.stage === 'STALKING'
          ? 'accent'
          : at.stage === 'JUST_CLOSED'
          ? tr.rMult > 0.10
            ? 'bull'
            : 'bear'
          : tr.side > 0
          ? 'bull'
          : 'bear';
      const anchorBar =
        at.stage === 'STALKING'
          ? tr.signalIdx
          : at.stage === 'JUST_CLOSED'
          ? tr.exitIdx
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
        badge: `大师手记 · ${at.stageLabel}`,
        text: at.liveThought,
        watchNext:
          at.stage === 'STALKING'
            ? tr.orderStyle === 'WAIT_CONFIRM'
              ? `耐心多看 ${tr.waitBars} 根确认跟进，不急着抢第一下。`
              : tr.orderStyle === 'LIMIT'
              ? `已在关键位 ${tr.entryPx.toFixed(dg)} 放好限价单，耐心等价格回踩触及，绝不追价。`
              : `在信号 K 极值挂 Stop 单，让市场自己触发。`
            : at.stage === 'OPEN' && at.scaledOut && tr.scaleOutEvent && snap.cursorIdx === tr.scaleOutEvent.idx
            ? `已平 ${tr.scaleOutEvent.pct}% 锁 +${tr.scaleOutEvent.lockedR.toFixed(2)}R · 保本损 ${tr.scaleOutEvent.newStopPx.toFixed(dg)} → 目标 ${tr.targetPx.toFixed(dg)}`
            : at.stage === 'OPEN' && at.addedOn && tr.addOnEvent && snap.cursorIdx === tr.addOnEvent.idx
            ? `在 ${tr.addOnEvent.price.toFixed(dg)} 顺势滚加 0.5 仓，两笔统一保护损抬至 ${tr.addOnEvent.newStopPx.toFixed(dg)}，总风险锁死。`
            : at.stage === 'OPEN'
            ? `止损 ${at.liveStopPx.toFixed(dg)}（${(tr.stopBasis ?? '结构止损').replace(/^计划 · /, '')}） · ${
                tr.tp1Px !== undefined && !at.scaledOut
                  ? `一目标减半 ${tr.tp1Px.toFixed(dg)} → 远端 ${tr.targetPx.toFixed(dg)}`
                  : `目标 ${tr.targetPx.toFixed(dg)}（${(tr.targetBasis ?? '结构目标').replace(/^计划 · /, '')}）`
              }`
            : tr.exitBasis
            ? `${tr.exitBasis}（${tr.rMult >= 0 ? '+' : ''}${tr.rMult.toFixed(2)}R）`
            : `此笔收尾 ${tr.rMult >= 0 ? '+' : ''}${tr.rMult.toFixed(2)}R · 翻篇回归空仓观察。`,
        tone,
        ttlMs: 13000,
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
        badge: `大师空仓 · ${sk.note.reasonTag}`,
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
  }, [bundle, snap, quizMaskActive, activeQuiz]);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setProgress((p) => ({
      ...p,
      preferences: { ...p.preferences, ...patch },
    }));
  }, []);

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
      setTargetedReplayCoreId(coreId);
      setActiveView('CINEMA');
      setActiveQuiz(null);
      setQuizAnswered(false);
      if (bundle) {
        const hit = pickTargetedCoreBar(bundle, coreId, cursorIdx);
        if (hit) {
          // Ensure sandbox or sufficient realm so the targeted event is visible
          if (hit.event.realm > effectiveRealm) {
            updatePrefs({ sandboxMode: true, ...(hit.event.realm === 5 ? { ictLensEnabled: true } : {}) });
          } else if (hit.event.realm === 5 && !ictLensActive) {
            updatePrefs({ ictLensEnabled: true });
          }
          setCursorIdx(hit.barIdx);
          setSettledCursorKey(`${bundle.meta.id}_${hit.barIdx}`);
          setIsPlaying(true);
        }
      }
    },
    [bundle, cursorIdx, effectiveRealm, ictLensActive, updatePrefs],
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
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRandomBlindBox();
      } else if (e.key === 'b' || e.key === 'B') {
        updatePrefs({ blindMode: !progress.preferences.blindMode });
      } else if (e.key === 'f' || e.key === 'F') {
        updatePrefs({ focusChart: !progress.preferences.focusChart });
      } else if (e.key === 'n' || e.key === 'N') {
        updatePrefs({ pureNakedChart: !(progress.preferences.pureNakedChart ?? true), showOverlays: true });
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
    handleStep,
    handleRandomBlindBox,
    handleCycleTheme,
    updatePrefs,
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

  const handleCastIntuitionVote = (vote: 'LONG' | 'RANGE' | 'SHORT') => {
    if (!bundle) return;
    setIsPlaying(false);
    setIntuitionPin({
      id: `pin_${Date.now()}`,
      bundleId: bundle.meta.id,
      anchorBarIdx: cursorIdx,
      targetBarIdx: Math.min(bundle.meta.totalBars - 1, cursorIdx + 5),
      anchorPrice: bundle.bars.c[cursorIdx],
      vote,
      status: 'PENDING',
    });
    soundEngine.playBarTick(vote !== 'SHORT', true);
  };

  const handleAdvanceVerifyIntuition = () => {
    if (!bundle || !intuitionPin) return;
    const target = Math.min(bundle.meta.totalBars - 1, intuitionPin.targetBarIdx);
    setIsPlaying(false);
    setActiveQuiz(null);
    setQuizAnswered(false);
    setCursorIdx(target);
    setSettledCursorKey(`${bundle.meta.id}_${target}`);
    setProgress((p) => updateBundleCursor(p, bundle.meta.id, target, Math.max(0, target - cursorIdx)));
  };

  const quizNode = activeQuiz ? (
    <MicroQuizBar
      prompt={activeQuiz}
      autoRevealSec={progress.preferences.quizAutoRevealSec}
      onResolve={(_chosen, isCorrect, timedOut) => {
        setQuizAnswered(true);
        if (!timedOut) {
          if (isCorrect) soundEngine.playCorrect();
          else soundEngine.playTick();
        }
        setProgress((p) => recordReflexAnswer(p, activeQuiz.kind, activeQuiz.coreId, isCorrect, timedOut));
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
      <TopMasthead
        activeView={activeView}
        onChangeView={(v) => setActiveView(v)}
        bundleId={bundleId}
        onSelectBundle={(id) => {
          setTargetedReplayCoreId(null);
          setIntuitionPin(null);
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
                quizMaskActive={quizMaskActive}
                latestBubble={latestBubble}
                targetedCoreLabel={targetedCoreName}
                sketchTool={sketchTool}
                intuitionPin={intuitionPin}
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
                {!dismissedCinemaTip &&
                  !isPlaying &&
                  !quizMaskActive &&
                  progress.totalBarsWatched < 12 &&
                  progress.readUnitIds.length === 0 &&
                  !progress.preferences.sandboxMode && (
                    <div
                      className="hidden md:flex cinema-fade"
                      style={{
                        position: 'absolute',
                        top: '44px',
                        left: '12px',
                        right: '84px',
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

                {/* Floating Sync Card ONLY when focusChart hides the right MentorPanel — otherwise docked cleanly in MentorPanel so 100% of chart & Focus Zone stay unobstructed! */}
                {quizNode && progress.preferences.focusChart && (
                  <div
                    className="hidden lg:block"
                    style={{
                      position: 'absolute',
                      left: '16px',
                      bottom: '92px',
                      width: 'min(420px, calc(100% - 210px))',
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
                  openArchiveTick={newsArchiveTick}
                  suppressed={quizMaskActive || progress.preferences.blindMode}
                  onDismiss={() => setActiveNewsEvent(null)}
                  onPauseForReading={() => setIsPlaying(false)}
                  onJumpToTimestamp={handleJumpToHistoricalTimestamp}
                />

                <PlaybackDock
                  isPlaying={isPlaying}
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
                  onOpenNewsArchive={() => setNewsArchiveTick((t) => t + 1)}
                  onToggleFocusChart={() => updatePrefs({ focusChart: !progress.preferences.focusChart })}
                />
              </CinemaStage>

              <MentorPanel
                bundle={bundle}
                snap={snap}
                commentary={commentary}
                recentEvents={snap.visibleEvents}
                progress={progress}
                quizMaskActive={quizMaskActive}
                mobileQuizSlot={quizNode}
                isCurrentBookmarked={isCurrentBookmarked}
                intuitionPin={intuitionPin}
                onCastIntuitionVote={handleCastIntuitionVote}
                onAdvanceVerifyIntuition={handleAdvanceVerifyIntuition}
                onClearIntuitionPin={() => setIntuitionPin(null)}
                onToggleBookmark={handleToggleCurrentBookmark}
                onJumpToBar={(idx) => {
                  setIsPlaying(false);
                  setActiveQuiz(null);
                  setQuizAnswered(false);
                  setCursorIdx(idx);
                  setSettledCursorKey(`${bundle.meta.id}_${idx}`);
                }}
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
            setIntuitionPin(null);
            setBundleId(id);
            setActiveView('CINEMA');
          }}
          onEnterCinemaObserve={() => {
            updatePrefs({ quizEnabled: false });
            setActiveView('CINEMA');
          }}
          onOpenDojoMode={(m, realm) => {
            setTargetDojoMode(m);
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
          onRecordDrill={(did, coreId, ok) => setProgress((p) => recordCaseFlashcard(p, did, coreId, ok))}
          onRateSrs={(kind, itemId, rating, coreId) =>
            setProgress((p) => rateSrsItem(p, kind, itemId, rating, coreId))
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
          onMarkUnitRead={(cid) => setProgress((p) => markUnitRead(p, cid))}
          onRecordQuiz={(qid, cid, ok) => setProgress((p) => recordBankQuizAnswer(p, qid, cid, ok))}
          onLaunchTheater={(epId) => {
            setTargetTheaterId(epId);
            setActiveView('THEATER');
          }}
          onTargetCoreInCinema={handleTargetCoreInCinema}
        />
      )}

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
        progress={progress}
        onUpdatePrefs={updatePrefs}
        onSelectTheme={(t) => setProgress((p) => ({ ...p, theme: t }))}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onImportProgress={(imported) => setProgress(imported)}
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
          setIntuitionPin(null);
          setBundleId(id);
          setActiveView('CINEMA');
        }}
        onTargetCore={handleTargetCoreInCinema}
        onOpenUnit={openChapterOrLegacyUnit}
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
