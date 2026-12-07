import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Gauge,
  HelpCircle,
  Maximize2,
  Minimize2,
  Pause,
  PenTool,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlaybackSpeed } from '../types/schema';

const SPEEDS: PlaybackSpeed[] = [0.25, 0.5, 1, 2, 4];

interface PlaybackDockProps {
  isPlaying: boolean;
  speed: PlaybackSpeed;
  smartDirector: boolean;
  quizEnabled: boolean;
  ttsEnabled: boolean;
  ttsSupported: boolean;
  sketchActive: boolean;
  focusChart: boolean;
  onTogglePlay: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onCycleSpeed: () => void;
  onToggleDirector: () => void;
  onRandomBlindBox: () => void;
  onToggleQuiz: () => void;
  onToggleSketch: () => void;
  onToggleTts: () => void;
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
  ttsEnabled,
  ttsSupported,
  sketchActive,
  focusChart,
  onTogglePlay,
  onStepPrev,
  onStepNext,
  onCycleSpeed,
  onToggleDirector,
  onRandomBlindBox,
  onToggleQuiz,
  onToggleSketch,
  onToggleTts,
  onToggleFocusChart,
}: PlaybackDockProps) {
  return (
    <div
      className="dock-container"
      style={{
        display: 'flex',
        justifyContent: 'center',
        zIndex: 22,
      }}
    >
      <div className="dock-toolbar no-scrollbar" style={{ pointerEvents: 'auto' }}>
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

        <div style={{ width: '1px', height: '20px', backgroundColor: 'var(--border-hairline)', flexShrink: 0 }} />

        <button
          type="button"
          onClick={onCycleSpeed}
          title="切换播放倍速"
          className="dock-btn dock-btn-text ui-interactive type-meta num-tabular"
          style={{ backgroundColor: 'transparent', color: 'var(--ink-primary)' }}
        >
          <Gauge size={14} />
          <span>{speed}×</span>
        </button>

        <button
          type="button"
          onClick={onToggleDirector}
          title="智能节奏：横盘窄幅段平稳过渡，关键 PA 结构自动放慢停留细看"
          className="dock-btn dock-btn-text ui-interactive type-meta"
          style={{
            backgroundColor: smartDirector ? 'var(--accent-soft)' : 'transparent',
            color: smartDirector ? 'var(--accent)' : 'var(--ink-muted)',
          }}
        >
          <Sparkles size={14} />
          <span className="hidden md:inline">导演</span>
        </button>

        <button
          type="button"
          onClick={onRandomBlindBox}
          title="随机时空盲盒：空降到全新真实行情片段 (R)"
          className="dock-btn dock-btn-text ui-interactive type-meta"
          style={{ backgroundColor: 'transparent', color: 'var(--ink-primary)' }}
        >
          <Dices size={15} />
          <span className="hidden sm:inline">盲盒</span>
        </button>

        <button
          type="button"
          onClick={onToggleQuiz}
          title="盘感直觉校准开关：关闭时纯观摩陪看，开启后在关键结构处展开概率直觉对照"
          className="dock-btn dock-btn-text ui-interactive type-meta"
          style={{
            backgroundColor: quizEnabled ? 'var(--bull-soft)' : 'transparent',
            color: quizEnabled ? 'var(--bull)' : 'var(--ink-muted)',
          }}
        >
          <HelpCircle size={15} />
          <span className="hidden sm:inline">校准</span>
        </button>

        <button
          type="button"
          onClick={onToggleSketch}
          title="画布手绘模式：亲手画趋势线、水平磁力位与等距运动 MM 量尺"
          className="hidden sm:inline-flex dock-btn dock-btn-icon ui-interactive"
          style={{
            backgroundColor: sketchActive ? 'var(--accent-soft)' : 'transparent',
            color: sketchActive ? 'var(--accent)' : 'var(--ink-muted)',
          }}
        >
          <PenTool size={15} />
        </button>

        {ttsSupported && (
          <button
            type="button"
            onClick={onToggleTts}
            title="云扬神经语音陪看开关 (V)"
            className="dock-btn dock-btn-icon ui-interactive"
            style={{
              backgroundColor: ttsEnabled ? 'var(--accent-soft)' : 'transparent',
              color: ttsEnabled ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            {ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleFocusChart}
          title="全幅专注画布 (F)"
          className="hidden lg:inline-flex dock-btn dock-btn-icon ui-interactive"
          style={{
            backgroundColor: focusChart ? 'var(--accent-soft)' : 'transparent',
            color: focusChart ? 'var(--accent)' : 'var(--ink-muted)',
          }}
        >
          {focusChart ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>
    </div>
  );
}
