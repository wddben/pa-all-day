import { AlertTriangle, BookOpen, CheckCircle2, Info, Target, X } from 'lucide-react';
import type { LiveBarAnatomy, PATeachingCard } from '../canvas/paAnnotations';

interface ChartAnnotationPopoverProps {
  card: PATeachingCard;
  containerWidth: number;
  containerHeight: number;
  onClose: () => void;
  onOpenCore: (coreId: string) => void;
  onTargetCore: (coreId: string) => void;
}

function MiniCandleAnatomySvg({ anatomy }: { anatomy: LiveBarAnatomy }) {
  const color = anatomy.isBull ? 'var(--bull)' : 'var(--bear)';
  const H = 74;
  const topPad = 7;
  const plotH = H - 14;
  const yOf = (norm01: number) => topPad + (1 - Math.max(0, Math.min(1, norm01))) * plotH;
  const bodyTop = yOf(Math.max(anatomy.openNorm, anatomy.closeNorm));
  const bodyBot = yOf(Math.min(anatomy.openNorm, anatomy.closeNorm));
  const bodyH = Math.max(3, bodyBot - bodyTop);
  const closeY = yOf(anatomy.closeNorm);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '8px 10px',
        borderRadius: '9px',
        backgroundColor: 'var(--bg-canvas)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <svg width="42" height={H} viewBox={`0 0 42 ${H}`} style={{ flexShrink: 0 }} aria-hidden="true">
        <line x1="21" y1={topPad} x2="21" y2={topPad + plotH} stroke={color} strokeWidth="2" strokeLinecap="round" />
        <rect x="12" y={bodyTop} width="18" height={bodyH} rx="2" fill={color} />
        <circle cx="35" cy={closeY} r="2.8" fill="var(--accent)" />
        <line x1="30" y1={closeY} x2="33" y2={closeY} stroke="var(--accent)" strokeWidth="1.2" />
      </svg>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '12px' }}>
          实盘 K 线剖面解剖
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 10px' }}>
          <div className="type-meta num-tabular" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)' }}>
            实体 <strong style={{ color: 'var(--ink-primary)' }}>{anatomy.bodyPct}%</strong>
          </div>
          <div className="type-meta num-tabular" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)' }}>
            收盘位 <strong style={{ color: 'var(--accent)' }}>{anatomy.closePosPct}%</strong>
          </div>
          <div className="type-meta num-tabular" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)' }}>
            上影线 <strong style={{ color: 'var(--ink-primary)' }}>{anatomy.upperTailPct}%</strong>
          </div>
          <div className="type-meta num-tabular" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)' }}>
            下影线 <strong style={{ color: 'var(--ink-primary)' }}>{anatomy.lowerTailPct}%</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChartAnnotationPopover({
  card,
  containerWidth,
  containerHeight,
  onClose,
  onOpenCore,
  onTargetCore,
}: ChartAnnotationPopoverProps) {
  const isCompact = containerWidth < 520;
  const popW = isCompact ? Math.min(350, containerWidth - 20) : 376;
  const dockSafeBottom = isCompact ? 16 : 96;
  const maxPopH = Math.max(220, Math.min(440, containerHeight - dockSafeBottom - 50));

  let left = isCompact ? (containerWidth - popW) * 0.5 : card.anchorX + 18;
  if (!isCompact && left + popW > containerWidth - 14) {
    left = Math.max(12, card.anchorX - popW - 18);
  }
  const top = Math.max(40, Math.min(containerHeight - maxPopH - dockSafeBottom, card.anchorY - 120));

  const accent =
    card.tone === 'bull'
      ? 'var(--bull)'
      : card.tone === 'bear'
      ? 'var(--bear)'
      : card.tone === 'ict'
      ? 'var(--ict)'
      : 'var(--accent)';

  return (
    <div
      role="dialog"
      aria-label={card.title}
      className="cinema-fade editorial-scroll"
      style={{
        position: 'absolute',
        left: `${Math.max(10, left)}px`,
        top: `${Math.max(42, top)}px`,
        width: `${popW}px`,
        maxHeight: `${maxPopH}px`,
        overflowY: 'auto',
        zIndex: 32,
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-strong)',
        borderTop: `2.5px solid ${accent}`,
        borderRadius: '12px',
        padding: '13px 15px',
        boxShadow: 'var(--shadow-dock)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
        <div>
          <div className="type-meta" style={{ color: accent, fontWeight: 700, marginBottom: '2px' }}>
            {card.kindLabel}
          </div>
          <div className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)', lineHeight: 1.35 }}>
            {card.title}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭结构说明"
          className="ui-interactive"
          style={{
            border: 'none',
            background: 'none',
            color: 'var(--ink-muted)',
            cursor: 'pointer',
            padding: '2px',
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Live SVG Candle Anatomy Cross-Section (replaces mysterious 5/7 score!) */}
      {card.anatomy && (
        <div style={{ marginTop: '10px' }}>
          <MiniCandleAnatomySvg anatomy={card.anatomy} />
        </div>
      )}

      {/* Context Verdict Banner */}
      {card.contextVerdict && (
        <div
          style={{
            marginTop: '8px',
            padding: '7px 10px',
            borderRadius: '8px',
            borderLeft: `3px solid ${
              card.contextVerdict.tone === 'good'
                ? 'var(--bull)'
                : card.contextVerdict.tone === 'danger'
                ? 'var(--bear)'
                : 'var(--accent)'
            }`,
            backgroundColor:
              card.contextVerdict.tone === 'good'
                ? 'var(--bull-soft)'
                : card.contextVerdict.tone === 'danger'
                ? 'var(--bear-soft)'
                : 'var(--accent-soft)',
            fontSize: '12px',
            color: 'var(--ink-primary)',
            lineHeight: 1.5,
          }}
        >
          {card.contextVerdict.text}
        </div>
      )}

      {/* Transparent 5-Dimension Live Diagnostic Checks */}
      {card.checks && card.checks.length > 0 && (
        <div
          style={{
            marginTop: '9px',
            padding: '8px 10px',
            borderRadius: '9px',
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          <div className="type-meta" style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-secondary)' }}>
            五维盘面体检
          </div>
          {card.checks.map((ck) => {
            const cColor =
              ck.status === 'pass' ? 'var(--bull)' : ck.status === 'danger' ? 'var(--bear)' : 'var(--accent)';
            return (
              <div key={ck.label} style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '12px', lineHeight: 1.45 }}>
                <span style={{ color: cColor, marginTop: '2px', flexShrink: 0 }}>
                  {ck.status === 'pass' ? (
                    <CheckCircle2 size={13} />
                  ) : ck.status === 'danger' ? (
                    <AlertTriangle size={13} />
                  ) : (
                    <Info size={13} />
                  )}
                </span>
                <span style={{ color: 'var(--ink-secondary)' }}>
                  <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>{ck.label}：</strong>
                  {ck.detail}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {!card.anatomy && card.metrics.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            marginTop: '10px',
            padding: '7px 10px',
            borderRadius: '8px',
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {card.metrics.map((m) => (
            <div key={m.label}>
              <div className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                {m.label}
              </div>
              <div className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
                {m.value}
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
        <div>
          <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 600 }}>
            盘面拆解
          </div>
          <div className="type-meta" style={{ color: 'var(--ink-primary)', lineHeight: 1.58 }}>
            {card.whyHere}
          </div>
        </div>
        <div>
          <div className="type-meta" style={{ color: accent, fontWeight: 600 }}>
            实战原则
          </div>
          <div className="type-meta" style={{ color: 'var(--ink-primary)', lineHeight: 1.58 }}>
            {card.howToUse}
          </div>
        </div>
        <div>
          <div className="type-meta" style={{ color: 'var(--bear)', fontWeight: 600 }}>
            常见误区
          </div>
          <div className="type-meta" style={{ color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
            {card.pitfall}
          </div>
        </div>
        {card.ictBridge && (
          <div
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              backgroundColor: 'var(--ict-soft)',
              borderLeft: '2.5px solid var(--ict)',
            }}
          >
            <div className="type-meta" style={{ color: 'var(--ict)', fontWeight: 650 }}>
              PA × ICT 双语对照
            </div>
            <div className="type-meta" style={{ color: 'var(--ink-primary)', lineHeight: 1.52 }}>
              {card.ictBridge}
            </div>
          </div>
        )}
      </div>

      <div
        style={{
          marginTop: '11px',
          paddingTop: '9px',
          borderTop: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
          {card.bookRef}
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            onClick={() => {
              onTargetCore(card.coreId);
              onClose();
            }}
            className="ui-interactive type-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 9px',
              borderRadius: '7px',
              border: '1px solid var(--border-strong)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
              cursor: 'pointer',
            }}
          >
            <Target size={13} />
            靶向连刷
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenCore(card.coreId);
              onClose();
            }}
            className="ui-interactive type-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 9px',
              borderRadius: '7px',
              border: `1px solid ${accent}`,
              backgroundColor: 'var(--bg-canvas)',
              color: accent,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <BookOpen size={13} />
            深读此卷
          </button>
        </div>
      </div>
    </div>
  );
}
