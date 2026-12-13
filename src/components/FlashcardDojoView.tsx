import {
  BookOpen,
  CheckCircle2,
  Crosshair,
  Eye,
  HelpCircle,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ContrastRound,
  ForwardReading,
  PARealm,
  ThemeId,
  UserProgressState,
  V4BlindDrill,
  V4ClickHunterDrill,
  V4ConceptCard,
} from '../types/schema';
import { InteractivePAChart } from './InteractivePAChart';
import { computeNextSrsIntervalDays } from '../engine/progressStore';
import { soundEngine } from '../engine/soundEngine';
import { RichInlineText } from './RichInlineText';
import { OrderFlowPractice } from './OrderFlowPractice';

export type DojoMode = 'GAME' | 'BLIND' | 'HUNTER' | 'CARDS';

interface FlashcardDojoViewProps {
  blindDrills: V4BlindDrill[];
  hunterDrills: V4ClickHunterDrill[];
  cards: V4ConceptCard[];
  theme: ThemeId;
  progress: UserProgressState;
  initialCoreFilter?: string | null;
  initialRealmFilter?: PARealm | null;
  initialMode?: DojoMode;
  initialGameSub?: 'SINGLE' | 'PAIR';
  onModeChange?: (mode: DojoMode) => void;
  onReading: (reading: ForwardReading) => void;
  onContrast: (round: ContrastRound) => void;
  onRecordDrill: (drillId: string, coreId: string, isCorrect: boolean) => void;
  onRateSrs: (kind: 'card' | 'case', itemId: string, rating: 0 | 1 | 2) => void;
  onOpenChapter: (chapterId: string) => void;
  onTargetCoreInCinema: (coreId: string) => void;
}

const REALM_OPTIONS: { id: 'ALL' | PARealm; label: string }[] = [
  { id: 'ALL', label: '全部六境' },
  { id: 1, label: '一境·识K' },
  { id: 2, label: '二境·辨势' },
  { id: 3, label: '三境·数浪' },
  { id: 4, label: '四境·猎反' },
  { id: 5, label: '五境·透视' },
  { id: 6, label: '六境·方程' },
];

export function FlashcardDojoView({
  blindDrills,
  hunterDrills,
  cards,
  theme,
  progress,
  initialCoreFilter,
  initialRealmFilter,
  initialMode = 'GAME',
  initialGameSub = 'SINGLE',
  onModeChange,
  onRecordDrill,
  onReading,
  onContrast,
  onRateSrs,
  onOpenChapter,
  onTargetCoreInCinema,
}: FlashcardDojoViewProps) {
  const [mode, setMode] = useState<DojoMode>(initialMode);
  const [realmFilter, setRealmFilter] = useState<'ALL' | PARealm>(initialRealmFilter ?? 'ALL');
  const [coreFilter, setCoreFilter] = useState<string>(initialCoreFilter || 'ALL');
  const [onlyUnread, setOnlyUnread] = useState<boolean>(false);
  const [onlyDue, setOnlyDue] = useState<boolean>(false);
  const [showEma20, setShowEma20] = useState<boolean>(true);

  // Mode 1: Blind Replay state
  const [blindIdx, setBlindIdx] = useState<number>(0);
  const [blindAnswer, setBlindAnswer] = useState<{ item: V4BlindDrill; choice: number } | null>(null);
  const pickedOpt = blindAnswer?.choice ?? null;
  const [confidence, setConfidence] = useState<'HIGH' | 'LOW' | null>(null);
  const [peekBlind, setPeekBlind] = useState<boolean>(false);
  const [replayNonce, setReplayNonce] = useState<number>(0);

  // Mode 2: Click-Hunter state
  const [hunterIdx, setHunterIdx] = useState<number>(0);
  const [hunterAnswer, setHunterAnswer] = useState<{ item: V4ClickHunterDrill; bar: number } | null>(null);
  const pickedBar = hunterAnswer?.bar ?? null;
  const [showHint, setShowHint] = useState<boolean>(false);

  // Mode 3: Original Concept Cards state
  const [cardIdx, setCardIdx] = useState<number>(0);
  const [cardFlipped, setCardFlipped] = useState<boolean>(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialRealmFilter) {
      setRealmFilter(initialRealmFilter);
      setBlindIdx(0);
      setHunterIdx(0);
      setCardIdx(0);
    }
  }, [initialRealmFilter]);

  useEffect(() => {
    if (initialCoreFilter) {
      setCoreFilter(initialCoreFilter);
      setBlindIdx(0);
      setHunterIdx(0);
      setCardIdx(0);
      setBlindAnswer(null);
      setHunterAnswer(null);
    }
  }, [initialCoreFilter]);

  const completedSet = useMemo(() => new Set(progress.completedCaseIds), [progress.completedCaseIds]);
  const masteredSet = useMemo(() => new Set(progress.masteredCardIds), [progress.masteredCardIds]);
  const nowMs = Date.now();

  const dueBlindCount = useMemo(
    () =>
      blindDrills.filter((d) => {
        const r = progress.srsCases[d.id];
        return r && !r.graduated && r.dueAt > 0 && r.dueAt <= nowMs;
      }).length,
    [blindDrills, progress.srsCases, nowMs],
  );

  const dueCardCount = useMemo(
    () =>
      cards.filter((c) => {
        const r = progress.srsCards[c.id];
        return r && !r.graduated && r.dueAt > 0 && r.dueAt <= nowMs;
      }).length,
    [cards, progress.srsCards, nowMs],
  );

  const filteredBlind = useMemo(() => {
    let list = blindDrills;
    if (realmFilter !== 'ALL') list = list.filter((d) => d.realm === realmFilter);
    if (coreFilter !== 'ALL') list = list.filter((d) => d.coreId === coreFilter);
    if (onlyUnread) list = list.filter((d) => !completedSet.has(d.id));
    if (onlyDue) {
      list = list.filter((d) => {
        const r = progress.srsCases[d.id];
        return r && !r.graduated && r.dueAt > 0 && r.dueAt <= nowMs;
      });
    }
    return list;
  }, [blindDrills, realmFilter, coreFilter, onlyUnread, onlyDue, completedSet, progress.srsCases, nowMs]);

  const filteredHunter = useMemo(() => {
    let list = hunterDrills;
    if (realmFilter !== 'ALL') list = list.filter((d) => d.realm === realmFilter);
    if (coreFilter !== 'ALL') list = list.filter((d) => d.coreId === coreFilter);
    if (onlyUnread) list = list.filter((d) => !completedSet.has(d.id));
    return list;
  }, [hunterDrills, realmFilter, coreFilter, onlyUnread, completedSet]);

  const filteredCards = useMemo(() => {
    let list = cards;
    if (realmFilter !== 'ALL') list = list.filter((c) => c.realm === realmFilter);
    if (coreFilter !== 'ALL') list = list.filter((c) => c.coreId === coreFilter);
    if (onlyUnread) list = list.filter((c) => !masteredSet.has(c.id));
    if (onlyDue) {
      list = list.filter((c) => {
        const r = progress.srsCards[c.id];
        return r && !r.graduated && r.dueAt > 0 && r.dueAt <= nowMs;
      });
    }
    return list;
  }, [cards, realmFilter, coreFilter, onlyUnread, onlyDue, masteredSet, progress.srsCards, nowMs]);

  const curBlind = blindAnswer?.item ?? filteredBlind[blindIdx % Math.max(1, filteredBlind.length)] ?? null;
  const curHunter = hunterAnswer?.item ?? filteredHunter[hunterIdx % Math.max(1, filteredHunter.length)] ?? null;
  const curCard = filteredCards[cardIdx % Math.max(1, filteredCards.length)] ?? null;

  const blindAnswered = pickedOpt !== null;
  const hunterAnswered = pickedBar !== null;
  const hunterHit = curHunter && pickedBar !== null ? curHunter.targetBars.includes(pickedBar) : false;

  const nextBlind = (reschedule = false) => {
    setBlindAnswer(null);
    setPeekBlind(false);
    setConfidence(null);
    setBlindIdx(i => onlyUnread || (onlyDue && reschedule) ? i : (i + 1) % Math.max(1, filteredBlind.length));
  };

  const randomBlind = () => {
    setBlindAnswer(null);
    setPeekBlind(false);
    setConfidence(null);
    setBlindIdx(Math.floor(Math.random() * Math.max(1, filteredBlind.length)));
  };

  const nextHunter = () => {
    setHunterAnswer(null);
    setShowHint(false);
    setHunterIdx(i => onlyUnread ? i : (i + 1) % Math.max(1, filteredHunter.length));
  };

  const randomHunter = () => {
    setHunterAnswer(null);
    setShowHint(false);
    setHunterIdx(Math.floor(Math.random() * Math.max(1, filteredHunter.length)));
  };

  const pickBlindOption = (idx: number) => {
    if (!curBlind || blindAnswered) return;
    setBlindAnswer({ item: curBlind, choice: idx });
    setPeekBlind(false);
    const ok = idx === curBlind.correctIdx;
    onRecordDrill(curBlind.id, curBlind.coreId, ok);
    if (ok) soundEngine.playCorrect();
    else soundEngine.playTick();
  };

  const pickHunterBar = (bar1: number) => {
    if (!curHunter || hunterAnswered) return;
    setHunterAnswer({ item: curHunter, bar: bar1 });
    const hit = curHunter.targetBars.includes(bar1);
    onRecordDrill(curHunter.id, curHunter.coreId, hit);
    if (hit) soundEngine.playCorrect();
    else soundEngine.playTick();
  };

  const coreFilterLabel = useMemo(() => {
    if (coreFilter === 'ALL') return '';
    return (
      cards.find((c) => c.coreId === coreFilter)?.coreName ??
      blindDrills.find((d) => d.coreId === coreFilter)?.coreName ??
      hunterDrills.find((d) => d.coreId === coreFilter)?.coreName ??
      coreFilter
    );
  }, [coreFilter, cards, blindDrills, hunterDrills]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
      if (mode === 'BLIND' && curBlind) {
        if (!blindAnswered && ['1', '2', '3'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          if (idx < curBlind.options.length) {
            e.preventDefault();
            pickBlindOption(idx);
          }
        } else if (blindAnswered && (e.key === 'Enter' || e.key === 'ArrowRight')) {
          e.preventDefault();
          nextBlind();
        }
      } else if (mode === 'HUNTER' && curHunter) {
        if (hunterAnswered && (e.key === 'Enter' || e.key === 'ArrowRight')) {
          e.preventDefault();
          nextHunter();
        }
      } else if (mode === 'CARDS' && curCard) {
        if (e.key === ' ') {
          e.preventDefault();
          setCardFlipped((v) => !v);
        } else if (cardFlipped && ['1', '2', '3'].includes(e.key)) {
          e.preventDefault();
          const rating = (Number(e.key) - 1) as 0 | 1 | 2;
          onRateSrs('card', curCard.id, rating);
          if (rating === 2) soundEngine.playCorrect();
          else soundEngine.playTick();
          setCardFlipped(false);
          if (!onlyDue && !(onlyUnread && rating === 2)) setCardIdx((i) => (i + 1) % Math.max(1, filteredCards.length));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setCardFlipped(false);
          setCardIdx((i) => (i + 1) % Math.max(1, filteredCards.length));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, curBlind, blindAnswered, curHunter, hunterAnswered, curCard, cardFlipped, filteredCards.length, onlyUnread, onlyDue, confidence]);

  const doneBlindCount = blindDrills.filter((d) => completedSet.has(d.id)).length;
  const doneHunterCount = hunterDrills.filter((d) => completedSet.has(d.id)).length;
  const doneCardCount = cards.filter((c) => masteredSet.has(c.id)).length;

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Top Mode & Filter Strip */}
      <div
        style={{
          padding: '10px 16px',
          borderBottom: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Group 1: Independent Real-Market Blind Practice */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '3px',
              borderRadius: '10px',
              backgroundColor: 'var(--seg-track-bg)',
              border: '1px solid var(--border-hairline)',
              gap: '2px',
            }}
          >
            {[
              { id: 'GAME' as const, short: '博弈', label: '博弈盲读', icon: <Target size={13} /> },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === mode) return;
                    setMode(tab.id);
                    onModeChange?.(tab.id);
                    setBlindAnswer(null);
                    setConfidence(null);
                    setHunterAnswer(null);
                    setPeekBlind(false);
                    setShowHint(false);
                    setCardFlipped(false);
                    setOnlyDue(false);
                  }}
                  className="ui-interactive type-meta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    padding: '5px 9px',
                    borderRadius: '7px',
                    border: 'none',
                    backgroundColor: active ? 'var(--seg-active-bg)' : 'transparent',
                    color: active ? 'var(--ink-primary)' : 'var(--ink-muted)',
                    fontWeight: active ? 650 : 500,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.icon}
                  <span className="sm:hidden" style={{ fontSize: '12px' }}>{tab.short}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Group 2: Curated Drills & Concept Cards */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '3px',
              borderRadius: '10px',
              backgroundColor: 'var(--seg-track-bg)',
              border: '1px solid var(--border-hairline)',
              gap: '2px',
            }}
          >
            {[
              { id: 'BLIND' as const, short: '精选', label: `精选盲图 (${blindDrills.length})`, icon: <Play size={13} /> },
              { id: 'HUNTER' as const, short: '点图', label: `点图猎手 (${hunterDrills.length})`, icon: <Crosshair size={13} /> },
              { id: 'CARDS' as const, short: '思辨卡', label: `思辨卡 (${cards.length})`, icon: <Sparkles size={13} /> },
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === mode) return;
                    setMode(tab.id);
                    onModeChange?.(tab.id);
                    setBlindAnswer(null);
                    setConfidence(null);
                    setHunterAnswer(null);
                    setPeekBlind(false);
                    setShowHint(false);
                    setCardFlipped(false);
                    setOnlyDue(false);
                  }}
                  className="ui-interactive type-meta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    padding: '5px 9px',
                    borderRadius: '7px',
                    border: 'none',
                    backgroundColor: active ? 'var(--seg-active-bg)' : 'transparent',
                    color: active ? 'var(--ink-primary)' : 'var(--ink-muted)',
                    fontWeight: active ? 650 : 500,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.icon}
                  <span className="sm:hidden" style={{ fontSize: '12px' }}>{tab.short}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {mode !== 'GAME' && <>
          <select
            aria-label="按六境筛选"
            value={String(realmFilter)}
            onChange={(e) => {
              const v = e.target.value;
              setRealmFilter(v === 'ALL' ? 'ALL' : (Number(v) as PARealm));
              setCoreFilter('ALL');
              setBlindIdx(0);
              setHunterIdx(0);
              setCardIdx(0);
              setBlindAnswer(null);
              setHunterAnswer(null);
            }}
            className="type-meta ui-interactive"
            style={{
              height: '32px',
              padding: '0 9px',
              borderRadius: '8px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
              cursor: 'pointer',
            }}
          >
            {REALM_OPTIONS.map((r) => (
              <option key={String(r.id)} value={String(r.id)}>
                {r.label}
              </option>
            ))}
          </select>

          {coreFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => {
                setCoreFilter('ALL');
                setBlindAnswer(null);
                setConfidence(null);
                setHunterAnswer(null);
                setCardFlipped(false);
              }}
              className="ui-interactive type-meta"
              style={{
                padding: '4px 9px',
                borderRadius: '7px',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              专项筛选：{coreFilterLabel} ×
            </button>
          )}

          <label className="type-meta" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--ink-secondary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyUnread}
              onChange={(e) => {
                setOnlyUnread(e.target.checked);
                setOnlyDue(false);
                setBlindIdx(0);
                setHunterIdx(0);
                setCardIdx(0);
                setBlindAnswer(null);
                setConfidence(null);
                setHunterAnswer(null);
                setPeekBlind(false);
                setShowHint(false);
                setCardFlipped(false);
              }}
            />
            只看未练
          </label>

          {mode !== 'HUNTER' && (
            <button
              type="button"
              onClick={() => {
                setOnlyDue((v) => !v);
                setOnlyUnread(false);
                setBlindIdx(0);
                setCardIdx(0);
                setBlindAnswer(null);
                setPeekBlind(false);
                setCardFlipped(false);
              }}
              className="ui-interactive type-meta num-tabular"
              style={{
                padding: '4px 9px',
                borderRadius: '7px',
                border: onlyDue ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                backgroundColor: onlyDue ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                color: onlyDue ? 'var(--accent)' : 'var(--ink-secondary)',
                fontWeight: onlyDue ? 650 : 500,
                cursor: 'pointer',
              }}
            >
              待巩固 ({mode === 'BLIND' ? dueBlindCount : dueCardCount})
            </button>
          )}

          </>}
          {mode !== 'CARDS' && (
            <button
              type="button"
              onClick={() => setShowEma20((v) => !v)}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '7px',
                border: showEma20 ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                backgroundColor: showEma20 ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                color: showEma20 ? 'var(--accent)' : 'var(--ink-muted)',
                cursor: 'pointer',
              }}
            >
              <Eye size={13} />
              20EMA
            </button>
          )}
        </div>

        <div className="hidden sm:block type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
          {mode === 'GAME'
            ? `单图 ${progress.forwardReadings?.length ?? 0} · 对照 ${progress.contrastRounds?.filter((r) => !r.retry).length ?? 0}`
            : mode === 'BLIND'
            ? `已完成盲图 ${doneBlindCount} / ${blindDrills.length}`
            : mode === 'HUNTER'
            ? `已完成点图 ${doneHunterCount} / ${hunterDrills.length}`
            : `已掌握思辨卡 ${doneCardCount} / ${cards.length}`}
        </div>
      </div>

      {/* ===================================================================== */}
      {mode === 'GAME' && (
        <OrderFlowPractice
          theme={theme}
          showEma={showEma20}
          market={progress.lastBundleId}
          initialSubMode={initialGameSub}
          forwardHistory={progress.forwardReadings ?? []}
          contrastHistory={progress.contrastRounds ?? []}
          onReading={onReading}
          onContrast={onContrast}
        />
      )}

      {/* MODE 1: 100% Pure-Chinese Real-Market Blind Replay Drill              */}
      {/* ===================================================================== */}
      {mode === 'BLIND' && (
        <div className="workspace-main">
          {!curBlind ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', color: 'var(--ink-muted)' }}>
              <span>当前筛选下暂无题目</span>
              <button
                type="button"
                onClick={() => {
                  setRealmFilter('ALL');
                  setCoreFilter('ALL');
                  setOnlyUnread(false);
                  setOnlyDue(false);
                }}
                className="ui-interactive type-meta"
                style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)', cursor: 'pointer' }}
              >
                重置全部筛选
              </button>
            </div>
          ) : (
            <>
              {/* Left: Dynamic Pure-Chinese Real-Market Canvas */}
              <div className="stage-pane" style={{ padding: '10px 12px', gap: '8px', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      className="type-meta num-tabular"
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        backgroundColor: blindAnswered && curBlind.realm === 5 ? 'var(--ict-soft)' : 'var(--accent-soft)',
                        color: blindAnswered && curBlind.realm === 5 ? 'var(--ict)' : 'var(--accent)',
                      }}
                    >
                      {blindAnswered ? curBlind.coreName : '精选案例 · 已按后续走势筛选'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {blindAnswered && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPeekBlind((v) => !v)}
                          className="ui-interactive type-meta"
                          style={{
                            padding: '5px 10px',
                            borderRadius: '7px',
                            border: '1px solid var(--border-hairline)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--ink-secondary)',
                            cursor: 'pointer',
                          }}
                        >
                          {peekBlind ? '查看后续推演' : '回看盲图切点'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPeekBlind(true);
                            window.setTimeout(() => {
                              setPeekBlind(false);
                              setReplayNonce((n) => n + 1);
                            }, 60);
                          }}
                          className="ui-interactive type-meta"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '5px 10px',
                            borderRadius: '7px',
                            border: '1px solid var(--bull)',
                            backgroundColor: 'var(--bull-soft)',
                            color: 'var(--bull)',
                            fontWeight: 650,
                            cursor: 'pointer',
                          }}
                        >
                          <RotateCcw size={12} />
                          再演一遍
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    flex: '1 1 0',
                    minHeight: 0,
                    borderRadius: '14px',
                    border: '1px solid var(--border-hairline)',
                    backgroundColor: 'var(--bg-canvas)',
                    overflow: 'hidden',
                    boxShadow: 'var(--shadow-subtle)',
                  }}
                >
                  <InteractivePAChart
                    key={`${curBlind.id}_${replayNonce}`}
                    bars={curBlind.bars}
                    ema20={curBlind.ema20}
                    visibleCount={blindAnswered && !peekBlind ? curBlind.bars.length : curBlind.cutIdx}
                    digits={curBlind.digits}
                    theme={theme}
                    showEma20={showEma20}
                    marks={blindAnswered && !peekBlind ? [...curBlind.contextMarks, ...curBlind.revealMarks] : curBlind.contextMarks}
                    decisionBar={curBlind.cutIdx}
                    blindEdgeActive={!blindAnswered || peekBlind}
                    msPerBar={60}
                    symbolLabel={curBlind.symbolLabel}
                    dateLabel={
                      blindAnswered && !peekBlind
                        ? `已推演后续 ${curBlind.bars.length - curBlind.cutIdx} 根真实 K 线`
                        : `盲图定格于第 ${curBlind.cutIdx} 根`
                    }
                  />
                </div>
              </div>

              {/* Right: Decision, Confidence Calibration & Live Aftermath Debrief */}
              <aside className="mentor-pane editorial-scroll" style={{ padding: '16px 16px', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                    {blindAnswered ? '本题复盘 · ' + curBlind.id : '第 ' + (blindIdx % filteredBlind.length + 1) + ' / ' + filteredBlind.length + ' 题'}
                  </span>
                  <button
                    type="button"
                    onClick={randomBlind}
                    className="ui-interactive type-meta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 9px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--ink-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <Shuffle size={12} />
                    换一道
                  </button>
                </div>

                <h3 className="type-serif-heading" style={{ margin: 0, fontSize: '16px', color: 'var(--ink-primary)', lineHeight: 1.48 }}>
                  {curBlind.prompt}
                </h3>

                {/* Honest Pre-Answer Confidence Calibration */}
                {!blindAnswered && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="type-meta" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                      把握度（可选）
                    </span>
                    {(['HIGH', 'LOW'] as const).map((cf) => {
                      const on = confidence === cf;
                      return (
                        <button
                          key={cf}
                          type="button"
                          onClick={() => setConfidence(cf)}
                          className="ui-interactive type-meta"
                          style={{
                            padding: '3px 9px',
                            borderRadius: '6px',
                            border: on ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                            backgroundColor: on ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            color: on ? 'var(--accent)' : 'var(--ink-secondary)',
                            fontSize: '12px',
                            fontWeight: on ? 650 : 500,
                            cursor: 'pointer',
                          }}
                        >
                          {cf === 'HIGH' ? '语境清晰，有把握' : '拿不准，试探一下'}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 3 Anti-Tell Options */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {curBlind.options.map((opt, oi) => {
                    const isPicked = pickedOpt === oi;
                    const isRight = oi === curBlind.correctIdx;
                    let border = '1px solid var(--border-hairline)';
                    let bg = 'var(--bg-canvas)';
                    let col = 'var(--ink-primary)';
                    if (blindAnswered) {
                      if (isRight) {
                        border = '1px solid var(--bull)';
                        bg = 'var(--bull-soft)';
                        col = 'var(--bull)';
                      } else if (isPicked) {
                        border = '1px solid var(--accent)';
                        bg = 'var(--accent-soft)';
                        col = 'var(--accent)';
                      }
                    }
                    return (
                      <button
                        key={oi}
                        type="button"
                        disabled={blindAnswered}
                        onClick={() => pickBlindOption(oi)}
                        className="ui-interactive"
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border,
                          backgroundColor: bg,
                          color: col,
                          cursor: blindAnswered ? 'default' : 'pointer',
                          display: 'flex',
                          alignItems: 'baseline',
                          gap: '8px',
                          fontSize: '13.5px',
                          lineHeight: 1.52,
                        }}
                      >
                        <span className="num-tabular" style={{ fontWeight: 700, flexShrink: 0 }}>
                          {oi + 1}.
                        </span>
                        <span style={{ flex: 1 }}>{opt}</span>
                        {blindAnswered && isRight && <CheckCircle2 size={16} style={{ flexShrink: 0, alignSelf: 'center' }} />}
                      </button>
                    );
                  })}
                </div>

                {/* Post-Answer Debrief & SRS Calibration */}
                {blindAnswered && (
                  <div
                    className="cinema-fade"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      paddingTop: '10px',
                      borderTop: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--bg-canvas)',
                        borderLeft: `3px solid ${pickedOpt === curBlind.correctIdx ? 'var(--bull)' : 'var(--accent)'}`,
                      }}
                    >
                      <div className="type-meta" style={{ fontWeight: 700, color: pickedOpt === curBlind.correctIdx ? 'var(--bull)' : 'var(--accent)', marginBottom: '4px' }}>
                        {pickedOpt === curBlind.correctIdx
                          ? confidence === 'HIGH'
                            ? '符合参考解释 · 你报了高把握'
                            : '符合参考解释 · 回看支持证据'
                          : confidence === 'HIGH'
                          ? '高把握但与参考解释不同 · 复查前提'
                          : '盘面视角对照 · 结合左侧真实后续复盘'}
                      </div>
                      <p className="type-meta" style={{ margin: 0, color: 'var(--ink-primary)', lineHeight: 1.65 }}>
                        {curBlind.explanation}
                      </p>
                      <div className="type-meta" style={{ marginTop: '7px', fontSize: '12px', color: 'var(--ink-secondary)' }}>
                        <strong style={{ color: 'var(--ink-primary)' }}>一句话沉淀：</strong>
                        {curBlind.takeaway}
                      </div>
                    </div>

                    {/* Calm Ebbinghaus SRS Rating */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                        {[
                          { r: 0 as const, label: '没想起来', tone: 'var(--bear)' },
                          { r: 1 as const, label: '有点模糊', tone: 'var(--accent)' },
                          { r: 2 as const, label: '清楚记得', tone: 'var(--bull)' },
                        ].map((b) => {
                          const days = computeNextSrsIntervalDays(progress.srsCases[curBlind.id], b.r);
                          return (
                            <button
                              key={b.r}
                              type="button"
                              onClick={() => {
                                onRateSrs('case', curBlind.id, b.r);
                                nextBlind(true);
                              }}
                              className="ui-interactive type-meta"
                              style={{
                                padding: '6px 6px',
                                borderRadius: '8px',
                                border: '1px solid var(--border-hairline)',
                                backgroundColor: 'var(--bg-canvas)',
                                color: b.tone,
                                fontWeight: 650,
                                cursor: 'pointer',
                                fontSize: '12px',
                              }}
                            >
                              {b.label}
                              <div style={{ fontSize: '10.5px', color: 'var(--ink-muted)', fontWeight: 400 }}>
                                {days === null ? '已毕业' : `${days}天后`}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                    <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => nextBlind()}
                        className="ui-interactive type-meta"
                        style={{
                          flex: 1,
                          padding: '8px 12px',
                          borderRadius: '9px',
                          border: 'none',
                          backgroundColor: 'var(--bull)',
                          color: '#FFFFFF',
                          fontWeight: 650,
                          cursor: 'pointer',
                        }}
                      >
                        下一题 →
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChapter(curBlind.chapterId)}
                        className="ui-interactive type-meta"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          border: '1px solid var(--border-strong)',
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--ink-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        <BookOpen size={13} />
                        六卷
                      </button>
                      <button
                        type="button"
                        onClick={() => onTargetCoreInCinema(curBlind.coreId)}
                        className="ui-interactive type-meta"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          border: '1px solid var(--border-strong)',
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--ink-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        <Target size={13} />
                        影院
                      </button>
                    </div>
                  </div>
                )}
              </aside>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 2: Click-the-Candle Hunter (点图猎手 — Eye-Hand Muscle Memory!)   */}
      {/* ===================================================================== */}
      {mode === 'HUNTER' && (
        <div className="workspace-main">
          {!curHunter ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', color: 'var(--ink-muted)' }}>
              <span>当前筛选下暂无点图猎手关卡</span>
              <button
                type="button"
                onClick={() => {
                  setRealmFilter('ALL');
                  setCoreFilter('ALL');
                  setOnlyUnread(false);
                }}
                className="ui-interactive type-meta"
                style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--border-strong)', backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)', cursor: 'pointer' }}
              >
                重置全部筛选
              </button>
            </div>
          ) : (
            <>
              <div className="stage-pane" style={{ padding: '10px 12px', gap: '8px', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      className="type-meta"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Crosshair size={12} />
                      点图猎手 · 第 {curHunter.realm} 境
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    flex: '1 1 0',
                    minHeight: 0,
                    borderRadius: '14px',
                    border: hunterAnswered
                      ? `1.5px solid ${hunterHit ? 'var(--bull)' : 'var(--accent)'}`
                      : '1.5px dashed var(--accent)',
                    backgroundColor: 'var(--bg-canvas)',
                    overflow: 'hidden',
                    boxShadow: 'var(--shadow-subtle)',
                  }}
                >
                  <InteractivePAChart
                    key={curHunter.id}
                    bars={curHunter.bars}
                    ema20={curHunter.ema20}
                    visibleCount={hunterAnswered ? curHunter.bars.length : curHunter.huntEndBar}
                    digits={curHunter.digits}
                    theme={theme}
                    showEma20={showEma20}
                    marks={hunterAnswered ? curHunter.revealMarks : []}
                    decisionBar={curHunter.huntEndBar}
                    blindEdgeActive={!hunterAnswered}
                    clickSelectEnabled={!hunterAnswered}
                    pickedBar={pickedBar}
                    correctBars={hunterAnswered ? curHunter.targetBars : []}
                    onPickBar={pickHunterBar}
                    msPerBar={60}
                    symbolLabel={curHunter.symbolLabel}
                    dateLabel={
                      hunterAnswered
                        ? `目标 #${curHunter.primaryBar}`
                        : `1–${curHunter.huntEndBar} 根`
                    }
                  />
                </div>
              </div>

              <aside className="mentor-pane editorial-scroll" style={{ padding: '16px 16px', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                    {hunterAnswered ? '本题复盘 · ' + curHunter.id : '第 ' + (hunterIdx % filteredHunter.length + 1) + ' / ' + filteredHunter.length + ' 关'}
                  </span>
                  <button
                    type="button"
                    onClick={randomHunter}
                    className="ui-interactive type-meta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 9px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--ink-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <Shuffle size={12} />
                    换一关
                  </button>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '11px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '5px', fontSize: '12px' }}>
                    寻靶任务 · {curHunter.coreName}
                  </div>
                  <h3 className="type-serif-heading" style={{ margin: 0, fontSize: '16px', color: 'var(--ink-primary)', lineHeight: 1.5 }}>
                    {curHunter.prompt}
                  </h3>
                </div>

                {!hunterAnswered && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      className="ui-interactive type-meta"
                      style={{
                        alignSelf: 'flex-start',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '5px 10px',
                        borderRadius: '7px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--ink-secondary)',
                        cursor: 'pointer',
                      }}
                    >
                      <HelpCircle size={13} />
                      {showHint ? '收起提示' : '需要一点视觉提示？'}
                    </button>
                    {showHint && (
                      <div
                        className="cinema-fade type-meta"
                        style={{
                          padding: '9px 11px',
                          borderRadius: '9px',
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--ink-primary)',
                          lineHeight: 1.58,
                        }}
                      >
                        {curHunter.hint}
                      </div>
                    )}
                  </div>
                )}

                {hunterAnswered && (
                  <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div
                      style={{
                        padding: '11px 13px',
                        borderRadius: '10px',
                        backgroundColor: hunterHit ? 'var(--bull-soft)' : 'var(--bear-soft)',
                        border: `1px solid ${hunterHit ? 'var(--bull)' : 'var(--bear)'}`,
                      }}
                    >
                      <div className="type-meta" style={{ fontWeight: 700, color: hunterHit ? 'var(--bull)' : 'var(--bear)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                        {hunterHit ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                        <span>
                          {hunterHit
                            ? `命中参考区 · 你点了第 ${pickedBar} 根，中心在第 ${curHunter.primaryBar} 根`
                            : `你点的是第 ${pickedBar} 根，参考位置在第 ${curHunter.primaryBar} 根（绿底高亮区）`}
                        </span>
                      </div>
                      <p className="type-meta" style={{ margin: 0, color: 'var(--ink-primary)', lineHeight: 1.62 }}>
                        {curHunter.explanation}
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={nextHunter}
                        className="ui-interactive type-meta"
                        style={{
                          flex: 1,
                          padding: '9px 12px',
                          borderRadius: '9px',
                          border: 'none',
                          backgroundColor: 'var(--bull)',
                          color: '#FFFFFF',
                          fontWeight: 650,
                          cursor: 'pointer',
                        }}
                      >
                        下一关 →
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChapter(curHunter.chapterId)}
                        className="ui-interactive type-meta"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '9px 11px',
                          borderRadius: '9px',
                          border: '1px solid var(--border-strong)',
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--ink-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        <BookOpen size={13} />
                        深读六卷
                      </button>
                    </div>
                  </div>
                )}
              </aside>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 3: 120 Original Chinese SRS Concept Cards (from Six Volumes)     */}
      {/* ===================================================================== */}
      {mode === 'CARDS' && (
        <div
          className="editorial-scroll"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '22px 16px 36px',
            gap: '14px',
          }}
        >
          {!curCard ? (
            <div style={{ color: 'var(--ink-muted)', marginTop: '48px' }}>当前筛选下暂无待巩固闪卡</div>
          ) : (
            <div style={{ width: 'min(660px, 100%)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                  第 {(cardIdx % filteredCards.length) + 1} / {filteredCards.length} 张 · 第 {curCard.realm} 境 · {curCard.coreName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCardFlipped(false);
                    setCardIdx(Math.floor(Math.random() * filteredCards.length));
                  }}
                  className="ui-interactive type-meta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 10px',
                    borderRadius: '7px',
                    border: '1px solid var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  <Shuffle size={12} />
                  随机抽一张
                </button>
              </div>

              <div
                onClick={() => setCardFlipped((v) => !v)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setCardFlipped((v) => !v);
                  }
                }}
                className="ui-interactive"
                style={{
                  minHeight: '290px',
                  padding: '26px 24px',
                  borderRadius: '16px',
                  border: `1.5px solid ${cardFlipped ? 'var(--bull)' : 'var(--border-strong)'}`,
                  backgroundColor: 'var(--bg-surface)',
                  boxShadow: 'var(--shadow-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '16px',
                }}
              >
                <div>
                  <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '8px', fontSize: '12px' }}>
                    {cardFlipped ? '核心本质与防坑边界' : '思辨提问'}
                  </div>
                  <h3 className="type-serif-heading" style={{ margin: 0, fontSize: '20px', color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                    {curCard.termLabel}
                  </h3>
                  <p className="type-body" style={{ margin: '10px 0 0 0', color: 'var(--ink-secondary)', lineHeight: 1.7 }}>
                    {curCard.frontPrompt}
                  </p>
                </div>

                {cardFlipped ? (
                  <div
                    className="cinema-fade"
                    style={{
                      paddingTop: '14px',
                      borderTop: '1px solid var(--border-hairline)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div className="type-body" style={{ color: 'var(--ink-primary)', lineHeight: 1.72, fontSize: '15px' }}>
                      <RichInlineText text={curCard.backCore} />
                    </div>
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: '9px',
                        backgroundColor: 'var(--bg-canvas)',
                        borderLeft: '3px solid var(--bear)',
                        fontSize: '13px',
                        color: 'var(--ink-secondary)',
                        lineHeight: 1.62,
                      }}
                    >
                      <strong style={{ color: 'var(--ink-primary)' }}>防踩坑边界：</strong>
                      <RichInlineText text={curCard.pitfall} />
                    </div>
                  </div>
                ) : (
                  <div className="type-meta" style={{ color: 'var(--ink-muted)', textAlign: 'center', paddingTop: '14px', borderTop: '1px dashed var(--border-hairline)' }}>
                    翻开核对
                  </div>
                )}
              </div>

              {cardFlipped && (
                <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    {[
                      { r: 0 as const, label: '没想起来', tone: 'var(--bear)' },
                      { r: 1 as const, label: '有点模糊', tone: 'var(--accent)' },
                      { r: 2 as const, label: '清楚记得', tone: 'var(--bull)' },
                    ].map((b) => {
                      const days = computeNextSrsIntervalDays(progress.srsCards[curCard.id], b.r);
                      return (
                        <button
                          key={b.r}
                          type="button"
                          onClick={() => {
                            onRateSrs('card', curCard.id, b.r);
                            if (b.r === 2) soundEngine.playCorrect();
                            else soundEngine.playTick();
                            setCardFlipped(false);
                            if (!onlyDue && !(onlyUnread && b.r === 2)) setCardIdx((i) => (i + 1) % filteredCards.length);
                          }}
                          className="ui-interactive type-meta"
                          style={{
                            padding: '10px 8px',
                            borderRadius: '10px',
                            border: '1px solid var(--border-strong)',
                            backgroundColor: 'var(--bg-surface)',
                            color: b.tone,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {b.label}
                          <div style={{ fontSize: '11px', color: 'var(--ink-muted)', fontWeight: 400, marginTop: '2px' }}>
                            {days === null ? '已毕业' : `${days} 天后复现`}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => onOpenChapter(curCard.chapterId)}
                      className="ui-interactive type-meta"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--accent)',
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        fontWeight: 650,
                        cursor: 'pointer',
                      }}
                    >
                      <BookOpen size={13} />
                      回读《原创六卷》· {curCard.chapterTitle}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCardFlipped(false);
                        setCardIdx((i) => (i + 1) % filteredCards.length);
                      }}
                      className="ui-interactive type-meta"
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--ink-secondary)',
                        cursor: 'pointer',
                      }}
                    >
                      跳过下一张 →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
