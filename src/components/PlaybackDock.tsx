import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Dices,
  EyeOff,
  Lock,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Newspaper,
  Pause,
  PenTool,
  Play,
  Sparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PlaybackSpeed } from '../types/schema';

const SPEEDS: PlaybackSpeed[] = [0.25, 0.5, 1, 2, 4];

interface PlaybackDockProps {
  isPlaying: boolean;
  speed: PlaybackSpeed;
  smartDirector: boolean;
  quizEnabled: boolean;
  sketchActive: boolean;
  blindMode: boolean;
  ictLensActive: boolean;
  ictUnlocked: boolean;
  hasNewsMilestones: boolean;
  focusChart: boolean;
  onTogglePlay: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onCycleSpeed: () => void;
  onToggleDirector: () => void;
  onRandomBlindBox: () => void;
  onToggleQuiz: () => void;
  onToggleSketch: () => void;
  onToggleBlindMode: () => void;
  onToggleIctLens: () => void;
  onOpenNewsArchive: () => void;
  onToggleFocusChart: () => void;
}

export function nextSpeed(cur: PlaybackSpeed): PlaybackSpeed {
  const idx = SPEEDS.indexOf(cur);
  return SPEEDS[(idx + 1) % SPEEDS.length];
}

export function PlaybackDock({
  isPlaying,
  speed,
  smartDirector,
  quizEnabled,
  sketchActive,
  blindMode,
  ictLensActive,
  ictUnlocked,
  hasNewsMilestones,
  focusChart,
  onTogglePlay,
  onStepPrev,
  onStepNext,
  onCycleSpeed,
  onToggleDirector,
  onRandomBlindBox,
  onToggleQuiz,
  onToggleSketch,
  onToggleBlindMode,
  onToggleIctLens,
  onOpenNewsArchive,
  onToggleFocusChart,
}: PlaybackDockProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (moreWrapRef.current && !moreWrapRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('touchstart', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [moreOpen]);

  const anyExtraActive = sketchActive || blindMode || ictLensActive || focusChart;

  return (
    <div
      className="dock-container"
      style={{
        display: 'flex',
        justifyContent: 'center',
        zIndex: 22,
      }}
    >
      <div
        ref={moreWrapRef}
        className="dock-toolbar"
        style={{ pointerEvents: 'auto', position: 'relative', overflow: 'visible' }}
      >
        <button
          type="button"
          onClick={onStepPrev}
          aria-label="退 1 根 K 线"
          title="后退 1 根 (←)"
          className="dock-btn dock-btn-icon ui-interactive"
          style={{ backgroundColor: 'transparent', color: 'var(--ink-secondary)' }}
        >
          <ChevronLeft size={18} />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? '暂停播放' : '开始播放'}
          title="播放 / 暂停 (Space)"
          className="dock-btn dock-btn-play ui-interactive type-meta"
          style={{
            backgroundColor: isPlaying ? 'var(--accent)' : 'var(--ink-primary)',
            color: 'var(--bg-canvas)',
            fontWeight: 700,
          }}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
          <span className="hidden sm:inline">{isPlaying ? '暂停' : '播放'}</span>
        </button>

        <button
          type="button"
          onClick={onStepNext}
          aria-label="进 1 根 K 线"
          title="前进 1 根 (→)"
          className="dock-btn dock-btn-icon ui-interactive"
          style={{ backgroundColor: 'transparent', color: 'var(--ink-secondary)' }}
        >
          <ChevronRight size={18} />
        </button>

        <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--border-hairline)', flexShrink: 0 }} />

        <button
          type="button"
          onClick={onCycleSpeed}
          title="切换播放倍速"
          className="dock-btn dock-btn-text ui-interactive type-meta num-tabular"
          style={{ backgroundColor: 'transparent', color: 'var(--ink-primary)', fontWeight: 600 }}
        >
          <span>{speed}×</span>
        </button>

        <button
          type="button"
          onClick={onToggleQuiz}
          title="师徒同频开关：默认安静陪大师看盘；开启后只在大师出手或放弃的节点轻停一下，听听你的直觉，不判对错"
          className="dock-btn dock-btn-text ui-interactive type-meta"
          style={{
            backgroundColor: quizEnabled ? 'var(--bull-soft)' : 'transparent',
            color: quizEnabled ? 'var(--bull)' : 'var(--ink-muted)',
            fontWeight: quizEnabled ? 650 : 500,
          }}
        >
          <Compass size={14} />
          <span>同频</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-label="更多画布工具"
          aria-expanded={moreOpen}
          title="更多工具（随机盲盒、手绘线、隐日期、ICT滤镜、全屏）"
          className="dock-btn dock-btn-icon ui-interactive"
          style={{
            position: 'relative',
            backgroundColor: moreOpen || anyExtraActive ? 'var(--accent-soft)' : 'transparent',
            color: moreOpen || anyExtraActive ? 'var(--accent)' : 'var(--ink-secondary)',
          }}
        >
          <MoreHorizontal size={16} />
        </button>

        {/* Compact Flow-State Tools Popover */}
        {moreOpen && (
          <div
            role="menu"
            aria-label="画布工具菜单"
            className="cinema-fade"
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 10px)',
              right: 0,
              width: '232px',
              padding: '6px',
              borderRadius: '14px',
              backgroundColor: 'var(--bg-card-glass)',
              backdropFilter: 'blur(24px) saturate(1.18)',
              WebkitBackdropFilter: 'blur(24px) saturate(1.18)',
              border: '1px solid var(--border-hairline)',
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              zIndex: 40,
            }}
          >
            <MenuRow
              icon={<Dices size={14} />}
              label="随机时空盲盒"
              badge="R"
              onClick={() => {
                onRandomBlindBox();
                setMoreOpen(false);
              }}
            />
            <MenuRow
              icon={<PenTool size={14} />}
              label="画布手绘趋势线 / 量尺"
              active={sketchActive}
              badge={sketchActive ? '开' : undefined}
              onClick={() => {
                onToggleSketch();
                setMoreOpen(false);
              }}
            />
            <MenuRow
              icon={<Sparkles size={14} />}
              label="智能节奏导演"
              active={smartDirector}
              badge={smartDirector ? '开' : '关'}
              onClick={onToggleDirector}
            />
            <MenuRow
              icon={<EyeOff size={14} />}
              label="盲测隐日期"
              active={blindMode}
              badge={blindMode ? '开' : 'B'}
              onClick={() => {
                onToggleBlindMode();
                setMoreOpen(false);
              }}
            />
            <MenuRow
              icon={ictUnlocked ? <Sparkles size={14} /> : <Lock size={13} />}
              label="ICT 同图双语滤镜"
              active={ictLensActive}
              badge={ictLensActive ? '开' : ictUnlocked ? '关' : '五境'}
              onClick={() => {
                onToggleIctLens();
                setMoreOpen(false);
              }}
            />
            {hasNewsMilestones && (
              <MenuRow
                icon={<Newspaper size={14} />}
                label="历史财经电报"
                onClick={() => {
                  onOpenNewsArchive();
                  setMoreOpen(false);
                }}
              />
            )}
            <div className="hidden lg:block">
              <MenuRow
                icon={focusChart ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                label={focusChart ? '退出全幅画布' : '全幅沉浸画布'}
                active={focusChart}
                badge="F"
                onClick={() => {
                  onToggleFocusChart();
                  setMoreOpen(false);
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MenuRow({
  icon,
  label,
  badge,
  active = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  badge?: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="ui-interactive type-meta"
      style={{
        width: '100%',
        padding: '8px 10px',
        borderRadius: '8px',
        border: 'none',
        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--ink-primary)',
        fontWeight: active ? 650 : 500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
        {icon}
        <span>{label}</span>
      </span>
      {badge && (
        <span
          className="num-tabular"
          style={{
            fontSize: '11px',
            color: active ? 'var(--accent)' : 'var(--ink-muted)',
            opacity: active ? 1 : 0.78,
          }}
        >
          {badge}
        </span>
      )}
    </button>
  );
}
