import { Download, Music2, RotateCcw, Search, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BgmMode, ReflexQuizKind, ThemeId, UserPreferences, UserProgressState } from '../types/schema';
import { isSovereignUnlocked } from '../engine/progressionEngine';
import { importProgressJson } from '../engine/progressStore';
import { BGM_TRACKS, bgmEngine } from '../engine/bgmEngine';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  progress: UserProgressState;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onSelectTheme: (theme: ThemeId) => void;
  onOpenCommandPalette: () => void;
  onImportProgress: (data: UserProgressState) => void;
  onResetProgress: () => void;
}

const REFLEX_LABELS: Record<ReflexQuizKind, string> = {
  ALWAYS_IN: 'Always In 方向直觉',
  MARKET_CYCLE: '市场周期四态归类',
  SIGNAL_QUALITY: 'Al Brooks 信号 × 背景研判',
  PATTERN_COUNT: 'PA 计数与经典结构',
  ICT_TRANSLATE: 'ICT ↔ Brooks 双语对照',
  TRADERS_EQUATION: '交易者方程与订单思维',
};

export function ProfileModal({
  open,
  onClose,
  progress,
  onUpdatePrefs,
  onSelectTheme,
  onOpenCommandPalette,
  onImportProgress,
  onResetProgress,
}: ProfileModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [importStatus, setImportStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [bgmSnap, setBgmSnap] = useState(() => bgmEngine.getSnapshot());
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => bgmEngine.subscribe(setBgmSnap), []);

  if (!open) return null;

  const sovUnlocked = isSovereignUnlocked(progress);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pa-all-day-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result ?? '');
      try {
        JSON.parse(raw);
      } catch {
        setImportStatus({ text: 'JSON 解析失败，请检查文件。', ok: false });
        return;
      }
      const imported = importProgressJson(raw);
      if (imported) {
        onImportProgress(imported);
        setImportStatus({ text: '备份已通过校验并成功导入！', ok: true });
      } else {
        setImportStatus({ text: '文件格式不匹配 PA All Day 备份。', ok: false });
      }
    };
    reader.readAsText(file);
  };

  const themes: { id: ThemeId; label: string; locked?: boolean }[] = [
    { id: 'obsidian', label: '深墨 OLED' },
    { id: 'gallery', label: '画廊纯白' },
    { id: 'paper', label: '暖纸精读' },
    { id: 'sovereign', label: sovUnlocked ? '尊享黑金' : '尊享黑金 (六境)', locked: !sovUnlocked },
  ];

  const toggleRows: { key: keyof UserPreferences; label: string; desc: string }[] = [
    { key: 'liveTickSim', label: '盘中多 Tick 呼吸生长', desc: '模拟真实盘口影线拉扯与收盘定型节奏' },
    { key: 'showEma20', label: '显示 20 EMA 均线', desc: 'Al Brooks 核心 20 周期指数均线，全境界随时开关' },
    { key: 'showEma200', label: '显示 200 EMA 均线', desc: '大周期多空分水岭参考，全境界随时开关' },
    { key: 'pureNakedChart', label: '纯净裸K视角（默认）', desc: '仅保留 K 线、20 EMA、PDH/PDL、模拟交易、突破缺口与 MM 量尺；关闭则展开周期带与全量 PA 标注' },
    { key: 'showOverlays', label: '显示模拟交易与 PA 图层', desc: '关闭后隐藏全部交易足迹与辅助标注，仅留纯 K 线与均线' },
    { key: 'showBubbles', label: '近端结构速览气泡', desc: '在触发 K 线附近展示「看盘面 + 盯下步」双行要点' },
    { key: 'soundEnabled', label: '触觉微音效', desc: '步进 K 线与直觉校准时的轻声反馈' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="设置与盘感档案"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backgroundColor: 'var(--bg-overlay)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="cinema-fade editorial-scroll"
        style={{
          width: 'min(560px, 100%)',
          maxHeight: '88dvh',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: '14px',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          boxShadow: 'var(--shadow-dock)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="type-serif-heading" style={{ margin: 0, color: 'var(--ink-primary)' }}>
            影院设置与盘感档案
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            style={{ border: 'none', background: 'none', color: 'var(--ink-muted)', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Quick Search & Calm Ambient Music (folded off top bar for Zen flow) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCommandPalette();
            }}
            className="ui-interactive type-meta"
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
              <Search size={14} style={{ color: 'var(--accent)' }} />
              全站瞬移搜索（课程 / 剧场 / 市场 / 术语）
            </span>
            <span className="num-tabular" style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
              ⌘K
            </span>
          </button>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span className="type-meta" style={{ fontWeight: 650, color: 'var(--ink-primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Music2 size={14} style={{ color: bgmSnap.playing ? 'var(--bull)' : 'var(--ink-muted)' }} />
                静心背景雅乐
              </span>
              <button
                type="button"
                onClick={() => bgmEngine.toggle()}
                className="ui-interactive type-meta"
                style={{
                  padding: '4px 11px',
                  borderRadius: '7px',
                  border: 'none',
                  backgroundColor: bgmSnap.playing ? 'var(--bull)' : 'var(--accent)',
                  color: '#FFFFFF',
                  fontWeight: 650,
                  cursor: 'pointer',
                }}
              >
                {bgmSnap.playing ? '暂停雅乐' : '奏响雅乐'}
              </button>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {BGM_TRACKS.map((tr) => {
                const active = bgmSnap.mode === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => {
                      bgmEngine.setMode(tr.id as BgmMode);
                      if (!bgmSnap.playing) bgmEngine.start();
                    }}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '4px 9px',
                      borderRadius: '7px',
                      border: active ? '1px solid var(--bull)' : '1px solid var(--border-hairline)',
                      backgroundColor: active ? 'var(--bull-soft)' : 'var(--bg-surface)',
                      color: active ? 'var(--bull)' : 'var(--ink-secondary)',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    {tr.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Theme Picker */}
        <div>
          <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 650, marginBottom: '7px' }}>
            界面皮肤
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '7px' }}>
            {themes.map((t) => {
              const active = progress.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={t.locked}
                  onClick={() => onSelectTheme(t.id)}
                  className="ui-interactive type-meta"
                  style={{
                    padding: '8px 6px',
                    borderRadius: '9px',
                    border: active ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    color: t.locked ? 'var(--ink-muted)' : active ? 'var(--accent)' : 'var(--ink-primary)',
                    cursor: t.locked ? 'not-allowed' : 'pointer',
                    opacity: t.locked ? 0.55 : 1,
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quiz Auto-Reveal Timing */}
        <div>
          <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 650, marginBottom: '7px' }}>
            直觉校准等待节奏
          </div>
          <div style={{ display: 'inline-flex', gap: '6px' }}>
            {([0, 8, 12] as const).map((sec) => {
              const active = progress.preferences.quizAutoRevealSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onUpdatePrefs({ quizAutoRevealSec: sec })}
                  className="ui-interactive type-meta"
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: active ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    color: active ? 'var(--accent)' : 'var(--ink-primary)',
                    cursor: 'pointer',
                  }}
                >
                  {sec === 0 ? '一直等我思考' : `${sec} 秒自动揭晓`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Display Toggles */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          {toggleRows.map((row) => {
            const on =
              row.key === 'pureNakedChart'
                ? (progress.preferences.pureNakedChart ?? true)
                : Boolean(progress.preferences[row.key]);
            return (
              <label
                key={row.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '8px 11px',
                  borderRadius: '9px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                  cursor: 'pointer',
                }}
              >
                <div>
                  <div className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                    {row.label}
                  </div>
                  <div className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                    {row.desc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => onUpdatePrefs({ [row.key]: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--accent)', cursor: 'pointer' }}
                />
              </label>
            );
          })}
        </div>

        {/* Practice Calibration Archive (Forward Blind + Contrast Pairs, plus legacy reflex if present) */}
        {(() => {
          const forwardReadings = Array.isArray(progress.forwardReadings) ? progress.forwardReadings : [];
          const forwardHits = forwardReadings.filter((x) => x.prediction === x.actual).length;
          const forwardHigh = forwardReadings.filter((x) => x.confidence === 80);
          const forwardHighHits = forwardHigh.filter((x) => x.prediction === x.actual).length;
          const chopSamples = forwardReadings.filter((x) => x.actual === '小变动');
          const chopPassHits = chopSamples.filter((x) => x.action === '先观望').length;
          const contrastRounds = Array.isArray(progress.contrastRounds) ? progress.contrastRounds : [];
          const contrastOriginals = contrastRounds.filter((r) => !r.retry);
          const contrastRetries = contrastRounds.filter((r) => r.retry);
          const totalReflex = Object.values(progress.reflexByType).reduce((s, r) => s + r.total, 0);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '7px' }}>
                  独立读图训练档案
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '7px' }}>
                  <div
                    style={{
                      padding: '9px 11px',
                      borderRadius: '9px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-hairline)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12px', fontWeight: 600 }}>
                        博弈盲读 · 单图快刷
                      </span>
                      <span className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '12px' }}>
                        {forwardReadings.length} 题
                      </span>
                    </div>
                    <div className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
                      {forwardReadings.length > 0
                        ? `总命中 ${Math.round((forwardHits / forwardReadings.length) * 100)}% (${forwardHits}/${forwardReadings.length}) · 80% 档 ${forwardHigh.length > 0 ? `${Math.round((forwardHighHits / forwardHigh.length) * 100)}%` : '暂无'} · 拉锯空仓定力 ${chopSamples.length > 0 ? `${Math.round((chopPassHits / chopSamples.length) * 100)}% (${chopPassHits}/${chopSamples.length})` : '待积累'}`
                        : '在「实战道场 → 博弈盲读」锁定判断后记录'}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: '9px 11px',
                      borderRadius: '9px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-hairline)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12px', fontWeight: 600 }}>
                        博弈盲读 · 双图对照
                      </span>
                      <span className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 700, fontSize: '12px' }}>
                        {contrastOriginals.length} 组
                      </span>
                    </div>
                    <div className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
                      {contrastOriginals.length > 0
                        ? `已完成 ${contrastOriginals.reduce((s, r) => s + r.plans.length, 0)} 张读图 · 隔周复测 ${contrastRetries.length} 组`
                        : '在「实战道场 → 双图对照」锁定计划后记录'}
                    </div>
                  </div>
                </div>
              </div>

              {totalReflex > 0 && (
                <div>
                  <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 650, marginBottom: '7px' }}>
                    历史随堂问答记录（连共振纪录：{progress.bestReflexStreak}）
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '7px' }}>
                    {(Object.keys(REFLEX_LABELS) as ReflexQuizKind[]).map((k) => {
                      const st = progress.reflexByType[k] ?? { total: 0, correct: 0 };
                      const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
                      return (
                        <div
                          key={k}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '9px',
                            backgroundColor: 'var(--bg-canvas)',
                            border: '1px solid var(--border-hairline)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12px' }}>
                            {REFLEX_LABELS[k]}
                          </span>
                          <span
                            className="type-meta num-tabular"
                            style={{
                              fontWeight: 700,
                              fontSize: '12px',
                              color: pct === null ? 'var(--ink-muted)' : pct >= 70 ? 'var(--bull)' : 'var(--accent)',
                            }}
                          >
                            {pct === null ? '—' : `${pct}% (${st.correct}/${st.total})`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Backup & Safe Reset */}
        <div
          style={{
            paddingTop: '12px',
            borderTop: '1px solid var(--border-hairline)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={handleExport}
              className="ui-interactive type-meta"
              style={{
                padding: '6px 11px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Download size={14} />
              导出进度
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="ui-interactive type-meta"
              style={{
                padding: '6px 11px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Upload size={14} />
              导入进度
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportFile(f);
              }}
            />
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="ui-interactive type-meta"
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'transparent',
                color: 'var(--ink-muted)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <RotateCcw size={13} />
              重置进度
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onResetProgress();
                setConfirmReset(false);
              }}
              className="ui-interactive type-meta"
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--bear)',
                backgroundColor: 'var(--bear-soft)',
                color: 'var(--bear)',
                fontWeight: 650,
                cursor: 'pointer',
              }}
            >
              确认清空全部学习记录
            </button>
          )}
        </div>
        {importStatus && (
          <div className="type-meta" style={{ color: importStatus.ok ? 'var(--bull)' : 'var(--bear)' }}>
            {importStatus.text}
          </div>
        )}
      </div>
    </div>
  );
}
