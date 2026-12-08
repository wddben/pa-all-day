import { ArrowRight, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveReflexPrompt, ReflexOption } from '../types/schema';

interface MicroQuizBarProps {
  prompt: ActiveReflexPrompt;
  autoRevealSec: 0 | 8 | 12;
  onResolve: (chosenId: string, isCorrect: boolean, timedOut: boolean) => void;
  onContinue: () => void;
}

export function MicroQuizBar({ prompt, autoRevealSec, onResolve, onContinue }: MicroQuizBarProps) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(autoRevealSec);
  const resolvedRef = useRef(false);

  useEffect(() => {
    setPickedId(null);
    setTimedOut(false);
    setSecondsLeft(autoRevealSec);
    resolvedRef.current = false;
  }, [prompt.key, autoRevealSec]);

  useEffect(() => {
    if (pickedId !== null || autoRevealSec === 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, Math.round((s - 0.1) * 10) / 10));
    }, 100);
    return () => window.clearInterval(id);
  }, [pickedId, autoRevealSec]);

  useEffect(() => {
    if (autoRevealSec === 0 || pickedId !== null || secondsLeft > 0 || resolvedRef.current) return;
    resolvedRef.current = true;
    setTimedOut(true);
    setPickedId('__TIMEOUT__');
    onResolve(prompt.expectedOptionId, false, true);
  }, [secondsLeft, autoRevealSec, pickedId, prompt.expectedOptionId, onResolve]);

  const handlePick = useCallback(
    (opt: ReflexOption) => {
      if (pickedId !== null || resolvedRef.current) return;
      resolvedRef.current = true;
      setPickedId(opt.id);
      onResolve(opt.id, opt.id === prompt.expectedOptionId, false);
    },
    [pickedId, prompt.expectedOptionId, onResolve],
  );

  // Keyboard shortcuts 1 / 2 / 3 & Enter/Space to continue
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (pickedId !== null) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onContinue();
        }
        return;
      }
      const idx = e.key === '1' ? 0 : e.key === '2' ? 1 : e.key === '3' ? 2 : -1;
      if (idx >= 0 && prompt.options[idx]) {
        e.preventDefault();
        handlePick(prompt.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickedId, prompt.options, handlePick, onContinue]);

  const answered = pickedId !== null;
  const isAligned = !timedOut && pickedId === prompt.expectedOptionId;
  const pct = autoRevealSec > 0 ? Math.max(0, Math.min(100, (secondsLeft / autoRevealSec) * 100)) : 100;

  return (
    <div
      className="cinema-fade"
      style={{
        backgroundColor: 'var(--bg-card-glass)',
        backdropFilter: 'blur(24px) saturate(1.18)',
        WebkitBackdropFilter: 'blur(24px) saturate(1.18)',
        border: '1px solid var(--border-hairline)',
        borderRadius: '16px',
        padding: '15px 17px 16px',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {!answered && autoRevealSec > 0 && (
        <div
          style={{
            height: '2px',
            width: '100%',
            backgroundColor: 'var(--border-hairline)',
            borderRadius: '99px',
            marginBottom: '10px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${pct}%`,
              backgroundColor: 'var(--accent)',
              transitionProperty: 'width',
              transitionDuration: '100ms',
              transitionTimingFunction: 'linear',
            }}
          />
        </div>
      )}

      {/* Kicker Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '7px' }}>
        <span
          className="type-meta"
          style={{
            color: 'var(--ink-muted)',
            fontWeight: 650,
            fontSize: '11.5px',
            letterSpacing: '0.02em',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '99px',
              backgroundColor: 'var(--accent)',
              boxShadow: '0 0 0 3px var(--accent-soft)',
              flexShrink: 0,
            }}
          />
          {prompt.kindLabel}
        </span>
        {!answered && autoRevealSec > 0 && (
          <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
            {secondsLeft.toFixed(0)}s
          </span>
        )}
      </div>

      {/* Prompt Question */}
      <div
        className="type-meta"
        style={{
          color: 'var(--ink-primary)',
          fontWeight: 600,
          marginBottom: '11px',
          lineHeight: 1.56,
          fontSize: '14px',
        }}
      >
        {prompt.promptText}
      </div>

      {/* Clean Single-Column Tactile Option Stack (zero cramped wrapping, zero cheat sub-hints!) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
        {prompt.options.map((opt, idx) => {
          const isPrimary = opt.id === prompt.expectedOptionId;
          const isChosen = opt.id === pickedId;

          let borderCol = 'var(--border-hairline)';
          let bgCol = 'var(--bg-canvas)';
          let textCol = 'var(--ink-primary)';
          let badgeBg = 'var(--bg-surface)';
          let badgeColor = 'var(--ink-muted)';

          if (answered) {
            if (isPrimary) {
              borderCol = 'var(--bull)';
              bgCol = 'var(--bull-soft)';
              textCol = 'var(--bull)';
              badgeBg = 'var(--bull)';
              badgeColor = '#FFFFFF';
            } else if (isChosen && !isPrimary) {
              borderCol = 'var(--accent)';
              bgCol = 'var(--accent-soft)';
              textCol = 'var(--accent)';
              badgeBg = 'var(--accent)';
              badgeColor = '#FFFFFF';
            } else {
              borderCol = 'transparent';
              bgCol = 'transparent';
              textCol = 'var(--ink-muted)';
              badgeBg = 'var(--bg-surface)';
              badgeColor = 'var(--ink-muted)';
            }
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={answered}
              onClick={() => handlePick(opt)}
              className="quiz-option-row"
              style={{
                width: '100%',
                textAlign: 'left',
                padding: '9px 12px',
                borderRadius: '11px',
                border: `1px solid ${borderCol}`,
                backgroundColor: bgCol,
                color: textCol,
                cursor: answered ? 'default' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                opacity: answered && !isPrimary && !isChosen ? 0.52 : 1,
              }}
            >
              <span
                className="num-tabular"
                style={{
                  width: '21px',
                  height: '21px',
                  borderRadius: '7px',
                  backgroundColor: badgeBg,
                  color: badgeColor,
                  fontSize: '11.5px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {idx + 1}
              </span>
              <span
                className="type-meta"
                style={{
                  fontWeight: answered && (isPrimary || isChosen) ? 650 : 500,
                  color: textCol,
                  fontSize: '13px',
                  lineHeight: 1.45,
                }}
              >
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Post-Answer Non-Binary Probabilistic Debrief */}
      {answered && (
        <div
          className="cinema-fade"
          style={{
            marginTop: '12px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-hairline)',
            display: 'flex',
            flexDirection: 'column',
            gap: '9px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <Sparkles size={14} color={isAligned ? 'var(--bull)' : 'var(--accent)'} />
              <span
                className="type-meta"
                style={{
                  fontWeight: 700,
                  fontSize: '13px',
                  color: isAligned ? 'var(--bull)' : 'var(--accent)',
                }}
              >
                {isAligned ? '与大师思路同频' : timedOut ? '大师此刻的视角' : '留住你的直觉 · 看看大师怎么想'}
              </span>
            </div>
            <button
              type="button"
              onClick={onContinue}
              className="ui-interactive type-meta"
              style={{
                padding: '6px 13px',
                borderRadius: '99px',
                border: 'none',
                backgroundColor: 'var(--ink-primary)',
                color: 'var(--bg-canvas)',
                fontWeight: 650,
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <span>继续陪看</span>
              <ArrowRight size={13} />
            </button>
          </div>

          {prompt.probLean && (
            <div
              className="type-meta"
              style={{
                fontSize: '11.5px',
                color: 'var(--ink-secondary)',
                padding: '4px 9px',
                borderRadius: '7px',
                backgroundColor: 'var(--bg-surface)',
                alignSelf: 'flex-start',
              }}
            >
              {prompt.probLean}
            </div>
          )}

          <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '12.5px', lineHeight: 1.62 }}>
            {prompt.explanation}
          </div>

          {prompt.counterCase && (
            <div
              className="type-meta"
              style={{
                padding: '7px 10px',
                borderRadius: '9px',
                backgroundColor: 'var(--bg-surface)',
                borderLeft: '2px solid var(--accent)',
                color: 'var(--ink-secondary)',
                fontSize: '12px',
                lineHeight: 1.54,
              }}
            >
              <strong style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>另一面：</strong>
              {prompt.counterCase}
            </div>
          )}

          {prompt.watchNextHint && (
            <div
              className="type-meta"
              style={{
                color: 'var(--ink-muted)',
                fontSize: '11.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <ArrowRight size={12} style={{ color: 'var(--bull)', flexShrink: 0 }} />
              <span>{prompt.watchNextHint}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
