import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Crosshair,
  Film,
  Gauge,
  Newspaper,
  Scale,
  ShieldAlert,
  Sliders,
  Sparkles,
  Target,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  MarketBundleId,
  OriginalCurriculumIndex,
  PARealm,
  UserProgressState,
  V4BlindDrill,
  V4ClickHunterDrill,
  V4ConceptCard,
  V4TheaterEpisode,
  VaultCatalog,
} from '../types/schema';
import {
  BROOKS_STRENGTH_AXES,
  MARKET_CYCLE_ATLAS,
  type CycleAtlasPhase,
} from '../content/paMasterclassNotes';
import { getWeakestCores, REALM_DEFS, TOTAL_PA_BUDGET_HOURS } from '../engine/progressionEngine';
import { CandleAnatomySandbox } from './CandleAnatomySandbox';
import type { DojoMode } from './FlashcardDojoView';

export type DojoSubTab = 'PRESCRIPTION' | 'SANDBOX' | 'EQUATION' | 'CYCLE';

interface DojoHubViewProps {
  blindDrills: V4BlindDrill[];
  hunterDrills: V4ClickHunterDrill[];
  cards: V4ConceptCard[];
  theaters: V4TheaterEpisode[];
  curriculum: OriginalCurriculumIndex | null;
  catalog: VaultCatalog | null;
  progress: UserProgressState;
  initialSubTab?: DojoSubTab;
  onTargetCoreInCinema: (coreId: string) => void;
  onSelectMarketInCinema: (bundleId: MarketBundleId) => void;
  onEnterCinemaObserve: () => void;
  onOpenDojoMode: (mode: DojoMode, realm?: PARealm, sub?: 'SINGLE' | 'PAIR') => void;
  onOpenTheater: (episodeId: string) => void;
  onOpenChapter: (chapterId: string) => void;
}

export function DojoHubView({
  blindDrills,
  hunterDrills,
  cards,
  theaters,
  curriculum,
  catalog,
  progress,
  initialSubTab = 'PRESCRIPTION',
  onTargetCoreInCinema,
  onSelectMarketInCinema,
  onEnterCinemaObserve,
  onOpenDojoMode,
  onOpenTheater,
  onOpenChapter,
}: DojoHubViewProps) {
  const [subTab, setSubTab] = useState<DojoSubTab>(initialSubTab);
  const [selectedRealm, setSelectedRealm] = useState<PARealm>(progress.unlockedRealm);
  const [visitedSandbox, setVisitedSandbox] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pa_visited_sandbox') === '1';
    } catch {
      return false;
    }
  });

  const openSandbox = () => {
    setSubTab('SANDBOX');
    setVisitedSandbox(true);
    try {
      localStorage.setItem('pa_visited_sandbox', '1');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // ---------------------------------------------------------------------------
  // 1. Six-Realm Guided Growth Path Metrics
  // ---------------------------------------------------------------------------
  const allCores = useMemo(() => catalog?.coreGroups.flatMap((g) => g.cores) ?? [], [catalog]);
  const weakCores = useMemo(() => getWeakestCores(allCores, progress, 3), [allCores, progress]);
  const topWeakCore = weakCores[0] ?? null;

  const readSet = useMemo(() => new Set(progress.readUnitIds), [progress.readUnitIds]);
  const theaterDoneSet = useMemo(() => new Set(progress.completedKChartIds), [progress.completedKChartIds]);
  const drillDoneSet = useMemo(() => new Set(progress.completedCaseIds), [progress.completedCaseIds]);

  const dueSrsCount = useMemo(() => {
    const now = Date.now();
    let cnt = 0;
    for (const r of Object.values(progress.srsCards)) {
      if (!r.graduated && r.dueAt > 0 && r.dueAt <= now) cnt++;
    }
    for (const r of Object.values(progress.srsCases)) {
      if (!r.graduated && r.dueAt > 0 && r.dueAt <= now) cnt++;
    }
    return cnt;
  }, [progress.srsCards, progress.srsCases]);

  const realmStats = useMemo(() => {
    return REALM_DEFS.map((rd) => {
      const chs = curriculum?.chapters.filter((c) => c.realm === rd.realm) ?? [];
      const chDone = chs.filter((c) => readSet.has(c.id)).length;
      const nextCh = chs.find((c) => !readSet.has(c.id)) ?? chs[0] ?? null;

      const ths = theaters.filter((t) => t.realm === rd.realm);
      const thDone = ths.filter((t) => theaterDoneSet.has(t.id)).length;
      const nextTh = ths.find((t) => !theaterDoneSet.has(t.id)) ?? ths[0] ?? null;

      const bds = blindDrills.filter((d) => d.realm === rd.realm);
      const hts = hunterDrills.filter((d) => d.realm === rd.realm);
      const totalDrills = bds.length + hts.length;
      const doneDrills = [...bds, ...hts].filter((d) => drillDoneSet.has(d.id)).length;

      const totalSteps = Math.max(1, chs.length + ths.length + Math.min(10, totalDrills));
      const doneSteps = chDone + thDone + Math.min(10, doneDrills);
      const pct = Math.min(100, Math.round((doneSteps / totalSteps) * 100));

      return {
        def: rd,
        chTotal: chs.length,
        chDone,
        nextCh,
        thTotal: ths.length,
        thDone,
        nextTh,
        totalDrills,
        doneDrills,
        blindTotal: bds.length,
        hunterTotal: hts.length,
        pct,
      };
    });
  }, [curriculum, theaters, blindDrills, hunterDrills, readSet, theaterDoneSet, drillDoneSet]);

  const activeRealmStat = realmStats.find((r) => r.def.realm === selectedRealm) ?? realmStats[0];

  // ---------------------------------------------------------------------------
  // 3. Trader's Equation Interactive Heatmap Lab
  // ---------------------------------------------------------------------------
  const [winProbPct, setWinProbPct] = useState<number>(60);
  const [rewardRatio, setRewardRatio] = useState<number>(1.5);
  const [trapTab, setTrapTab] = useState<'TF_NOISE' | 'MARTINGALE'>('TF_NOISE');

  const [costR, setCostR] = useState(0);
  const prob = winProbPct / 100;
  const expectedR = Number((prob * rewardRatio - (1 - prob) - costR).toFixed(4));
  const breakevenPct = ((1 + costR) * 100 / (1 + rewardRatio)).toFixed(2);
  const archetypeInfo = useMemo(() => {
    const sensitivity = (0.05 * (rewardRatio + 1)).toFixed(3);
    const evLabel = `${expectedR >= 0 ? '+' : ''}${expectedR.toFixed(2)}R`;
    const baseNote = `教学算例 · 概念参考：假设每亏 1R、每赚 ${rewardRatio.toFixed(1)}R、往返成本 ${costR.toFixed(2)}R。胜率每低估或高估 5 个百分点，期望相差 ${sensitivity}R；分批止盈、滑点与提前离场都会改写实际分布。`;

    if (expectedR < -0.02) {
      return {
        label: `负期望警示区 (${evLabel})`,
        tone: 'var(--bear)',
        note: `${baseNote} —— 接近铁丝网/区间中部盲追的常见亏损数学，继续加大频率只会加速回撤。`,
      };
    }
    if (expectedR < 0.08) {
      return {
        label: `临界成本敏感区 (${evLabel})`,
        tone: 'var(--accent)',
        note: `${baseNote} —— 略微滑点或一次犹豫离场就足以把正期望吞回负区间，最考验纪律。`,
      };
    }
    if (prob >= 0.58 && rewardRatio >= 1.5) {
      return {
        label: `高胜率 + 强赔率区 (${evLabel})`,
        tone: 'var(--bull)',
        note: `${baseNote} —— 接近教材中贴近斜率 EMA20 的强顺势 H2/L2 理想结构区间。`,
      };
    }
    if (prob >= 0.6 && rewardRatio < 1.0) {
      return {
        label: `高频剥头皮算例 (${evLabel})`,
        tone: 'var(--bull)',
        note: `${baseNote} —— 窄目标需要极高胜率来覆盖 1R 风险与往返成本，稍微连续失误就需要多笔扳回。`,
      };
    }
    return {
      label: `宽赔率波段 / MTR 算例 (${evLabel})`,
      tone: 'var(--bull)',
      note: `${baseNote} —— 哪怕胜率不到一半，只要能守住结构给足 ≥2R 空间而非提前平仓，依然保有清晰正期望。`,
    };
  }, [expectedR, prob, rewardRatio, costR]);

  // ---------------------------------------------------------------------------
  // 4. Market Cycle Atlas & 5-Axis Strength Audit
  // ---------------------------------------------------------------------------
  const [selectedPhaseId, setSelectedPhaseId] = useState<CycleAtlasPhase['id']>('BREAKOUT');
  const selectedPhase =
    MARKET_CYCLE_ATLAS.find((p) => p.id === selectedPhaseId) ?? MARKET_CYCLE_ATLAS[0];
  const [checkedAxes, setCheckedAxes] = useState<Record<string, boolean>>({
    bar_quality: true,
    overlap_gaps: true,
    pullback_depth: false,
    key_levels: true,
    opponent_fail: false,
  });

  const strengthScore = Object.values(checkedAxes).filter(Boolean).length;
  const strengthVerdict =
    strengthScore === 0
      ? { title: '尚未记录支持证据', color: 'var(--ink-muted)', action: '先选一个方向，再逐项勾选图上看得见的证据。未勾选也可能只是信息不足。' }
      : strengthScore <= 2
      ? { title: '支持证据较少', color: 'var(--accent)', action: '找出使你保留意见的收盘或位置。若在区间中部，先量两侧到边界的空间。' }
      : { title: '多项证据同向', color: 'var(--bull)', action: '多项勾选可能描述的是同一段推进。做多看上方阻力，做空看下方支撑。比较盈利空间与止损距离，明确跟进失败时如何离场。' };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Sub-navigation bar (2x2 clean grid on mobile, inline pill bar on >=640px) */}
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
        <div
          className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto"
          style={{
            gap: '4px',
            padding: '3px',
            borderRadius: '10px',
            backgroundColor: 'var(--seg-track-bg)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {(
            [
              ['PRESCRIPTION', '六境成长', '六境阶梯成长路线', Sparkles],
              ['SANDBOX', 'K线沙盘', 'K 线解剖互动沙盘', Sliders],
              ['EQUATION', '交易者方程', '交易者方程曲面', Scale],
              ['CYCLE', '周期与强势', '周期星环与强势体检', Compass],
            ] as const
          ).map(([id, shortLbl, fullLbl, Icon]) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className="ui-interactive type-meta"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  padding: '6px 10px',
                  borderRadius: '7px',
                  border: 'none',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  backgroundColor: active ? 'var(--seg-active-bg)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  fontWeight: active ? 650 : 500,
                }}
              >
                <Icon size={14} color={active ? 'var(--accent)' : 'currentColor'} />
                <span className="sm:hidden">{shortLbl}</span>
                <span className="hidden sm:inline">{fullLbl}</span>
              </button>
            );
          })}
        </div>

        {dueSrsCount > 0 && (
          <div className="hidden md:flex type-meta num-tabular" style={{ color: 'var(--accent)', fontWeight: 600 }}>
            <span>今日待巩固 {Math.min(20, dueSrsCount)} 张</span>
          </div>
        )}
      </div>

      {/* Scrollable Studio Canvas */}
      <div className="editorial-scroll" style={{ flex: 1, padding: '20px 18px 40px' }}>
        <div style={{ maxWidth: '1120px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* =================================================================
              TAB 1: GUIDED SIX-REALM GROWTH MAP + 20-YEAR CHRONICLES ENTRY
          ================================================================== */}
          {subTab === 'PRESCRIPTION' && (
            <>
              {/* Zero-Foundation 3-Step Beginner Ramp-Up (Visible before full warmup; zero hard lock!) */}
              {(() => {
                const s1Done = visitedSandbox || progress.totalBarsWatched >= 15;
                const s2Done = progress.readUnitIds.length > 0 || progress.completedKChartIds.length > 0;
                const s3Done = progress.totalBarsWatched >= 15;
                if (s1Done && s2Done && s3Done) return null;
                return (
                  <div
                    style={{
                      padding: '16px 20px',
                      borderRadius: '16px',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--accent)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <Sparkles size={15} color="var(--accent)" />
                        <span className="type-body" style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
                          零基础启蒙 · 建议先用 3 分钟铺好地基
                        </span>
                      </div>
                      <span className="type-meta num-tabular" style={{ color: 'var(--accent)', fontWeight: 650, fontSize: '12px' }}>
                        已完成 {[s1Done, s2Done, s3Done].filter(Boolean).length} / 3
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '11px',
                          backgroundColor: 'var(--bg-canvas)',
                          border: s1Done ? '1px solid var(--bull)' : '1px solid var(--border-hairline)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <div>
                          <div className="type-meta" style={{ fontWeight: 700, color: s1Done ? 'var(--bull)' : 'var(--accent)', marginBottom: '3px' }}>
                            {s1Done ? '✓ ' : '① '}玩懂一根 K 线的语言
                          </div>
                          <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12.5px', lineHeight: 1.55 }}>
                            不用背术语，亲手拖动实体与影线，感受同一根蜡烛在不同背景下的反转含义。
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={openSandbox}
                          className="ui-interactive type-meta"
                          style={{
                            alignSelf: 'flex-start',
                            padding: '6px 11px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: 'var(--accent)',
                            color: 'var(--bg-canvas)',
                            fontWeight: 650,
                            cursor: 'pointer',
                          }}
                        >
                          打开 K 线沙盘 →
                        </button>
                      </div>

                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '11px',
                          backgroundColor: 'var(--bg-canvas)',
                          border: s2Done ? '1px solid var(--bull)' : '1px solid var(--border-hairline)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <div>
                          <div className="type-meta" style={{ fontWeight: 700, color: s2Done ? 'var(--bull)' : 'var(--bull)', marginBottom: '3px' }}>
                            {s2Done ? '✓ ' : '② '}读首篇白话或看首场电影
                          </div>
                          <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12.5px', lineHeight: 1.55 }}>
                            先读第 01 篇建立多空博弈直觉，或直接看第 01 场 60fps 实盘流式电影。
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => onOpenChapter('v1-01')}
                            className="ui-interactive type-meta"
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              border: '1px solid var(--border-strong)',
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--ink-primary)',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            读第 01 篇
                          </button>
                          <button
                            type="button"
                            onClick={() => theaters[0] && onOpenTheater(theaters[0].id)}
                            className="ui-interactive type-meta"
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              border: '1px solid var(--bull)',
                              backgroundColor: 'var(--bull-soft)',
                              color: 'var(--bull)',
                              fontWeight: 650,
                              cursor: 'pointer',
                            }}
                          >
                            看第 01 场 →
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '11px',
                          backgroundColor: 'var(--bg-canvas)',
                          border: s3Done ? '1px solid var(--bull)' : '1px solid var(--border-hairline)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <div>
                          <div className="type-meta" style={{ fontWeight: 700, color: s3Done ? 'var(--bull)' : 'var(--ink-primary)', marginBottom: '3px' }}>
                            {s3Done ? '✓ ' : '③ '}观察规则，再独立读图
                          </div>
                          <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12.5px', lineHeight: 1.55 }}>
                            影院支持 5m + 形成中 15m/1H 因果多周期与连续交易日回放，同步推演挂单、撤单、改口与离场。看完一段，去博弈盲读练盘感。
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={onEnterCinemaObserve}
                          className="ui-interactive type-meta"
                          style={{
                            alignSelf: 'flex-start',
                            padding: '6px 11px',
                            borderRadius: '8px',
                            border: '1px solid var(--border-strong)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--ink-primary)',
                            fontWeight: 650,
                            cursor: 'pointer',
                          }}
                        >
                          打开历史回放 →
                        </button>
                        <button type="button" className="type-meta ui-interactive"
                          style={{ alignSelf: 'flex-start', color: 'var(--accent)', padding: '6px 0', cursor: 'pointer' }}
                          onClick={() => onOpenDojoMode('GAME', undefined, 'SINGLE')}>博弈盲读 · 单图快刷 →</button>
                        <button type="button" className="type-meta ui-interactive"
                          style={{ alignSelf: 'flex-start', color: 'var(--accent)', padding: '4px 0', cursor: 'pointer' }}
                          onClick={() => onOpenDojoMode('GAME', undefined, 'PAIR')}>双图对照 · 看同形态博弈分化 →</button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Hero Welcome */}
              <div
                style={{
                  padding: '20px 24px',
                  borderRadius: '16px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                }}
              >
                <div style={{ maxWidth: '640px' }}>
                  <div className="type-meta num-tabular" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '4px' }}>
                    48 小时价格行为精修地图 · 已专注 {((progress.totalWatchSec ?? 0) / 3600).toFixed(1)} / {TOTAL_PA_BUDGET_HOURS} 小时
                  </div>
                  <h1 className="type-serif-heading" style={{ margin: 0, color: 'var(--ink-primary)', fontSize: '21px', lineHeight: 1.38 }}>
                    六境分配 5h → 7h → 9h → 10h → 9h → 8h，把看盘直觉练扎实
                  </h1>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDojoMode(
                        'HUNTER',
                        activeRealmStat && activeRealmStat.hunterTotal > 0 ? selectedRealm : undefined,
                      )
                    }
                    className="ui-interactive type-meta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '10px 15px',
                      borderRadius: '10px',
                      border: '1px solid var(--bull)',
                      backgroundColor: 'var(--bull-soft)',
                      color: 'var(--bull)',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Crosshair size={15} />
                    <span>直接玩点图猎手</span>
                  </button>
                  <button
                    type="button"
                    onClick={openSandbox}
                    className="ui-interactive type-meta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '10px 15px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: 'var(--accent)',
                      color: 'var(--bg-canvas)',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Sliders size={15} />
                    <span>玩 K 线解剖沙盘</span>
                  </button>
                </div>
              </div>

              {/* 6-Realm Interactive Stepper Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(168px, 1fr))', gap: '10px' }}>
                {realmStats.map((rs) => {
                  const isSel = rs.def.realm === selectedRealm;
                  const isUnlocked = progress.preferences.sandboxMode || rs.def.realm <= progress.unlockedRealm;
                  return (
                    <button
                      key={rs.def.realm}
                      type="button"
                      onClick={() => setSelectedRealm(rs.def.realm)}
                      className="ui-interactive"
                      style={{
                        textAlign: 'left',
                        padding: '13px 14px',
                        borderRadius: '13px',
                        border: isSel ? '1.5px solid var(--accent)' : '1px solid var(--border-hairline)',
                        backgroundColor: isSel ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '7px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <span
                          className="type-meta num-tabular"
                          style={{
                            fontWeight: 700,
                            fontSize: '12px',
                            color: isSel ? 'var(--accent)' : isUnlocked ? 'var(--ink-primary)' : 'var(--ink-muted)',
                          }}
                        >
                          {rs.def.badge}
                        </span>
                        <span className="type-meta num-tabular" style={{ fontSize: '11.5px', color: rs.pct >= 100 ? 'var(--bull)' : 'var(--ink-muted)', fontWeight: 650 }}>
                          {rs.pct}%
                        </span>
                      </div>
                      <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '13.5px' }}>
                        {rs.def.name}
                      </div>
                      <div style={{ height: '4px', borderRadius: '99px', backgroundColor: 'var(--bg-canvas)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${rs.pct}%`,
                            height: '100%',
                            borderRadius: '99px',
                            backgroundColor: rs.pct >= 100 ? 'var(--bull)' : 'var(--accent)',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                      <div className="type-meta num-tabular" style={{ fontSize: '11px', color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                        {rs.def.budgetHours}h · 六卷 {rs.chDone}/{rs.chTotal} · 剧场 {rs.thDone}/{rs.thTotal}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Realm 3-Step Guided Quest Loop */}
              {activeRealmStat && (
                <div
                  style={{
                    padding: '18px 20px',
                    borderRadius: '16px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                    <div>
                      <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                        当前聚焦 · {activeRealmStat.def.badge} · {activeRealmStat.def.name}
                      </span>
                      <p className="type-meta" style={{ margin: '3px 0 0 0', color: 'var(--ink-secondary)' }}>
                        {activeRealmStat.def.subtitle}
                      </p>
                    </div>
                    <span className="type-meta num-tabular" style={{ color: 'var(--bull)', fontWeight: 650 }}>
                      本境完成度 {activeRealmStat.pct}%
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                    {/* Step 1: Read */}
                    <div
                      style={{
                        padding: '15px 16px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700 }}>第一步 · 精读原理</span>
                          <BookOpen size={15} color="var(--accent)" />
                        </div>
                        <div className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)', fontSize: '14.5px', marginBottom: '4px' }}>
                          {activeRealmStat.nextCh ? activeRealmStat.nextCh.title : `卷${selectedRealm} 全部已精读`}
                        </div>
                        <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12.5px', lineHeight: 1.55 }}>
                          本境原创六卷已读 {activeRealmStat.chDone}/{activeRealmStat.chTotal} 篇，内嵌纯中文可播放真实盘面图解。
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenChapter(activeRealmStat.nextCh?.id ?? `v${selectedRealm}-01`)}
                        className="ui-interactive type-meta"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 11px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-strong)',
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--ink-primary)',
                          fontWeight: 650,
                          cursor: 'pointer',
                        }}
                      >
                        <span>{activeRealmStat.chDone > 0 ? '继续精读下一篇' : '翻开本境第一篇'}</span>
                        <ArrowRight size={14} color="var(--accent)" />
                      </button>
                    </div>

                    {/* Step 2: Watch Interactive Theater */}
                    <div
                      style={{
                        padding: '15px 16px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span className="type-meta" style={{ color: 'var(--bull)', fontWeight: 700 }}>第二步 · 看实盘电影</span>
                          <Film size={15} color="var(--bull)" />
                        </div>
                        <div className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)', fontSize: '14.5px', marginBottom: '4px' }}>
                          {activeRealmStat.nextTh ? activeRealmStat.nextTh.title : `本境 4 场剧场已全部看完`}
                        </div>
                        <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12.5px', lineHeight: 1.55 }}>
                          已看 {activeRealmStat.thDone}/{activeRealmStat.thTotal} 场 · 60fps 真实历史行情逐幕展开 + 第三幕关键 K 线定格抉择。
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => activeRealmStat.nextTh && onOpenTheater(activeRealmStat.nextTh.id)}
                        className="ui-interactive type-meta"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 11px',
                          borderRadius: '8px',
                          border: '1px solid var(--bull)',
                          backgroundColor: 'var(--bull-soft)',
                          color: 'var(--bull)',
                          fontWeight: 650,
                          cursor: 'pointer',
                        }}
                      >
                        <span>进入本境实盘剧场</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>

                    {/* Step 3: Practice Blind & Click Hunter */}
                    <div
                      style={{
                        padding: '15px 16px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span className="type-meta" style={{ color: 'var(--ict)', fontWeight: 700 }}>
                            {activeRealmStat.hunterTotal > 0 ? '第三步 · 盲图与点图实战' : '第三步 · 盲图与双图对照'}
                          </span>
                          <Crosshair size={15} color="var(--ict)" />
                        </div>
                        <div className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)', fontSize: '14.5px', marginBottom: '4px' }}>
                          {activeRealmStat.hunterTotal > 0
                            ? `盲图推演 + 点图猎手（已练 ${activeRealmStat.doneDrills} / ${activeRealmStat.totalDrills}）`
                            : `盲图推演（已练 ${activeRealmStat.doneDrills} / ${activeRealmStat.totalDrills}）+ 80 组双图对照`}
                        </div>
                        <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12.5px', lineHeight: 1.55 }}>
                          {activeRealmStat.hunterTotal > 0
                            ? '作答后动态推演后续 15 根真实行情，或直接在 K 线图上点出关键转折棒。'
                            : '综合检验交易者方程：对比同形态下为何一方空间充裕、另一方受阻失效。'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => onOpenDojoMode('BLIND', selectedRealm)}
                          className="ui-interactive type-meta"
                          style={{
                            flex: 1,
                            padding: '8px 8px',
                            borderRadius: '8px',
                            border: '1px solid var(--border-strong)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--ink-primary)',
                            fontWeight: 650,
                            cursor: 'pointer',
                          }}
                        >
                          盲图推演 →
                        </button>
                        {activeRealmStat.hunterTotal > 0 ? (
                          <button
                            type="button"
                            onClick={() => onOpenDojoMode('HUNTER', selectedRealm)}
                            className="ui-interactive type-meta"
                            style={{
                              flex: 1,
                              padding: '8px 8px',
                              borderRadius: '8px',
                              border: '1px solid var(--ict)',
                              backgroundColor: 'var(--ict-soft)',
                              color: 'var(--ict)',
                              fontWeight: 650,
                              cursor: 'pointer',
                            }}
                          >
                            点图猎手 →
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenDojoMode('GAME', undefined, 'PAIR')}
                            className="ui-interactive type-meta"
                            style={{
                              flex: 1,
                              padding: '8px 8px',
                              borderRadius: '8px',
                              border: '1px solid var(--ict)',
                              backgroundColor: 'var(--ict-soft)',
                              color: 'var(--ict)',
                              fontWeight: 650,
                              cursor: 'pointer',
                            }}
                          >
                            双图对照 →
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 20-Year Historical Chronicles with Financial News Telegraph */}
              <div
                style={{
                  padding: '16px 20px',
                  borderRadius: '15px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Newspaper size={16} color="var(--accent)" />
                  <span className="type-body" style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
                    历史日线与财经事件 · 期货自 2006 年起，比特币自 2013 年起
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                  {(
                    [
                      { id: 'spx_1d' as MarketBundleId, name: '标普期货 ES · 日线', note: '次贷海啸 · 疫情熔断 · AI 慢牛' },
                      { id: 'xau_1d' as MarketBundleId, name: '黄金期货 GC · 日线', note: '首破千关 · 十年大区间 · 冲顶史诗' },
                      { id: 'btc_1d' as MarketBundleId, name: '比特币 · 历史日线', note: '三次减半 · FTX 出清 · 现货 ETF' },
                      { id: 'ndx_1d' as MarketBundleId, name: '纳指期货 NQ · 日线', note: '高弹性成长脉冲与深回撤样本' },
                    ]
                  ).map((chr) => (
                    <button
                      key={chr.id}
                      type="button"
                      onClick={() => onSelectMarketInCinema(chr.id)}
                      className="ui-interactive"
                      style={{
                        textAlign: 'left',
                        padding: '11px 13px',
                        borderRadius: '10px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '13px' }}>
                          {chr.name}
                        </div>
                        <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-muted)', marginTop: '2px' }}>
                          {chr.note}
                        </div>
                      </div>
                      <ArrowRight size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Tools Row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
                <button
                  type="button"
                  onClick={() => onOpenDojoMode('CARDS')}
                  className="ui-interactive"
                  style={{
                    textAlign: 'left',
                    padding: '15px 17px',
                    borderRadius: '13px',
                    border: '1px solid var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div className="type-meta" style={{ color: 'var(--bull)', fontWeight: 700, marginBottom: '3px' }}>
                      间隔巩固 · 120 张原创中文思辨卡
                    </div>
                    <div className="type-meta" style={{ color: 'var(--ink-secondary)' }}>
                      已掌握 {progress.masteredCardIds.length} / {cards.length} 张 · 按 1/3/7/16/35 天节奏无压力巩固。
                    </div>
                  </div>
                  <CheckCircle2 size={19} color="var(--bull)" style={{ flexShrink: 0 }} />
                </button>

                <button
                  type="button"
                  onClick={() => onTargetCoreInCinema(topWeakCore?.id ?? 'bar-count')}
                  className="ui-interactive"
                  style={{
                    textAlign: 'left',
                    padding: '15px 17px',
                    borderRadius: '13px',
                    border: '1px solid var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '3px' }}>
                      实盘影院靶向慢看{topWeakCore ? ` · ${topWeakCore.name}` : ''}
                    </div>
                    <div className="type-meta" style={{ color: 'var(--ink-secondary)' }}>
                      用 0.25×/0.5× 慢放实盘 K 线，结合透明五维剖面卡与手绘趋势线反复打磨。
                    </div>
                  </div>
                  <Target size={19} color="var(--accent)" style={{ flexShrink: 0 }} />
                </button>
              </div>
            </>
          )}

          {/* =================================================================
              TAB 2: INTERACTIVE CANDLE ANATOMY SANDBOX (PLAY TO LEARN!)
          ================================================================== */}
          {subTab === 'SANDBOX' && <CandleAnatomySandbox />}

          {/* =================================================================
              TAB 3: AL BROOKS TRADER'S EQUATION INTERACTIVE HEATMAP LAB
          ================================================================== */}
          {subTab === 'EQUATION' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '18px', alignItems: 'start' }}>
              <div
                style={{
                  padding: '20px',
                  borderRadius: '16px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                }}
              >
                <div>
                  <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650 }}>
                    AL BROOKS 交易者方程 · TRADER&apos;S EQUATION
                  </div>
                  <h2 className="type-serif-heading" style={{ margin: '4px 0 0', color: 'var(--ink-primary)' }}>
                    净期望 = P × 盈利 − (1 − P) × 亏损 − 成本
                  </h2>
                </div>

                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: `1px solid ${archetypeInfo.tone}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div className="type-meta" style={{ color: 'var(--ink-muted)' }}>每笔净期望（按初始风险 R 计）</div>
                    <div
                      className="type-serif-heading num-tabular"
                      style={{
                        fontSize: '26px',
                        color: archetypeInfo.tone,
                      }}
                    >
                      {expectedR >= 0 ? '+' : ''}
                      {expectedR.toFixed(3)} R
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="type-meta" style={{ color: 'var(--ink-muted)' }}>当前盈亏比所需保本胜率</div>
                    <div className="type-body num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 700 }}>
                      P ≈ {breakevenPct}%（当前 {winProbPct}%）
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }} className="type-meta num-tabular">
                      <span style={{ color: 'var(--ink-secondary)' }}>假设胜率 P</span>
                      <strong style={{ color: 'var(--ink-primary)' }}>{winProbPct}%</strong>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={85}
                      step={1}
                      value={winProbPct}
                      onChange={(e) => setWinProbPct(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--accent)' }}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }} className="type-meta num-tabular">
                      <span style={{ color: 'var(--ink-secondary)' }}>平均盈利 / 初始风险</span>
                      <strong style={{ color: 'var(--ink-primary)' }}>{rewardRatio.toFixed(1)} : 1</strong>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={4.0}
                      step={0.1}
                      value={rewardRatio}
                      onChange={(e) => setRewardRatio(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--accent)' }}
                    />
                  </label>
                  <label className="type-meta num-tabular" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span>每笔往返成本（手续费、点差与滑点）</span>
                      <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{costR.toFixed(2)} R</span>
                    </div>
                    <input type="range" min={0} max={0.3} step={0.01} value={costR}
                      onChange={e => setCostR(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--accent)' }} />
                  </label>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {[
                    { name: '紧通道剥头皮 (70% × 0.5R)', p: 70, r: 0.5 },
                    { name: '顺势波段 H2/L2 (60% × 1.5R)', p: 60, r: 1.5 },
                    { name: '主要反转 MTR (40% × 2.5R)', p: 40, r: 2.5 },
                    { name: '负期望反例 (35% × 1.0R)', p: 35, r: 1.0 },
                  ].map((pre) => (
                    <button
                      key={pre.name}
                      type="button"
                      onClick={() => {
                        setWinProbPct(pre.p);
                        setRewardRatio(pre.r);
                      }}
                      className="ui-interactive type-meta"
                      style={{
                        padding: '4px 9px',
                        borderRadius: '7px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--ink-secondary)',
                        cursor: 'pointer',
                      }}
                    >
                      {pre.name}
                    </button>
                  ))}
                </div>

                <div style={{ width: '100%', overflow: 'hidden' }}>
                  <svg viewBox="0 0 420 225" style={{ width: '100%', height: 'auto', display: 'block' }}>
                    {(() => {
                      const pCols = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85];
                      const rRows = [4.0, 3.5, 3.0, 2.5, 2.0, 1.5, 1.0, 0.5, 0.4];
                      const padL = 44;
                      const padT = 14;
                      const cw = 26;
                      const ch = 21;
                      const cells: React.ReactNode[] = [];

                      rRows.forEach((rv, ri) => {
                        cells.push(
                          <text
                            key={`yl_${ri}`}
                            x={padL - 8}
                            y={padT + ri * ch + ch * 0.5 + 3}
                            textAnchor="end"
                            fill="var(--ink-muted)"
                            fontSize="10"
                          >
                            {rv.toFixed(1)}R
                          </text>,
                        );
                        pCols.forEach((pv, ci) => {
                          const ev = Number(((pv / 100) * rv - (1 - pv / 100) - costR).toFixed(4));
                          const pos = ev > 0;
                          const alpha = Math.min(0.82, Math.max(0.12, Math.abs(ev) * 0.55));
                          const fill = ev === 0 ? 'var(--border-strong)' : pos ? `rgba(14, 166, 140, ${alpha.toFixed(2)})` : `rgba(240, 68, 82, ${alpha.toFixed(2)})`;
                          cells.push(
                            <rect
                              key={`c_${ri}_${ci}`}
                              x={padL + ci * cw + 1}
                              y={padT + ri * ch + 1}
                              width={cw - 2}
                              height={ch - 2}
                              rx={4}
                              fill={fill}
                              style={{ cursor: 'pointer' }}
                              onClick={() => {
                                setWinProbPct(pv);
                                setRewardRatio(rv);
                              }}
                            />,
                          );
                        });
                      });

                      const xTicks = new Set([0, 3, 6, 9, 11, 13]);
                      pCols.forEach((pv, ci) => {
                        if (xTicks.has(ci)) {
                          cells.push(
                            <text
                              key={`xl_${ci}`}
                              x={padL + ci * cw + cw * 0.5}
                              y={padT + rRows.length * ch + 16}
                              textAnchor="middle"
                              fill="var(--ink-muted)"
                              fontSize="10"
                            >
                              {pv}%
                            </text>,
                          );
                        }
                      });

                      const dotX = padL + ((winProbPct - 20) / 5 + 0.5) * cw;
                      const row = rewardRatio < 0.5 ? 7 + (0.5 - rewardRatio) / 0.1 : (4 - rewardRatio) / 0.5;
                      const dotY = padT + (row + 0.5) * ch;

                      return (
                        <>
                          {cells}
                          <circle cx={dotX} cy={dotY} r={6.5} fill="var(--accent)" stroke="var(--bg-canvas)" strokeWidth={2.2} />
                        </>
                      );
                    })()}
                  </svg>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div
                  style={{
                    padding: '18px 20px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--bg-surface)',
                    border: `1px solid ${archetypeInfo.tone}`,
                    borderLeftWidth: '3.5px',
                  }}
                >
                  <div className="type-meta" style={{ color: archetypeInfo.tone, fontWeight: 700, marginBottom: '6px' }}>
                    {archetypeInfo.label}
                  </div>
                  <div className="type-body" style={{ color: 'var(--ink-primary)', lineHeight: 1.7 }}>
                    {archetypeInfo.note}
                  </div>
                </div>

                <div
                  style={{
                    padding: '18px 20px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <ShieldAlert size={14} /> 常见数学误区对照
                    </span>
                    <div style={{ display: 'inline-flex', gap: '4px', padding: '2px', borderRadius: '8px', backgroundColor: 'var(--seg-track-bg)' }}>
                      <button
                        type="button"
                        onClick={() => setTrapTab('TF_NOISE')}
                        className="ui-interactive type-meta"
                        style={{
                          padding: '4px 9px',
                          borderRadius: '6px',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: trapTab === 'TF_NOISE' ? 'var(--seg-active-bg)' : 'transparent',
                          color: trapTab === 'TF_NOISE' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                        }}
                      >
                        1m 紧止损误区 (√T)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrapTab('MARTINGALE')}
                        className="ui-interactive type-meta"
                        style={{
                          padding: '4px 9px',
                          borderRadius: '6px',
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: trapTab === 'MARTINGALE' ? 'var(--seg-active-bg)' : 'transparent',
                          color: trapTab === 'MARTINGALE' ? 'var(--ink-primary)' : 'var(--ink-muted)',
                        }}
                      >
                        马丁格尔风险
                      </button>
                    </div>
                  </div>

                  {trapTab === 'TF_NOISE' ? (
                    <div className="type-body" style={{ color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <p style={{ margin: 0 }}>
                        常见想法：“在 5 分钟图看准了方向，切到 1 分钟图把止损缩成原来的 1/5，盈亏比不就提高 5 倍吗？”
                      </p>
                      <div
                        style={{
                          padding: '12px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--bg-canvas)',
                          border: '1px solid var(--border-hairline)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                        }}
                      >
                        <div className="type-meta num-tabular" style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>止损宽度被收紧（切到 1m）</span>
                          <strong style={{ color: 'var(--bear)' }}>缩减至 20%</strong>
                        </div>
                        <div style={{ height: '7px', borderRadius: '4px', backgroundColor: 'var(--seg-track-bg)', overflow: 'hidden' }}>
                          <div style={{ width: '20%', height: '100%', backgroundColor: 'var(--bear)' }} />
                        </div>
                        <div className="type-meta num-tabular" style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>假设独立同分布，波动标准差按 1 / √5 缩放</span>
                          <strong style={{ color: 'var(--accent)' }}>仍保留约 45%</strong>
                        </div>
                        <div style={{ height: '7px', borderRadius: '4px', backgroundColor: 'var(--seg-track-bg)', overflow: 'hidden' }}>
                          <div style={{ width: '45%', height: '100%', backgroundColor: 'var(--accent)' }} />
                        </div>
                      </div>
                      <p className="type-meta" style={{ margin: 0, color: 'var(--ink-primary)', lineHeight: 1.65 }}>
                        在这个假设下，止损相对波动幅度变窄，触发可能更频繁。真实市场还会有跳空、时段差异和波动聚集。
                        <strong style={{ color: 'var(--ink-primary)', fontWeight: 700 }}>
                          先定义结构失效位置，再按可承受风险调整仓位。
                        </strong>
                      </p>
                    </div>
                  ) : (
                    <div className="type-body" style={{ color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <p style={{ margin: 0 }}>
                        假设每笔独立、胜率 50%，每轮从 1 开始，亏损后翻倍，赢一次或连亏 8 次就结束。单轮连亏 8 次的概率为 <strong className="num-tabular">0.39%</strong>。下面计算 1,000 个独立轮次，轮内交易笔数可以不同。
                      </p>
                      <div
                        style={{
                          padding: '12px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--bear-soft)',
                          borderLeft: '3px solid var(--bear)',
                        }}
                      >
                        <div className="type-body num-tabular" style={{ color: 'var(--bear)', fontWeight: 700 }}>
                          至少遇到一次 8 连亏的概率 = 1 − (1 − 0.5⁸)¹⁰⁰⁰ ≈ 98.0%
                        </div>
                        <div className="type-meta" style={{ color: 'var(--ink-primary)', marginTop: '4px' }}>
                          一旦遇上，累计要承担 255 倍单位亏损，只为了换取前面每轮 1 倍小利润。这也是任何无前提摊平加仓的根本数学隐患。
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 4: MARKET CYCLE ATLAS & 5-AXIS STRENGTH AUDIT
          ================================================================== */}
          {subTab === 'CYCLE' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '18px', alignItems: 'start' }}>
              <div
                style={{
                  padding: '20px',
                  borderRadius: '16px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650 }}>
                  市场周期星环 · MARKET CYCLE
                </div>

                <svg viewBox="0 0 440 288" style={{ width: '100%', maxWidth: '450px', margin: '0 auto', display: 'block' }}>
                  <ellipse cx="220" cy="144" rx="142" ry="102" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="5 5" />
                  <path d="M 310 66 L 324 76 L 308 82" fill="none" stroke="var(--ink-muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M 322 214 L 307 224 L 308 208" fill="none" stroke="var(--ink-muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M 130 222 L 116 212 L 132 206" fill="none" stroke="var(--ink-muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M 118 74 L 133 64 L 132 80" fill="none" stroke="var(--ink-muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

                  {[
                    { id: 'BREAKOUT' as const, label: '① 突破脉冲', sub: '看跟进', x: 220, y: 40, col: 'var(--bull)' },
                    { id: 'TIGHT_CH' as const, label: '② 紧密通道', sub: '看深度', x: 364, y: 144, col: 'var(--bull)' },
                    { id: 'BROAD_CH' as const, label: '③ 宽幅通道', sub: '深回调', x: 220, y: 248, col: 'var(--accent)' },
                    { id: 'TRADING_RANGE' as const, label: '④ 震荡区间', sub: '看边界', x: 76, y: 144, col: 'var(--ict)' },
                    { id: 'BARBWIRE' as const, label: '铁丝网停手', sub: '建议观望', x: 220, y: 144, col: 'var(--bear)' },
                  ].map((node) => {
                    const active = selectedPhaseId === node.id;
                    return (
                      <g
                        key={node.id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelectedPhaseId(node.id)}
                      >
                        <rect
                          x={node.x - 52}
                          y={node.y - 23}
                          width={104}
                          height={46}
                          rx={12}
                          fill={active ? node.col : 'var(--bg-canvas)'}
                          stroke={node.col}
                          strokeWidth={active ? 2 : 1.2}
                        />
                        <text
                          x={node.x}
                          y={node.y - 3}
                          textAnchor="middle"
                          fill={active ? 'var(--bg-canvas)' : 'var(--ink-primary)'}
                          fontSize="12"
                          fontWeight="700"
                        >
                          {node.label}
                        </text>
                        <text
                          x={node.x}
                          y={node.y + 13}
                          textAnchor="middle"
                          fill={active ? 'var(--bg-canvas)' : 'var(--ink-muted)'}
                          fontSize="10"
                          opacity={active ? 0.92 : 1}
                        >
                          {node.sub}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div
                  className="cinema-fade"
                  key={selectedPhase.id}
                  style={{
                    padding: '15px 16px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: `1px solid ${selectedPhase.colorVar}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                    <span className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 700 }}>
                      {selectedPhase.name} · <span style={{ color: selectedPhase.colorVar }}>{selectedPhase.probRange}</span>{' '}
                      <span className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>（{selectedPhase.focus}）</span>
                    </span>
                    <span className="type-meta" style={{ color: 'var(--ink-muted)' }}>{selectedPhase.orderType}</span>
                  </div>
                  <div className="type-meta" style={{ color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                    {selectedPhase.oneLiner}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <div className="type-meta" style={{ color: 'var(--bull)', fontWeight: 700, marginBottom: '4px' }}>✓ 顺势思路</div>
                      <ul className="type-meta" style={{ margin: 0, paddingLeft: '16px', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                        {selectedPhase.doList.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    </div>
                    <div>
                      <div className="type-meta" style={{ color: 'var(--bear)', fontWeight: 700, marginBottom: '4px' }}>✗ 常见雷区</div>
                      <ul className="type-meta" style={{ margin: 0, paddingLeft: '16px', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                        {selectedPhase.dontList.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-hairline)', flexWrap: 'wrap' }}>
                    <span className="type-meta" style={{ color: 'var(--ink-muted)' }}>演进规律：{selectedPhase.transitionRule}</span>
                    <button
                      type="button"
                      onClick={() => onTargetCoreInCinema(selectedPhase.targetCoreId)}
                      className="ui-interactive type-meta"
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: 'var(--accent)',
                        color: 'var(--bg-canvas)',
                        fontWeight: 650,
                        cursor: 'pointer',
                      }}
                    >
                      去影院慢看此阶段 →
                    </button>
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: '20px',
                  borderRadius: '16px',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                <div className="type-meta" style={{ color: 'var(--bull)', fontWeight: 650 }}>
                  5 维强势体检表 · 逐项核对证据
                </div>

                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: `1px solid ${strengthVerdict.color}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="type-body" style={{ color: strengthVerdict.color, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Gauge size={16} />
                      {strengthVerdict.title}
                    </span>
                    <span className="type-serif-heading num-tabular" style={{ color: strengthVerdict.color }}>
                      {strengthScore}/5 · 已勾选
                    </span>
                  </div>
                  <div style={{ height: '7px', borderRadius: '4px', backgroundColor: 'var(--seg-track-bg)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${(strengthScore / 5) * 100}%`,
                        height: '100%',
                        backgroundColor: strengthVerdict.color,
                        transition: 'width 220ms ease',
                      }}
                    />
                  </div>
                  <div className="type-meta" style={{ color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
                    {strengthVerdict.action}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {BROOKS_STRENGTH_AXES.map((ax) => {
                    const checked = !!checkedAxes[ax.id];
                    return (
                      <button
                        key={ax.id}
                        type="button"
                        onClick={() => setCheckedAxes((prev) => ({ ...prev, [ax.id]: !prev[ax.id] }))}
                        className="ui-interactive"
                        style={{
                          textAlign: 'left',
                          padding: '11px 13px',
                          borderRadius: '11px',
                          border: `1px solid ${checked ? 'var(--bull)' : 'var(--border-hairline)'}`,
                          backgroundColor: checked ? 'var(--bull-soft)' : 'var(--bg-canvas)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <span className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
                            {ax.axis}
                          </span>
                          <span className="type-meta" style={{ color: checked ? 'var(--bull)' : 'var(--ink-muted)', fontWeight: 650 }}>
                            {checked ? '✓ 符合' : '○ 未勾选'}
                          </span>
                        </div>
                        <div className="type-meta" style={{ color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                          {ax.question}
                        </div>
                        <div className="type-meta" style={{ color: checked ? 'var(--bull)' : 'var(--ink-muted)', fontSize: '12px' }}>
                          {checked ? `强表现：${ax.strongCue}` : `弱表现：${ax.weakCue}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
