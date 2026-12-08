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
  const H = 54;
  const topPad = 5;
  const plotH = H - 10;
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
        gap: '11px',
        padding: '6px 9px',
        borderRadius: '9px',
        backgroundColor: 'var(--bg-canvas)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <svg width="40" height={H} viewBox={`0 0 40 ${H}`} style={{ flexShrink: 0 }} aria-hidden="true">
        <line x1="20" y1={topPad} x2="20" y2={topPad + plotH} stroke={color} strokeWidth="2" strokeLinecap="round" />
        <rect x="11" y={bodyTop} width="18" height={bodyH} rx="2" fill={color} />
        <circle cx="34" cy={closeY} r="2.6" fill="var(--accent)" />
        <line x1="29" y1={closeY} x2="32" y2={closeY} stroke="var(--accent)" strokeWidth="1.2" />
      </svg>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '12px' }}>
          实盘 K 线剖面解剖
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 10px' }}>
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
  const popW = isCompact ? Math.min(350, containerWidth - 20) : card.masterPlan ? Math.min(436, containerWidth - 28) : 376;
  const dockSafeBottom = isCompact ? 14 : 84;
  const maxPopH = Math.max(280, Math.min(704, containerHeight - dockSafeBottom - 16));

  let left = isCompact ? (containerWidth - popW) * 0.5 : card.anchorX + 24;
  if (!isCompact && left + popW > containerWidth - 14) {
    left = Math.max(12, card.anchorX - popW - 44);
  }
  const top = Math.max(14, Math.min(containerHeight - maxPopH - dockSafeBottom, card.anchorY - 220));

  const accent =
    card.tone === 'bull'
      ? 'var(--bull)'
      : card.tone === 'bear'
      ? 'var(--bear)'
      : card.tone === 'ict'
      ? 'var(--ict)'
      : 'var(--accent)';

  const accentSoft =
    card.tone === 'bull'
      ? 'var(--bull-soft)'
      : card.tone === 'bear'
      ? 'var(--bear-soft)'
      : card.tone === 'ict'
      ? 'var(--ict-soft)'
      : 'var(--accent-soft)';

  return (
    <div
      role="dialog"
      aria-label={card.title}
      className="cinema-fade"
      style={{
        position: 'absolute',
        left: `${Math.max(10, left)}px`,
        top: `${Math.max(14, top)}px`,
        width: `${popW}px`,
        maxHeight: `${maxPopH}px`,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        zIndex: 32,
        backgroundColor: 'var(--bg-card-glass)',
        backdropFilter: 'blur(24px) saturate(1.18)',
        WebkitBackdropFilter: 'blur(24px) saturate(1.18)',
        border: '1px solid var(--border-hairline)',
        borderRadius: '16px',
        padding: '12px 15px 12px',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
        <div>
          <div
            className="type-meta"
            style={{
              color: accent,
              fontWeight: 680,
              fontSize: '11.5px',
              marginBottom: '2px',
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
                backgroundColor: accent,
                boxShadow: `0 0 0 3px ${accentSoft}`,
              }}
            />
            {card.kindLabel}
          </div>
          <div className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)', lineHeight: 1.32, fontSize: '14.5px' }}>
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

      <div className="editorial-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingRight: '2px' }}>
        {/* Live SVG Candle Anatomy Cross-Section (replaces mysterious 5/7 score!) */}
        {card.anatomy && (
          <div style={{ marginTop: '8px' }}>
            <MiniCandleAnatomySvg anatomy={card.anatomy} />
          </div>
        )}

        {/* Context Verdict Banner */}
        {card.contextVerdict && (
          <div
            style={{
              marginTop: '7px',
              padding: '6px 9px',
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
              fontSize: '11.5px',
              color: 'var(--ink-primary)',
              lineHeight: 1.45,
            }}
          >
            {card.contextVerdict.text}
          </div>
        )}

        {/* Transparent 5-Dimension Live Diagnostic Checks */}
        {card.checks && card.checks.length > 0 && (
          <div
            style={{
              marginTop: '7px',
              padding: '7px 9px',
              borderRadius: '9px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: '3.5px',
            }}
          >
            <div className="type-meta" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              五维盘面体检
            </div>
            {card.checks.map((ck) => {
              const cColor =
                ck.status === 'pass' ? 'var(--bull)' : ck.status === 'danger' ? 'var(--bear)' : 'var(--accent)';
              return (
                <div key={ck.label} style={{ display: 'flex', alignItems: 'flex-start', gap: '5px', fontSize: '11.5px', lineHeight: 1.4 }}>
                  <span style={{ color: cColor, marginTop: '2px', flexShrink: 0 }}>
                    {ck.status === 'pass' ? (
                      <CheckCircle2 size={12} />
                    ) : ck.status === 'danger' ? (
                      <AlertTriangle size={12} />
                    ) : (
                      <Info size={12} />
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
              gap: '10px',
              marginTop: '8px',
              padding: '6px 9px',
              borderRadius: '8px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {card.metrics.map((m) => (
              <div key={m.label}>
                <div className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
                  {m.label}
                </div>
                <div className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
                  {m.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {card.masterPlan ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '6px', paddingBottom: '2px' }}>
            {/* Top-Anchored Focus Zone Causal Criteria Strip (always immediately visible above fold!) */}
            {card.masterPlan.focusCriteria && card.masterPlan.focusCriteria.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', padding: '2px 0' }}>
                <span className="type-meta" style={{ fontSize: '11px', color: 'var(--ink-muted)', fontWeight: 600 }}>
                  视线框判定：
                </span>
                {card.masterPlan.focusCriteria.map((c, idx) => (
                  <span
                    key={idx}
                    className="type-meta num-tabular"
                    style={{
                      padding: '1px 7px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--ink-secondary)',
                      fontWeight: 550,
                    }}
                  >
                    {c}
                  </span>
                ))}
              </div>
            )}

            {!card.masterPlan.isEntered ? (
              <>
                <div
                  style={{
                    padding: '6px 9px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, fontSize: '11.5px', marginBottom: '2px' }}>
                    信号观察
                  </div>
                  <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '11.5px', lineHeight: 1.44 }}>
                    {card.masterPlan.stalkNote}
                  </div>
                </div>
                <div
                  style={{
                    padding: '6px 9px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px dashed var(--border-strong)',
                    fontSize: '11.5px',
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.44,
                  }}
                >
                  {card.masterPlan.waitPlanText}
                </div>
              </>
            ) : (
              <>
                {/* 1. Entry Basis & Reason */}
                <div
                  style={{
                    padding: '5.5px 8.5px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                    <span className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 680, fontSize: '11.5px' }}>
                      开单 · {card.masterPlan.entryPx}
                    </span>
                    <span
                      className="type-meta"
                      style={{
                        padding: '1px 7px',
                        borderRadius: '99px',
                        fontSize: '10.5px',
                        fontWeight: 650,
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {card.masterPlan.entryBasis}
                    </span>
                  </div>
                  <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '11.5px', lineHeight: 1.42 }}>
                    {card.masterPlan.entryReason}
                  </div>
                </div>

                {/* 2. Stop Loss Basis & Reason */}
                <div
                  style={{
                    padding: '5.5px 8.5px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                    <span className="type-meta num-tabular" style={{ color: 'var(--bear)', fontWeight: 680, fontSize: '11.5px' }}>
                      {card.masterPlan.stopLabel} · {card.masterPlan.stopPx}
                    </span>
                    <span
                      className="type-meta"
                      style={{
                        padding: '1px 7px',
                        borderRadius: '99px',
                        fontSize: '10.5px',
                        fontWeight: 650,
                        backgroundColor: 'var(--bear-soft)',
                        color: 'var(--bear)',
                      }}
                    >
                      {card.masterPlan.stopBasis}
                    </span>
                  </div>
                  <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '11.5px', lineHeight: 1.42 }}>
                    {card.masterPlan.stopReason}
                  </div>
                  {card.masterPlan.trailNote && !card.masterPlan.scaleOut && !card.masterPlan.addOn && (
                    <div
                      className="type-meta"
                      style={{
                        marginTop: '3px',
                        paddingTop: '3px',
                        borderTop: '1px dashed var(--border-hairline)',
                        color: 'var(--accent)',
                        fontSize: '11px',
                        lineHeight: 1.4,
                      }}
                    >
                      动态移损：{card.masterPlan.trailNote}
                    </div>
                  )}
                </div>

                {/* 3. Profit Target Basis & Reason */}
                <div
                  style={{
                    padding: '5.5px 8.5px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                    <span className="type-meta num-tabular" style={{ color: 'var(--bull)', fontWeight: 680, fontSize: '11.5px' }}>
                      盈利目标 · {card.masterPlan.targetPx}
                    </span>
                    <span
                      className="type-meta"
                      style={{
                        padding: '1px 7px',
                        borderRadius: '99px',
                        fontSize: '10.5px',
                        fontWeight: 650,
                        backgroundColor: 'var(--bull-soft)',
                        color: 'var(--bull)',
                      }}
                    >
                      {card.masterPlan.targetBasis}
                    </span>
                  </div>
                  <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '11.5px', lineHeight: 1.42 }}>
                    {card.masterPlan.targetReason}
                  </div>
                </div>

                {/* 3b. Safe With-Trend Pyramid Add-on (only once triggered causally) */}
                {card.masterPlan.addOn && (
                  <div
                    style={{
                      padding: '5.5px 8.5px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-hairline)',
                      borderLeft: '3px solid var(--accent)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                      <span className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 680, fontSize: '11.5px' }}>
                        顺势滚仓 · {card.masterPlan.addOn.price} (+{card.masterPlan.addOn.addSize}×)
                      </span>
                      <span
                        className="type-meta num-tabular"
                        style={{
                          padding: '1px 7px',
                          borderRadius: '99px',
                          fontSize: '10.5px',
                          fontWeight: 650,
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        统一止损 {card.masterPlan.addOn.newStopPx}
                      </span>
                    </div>
                    <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '11.5px', lineHeight: 1.42 }}>
                      {card.masterPlan.addOn.note}
                    </div>
                  </div>
                )}

                {/* 3c. Planned Partial Scale-Out (only once triggered causally) */}
                {card.masterPlan.scaleOut && (
                  <div
                    style={{
                      padding: '5.5px 8.5px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-hairline)',
                      borderLeft: '3px solid var(--bull)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                      <span className="type-meta num-tabular" style={{ color: 'var(--bull)', fontWeight: 680, fontSize: '11.5px' }}>
                        分批止盈 · {card.masterPlan.scaleOut.price}（平 {card.masterPlan.scaleOut.pct}%）
                      </span>
                      <span
                        className="type-meta num-tabular"
                        style={{
                          padding: '1px 7px',
                          borderRadius: '99px',
                          fontSize: '10.5px',
                          fontWeight: 650,
                          backgroundColor: 'var(--bull-soft)',
                          color: 'var(--bull)',
                        }}
                      >
                        锁 {card.masterPlan.scaleOut.lockedR} · 保本 {card.masterPlan.scaleOut.newStopPx}
                      </span>
                    </div>
                    <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '11.5px', lineHeight: 1.42 }}>
                      {card.masterPlan.scaleOut.note}
                    </div>
                  </div>
                )}

                {/* 4. Mid-Hold Note (while open) OR Exit Attribution & Calm Review (only once closed) */}
                {card.masterPlan.isClosed && card.masterPlan.exitNote ? (
                  <div
                    style={{
                      padding: '5.5px 8.5px',
                      borderRadius: '8px',
                      backgroundColor: card.masterPlan.exitIsDiscretionary
                        ? 'var(--accent-soft)'
                        : card.masterPlan.isWin
                        ? 'var(--bull-soft)'
                        : 'var(--bear-soft)',
                      borderLeft: `3px solid ${
                        card.masterPlan.exitIsDiscretionary
                          ? 'var(--accent)'
                          : card.masterPlan.isWin
                          ? 'var(--bull)'
                          : 'var(--bear)'
                      }`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                      <span
                        className="type-meta"
                        style={{
                          color: card.masterPlan.exitIsDiscretionary
                            ? 'var(--accent)'
                            : card.masterPlan.isWin
                            ? 'var(--bull)'
                            : 'var(--bear)',
                          fontWeight: 700,
                          fontSize: '11.5px',
                        }}
                      >
                        {card.masterPlan.exitIsDiscretionary ? '临场盘感处置' : '按计划平仓'}
                      </span>
                      {card.masterPlan.exitBasis && (
                        <span className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '10.5px', fontWeight: 600 }}>
                          {card.masterPlan.exitBasis}
                        </span>
                      )}
                    </div>
                    <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '11.5px', lineHeight: 1.42 }}>
                      {card.masterPlan.exitNote}
                    </div>
                  </div>
                ) : card.masterPlan.midHoldNote ? (
                  <div
                    style={{
                      padding: '5.5px 8.5px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--accent-soft)',
                      borderLeft: '3px solid var(--accent)',
                    }}
                  >
                    <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, fontSize: '11.5px', marginBottom: '2px' }}>
                      持仓临场心态
                    </div>
                    <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '11.5px', lineHeight: 1.42 }}>
                      {card.masterPlan.midHoldNote}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
            <div>
              <div className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 600, fontSize: '11.5px' }}>
                {card.sectionLabels?.[0] ?? '盘面拆解'}
              </div>
              <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '12px', lineHeight: 1.48 }}>
                {card.whyHere}
              </div>
            </div>
            <div>
              <div className="type-meta" style={{ color: accent, fontWeight: 600, fontSize: '11.5px' }}>
                {card.sectionLabels?.[1] ?? '实战原则'}
              </div>
              <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '12px', lineHeight: 1.48 }}>
                {card.howToUse}
              </div>
            </div>
            <div>
              <div
                className="type-meta"
                style={{
                  color: card.sectionLabels ? 'var(--ink-muted)' : 'var(--bear)',
                  fontWeight: 600,
                  fontSize: '11.5px',
                }}
              >
                {card.sectionLabels?.[2] ?? '常见误区'}
              </div>
              <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12px', lineHeight: 1.46 }}>
                {card.pitfall}
              </div>
            </div>
            {card.ictBridge && (
              <div
                style={{
                  padding: '6px 9px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--ict-soft)',
                  borderLeft: '2.5px solid var(--ict)',
                }}
              >
                <div className="type-meta" style={{ color: 'var(--ict)', fontWeight: 650, fontSize: '11.5px' }}>
                  PA × ICT 双语对照
                </div>
                <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '12px', lineHeight: 1.46 }}>
                  {card.ictBridge}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        style={{
          flexShrink: 0,
          marginTop: '8px',
          paddingTop: '8px',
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
