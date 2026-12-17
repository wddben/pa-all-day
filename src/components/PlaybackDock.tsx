import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Dices,
  Eye,
  EyeOff,
  Layers,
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
  autoWatch: boolean;
  speed: PlaybackSpeed;
  smartDirector: boolean;
  quizEnabled: boolean;
  pureNakedChart: boolean;
  sketchActive: boolean;
  blindMode: boolean;
  ictLensActive: boolean;
  ictUnlocked: boolean;
  hasNewsMilestones: boolean;
  focusChart: boolean;
  onTogglePlay: () => void;
  onToggleAutoWatch: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onCycleSpeed: () => void;
  onToggleDirector: () => void;
  onRandomBlindBox: () => void;
  onToggleQuiz: () => void;
  onTogglePureNaked: () => void;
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
  autoWatch,
  speed,
  smartDirector,
  quizEnabled,
  pureNakedChart,
  sketchActive,
  blindMode,
  ictLensActive,
  ictUnlocked,
  hasNewsMilestones,
  focusChart,
  onTogglePlay,
  onToggleAutoWatch,
  onStepPrev,
  onStepNext,
  onCycleSpeed,
  onToggleDirector,
  onRandomBlindBox,
  onToggleQuiz,
  onTogglePureNaked,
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
          onClick={onToggleAutoWatch}
          aria-pressed={autoWatch}
          title={
            autoWatch
              ? '正在自动观摩（不弹问答、不遮盲测）。点击暂停并恢复原偏好 (A)'
              : '一键进入纯观摩模式：自动连续播放、不弹暂停问答，退出后原样恢复偏好 (A)'
          }
          className="dock-btn dock-btn-text ui-interactive type-meta"
          style={{
            backgroundColor: autoWatch ? 'var(--accent-soft)' : 'transparent',
            color: autoWatch ? 'var(--accent)' : 'var(--ink-primary)',
            fontWeight: autoWatch ? 700 : 600,
            border: autoWatch ? '1px solid var(--accent)' : '1px solid transparent',
          }}
        >
          <Eye size={14} />
          <span className="hidden sm:inline">{autoWatch ? '退出观摩' : '自动观摩'}</span>
          <span className="sm:hidden">{autoWatch ? '退出' : '观摩'}</span>
        </button>

        {!autoWatch && (
          <button
            type="button"
            onClick={onToggleQuiz}
            aria-pressed={quizEnabled}
            title="在模拟计划或观望节点暂停，先做自己的判断，再对照规则。不计对错。"
            className="dock-btn dock-btn-text ui-interactive type-meta hidden md:inline-flex"
            style={{
              backgroundColor: quizEnabled ? 'var(--bull-soft)' : 'transparent',
              color: quizEnabled ? 'var(--bull)' : 'var(--ink-muted)',
              fontWeight: quizEnabled ? 650 : 500,
            }}
          >
            <Compass size={14} />
            <span>先判断</span>
          </button>
        )}

        <button
          type="button"
          onClick={onTogglePureNaked}
          aria-pressed={!pureNakedChart}
          title={
            pureNakedChart
              ? '当前：纯净裸K（保留 K 线、20 EMA、PDH/PDL、模拟交易、突破缺口与 MM 量尺）。点击切换为「全标注解析」(N)'
              : '当前：全标注解析（展开市场周期背景带、视线区与全部 PA 标注）。点击切换回「纯净裸K」(N)'
          }
          className="dock-btn dock-btn-text ui-interactive type-meta"
          style={{
            backgroundColor: pureNakedChart ? 'transparent' : 'var(--accent-soft)',
            color: pureNakedChart ? 'var(--ink-primary)' : 'var(--accent)',
            fontWeight: pureNakedChart ? 600 : 650,
          }}
        >
          {pureNakedChart ? (
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" style={{ flexShrink: 0 }}>
              <line x1="5" y1="2" x2="5" y2="14" stroke="var(--bear)" strokeWidth="1.4" strokeLinecap="round" />
              <rect x="3.5" y="5" width="3" height="5.5" rx="0.7" fill="var(--bear)" />
              <line x1="11" y1="1.5" x2="11" y2="13.5" stroke="var(--bull)" strokeWidth="1.4" strokeLinecap="round" />
              <rect x="9.5" y="3.5" width="3" height="6" rx="0.7" fill="var(--bull)" />
            </svg>
          ) : (
            <Layers size={14} />
          )}
          <span className="hidden sm:inline">{pureNakedChart ? '纯净裸K' : '全标注解析'}</span>
          <span className="sm:hidden">{pureNakedChart ? '裸K' : '全标注'}</span>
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
              icon={<Compass size={14} />}
              label="关键节点先判断"
              active={!autoWatch && quizEnabled}
              badge={!autoWatch && quizEnabled ? '开' : '关'}
              onClick={() => {
                onToggleQuiz();
                setMoreOpen(false);
              }}
            />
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
