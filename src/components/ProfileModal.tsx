import { Download, RotateCcw, Upload, Volume2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReflexQuizKind, ThemeId, UserPreferences, UserProgressState } from '../types/schema';
import { getChineseVoiceOptions, speakSubtitleQueue, unlockMobileAudio } from '../engine/ttsNarrator';
import { isSovereignUnlocked } from '../engine/progressionEngine';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  progress: UserProgressState;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onSelectTheme: (theme: ThemeId) => void;
  onImportProgress: (data: UserProgressState) => void;
  onResetProgress: () => void;
}

const REFLEX_LABELS: Record<ReflexQuizKind, string> = {
  ALWAYS_IN: 'Always In 方向直觉',
  MARKET_CYCLE: '市场周期四态归类',
  SIGNAL_QUALITY: '信号 K 线五维解剖',
  PATTERN_COUNT: 'PA 计数与经典形态',
  ICT_TRANSLATE: 'ICT ↔ Brooks 双语翻译',
  TRADERS_EQUATION: '交易者方程与订单执行',
};

export function ProfileModal({
  open,
  onClose,
  progress,
  onUpdatePrefs,
  onSelectTheme,
  onImportProgress,
  onResetProgress,
}: ProfileModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const voices = getChineseVoiceOptions();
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
      try {
        const parsed = JSON.parse(String(reader.result)) as UserProgressState;
        if (parsed && parsed.version === 1 && parsed.preferences) {
          onImportProgress(parsed);
          setImportMsg('备份已成功导入！');
        } else {
          setImportMsg('文件格式不匹配 PA All Day 备份。');
        }
      } catch {
        setImportMsg('JSON 解析失败，请检查文件。');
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
    { key: 'showEma20', label: '显示 20 EMA 均线', desc: 'Brooks 体系唯一核心均线（二境起生效）' },
    { key: 'showEma200', label: '显示 200 EMA 均线', desc: '大周期多空分水岭参考' },
    { key: 'showOverlays', label: '显示 PA 结构与波段标注', desc: '关闭后即进入纯裸 K 读图模式' },
    { key: 'showBubbles', label: '无遮挡引线点位气泡', desc: '在画布留白区用引线指向刚发生的 PA 结构' },
    { key: 'showSubtitles', label: '纪录片底部逐句字幕', desc: '眼睛不离开 K 线也能同步吸收导师解说' },
    { key: 'soundEnabled', label: '机械触觉微音效', desc: '推进 K 线、结构确认与盲测判定时的极轻声学反馈' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="盘感档案与偏好设置"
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
          width: 'min(580px, 100%)',
          maxHeight: '88dvh',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: '14px',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
          boxShadow: 'var(--shadow-dock)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="type-serif-heading" style={{ margin: 0, color: 'var(--ink-primary)' }}>
            盘感校准与影院设置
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

        {/* 6-Axis PA Reflex Accuracy */}
        <div>
          <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '8px' }}>
            六维 PA 盲读条件反射准率（连对纪录：{progress.bestReflexStreak}）
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
            {(Object.keys(REFLEX_LABELS) as ReflexQuizKind[]).map((k) => {
              const st = progress.reflexByType[k] ?? { total: 0, correct: 0 };
              const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
              return (
                <div
                  key={k}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '9px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span className="type-meta" style={{ color: 'var(--ink-secondary)' }}>
                    {REFLEX_LABELS[k]}
                  </span>
                  <span
                    className="type-meta num-tabular"
                    style={{
                      fontWeight: 700,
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

        {/* Yunyang Neural TTS Voice Picker */}
        <div>
          <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 650, marginBottom: '7px' }}>
            云扬神经语音播音音色
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <select
              value={progress.preferences.ttsVoiceName}
              onChange={(e) => onUpdatePrefs({ ttsVoiceName: e.target.value })}
              className="type-meta"
              style={{
                flex: 1,
                height: '36px',
                padding: '0 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
              }}
            >
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                unlockMobileAudio();
                speakSubtitleQueue(
                  ['欢迎来到价格行为肌肉记忆影院。先看背景与 Always In，再看信号 K 线收盘。'],
                  `preview_${Date.now()}`,
                  { preferredVoiceName: progress.preferences.ttsVoiceName, rate: 1 },
                );
              }}
              className="ui-interactive type-meta"
              style={{
                padding: '0 12px',
                borderRadius: '8px',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Volume2 size={14} />
              试听
            </button>
          </div>
        </div>

        {/* Quiz Auto-Reveal Timing */}
        <div>
          <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 650, marginBottom: '7px' }}>
            盲读微测验倒计时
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {toggleRows.map((row) => {
            const on = Boolean(progress.preferences[row.key]);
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
        {importMsg && (
          <div className="type-meta" style={{ color: 'var(--bull)' }}>
            {importMsg}
          </div>
        )}
      </div>
    </div>
  );
}
