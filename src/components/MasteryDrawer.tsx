import {
  Award,
  Bookmark,
  Calendar,
  CheckCircle2,
  Download,
  Lock,
  Target,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { BookmarkItem, UserProgressState, VaultCatalog } from '../types/schema';
import { PA_MEDALS } from '../content/paMasterclassNotes';
import { todayDateKey } from '../engine/progressStore';
import {
  computeEarnedRealm,
  computeMuscleScore,
  evaluateCoreRadar,
  formatWatchDuration,
  getProgressToNextRealm,
  REALM_DEFS,
  TOTAL_PA_BUDGET_HOURS,
} from '../engine/progressionEngine';

interface MasteryDrawerProps {
  open: boolean;
  onClose: () => void;
  progress: UserProgressState;
  catalog: VaultCatalog | null;
  lockedReasonBanner: string | null;
  onToggleSandbox: () => void;
  onTargetCore: (coreId: string) => void;
  onOpenCoreInVault: (coreId: string) => void;
  onOpenBookmark: (bm: BookmarkItem) => void;
  onRemoveBookmark: (id: string) => void;
}

export function MasteryDrawer({
  open,
  onClose,
  progress,
  catalog,
  lockedReasonBanner,
  onToggleSandbox,
  onTargetCore,
  onOpenCoreInVault,
  onOpenBookmark,
  onRemoveBookmark,
}: MasteryDrawerProps) {
  const [tab, setTab] = useState<'REALMS' | 'RADAR' | 'MEDALS' | 'BOOKMARKS'>('REALMS');

  if (!open) return null;

  const earnedRealm = computeEarnedRealm(progress);
  const prog = getProgressToNextRealm(progress);
  const breakdown = computeMuscleScore(progress);
  const allCores = catalog ? catalog.coreGroups.flatMap((g) => g.cores) : [];
  const radar = evaluateCoreRadar(allCores, progress);

  const handleDownloadCert = () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760">
  <rect width="1200" height="760" fill="#090807"/>
  <rect x="28" y="28" width="1144" height="704" rx="18" fill="#12100D" stroke="#D4AF37" stroke-width="2"/>
  <rect x="44" y="44" width="1112" height="672" rx="12" fill="none" stroke="#4A3C26" stroke-width="1"/>
  <text x="600" y="132" text-anchor="middle" fill="#D4AF37" font-size="22" font-family="Georgia, serif" letter-spacing="6">PA ALL DAY · 价格行为肌肉记忆凭证</text>
  <text x="600" y="210" text-anchor="middle" fill="#F5EFE6" font-size="44" font-family="Georgia, serif" font-weight="bold">Al Brooks 价格行为（含 ICT 实证对照）</text>
  <text x="600" y="274" text-anchor="middle" fill="#C5B9A5" font-size="24" font-family="sans-serif">已修习至：${prog.current.badge} · ${prog.current.name}</text>
  <line x1="220" y1="324" x2="980" y2="324" stroke="#4A3C26" stroke-width="1"/>
  <text x="600" y="390" text-anchor="middle" fill="#F5EFE6" font-size="22" font-family="sans-serif">累计专注盯盘：${formatWatchDuration(progress.totalWatchSec)}   ｜   演练 K 线：${progress.totalBarsWatched.toLocaleString()} 根   ｜   盘感核验分：${breakdown.total}</text>
  <text x="600" y="442" text-anchor="middle" fill="#22B588" font-size="22" font-family="sans-serif">实盘剧场：${progress.completedKChartIds.length}/24   ｜   纯中文盲图与点图：${progress.completedCaseIds.length}/228   ｜   稳固核心能力：${radar.solidCount}/39</text>
  <text x="600" y="532" text-anchor="middle" fill="#C5B9A5" font-size="19" font-family="Georgia, serif">“不问单笔盈亏，只把每一根 K 线的买卖压力与交易者方程刻入本能。”</text>
  <text x="600" y="652" text-anchor="middle" fill="#8C7F6B" font-size="16" font-family="monospace">ISSUED ${dateStr} · PA ALL DAY MUSCLE-MEMORY CINEMA</text>
</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pa-all-day-certificate-${dateStr}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="六境修炼与 39 项 PA 能力星图"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 55,
        display: 'flex',
        justifyContent: 'flex-end',
        backgroundColor: 'var(--bg-overlay)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cinema-fade"
        style={{
          width: 'min(620px, 100vw)',
          height: '100%',
          backgroundColor: 'var(--bg-surface)',
          borderLeft: '1px solid var(--border-hairline)',
          display: 'flex',
          flexDirection: 'column',
          paddingTop: 'var(--safe-top)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '15px 20px',
            borderBottom: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div>
            <h2 className="type-serif-heading" style={{ margin: 0, color: 'var(--ink-primary)' }}>
              {prog.current.badge} · {prog.current.name}
            </h2>
            <div className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', marginTop: '2px' }}>
              48 小时精修进度 {prog.hoursNow.toFixed(1)} / {TOTAL_PA_BUDGET_HOURS}h · 核验 {breakdown.total} · 核心稳固 {radar.solidCount}/39
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭六境面板"
            className="ui-interactive"
            style={{ border: 'none', background: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Optional locked reason banner */}
        {lockedReasonBanner && (
          <div
            style={{
              padding: '10px 20px',
              backgroundColor: 'var(--accent-soft)',
              borderBottom: '1px solid var(--border-hairline)',
              color: 'var(--accent)',
            }}
            className="type-meta"
          >
            {lockedReasonBanner}
          </div>
        )}

        {/* Tabs + Sandbox Switch */}
        <div
          style={{
            padding: '10px 20px',
            borderBottom: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              gap: '2px',
              padding: '3px',
              borderRadius: '9px',
              backgroundColor: 'var(--seg-track-bg)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {(
              [
                ['REALMS', '六境阶梯'],
                ['RADAR', '39 项能力星图'],
                ['MEDALS', '热力图 & 徽章'],
                ['BOOKMARKS', `收藏 (${progress.bookmarks.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="ui-interactive type-meta"
                style={{
                  padding: '5px 11px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: tab === id ? 'var(--seg-active-bg)' : 'transparent',
                  color: tab === id ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  fontWeight: tab === id ? 650 : 500,
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleSandbox}
            className="ui-interactive type-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '8px',
              border: progress.preferences.sandboxMode ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
              backgroundColor: progress.preferences.sandboxMode ? 'var(--accent-soft)' : 'var(--bg-canvas)',
              color: progress.preferences.sandboxMode ? 'var(--accent)' : 'var(--ink-secondary)',
              cursor: 'pointer',
            }}
          >
            {progress.preferences.sandboxMode ? <Unlock size={13} /> : <Lock size={13} />}
            <span>{progress.preferences.sandboxMode ? '自由沙盒：已全开' : '开启自由沙盒'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="editorial-scroll" style={{ flex: 1, padding: '16px 20px 32px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {tab === 'REALMS' && (
            <>
              {/* 48-Hour Global Study Budget Bar */}
              <div
                style={{
                  padding: '12px 15px',
                  borderRadius: '11px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                  <span className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
                    48 小时全局精修刻度
                  </span>
                  <span className="type-meta num-tabular" style={{ color: 'var(--accent)', fontWeight: 650 }}>
                    {prog.hoursNow.toFixed(1)}h / {TOTAL_PA_BUDGET_HOURS}h（{Math.min(100, Math.round((prog.hoursNow / TOTAL_PA_BUDGET_HOURS) * 100))}%）
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '3px', height: '6px' }}>
                  {REALM_DEFS.map((r) => {
                    const segFill = Math.max(0, Math.min(100, ((prog.hoursNow - r.requiredHours) / r.budgetHours) * 100));
                    return (
                      <div
                        key={`bar_${r.realm}`}
                        title={`${r.badge} · ${r.hourRangeLabel}（建议 ${r.budgetHours}h）`}
                        style={{
                          flex: r.budgetHours,
                          borderRadius: '99px',
                          backgroundColor: 'var(--border-hairline)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${segFill}%`,
                            height: '100%',
                            backgroundColor: r.realm === earnedRealm ? 'var(--accent)' : 'var(--bull)',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11.5px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>一境 5h</span>
                  <span>二境 7h</span>
                  <span>三境 9h</span>
                  <span>四境 10h</span>
                  <span>五境 9h</span>
                  <span>六境 8h</span>
                </div>
              </div>

              {/* Current Dual-Gate Progress */}
              {prog.next && (
                <div
                  style={{
                    padding: '13px 15px',
                    borderRadius: '11px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '9px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650 }}>
                      晋升 {prog.next.badge} · {prog.next.name}
                    </span>
                    <span className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
                      {Math.round(prog.overallPct)}%
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <div className="type-meta num-tabular" style={{ color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                        有效看盘 {prog.hoursNow.toFixed(1)}h / {prog.next.requiredHours}h
                      </div>
                      <div style={{ height: '5px', borderRadius: '3px', backgroundColor: 'var(--border-hairline)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${prog.hoursPct}%`, backgroundColor: 'var(--bull)' }} />
                      </div>
                    </div>
                    <div>
                      <div className="type-meta num-tabular" style={{ color: 'var(--ink-secondary)', marginBottom: '4px' }}>
                        盘感核验 {prog.scoreNow} / {prog.next.requiredScore}
                      </div>
                      <div style={{ height: '5px', borderRadius: '3px', backgroundColor: 'var(--border-hairline)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${prog.scorePct}%`, backgroundColor: 'var(--accent)' }} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 6 Realms Roadmap */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {REALM_DEFS.map((r) => {
                  const unlocked = progress.preferences.sandboxMode || earnedRealm >= r.realm;
                  const isCurrent = earnedRealm === r.realm;
                  return (
                    <div
                      key={r.realm}
                      style={{
                        padding: '13px 15px',
                        borderRadius: '11px',
                        backgroundColor: isCurrent ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                        border: isCurrent ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                        opacity: unlocked ? 1 : 0.7,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {unlocked ? (
                            <CheckCircle2 size={15} color={isCurrent ? 'var(--accent)' : 'var(--bull)'} />
                          ) : (
                            <Lock size={14} color="var(--ink-muted)" />
                          )}
                          <span className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)' }}>
                            {r.badge} · {r.name}
                          </span>
                        </div>
                        <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                          {r.hourRangeLabel} · 建议 {r.budgetHours}h
                        </span>
                      </div>
                      <div className="type-meta" style={{ color: 'var(--ink-secondary)', marginBottom: '8px' }}>
                        {r.subtitle}
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--ink-muted)' }} className="type-meta">
                        {r.unlockBullets.map((b, i) => (
                          <li key={i} style={{ marginBottom: '2px' }}>
                            {b}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>

              {earnedRealm >= 6 && (
                <button
                  type="button"
                  onClick={handleDownloadCert}
                  className="ui-interactive type-meta"
                  style={{
                    padding: '11px 16px',
                    borderRadius: '10px',
                    border: '1px solid var(--accent)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    fontWeight: 650,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                  }}
                >
                  <Download size={15} />
                  导出六境「PA 肌肉记忆结业凭证」(SVG)
                </button>
              )}
            </>
          )}

          {tab === 'RADAR' && (
            <>
              {/* Top Cognitive Blind Spots with One-Tap Targeted Replay */}
              <div
                style={{
                  padding: '13px 15px',
                  borderRadius: '11px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Award size={14} />
                  当前优先靶向强化的 4 项盘感薄弱点
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                  {radar.blindSpots.map((bs) => (
                    <div
                      key={bs.core.id}
                      style={{
                        padding: '9px 11px',
                        borderRadius: '9px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="type-meta" style={{ fontWeight: 650, color: 'var(--ink-primary)' }}>
                          {bs.core.name}
                        </div>
                        <div className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                          掌握 {bs.masteryPct}% {bs.accuracyPct !== null ? `· 同频 ${bs.accuracyPct}%` : '· 待体验'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onTargetCore(bs.core.id);
                          onClose();
                        }}
                        className="ui-interactive type-meta"
                        style={{
                          padding: '4px 9px',
                          borderRadius: '7px',
                          border: '1px solid var(--accent)',
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          cursor: 'pointer',
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <Target size={12} />
                        刷盘
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* All 39 Cores Grouped */}
              {catalog?.coreGroups.map((g) => (
                <div key={g.group}>
                  <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 700, marginBottom: '7px' }}>
                    {g.group}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {g.cores.map((c) => {
                      const snap = radar.items.find((x) => x.core.id === c.id);
                      const pct = snap?.masteryPct ?? 0;
                      const barCol =
                        snap?.status === 'BLIND_SPOT'
                          ? 'var(--bear)'
                          : snap?.status === 'SOLID'
                          ? 'var(--bull)'
                          : 'var(--accent)';
                      return (
                        <div
                          key={c.id}
                          style={{
                            padding: '9px 12px',
                            borderRadius: '9px',
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-hairline)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenCoreInVault(c.id);
                                  onClose();
                                }}
                                style={{
                                  border: 'none',
                                  background: 'none',
                                  padding: 0,
                                  color: 'var(--ink-primary)',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                                className="type-meta"
                              >
                                {c.name}
                              </button>
                              <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                                {pct}% · 演练 {snap?.exposure ?? 0} 次
                                {snap?.accuracyPct !== null && snap?.accuracyPct !== undefined ? ` · 吻合 ${snap.accuracyPct}%` : ''}
                              </span>
                            </div>
                            <div style={{ height: '4px', marginTop: '5px', borderRadius: '2px', backgroundColor: 'var(--border-hairline)', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${pct}%`, backgroundColor: barCol }} />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onTargetCore(c.id);
                              onClose();
                            }}
                            title="跳到真实 K 线中专练此项"
                            className="ui-interactive type-meta"
                            style={{
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: '1px solid var(--border-hairline)',
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--ink-secondary)',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            靶向
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === 'MEDALS' && (
            <>
              {/* 12-Week Daily Muscle-Memory Heatmap */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={14} /> 近 12 周盘感修炼热力图
                  </span>
                  <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)' }}>
                    活跃天数：{Object.keys(progress.dailyLog).length} 天
                  </span>
                </div>
                {(() => {
                  const days: { key: string; intensity: number; detail: string }[] = [];
                  const now = Date.now();
                  for (let i = 83; i >= 0; i--) {
                    const key = todayDateKey(now - i * 86400_000);
                    const rec = progress.dailyLog[key];
                    const pts = rec
                      ? rec.bars * 0.2 + rec.quizzes * 4 + rec.cases * 3 + rec.cards * 2 + rec.blitz * 12 + rec.intuition * 5 + rec.watchSec / 45
                      : 0;
                    const intensity = pts <= 0 ? 0 : pts < 10 ? 1 : pts < 28 ? 2 : pts < 60 ? 3 : 4;
                    days.push({
                      key,
                      intensity,
                      detail: rec
                        ? `${key} · ${rec.bars}K / ${rec.quizzes + rec.cases + rec.cards}练`
                        : `${key} · 休整日`,
                    });
                  }
                  const bgByLevel = [
                    'var(--seg-track-bg)',
                    'rgba(14, 166, 140, 0.25)',
                    'rgba(14, 166, 140, 0.48)',
                    'rgba(14, 166, 140, 0.74)',
                    'var(--bull)',
                  ];
                  return (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
                        gap: '4px',
                      }}
                    >
                      {days.map((d) => (
                        <div
                          key={d.key}
                          title={d.detail}
                          style={{
                            aspectRatio: '1 / 1',
                            borderRadius: '3px',
                            backgroundColor: bgByLevel[d.intensity],
                            border: d.intensity > 0 ? '1px solid rgba(14,166,140,0.35)' : '1px solid var(--border-hairline)',
                          }}
                        />
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* 12 Pure-Craft PA Long-Term Practice Milestones */}
              <div>
                <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 650, marginBottom: '8px' }}>
                  长期修习记录 · {PA_MEDALS.filter((m) => m.check(progress).unlocked).length} / {PA_MEDALS.length}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '8px' }}>
                  {PA_MEDALS.map((m) => {
                    const st = m.check(progress);
                    const tierCol =
                      m.tier === 'obsidian'
                        ? 'var(--ict)'
                        : m.tier === 'gold'
                        ? 'var(--accent)'
                        : m.tier === 'silver'
                        ? 'var(--bull)'
                        : 'var(--ink-secondary)';
                    return (
                      <div
                        key={m.id}
                        style={{
                          padding: '11px 12px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--bg-canvas)',
                          border: st.unlocked ? `1px solid ${tierCol}` : '1px solid var(--border-hairline)',
                          opacity: st.unlocked ? 1 : 0.72,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <span className="type-meta" style={{ color: st.unlocked ? tierCol : 'var(--ink-primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <Award size={13} />
                            {m.title}
                          </span>
                          <span className="type-meta num-tabular" style={{ color: st.unlocked ? 'var(--bull)' : 'var(--ink-muted)', fontSize: '11.5px' }}>
                            {st.unlocked ? '✓ 已解锁' : st.progressText}
                          </span>
                        </div>
                        <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12px', lineHeight: 1.5 }}>
                          {m.subtitle}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'BOOKMARKS' && (
            <>
              {progress.bookmarks.length === 0 ? (
                <div className="type-meta" style={{ color: 'var(--ink-muted)', padding: '24px 0', textAlign: 'center' }}>
                  还没有收藏。看影院或刷真图遇到醍醐灌顶的一幕时，点右上角书签即可永久留存回看。
                </div>
              ) : (
                progress.bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    style={{
                      padding: '11px 13px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-hairline)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenBookmark(bm);
                        onClose();
                      }}
                      style={{
                        border: 'none',
                        background: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <div className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 650, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Bookmark size={13} color="var(--accent)" />
                        <span>{bm.title}</span>
                      </div>
                      <div className="type-meta" style={{ color: 'var(--ink-muted)', marginTop: '2px' }}>
                        {bm.subtitle}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(bm.id)}
                      aria-label="删除收藏"
                      style={{ border: 'none', background: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
