import { CheckCircle2, XCircle } from 'lucide-react';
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
  const isCorrect = !timedOut && pickedId === prompt.expectedOptionId;
  const pct = autoRevealSec > 0 ? Math.max(0, Math.min(100, (secondsLeft / autoRevealSec) * 100)) : 100;

  return (
    <div
      className="cinema-fade"
      style={{
        backgroundColor: 'var(--bg-dock)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        border: '1px solid var(--border-strong)',
        borderRadius: '14px',
        padding: '12px 14px',
        boxShadow: 'var(--shadow-dock)',
      }}
    >
      {!answered && autoRevealSec > 0 && (
        <div
          style={{
            height: '2px',
            width: '100%',
            backgroundColor: 'var(--border-hairline)',
            borderRadius: '2px',
            marginBottom: '9px',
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

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', marginBottom: '8px' }}>
        <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700 }}>
          {prompt.kindLabel}
        </span>
        {!answered && autoRevealSec > 0 && (
          <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)' }}>
            {secondsLeft.toFixed(0)}s
          </span>
        )}
      </div>

      <div className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 550, marginBottom: '10px', lineHeight: 1.5 }}>
        {prompt.promptText}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: prompt.options.length === 3 ? 'repeat(auto-fit, minmax(140px, 1fr))' : '1fr 1fr',
          gap: '8px',
        }}
      >
        {prompt.options.map((opt, idx) => {
          const isExp = opt.id === prompt.expectedOptionId;
          const isChosen = opt.id === pickedId;
          let borderCol = 'var(--border-hairline)';
          let bgCol = 'var(--bg-canvas)';
          let textCol = 'var(--ink-primary)';

          if (answered) {
            if (isExp) {
              borderCol = 'var(--bull)';
              bgCol = 'var(--bull-soft)';
              textCol = 'var(--bull)';
            } else if (isChosen && !isExp) {
              borderCol = 'var(--bear)';
              bgCol = 'var(--bear-soft)';
              textCol = 'var(--bear)';
            } else {
              textCol = 'var(--ink-muted)';
            }
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={answered}
              onClick={() => handlePick(opt)}
              className="ui-interactive"
              style={{
                textAlign: 'left',
                padding: '9px 11px',
                borderRadius: '10px',
                border: `1px solid ${borderCol}`,
                backgroundColor: bgCol,
                color: textCol,
                cursor: answered ? 'default' : 'pointer',
              }}
            >
              <div className="type-meta" style={{ fontWeight: 650, color: textCol, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="num-tabular" style={{ opacity: 0.65 }}>
                  {idx + 1}.
                </span>
                <span>{opt.label}</span>
              </div>
              {opt.shortHint && (
                <div className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '12px', marginTop: '2px' }}>
                  {opt.shortHint}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {answered && (
        <div
          className="cinema-fade"
          style={{
            marginTop: '11px',
            paddingTop: '10px',
            borderTop: '1px solid var(--border-hairline)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {isCorrect ? (
                <CheckCircle2 size={16} color="var(--bull)" />
              ) : (
                <XCircle size={16} color={timedOut ? 'var(--accent)' : 'var(--bear)'} />
              )}
              <span
                className="type-meta"
                style={{
                  fontWeight: 700,
                  color: isCorrect ? 'var(--bull)' : timedOut ? 'var(--accent)' : 'var(--bear)',
                }}
              >
                {isCorrect ? '直觉精准命中' : timedOut ? '已自动揭晓解析' : '校准一次盘感'}
              </span>
            </div>
            <button
              type="button"
              onClick={onContinue}
              className="ui-interactive type-meta"
              style={{
                padding: '5px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--ink-primary)',
                color: 'var(--bg-canvas)',
                fontWeight: 650,
                cursor: 'pointer',
              }}
            >
              继续演进 →
            </button>
          </div>

          <div className="type-meta" style={{ color: 'var(--ink-primary)', lineHeight: 1.62 }}>
            {prompt.explanation}
          </div>
          <div
            className="type-meta"
            style={{
              color: 'var(--accent)',
              borderLeft: '2px solid var(--accent)',
              paddingLeft: '9px',
            }}
          >
            {prompt.keyTakeaway}
          </div>
        </div>
      )}
    </div>
  );
}
