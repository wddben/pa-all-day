import {
  ChevronLeft,
  ChevronRight,
  Headphones,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OriginalChapter } from '../types/schema';
import { speakSubtitleQueue, stopNarration, unlockMobileAudio } from '../engine/ttsNarrator';
import { RichInlineText } from './RichInlineText';

interface ListenSegment {
  id: number;
  kind: 'title' | 'heading' | 'takeaway' | 'prose' | 'insight';
  label?: string;
  displayText: string;
  spokenText: string;
}

interface ListenReaderModalProps {
  chapter: OriginalChapter;
  volumeLabel: string;
  voiceName: string;
  onFinishedChapter: (chapterId: string) => void;
  onClose: () => void;
}

function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_`>#]/g, '')
    .replace(/\|/g, '，')
    .replace(/\s+/g, ' ')
    .trim();
}

function pushChunkedProse(segs: ListenSegment[], idRef: { v: number }, text: string) {
  const clean = stripMarkdownForSpeech(text);
  if (!clean || clean.length < 3) return;
  if (clean.length <= 160) {
    segs.push({ id: idRef.v++, kind: 'prose', displayText: text.trim(), spokenText: clean });
    return;
  }
  const sentences = clean.split(/(?<=[。！？；])\s*/g).filter(Boolean);
  let buf = '';
  for (const s of sentences) {
    if (buf && buf.length + s.length > 150) {
      segs.push({ id: idRef.v++, kind: 'prose', displayText: buf.trim(), spokenText: buf.trim() });
      buf = s;
    } else {
      buf += s;
    }
  }
  if (buf.trim()) {
    segs.push({ id: idRef.v++, kind: 'prose', displayText: buf.trim(), spokenText: buf.trim() });
  }
}

function buildListenSegments(ch: OriginalChapter, volumeLabel: string): ListenSegment[] {
  const segs: ListenSegment[] = [];
  const idRef = { v: 0 };

  segs.push({
    id: idRef.v++,
    kind: 'title',
    label: `${volumeLabel} · 第 ${String(ch.order).padStart(2, '0')} 篇`,
    displayText: ch.title,
    spokenText: `${volumeLabel}，第 ${ch.order} 篇，${ch.title}。${ch.subtitle}`,
  });

  if (ch.coreAnchor.trim()) {
    segs.push({
      id: idRef.v++,
      kind: 'takeaway',
      label: '本篇核心锚点',
      displayText: ch.coreAnchor,
      spokenText: `核心锚点：${stripMarkdownForSpeech(ch.coreAnchor)}`,
    });
  }

  for (const sec of ch.sections) {
    if (sec.heading.trim()) {
      segs.push({
        id: idRef.v++,
        kind: 'heading',
        displayText: sec.heading,
        spokenText: stripMarkdownForSpeech(sec.heading),
      });
    }
    for (const para of sec.paragraphs) {
      pushChunkedProse(segs, idRef, para);
    }
    if (sec.figure?.walkthrough) {
      segs.push({
        id: idRef.v++,
        kind: 'insight',
        label: `图例解读 · ${sec.figure.caption}`,
        displayText: sec.figure.walkthrough,
        spokenText: `图例解读，${sec.figure.caption}。${stripMarkdownForSpeech(sec.figure.walkthrough)}`,
      });
    }
    if (sec.callout) {
      segs.push({
        id: idRef.v++,
        kind: 'insight',
        label: `${sec.callout.kind} · ${sec.callout.title}`,
        displayText: sec.callout.body,
        spokenText: `${sec.callout.kind}，${sec.callout.title}。${stripMarkdownForSpeech(sec.callout.body)}`,
      });
    }
  }

  if (ch.practiceExercise.trim()) {
    segs.push({
      id: idRef.v++,
      kind: 'insight',
      label: '本篇慢练功课',
      displayText: ch.practiceExercise,
      spokenText: `本篇慢练功课：${stripMarkdownForSpeech(ch.practiceExercise)}`,
    });
  }

  if (ch.takeaways.length > 0) {
    segs.push({
      id: idRef.v++,
      kind: 'heading',
      displayText: '本篇带走要点',
      spokenText: '本篇带走要点',
    });
    for (const tk of ch.takeaways) {
      pushChunkedProse(segs, idRef, tk);
    }
  }

  return segs;
}

const RATES = [0.85, 0.95, 1.0, 1.15, 1.3] as const;

export function ListenReaderModal({
  chapter,
  volumeLabel,
  voiceName,
  onFinishedChapter,
  onClose,
}: ListenReaderModalProps) {
  const segments = useMemo(() => buildListenSegments(chapter, volumeLabel), [chapter, volumeLabel]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [rate, setRate] = useState<number>(1.0);
  const [spotlightDim, setSpotlightDim] = useState(true);
  const segRefs = useRef<(HTMLDivElement | null)[]>([]);
  const playSessionRef = useRef(0);

  const startFrom = (startIndex: number, playbackRate = rate) => {
    const clamped = Math.max(0, Math.min(segments.length - 1, startIndex));
    unlockMobileAudio();
    const slice = segments.slice(clamped).map((s) => s.spokenText);
    const sid = ++playSessionRef.current;
    setActiveIdx(clamped);
    setIsPlaying(true);
    speakSubtitleQueue(slice, `listen_${chapter.id}_${clamped}_${playbackRate}_${sid}`, {
      preferredVoiceName: voiceName,
      rate: playbackRate,
      onCueStart: (relIdx) => {
        if (playSessionRef.current !== sid) return;
        setActiveIdx(clamped + relIdx);
      },
      onAllDone: () => {
        if (playSessionRef.current !== sid) return;
        setIsPlaying(false);
        onFinishedChapter(chapter.id);
      },
    });
  };

  const pausePlayback = () => {
    playSessionRef.current++;
    stopNarration();
    setIsPlaying(false);
  };

  // Cleanup audio cleanly on unmount
  useEffect(() => {
    return () => {
      playSessionRef.current++;
      stopNarration();
    };
  }, []);

  // Auto-scroll smoothly to active paragraph
  useEffect(() => {
    const el = segRefs.current[activeIdx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIdx]);

  // Keyboard shortcuts: Space play/pause, Up/Down step paragraph, Esc close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        pausePlayback();
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (isPlaying) pausePlayback();
        else startFrom(activeIdx);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        startFrom(Math.min(segments.length - 1, activeIdx + 1));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        startFrom(Math.max(0, activeIdx - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeIdx, rate, segments.length]);

  const progressPct = segments.length > 0 ? Math.round(((activeIdx + 1) / segments.length) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PA 云端沉浸听读模式"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 68,
        backgroundColor: 'var(--bg-canvas)',
        display: 'flex',
        flexDirection: 'column',
        paddingTop: 'var(--safe-top)',
      }}
    >
      {/* Top Minimal Studio Header */}
      <div
        style={{
          height: '52px',
          padding: '0 18px',
          borderBottom: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <Headphones size={17} color="var(--accent)" style={{ flexShrink: 0 }} />
          <span className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            云端听读 · {chapter.title}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setSpotlightDim((v) => !v)}
            className="hidden sm:inline-flex ui-interactive type-meta"
            style={{
              padding: '4px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: spotlightDim ? 'var(--accent-soft)' : 'transparent',
              color: spotlightDim ? 'var(--accent)' : 'var(--ink-muted)',
              cursor: 'pointer',
            }}
          >
            <Sparkles size={13} style={{ marginRight: '4px' }} />
            聚焦当前段
          </button>
          <button
            type="button"
            onClick={() => {
              pausePlayback();
              onClose();
            }}
            aria-label="退出听读"
            className="ui-interactive type-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
              cursor: 'pointer',
            }}
          >
            <span>退出</span>
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Scrollable Spotlight Manuscript */}
      <div className="editorial-scroll" style={{ flex: 1, padding: '32px clamp(18px, 6vw, 48px) 120px' }}>
        <div style={{ maxWidth: '720px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="type-meta" style={{ color: 'var(--ink-muted)', textAlign: 'center', marginBottom: '4px' }}>
            点击任意段落即刻跳读 · 云扬神经语音实时合成（无需本地 MP3，云端手机同样可用）
          </div>
          {segments.map((seg, idx) => {
            const isCurrent = idx === activeIdx;
            const isNear = Math.abs(idx - activeIdx) === 1;
            const opacity = !spotlightDim || isCurrent ? 1 : isNear ? 0.56 : 0.3;

            return (
              <div
                key={seg.id}
                ref={(el) => {
                  segRefs.current[idx] = el;
                }}
                onClick={() => startFrom(idx)}
                style={{
                  padding: seg.kind === 'heading' ? '10px 14px' : '14px 18px',
                  borderRadius: '12px',
                  border: isCurrent ? '1px solid var(--accent)' : '1px solid transparent',
                  backgroundColor: isCurrent
                    ? 'var(--bg-surface)'
                    : seg.kind === 'insight' || seg.kind === 'takeaway'
                    ? 'var(--bg-surface)'
                    : 'transparent',
                  opacity,
                  cursor: 'pointer',
                  transition: 'opacity 220ms ease, border-color 220ms ease, background-color 220ms ease',
                }}
              >
                {seg.label && (
                  <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '4px' }}>
                    {seg.label}
                  </div>
                )}
                {seg.kind === 'title' ? (
                  <h1 className="type-serif-heading" style={{ margin: 0, fontSize: '28px', color: 'var(--ink-primary)' }}>
                    {seg.displayText}
                  </h1>
                ) : seg.kind === 'heading' ? (
                  <h2 className="type-serif-heading" style={{ margin: 0, fontSize: '20px', color: 'var(--ink-primary)' }}>
                    {seg.displayText}
                  </h2>
                ) : (
                  <div
                    className="type-body"
                    style={{
                      color: isCurrent ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                      fontSize: '16.5px',
                      lineHeight: 1.85,
                    }}
                  >
                    <RichInlineText text={seg.displayText} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Studio Transport */}
      <div
        style={{
          flexShrink: 0,
          borderTop: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
          padding: '12px 18px calc(12px + var(--safe-bottom))',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        {/* Progress bar */}
        <div style={{ maxWidth: '720px', width: '100%', margin: '0 auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', minWidth: '48px' }}>
            {activeIdx + 1}/{segments.length}
          </span>
          <div style={{ flex: 1, height: '5px', borderRadius: '4px', backgroundColor: 'var(--seg-track-bg)', overflow: 'hidden' }}>
            <div style={{ width: `${progressPct}%`, height: '100%', backgroundColor: 'var(--accent)', transition: 'width 200ms ease' }} />
          </div>
          <span className="type-meta num-tabular" style={{ color: 'var(--accent)', fontWeight: 650, minWidth: '38px', textAlign: 'right' }}>
            {progressPct}%
          </span>
        </div>

        <div style={{ maxWidth: '720px', width: '100%', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => startFrom(Math.max(0, activeIdx - 1))}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '7px 11px',
                borderRadius: '9px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={15} />
              <span>上一段</span>
            </button>

            <button
              type="button"
              onClick={() => (isPlaying ? pausePlayback() : startFrom(activeIdx))}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 20px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: isPlaying ? 'var(--accent)' : 'var(--ink-primary)',
                color: 'var(--bg-canvas)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
              <span>{isPlaying ? '暂停朗读' : '开始听读'}</span>
            </button>

            <button
              type="button"
              onClick={() => startFrom(Math.min(segments.length - 1, activeIdx + 1))}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '7px 11px',
                borderRadius: '9px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
                cursor: 'pointer',
              }}
            >
              <span>下一段</span>
              <ChevronRight size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const nextR = RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length];
              setRate(nextR);
              if (isPlaying) startFrom(activeIdx, nextR);
            }}
            className="ui-interactive type-meta num-tabular"
            style={{
              padding: '6px 12px',
              borderRadius: '9px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
              fontWeight: 650,
              cursor: 'pointer',
            }}
          >
            语速 {rate.toFixed(2).replace(/\.00$/, '')}×
          </button>
        </div>
      </div>
    </div>
  );
}
