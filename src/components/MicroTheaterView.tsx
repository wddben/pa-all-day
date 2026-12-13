import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Film,
  ListVideo,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  PARealm,
  ThemeId,
  UserProgressState,
  V4TheaterEpisode,
} from '../types/schema';
import { InteractivePAChart } from './InteractivePAChart';
import { soundEngine } from '../engine/soundEngine';

interface MicroTheaterViewProps {
  theaters: V4TheaterEpisode[];
  theme: ThemeId;
  progress: UserProgressState;
  initialEpisodeId?: string | null;
  onCompleteTheater: (episodeId: string, coreId: string) => void;
  onOpenChapter: (chapterId: string) => void;
  onJumpToDojo?: (coreId: string) => void;
}

type TheaterSpeed = 0.5 | 1 | 2;

const SPEEDS: TheaterSpeed[] = [0.5, 1, 2];

const REALM_FILTERS: { id: 'ALL' | PARealm; label: string }[] = [
  { id: 'ALL', label: '全部 24' },
  { id: 1, label: '一境·识K' },
  { id: 2, label: '二境·辨势' },
  { id: 3, label: '三境·数浪' },
  { id: 4, label: '四境·猎反' },
  { id: 5, label: '五境·透视' },
  { id: 6, label: '六境·方程' },
];

export function MicroTheaterView({
  theaters,
  theme,
  progress,
  initialEpisodeId,
  onCompleteTheater,
  onOpenChapter,
  onJumpToDojo,
}: MicroTheaterViewProps) {
  const [realmFilter, setRealmFilter] = useState<'ALL' | PARealm>('ALL');
  const [selectedId, setSelectedId] = useState<string>(initialEpisodeId || theaters[0]?.id || '');
  const [playhead, setPlayhead] = useState<number>(18);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<TheaterSpeed>(1);
  const [showEma20, setShowEma20] = useState<boolean>(true);
  const [cpPicked, setCpPicked] = useState<number | null>(null);
  const [mobileCatalogOpen, setMobileCatalogOpen] = useState<boolean>(false);

  // Refs for glitch-free 60fps streaming & smooth glides
  const playheadRef = useRef<number>(18);
  const glideCancelRef = useRef<(() => void) | null>(null);
  const lastClosedBarRef = useRef<number>(18);

  useEffect(() => {
    if (initialEpisodeId && theaters.some((t) => t.id === initialEpisodeId)) {
      setSelectedId(initialEpisodeId);
    }
  }, [initialEpisodeId, theaters]);

  const filtered = useMemo(() => {
    if (realmFilter === 'ALL') return theaters;
    return theaters.filter((t) => t.realm === realmFilter);
  }, [theaters, realmFilter]);

  const active = useMemo(
    () => theaters.find((t) => t.id === selectedId) ?? filtered[0] ?? theaters[0] ?? null,
    [theaters, filtered, selectedId],
  );

  const decisionActIdx = useMemo(
    () => (active ? active.acts.findIndex((a) => Boolean(a.checkpoint)) : -1),
    [active],
  );
  const decisionBar =
    active && decisionActIdx >= 0 ? active.acts[decisionActIdx].endBar : undefined;

  const limit = cpPicked === null ? decisionBar : undefined;
  const cancelGlide = useCallback(() => {
    if (glideCancelRef.current) {
      glideCancelRef.current();
      glideCancelRef.current = null;
    }
  }, []);

  // Reset playhead cleanly whenever episode changes
  useEffect(() => {
    if (!active) return;
    cancelGlide();
    const startPos = active.acts[0]?.endBar ?? Math.min(18, active.bars.length);
    playheadRef.current = startPos;
    lastClosedBarRef.current = Math.floor(startPos);
    setPlayhead(startPos);
    setCpPicked(null);
    setIsPlaying(false);
  }, [active, cancelGlide]);

  // Smooth glide helper when jumping to an Act or scrubbing
  const glideToBar = useCallback(
    (targetBar: number) => {
      if (!active) return;
      cancelGlide();
      setIsPlaying(false);
      const clamped = Math.max(4, Math.min(limit ?? active.bars.length, targetBar));
      const from = playheadRef.current;
      const dist = clamped - from;
      if (Math.abs(dist) < 0.08) {
        playheadRef.current = clamped;
        setPlayhead(clamped);
        return;
      }
      const dur = Math.min(540, Math.max(220, Math.abs(dist) * 26));
      const t0 = performance.now();
      let raf = 0;
      const tick = (now: number) => {
        const u = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - u, 3);
        const cur = from + dist * eased;
        playheadRef.current = cur;
        setPlayhead(cur);
        if (u < 1) {
          raf = requestAnimationFrame(tick);
        } else {
          playheadRef.current = clamped;
          lastClosedBarRef.current = Math.floor(clamped);
          setPlayhead(clamped);
          glideCancelRef.current = null;
        }
      };
      raf = requestAnimationFrame(tick);
      glideCancelRef.current = () => cancelAnimationFrame(raf);
    },
    [active, cancelGlide, limit],
  );

  const acts = active?.acts ?? [];
  const nextIdxRaw = acts.findIndex((a) => playhead <= a.endBar + 0.001);
  const nextIdx = nextIdxRaw >= 0 ? nextIdxRaw : Math.max(0, acts.length - 1);
  const act = acts[nextIdx];
  const atMilestone = Boolean(act && playhead >= act.endBar - 0.001);
  const displayActIdx = atMilestone ? nextIdx : Math.max(0, nextIdx - 1);
  // A chapter's text and annotations describe its last close. During playback,
  // keep the last completed commentary until the next close is observable.
  const previous = nextIdx > 0 ? acts[nextIdx - 1] : undefined;
  const curAct = atMilestone
    ? act
    : previous?.checkpoint && act
    ? {
        ...act,
        marks: previous.marks,
        title: '观察决定之后的跟进',
        narration: '接下来的收盘支持刚才的判断吗？这一幕结束后再统计价格变化。',
        keyInsight: '观察越界收盘能否连续出现。',
      }
    : previous ??
      (act && {
        ...act,
        marks: [],
        checkpoint: undefined,
        title: '观察左侧行情',
        narration: '比较收盘位置，注意价格与均线的距离。',
        keyInsight: '本幕收盘后显示参考线。',
      });
  const hasCheckpoint = Boolean(curAct?.checkpoint && atMilestone);
  const prevTargetIdx = atMilestone ? Math.max(0, displayActIdx - 1) : Math.max(0, nextIdx - 1);
  const nextTargetIdx = atMilestone ? Math.min(acts.length - 1, displayActIdx + 1) : nextIdx;
  const prevDisabled = atMilestone ? displayActIdx <= 0 : playhead <= (acts[0]?.endBar ?? 0);
  const playLocked = limit !== undefined && playhead >= limit;
  const nextDisabled = (atMilestone && displayActIdx >= acts.length - 1) || playLocked;

  // Mark episode completed upon reaching the finale act
  useEffect(() => {
    if (!active) return;
    if (playhead >= active.bars.length) {
      onCompleteTheater(active.id, active.coreId);
    }
  }, [active, playhead, onCompleteTheater]);

  // True 60fps Continuous Breathing Movie Loop
  useEffect(() => {
    if (!isPlaying || !active) return;
    cancelGlide();

    const maxBars = active.bars.length;
    const baseBarsPerSec = speed === 0.5 ? 0.62 : speed === 2 ? 2.35 : 1.18;
    const softBeats = active.acts
      .map((a, idx) => (idx !== decisionActIdx && idx < active.acts.length - 1 ? a.endBar : -1))
      .filter((b) => b > 0);

    let raf = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.06, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      let cur = playheadRef.current;

      // Subtle breathing deceleration right across non-decision act milestones (never a dead freeze!)
      let tempoMul = 1;
      for (const beat of softBeats) {
        if (Math.abs(cur - beat) < 0.45) {
          tempoMul = 0.52;
          break;
        }
      }
      // Gentle cinematic ease-in right into the freeze-frame decision candle
      if (
        decisionBar !== undefined &&
        cpPicked === null &&
        cur < decisionBar &&
        decisionBar - cur < 0.75
      ) {
        tempoMul = Math.min(tempoMul, 0.62);
      }

      let next = cur + dt * baseBarsPerSec * tempoMul;

      // Subtle tactile candle-close tick
      const closedNow = Math.floor(next);
      if (closedNow > lastClosedBarRef.current && closedNow <= maxBars) {
        lastClosedBarRef.current = closedNow;
        const b = active.bars[closedNow - 1];
        if (b) {
          const isBull = b[3] >= b[0];
          const rng = Math.max(1e-9, b[1] - b[2]);
          const isStrong = Math.abs(b[3] - b[0]) / rng >= 0.55;
          soundEngine.playBarTick(isBull, isStrong);
        }
      }

      // Pause gracefully right when the decision candle finishes forming
      if (
        decisionBar !== undefined &&
        cpPicked === null &&
        next >= decisionBar
      ) {
        playheadRef.current = decisionBar;
        lastClosedBarRef.current = Math.floor(decisionBar);
        setPlayhead(decisionBar);
        setIsPlaying(false);
        return;
      }

      // Reached final candle
      if (next >= maxBars) {
        playheadRef.current = maxBars;
        lastClosedBarRef.current = maxBars;
        setPlayhead(maxBars);
        setIsPlaying(false);
        return;
      }

      playheadRef.current = next;
      setPlayhead(next);
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, active, speed, decisionBar, decisionActIdx, cpPicked, cancelGlide]);

  // Clean up glide rAF on unmount
  useEffect(() => () => cancelGlide(), [cancelGlide]);

  const handleTogglePlay = useCallback(() => {
    if (!active) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    cancelGlide();
    if (playheadRef.current >= active.bars.length) {
      // Smooth full replay starting right before Act 1 finishes
      const replayStart = Math.max(6, (active.acts[0]?.endBar ?? 14) - 8);
      playheadRef.current = replayStart;
      lastClosedBarRef.current = Math.floor(replayStart);
      setCpPicked(null);
      setPlayhead(replayStart);
      setIsPlaying(true);
      return;
    }
    if (decisionBar !== undefined && playheadRef.current >= decisionBar && cpPicked === null) return;
    setIsPlaying(true);
  }, [active, isPlaying, cancelGlide, decisionBar, cpPicked]);

  const pickCheckpoint = useCallback(
    (optIdx: number) => {
      if (!hasCheckpoint || !curAct?.checkpoint || cpPicked !== null) return;
      setCpPicked(optIdx);
      if (optIdx === curAct.checkpoint.correctIdx) soundEngine.playCorrect();
      else soundEngine.playTick();
    },
    [curAct, cpPicked, hasCheckpoint],
  );

  // Silent keyboard shortcuts (← / → / Space / 1-3 for checkpoint)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active || !curAct) return;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        (typeof document !== 'undefined' && document.querySelector('[role="dialog"][aria-modal="true"]'))
      ) {
        return;
      }
      if (hasCheckpoint && curAct.checkpoint && cpPicked === null && ['1', '2', '3'].includes(e.key)) {
        const opt = Number(e.key) - 1;
        if (opt < curAct.checkpoint.options.length) {
          e.preventDefault();
          pickCheckpoint(opt);
        }
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!nextDisabled) {
          const nextAct = acts[nextTargetIdx];
          if (nextAct) glideToBar(nextAct.endBar);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (!prevDisabled) {
          const prevAct = acts[prevTargetIdx];
          if (prevAct) glideToBar(prevAct.endBar);
        }
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, acts, curAct, nextDisabled, nextTargetIdx, prevDisabled, prevTargetIdx, hasCheckpoint, cpPicked, pickCheckpoint, glideToBar, handleTogglePlay]);

  if (!active || !curAct) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-muted)' }}>
        正在加载实盘剧场…
      </div>
    );
  }

  const completedSet = new Set(progress.completedKChartIds);
  const completedCount = theaters.filter((t) => completedSet.has(t.id)).length;
  const isAtOrBeforeDecision = decisionBar !== undefined && playhead <= decisionBar + 0.06;
  const isAtEnd = playhead >= active.bars.length;
  const minScrub = 4;
  const maxScrub = active.bars.length;
  const scrubPct = Math.max(0, Math.min(100, ((playhead - minScrub) / Math.max(1, maxScrub - minScrub)) * 100));

  const catalogListNode = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Film size={15} style={{ color: 'var(--accent)' }} />
          <span className="type-body" style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '14.5px' }}>
            实盘剧目
          </span>
        </div>
        <span className="type-meta num-tabular" style={{ color: 'var(--bull)', fontWeight: 650, fontSize: '12px' }}>
          {completedCount} / {theaters.length}
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '10px' }}>
        {REALM_FILTERS.map((f) => {
          const on = realmFilter === f.id;
          return (
            <button
              key={String(f.id)}
              type="button"
              onClick={() => setRealmFilter(f.id)}
              className="ui-interactive type-meta"
              style={{
                padding: '4px 8px',
                borderRadius: '7px',
                border: on ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                backgroundColor: on ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                color: on ? 'var(--accent)' : 'var(--ink-secondary)',
                fontWeight: on ? 650 : 500,
                fontSize: '11.5px',
                cursor: 'pointer',
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="editorial-scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '7px', paddingRight: '2px' }}>
        {filtered.map((ep) => {
          const isSel = ep.id === active.id;
          const done = completedSet.has(ep.id);
          return (
            <button
              key={ep.id}
              type="button"
              onClick={() => {
                setSelectedId(ep.id);
                setMobileCatalogOpen(false);
              }}
              className="ui-interactive"
              style={{
                textAlign: 'left',
                padding: '10px 11px',
                borderRadius: '10px',
                border: isSel ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                backgroundColor: isSel ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <span className="type-meta num-tabular" style={{ fontSize: '11px', fontWeight: 700, color: isSel ? 'var(--accent)' : 'var(--ink-muted)' }}>
                  {String(ep.episodeNo).padStart(2, '0')} · {ep.symbolLabel}
                </span>
                {done && <CheckCircle2 size={14} style={{ color: 'var(--bull)', flexShrink: 0 }} />}
              </div>
              <div
                className="type-meta"
                style={{
                  fontWeight: isSel ? 700 : 600,
                  color: 'var(--ink-primary)',
                  fontSize: '13px',
                  lineHeight: 1.4,
                }}
              >
                {ep.title}
              </div>
              <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '2px' }}>
                {ep.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    style={{
                      fontSize: '10.5px',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--ink-muted)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </>
  );

  return (
    <div className="theater-workspace">
      {/* Main 60fps Continuous Cinema Stage */}
      <div className="theater-stage editorial-scroll">
        {/* Compact Balanced Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', flexShrink: 0 }}>
          <div style={{ minWidth: 0, flex: '1 1 280px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap', marginBottom: '2px' }}>
              <span
                className="type-meta num-tabular"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 700,
                  padding: '1px 8px',
                  borderRadius: '6px',
                  backgroundColor: active.realm === 5 ? 'var(--ict-soft)' : 'var(--accent-soft)',
                  color: active.realm === 5 ? 'var(--ict)' : 'var(--accent)',
                }}
              >
                第 {String(active.episodeNo).padStart(2, '0')} 场 · 第 {active.realm} 境
              </span>
              <span className="type-meta num-tabular" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                {active.symbolLabel} · {active.dateLabel}
              </span>
            </div>
            <h2 className="type-serif-heading" style={{ margin: 0, color: 'var(--ink-primary)', fontSize: '18.5px', lineHeight: 1.32 }}>
              {active.title}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setMobileCatalogOpen(true)}
              className="lg:hidden ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-strong)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--ink-primary)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <ListVideo size={14} />
              剧目
            </button>

            <button
              type="button"
              onClick={() => setShowEma20((v) => !v)}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                borderRadius: '8px',
                border: showEma20 ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                backgroundColor: showEma20 ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: showEma20 ? 'var(--accent)' : 'var(--ink-muted)',
                cursor: 'pointer',
              }}
            >
              <Eye size={13} />
              20EMA
            </button>

            <button
              type="button"
              onClick={() => {
                const pool = filtered.length > 1 ? filtered.filter((t) => t.id !== active.id) : theaters;
                const pick = pool[Math.floor(Math.random() * pool.length)];
                if (pick) setSelectedId(pick.id);
              }}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--ink-secondary)',
                cursor: 'pointer',
              }}
            >
              <Shuffle size={13} />
              随机
            </button>

            <button
              type="button"
              onClick={() => onOpenChapter(active.chapterId)}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
                fontWeight: 650,
                cursor: 'pointer',
              }}
            >
              <BookOpen size={13} />
              六卷
            </button>
          </div>
        </div>

        {/* Breathing Full-Proportion 60fps Real-Market Canvas */}
        <div className="theater-chart-frame">
          <InteractivePAChart
            bars={active.bars}
            ema20={active.ema20}
            visibleCount={Math.ceil(playhead)}
            streamFloat={playhead}
            isStreaming={isPlaying}
            digits={active.digits}
            theme={theme}
            showEma20={showEma20}
            marks={curAct.marks}
            decisionBar={decisionBar}
            blindEdgeActive={isAtOrBeforeDecision && cpPicked === null}
          />
        </div>

        {/* Continuous Timeline Scrubber + Calm Transport Bar */}
        <div
          style={{
            flexShrink: 0,
            padding: '10px 14px',
            borderRadius: '12px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
            display: 'flex',
            flexDirection: 'column',
            gap: '9px',
          }}
        >
          {/* Continuous Film Scrubber with Act Milestone Markers */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', height: '16px' }}>
            <input
              type="range"
              aria-label="实盘时间轴"
              className="theater-scrubber"
              min={minScrub}
              max={maxScrub}
              step={0.1}
              value={playhead}
              onChange={(e) => {
                cancelGlide();
                setIsPlaying(false);
                const val = Math.min(limit ?? maxScrub, Number(e.target.value));
                playheadRef.current = val;
                lastClosedBarRef.current = Math.floor(val);
                setPlayhead(val);
              }}
              style={{
                background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${scrubPct}%, var(--border-hairline) ${scrubPct}%, var(--border-hairline) 100%)`,
              }}
            />
            {active.acts.map((act, i) => {
              const pct = ((act.endBar - minScrub) / Math.max(1, maxScrub - minScrub)) * 100;
              const isCp = Boolean(act.checkpoint);
              return (
                <span
                  key={`tick_${i}`}
                  style={{
                    position: 'absolute',
                    left: `${Math.max(1, Math.min(99, pct))}%`,
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: isCp ? '7px' : '4px',
                    height: isCp ? '7px' : '4px',
                    borderRadius: '50%',
                    backgroundColor: isCp ? 'var(--accent)' : 'var(--ink-muted)',
                    opacity: isCp ? 0.95 : 0.45,
                    pointerEvents: 'none',
                  }}
                />
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            {/* 5 Act Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
              {active.acts.map((act, i) => {
                const isCur = i === displayActIdx;
                const isPast = i < displayActIdx;
                const isCp = Boolean(act.checkpoint);
                return (
                  <button
                    key={`${active.id}_act_${i}`}
                    type="button"
                    onClick={() => glideToBar(act.endBar)}
                    className="ui-interactive type-meta num-tabular"
                    style={{
                      padding: '4px 9px',
                      borderRadius: '7px',
                      border: isCur
                        ? '1px solid var(--accent)'
                        : isCp
                        ? '1px dashed var(--accent)'
                        : '1px solid var(--border-hairline)',
                      backgroundColor: isCur
                        ? 'var(--accent-soft)'
                        : isPast
                        ? 'var(--bull-soft)'
                        : 'var(--bg-canvas)',
                      color: isCur ? 'var(--accent)' : isPast ? 'var(--bull)' : 'var(--ink-secondary)',
                      fontWeight: isCur ? 700 : 500,
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    {act.stageTag}
                  </button>
                );
              })}
            </div>

            {/* Transport Controls + Calm Speed + Bar Counter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="type-meta num-tabular" style={{ fontSize: '12px', color: 'var(--ink-muted)', marginRight: '4px' }}>
                {Math.min(active.bars.length, Math.max(1, Math.floor(playhead)))} / {active.bars.length}
              </span>

              <button
                type="button"
                onClick={() => {
                  const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
                  setSpeed(next);
                }}
                className="ui-interactive type-meta num-tabular"
                style={{
                  height: '32px',
                  padding: '0 9px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--ink-secondary)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: '12px',
                }}
              >
                {speed}×
              </button>

              <button
                type="button"
                disabled={prevDisabled}
                onClick={() => {
                  const prevAct = acts[prevTargetIdx];
                  if (prevAct) glideToBar(prevAct.endBar);
                }}
                aria-label="上一幕"
                className="ui-interactive type-meta"
                style={{
                  height: '32px',
                  width: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: prevDisabled ? 'var(--ink-muted)' : 'var(--ink-primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: prevDisabled ? 'not-allowed' : 'pointer',
                  opacity: prevDisabled ? 0.45 : 1,
                }}
              >
                <ChevronLeft size={15} />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={playLocked}
                aria-label={playLocked ? '实盘剧场等待选择' : isPlaying ? '实盘剧场暂停' : isAtEnd ? '实盘剧场重播' : '实盘剧场流畅播放'}
                className="ui-interactive type-meta"
                style={{
                  height: '32px',
                  padding: '0 14px',
                  borderRadius: '8px',
                  border: playLocked ? '1px solid var(--border-hairline)' : 'none',
                  backgroundColor: playLocked ? 'var(--seg-track-bg)' : isPlaying ? 'var(--accent)' : 'var(--bull)',
                  color: playLocked ? 'var(--ink-muted)' : '#FFFFFF',
                  fontWeight: 650,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: playLocked ? 'not-allowed' : 'pointer',
                  opacity: playLocked ? 0.65 : 1,
                }}
              >
                {isPlaying ? <Pause size={13} /> : isAtEnd ? <RotateCcw size={13} /> : <Play size={13} />}
                {playLocked ? '等待选择' : isPlaying ? '暂停' : isAtEnd ? '重播' : '流畅播放'}
              </button>

              <button
                type="button"
                disabled={nextDisabled}
                onClick={() => {
                  const nextAct = acts[nextTargetIdx];
                  if (nextAct) glideToBar(nextAct.endBar);
                }}
                aria-label="下一幕"
                className="ui-interactive type-meta"
                style={{
                  height: '32px',
                  width: '32px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-strong)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: nextDisabled ? 'var(--ink-muted)' : 'var(--ink-primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: nextDisabled ? 'not-allowed' : 'pointer',
                  opacity: nextDisabled ? 0.45 : 1,
                }}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Clean Breathing Storyboard Card + Freeze-Frame Checkpoint */}
        <div
          key={`${active.id}_card_${displayActIdx}`}
          className="cinema-fade"
          style={{
            flexShrink: 0,
            padding: '14px 16px',
            borderRadius: '13px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
            borderLeft: `3px solid ${hasCheckpoint ? 'var(--accent)' : 'var(--bull)'}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="type-meta" style={{ fontWeight: 700, color: hasCheckpoint ? 'var(--accent)' : 'var(--bull)' }}>
                {curAct.stageTag}
              </span>
              <h3 className="type-serif-heading" style={{ margin: 0, fontSize: '16px', color: 'var(--ink-primary)' }}>
                {curAct.title}
              </h3>
            </div>
          </div>

          <p className="type-body" style={{ margin: 0, color: 'var(--ink-primary)', lineHeight: 1.7, fontSize: '14.5px' }}>
            {curAct.narration}
          </p>

          {/* Interactive Freeze-Frame Decision Checkpoint */}
          {hasCheckpoint && curAct.checkpoint && (
            <div
              style={{
                marginTop: '3px',
                padding: '12px 14px',
                borderRadius: '11px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent)', fontWeight: 700 }} className="type-meta">
                <Sparkles size={14} />
                <span>{cpPicked === -1 ? '已跳过 · 只看复盘' : '定格抉择'}</span>
                {cpPicked === null && <button type="button" className="ui-interactive" style={{ marginLeft: 'auto', color: 'var(--ink-secondary)' }}
                  onClick={() => { setCpPicked(-1); setIsPlaying(true); }}>跳过 · 只看复盘 →</button>}
              </div>
              <div className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)', fontSize: '14px', lineHeight: 1.55 }}>
                {curAct.checkpoint.prompt}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {curAct.checkpoint.options.map((opt, oi) => {
                  const answered = cpPicked !== null;
                  const isPicked = cpPicked === oi;
                  const isRight = oi === curAct.checkpoint!.correctIdx;
                  let border = '1px solid var(--border-hairline)';
                  let bg = 'var(--bg-surface)';
                  let col = 'var(--ink-primary)';
                  if (answered) {
                    if (isRight) {
                      border = '1px solid var(--bull)';
                      bg = 'var(--bull-soft)';
                      col = 'var(--bull)';
                    } else if (isPicked) {
                      border = '1px solid var(--bear)';
                      bg = 'var(--bear-soft)';
                      col = 'var(--bear)';
                    }
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={answered}
                      onClick={() => pickCheckpoint(oi)}
                      className="ui-interactive"
                      style={{
                        textAlign: 'left',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border,
                        backgroundColor: bg,
                        color: col,
                        cursor: answered ? 'default' : 'pointer',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '8px',
                        fontSize: '13.5px',
                        lineHeight: 1.5,
                      }}
                    >
                      <span className="num-tabular" style={{ fontWeight: 700, flexShrink: 0 }}>
                        {oi + 1}.
                      </span>
                      <span style={{ flex: 1 }}>{opt}</span>
                      {answered && isRight && <CheckCircle2 size={15} style={{ flexShrink: 0, alignSelf: 'center' }} />}
                      {answered && isPicked && !isRight && <XCircle size={15} style={{ flexShrink: 0, alignSelf: 'center' }} />}
                    </button>
                  );
                })}
              </div>

              {cpPicked !== null && (
                <div
                  className="cinema-fade"
                  style={{
                    marginTop: '3px',
                    padding: '10px 12px',
                    borderRadius: '9px',
                    backgroundColor: 'var(--bg-surface)',
                    borderLeft: `3px solid ${cpPicked === curAct.checkpoint.correctIdx ? 'var(--bull)' : 'var(--accent)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div className="type-meta" style={{ color: 'var(--ink-primary)', lineHeight: 1.62 }}>
                    {curAct.checkpoint.feedback}
                  </div>
                  {displayActIdx < active.acts.length - 1 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(true);
                        }}
                        className="ui-interactive type-meta"
                        style={{
                          padding: '7px 14px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: 'var(--bull)',
                          color: '#FFFFFF',
                          fontWeight: 650,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        <Play size={13} />
                        回放后续行情 →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Concise Key Insight Footer */}
          <div
            style={{
              padding: '8px 11px',
              borderRadius: '8px',
              backgroundColor: 'var(--bg-canvas)',
              fontSize: '12.5px',
              color: 'var(--ink-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <span>
              <strong style={{ color: 'var(--ink-primary)' }}>盘感要点：</strong>
              {curAct.keyInsight}
            </span>
            {atMilestone && displayActIdx >= active.acts.length - 1 && onJumpToDojo && (
              <button
                type="button"
                onClick={() => onJumpToDojo(active.coreId)}
                className="ui-interactive type-meta"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '7px',
                  border: '1px solid var(--bull)',
                  backgroundColor: 'var(--bull-soft)',
                  color: 'var(--bull)',
                  fontWeight: 650,
                  cursor: 'pointer',
                }}
              >
                <Compass size={13} />
                同类型盲图实战 →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Right Sidebar Catalog (>= 1024px) */}
      <aside className="theater-catalog-pane">{catalogListNode}</aside>

      {/* Mobile / Tablet Slide-Over Episode Drawer (< 1024px) */}
      {mobileCatalogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="选择实盘剧目"
          onClick={() => setMobileCatalogOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            backgroundColor: 'var(--bg-overlay)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cinema-fade"
            style={{
              width: 'min(340px, 88vw)',
              height: '100%',
              backgroundColor: 'var(--bg-surface)',
              borderLeft: '1px solid var(--border-strong)',
              padding: '14px',
              paddingTop: 'calc(14px + var(--safe-top))',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '4px' }}>
              <button
                type="button"
                onClick={() => setMobileCatalogOpen(false)}
                aria-label="关闭剧目列表"
                style={{
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--ink-secondary)',
                  borderRadius: '7px',
                  width: '28px',
                  height: '28px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </div>
            {catalogListNode}
          </div>
        </div>
      )}
    </div>
  );
}
