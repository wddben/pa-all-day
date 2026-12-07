import { BookOpen, ChevronRight, Compass, Newspaper, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { HistoricalNewsEvent } from '../data/historicalNews';

interface HistoricalNewsBannerProps {
  event: HistoricalNewsEvent | null;
  pastEvents: HistoricalNewsEvent[];
  allBundleMilestones?: HistoricalNewsEvent[];
  openArchiveTick?: number;
  suppressed?: boolean;
  onDismiss: () => void;
  onPauseForReading: () => void;
  onJumpToTimestamp?: (ts: number) => void;
}

export function HistoricalNewsBanner({
  event,
  pastEvents,
  allBundleMilestones = [],
  openArchiveTick = 0,
  suppressed = false,
  onDismiss,
  onPauseForReading,
  onJumpToTimestamp,
}: HistoricalNewsBannerProps) {
  const [expandedEvent, setExpandedEvent] = useState<HistoricalNewsEvent | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveTab, setArchiveTab] = useState<'PAST' | 'JUMP'>('PAST');
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (openArchiveTick > 0 && !suppressed) {
      onPauseForReading();
      setExpandedEvent(null);
      setArchiveTab(pastEvents.length > 0 ? 'PAST' : 'JUMP');
      setArchiveOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openArchiveTick]);

  useEffect(() => {
    if (!event || hovered || expandedEvent || archiveOpen) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 9500);
    return () => window.clearTimeout(timer);
  }, [event, hovered, expandedEvent, archiveOpen, onDismiss]);

  useEffect(() => {
    if (suppressed) {
      setExpandedEvent(null);
      setArchiveOpen(false);
    }
  }, [suppressed]);

  if (suppressed) return null;

  const openClipping = (ev: HistoricalNewsEvent) => {
    onPauseForReading();
    setArchiveOpen(false);
    setExpandedEvent(ev);
  };

  return (
    <>
      {/* 1. Compact Restrained Editorial Telegraph Toast */}
      {event && !expandedEvent && !archiveOpen && (
        <div
          style={{
            position: 'absolute',
            top: '44px',
            left: '12px',
            right: '96px',
            display: 'flex',
            justifyContent: 'center',
            zIndex: 22,
            pointerEvents: 'none',
          }}
        >
          <div
            className="cinema-fade"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            style={{
              pointerEvents: 'auto',
              width: 'min(520px, 100%)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 10px 8px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-strong)',
              borderLeft: '3px solid var(--accent)',
              backgroundColor: 'var(--bg-dock)',
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
              boxShadow: 'var(--shadow-dock)',
            }}
          >
            <button
              type="button"
              onClick={() => openClipping(event)}
              style={{
                flex: '1 1 auto',
                minWidth: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '9px',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                textAlign: 'left',
              }}
              title="点击展开历史财经电报（自动暂停播放）"
            >
              <Newspaper size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span
                className="num-tabular"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 650,
                  color: 'var(--accent)',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  backgroundColor: 'var(--accent-soft)',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {event.date}
              </span>
              <span
                className="hidden sm:inline"
                style={{
                  fontSize: '11.5px',
                  color: 'var(--ink-muted)',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {event.category}
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: '13.5px',
                  fontWeight: 650,
                  color: 'var(--ink-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {event.headline}
              </span>
              <ChevronRight size={14} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
            </button>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="收起历史财经电报"
              className="ui-interactive"
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: 'transparent',
                color: 'var(--ink-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* 2. Expanded Historical Dispatch Modal */}
      {expandedEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="历史财经电报剪报"
          onClick={() => setExpandedEvent(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 62,
            backgroundColor: 'rgba(6, 9, 14, 0.56)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <article
            onClick={(e) => e.stopPropagation()}
            className="cinema-fade"
            style={{
              width: 'min(540px, 100%)',
              maxHeight: 'min(82dvh, 620px)',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '14px',
              border: '1px solid var(--border-strong)',
              backgroundColor: 'var(--bg-elevated)',
              boxShadow: 'var(--shadow-dock)',
              overflow: 'hidden',
            }}
          >
            <header
              style={{
                padding: '12px 18px',
                borderBottom: '1px solid var(--border-hairline)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <Newspaper size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <span className="type-meta" style={{ fontWeight: 700, letterSpacing: '0.06em', color: 'var(--ink-secondary)' }}>
                  历史财经电报
                </span>
                <span style={{ color: 'var(--border-strong)' }}>·</span>
                <span className="type-meta num-tabular" style={{ color: 'var(--accent)', fontWeight: 650 }}>
                  {expandedEvent.date}
                </span>
                <span
                  style={{
                    fontSize: '11.5px',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  {expandedEvent.category}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExpandedEvent(null)}
                aria-label="关闭剪报"
                className="ui-interactive"
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'transparent',
                  color: 'var(--ink-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </header>

            <div className="editorial-scroll" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <h2
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-serif)',
                  fontSize: '20px',
                  lineHeight: 1.38,
                  fontWeight: 700,
                  color: 'var(--ink-primary)',
                  letterSpacing: '-0.01em',
                }}
              >
                {expandedEvent.headline}
              </h2>

              <p className="type-body" style={{ margin: 0, color: 'var(--ink-primary)', lineHeight: 1.72 }}>
                {expandedEvent.summary}
              </p>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div className="type-meta" style={{ fontWeight: 650, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <BookOpen size={13} />
                  <span>背后的金融机制</span>
                </div>
                <p className="type-body" style={{ margin: 0, fontSize: '13.5px', color: 'var(--ink-secondary)', lineHeight: 1.68 }}>
                  {expandedEvent.financeNote}
                </p>
              </div>

              <div
                style={{
                  padding: '10px 13px',
                  borderRadius: '9px',
                  borderLeft: '2.5px solid var(--bull)',
                  backgroundColor: 'var(--bg-surface)',
                  fontSize: '13px',
                  color: 'var(--ink-secondary)',
                  lineHeight: 1.62,
                }}
              >
                <strong style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>PA 价格行为视角：</strong>
                {expandedEvent.paNote}
              </div>
            </div>

            <footer
              style={{
                padding: '11px 18px',
                borderTop: '1px solid var(--border-hairline)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setExpandedEvent(null);
                  setArchiveOpen(true);
                }}
                className="ui-interactive type-meta"
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '4px 0',
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer',
                }}
              >
                查阅历史电报档案（{pastEvents.length}）
              </button>

              <button
                type="button"
                onClick={() => {
                  setExpandedEvent(null);
                  onDismiss();
                }}
                className="ui-interactive type-meta"
                style={{
                  height: '33px',
                  padding: '0 14px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-strong)',
                  backgroundColor: 'var(--seg-active-bg)',
                  color: 'var(--ink-primary)',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                收起返回盘面
              </button>
            </footer>
          </article>
        </div>
      )}

      {/* 3. Archive & Historical Milestone Jump Modal */}
      {archiveOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="历史财经电报档案"
          onClick={() => setArchiveOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 62,
            backgroundColor: 'rgba(6, 9, 14, 0.56)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cinema-fade"
            style={{
              width: 'min(560px, 100%)',
              maxHeight: 'min(82dvh, 620px)',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '14px',
              border: '1px solid var(--border-strong)',
              backgroundColor: 'var(--bg-elevated)',
              boxShadow: 'var(--shadow-dock)',
              overflow: 'hidden',
            }}
          >
            <header
              style={{
                padding: '12px 18px',
                borderBottom: '1px solid var(--border-hairline)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Newspaper size={15} style={{ color: 'var(--accent)' }} />
                <span className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
                  历史财经电报与大事件坐标
                </span>
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                aria-label="关闭电报档案"
                className="ui-interactive"
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'transparent',
                  color: 'var(--ink-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </header>

            {onJumpToTimestamp && allBundleMilestones.length > 0 && (
              <div
                style={{
                  padding: '8px 16px',
                  borderBottom: '1px solid var(--border-hairline)',
                  display: 'flex',
                  gap: '6px',
                  backgroundColor: 'var(--bg-canvas)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setArchiveTab('PAST')}
                  className="ui-interactive type-meta"
                  style={{
                    padding: '5px 11px',
                    borderRadius: '7px',
                    border: archiveTab === 'PAST' ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                    backgroundColor: archiveTab === 'PAST' ? 'var(--accent-soft)' : 'transparent',
                    color: archiveTab === 'PAST' ? 'var(--accent)' : 'var(--ink-secondary)',
                    fontWeight: archiveTab === 'PAST' ? 650 : 500,
                    cursor: 'pointer',
                  }}
                >
                  已走过电报 · 零剧透（{pastEvents.length}）
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveTab('JUMP')}
                  className="ui-interactive type-meta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 11px',
                    borderRadius: '7px',
                    border: archiveTab === 'JUMP' ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                    backgroundColor: archiveTab === 'JUMP' ? 'var(--accent-soft)' : 'transparent',
                    color: archiveTab === 'JUMP' ? 'var(--accent)' : 'var(--ink-secondary)',
                    fontWeight: archiveTab === 'JUMP' ? 650 : 500,
                    cursor: 'pointer',
                  }}
                >
                  <Compass size={13} />
                  直达历史现场（{allBundleMilestones.length}）
                </button>
              </div>
            )}

            <div className="editorial-scroll" style={{ padding: '12px 14px 22px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {archiveTab === 'PAST' ? (
                pastEvents.length === 0 ? (
                  <p className="type-meta" style={{ color: 'var(--ink-muted)', padding: '20px 8px', textAlign: 'center', margin: 0 }}>
                    当前回放时间点之前尚无已触发的重大电报。切换到「历史日线（20年）」或在上方点击「直达历史现场」，即可亲历次贷危机、熔断、黄金破关与加密牛熊。
                  </p>
                ) : (
                  pastEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => openClipping(ev)}
                      className="ui-interactive"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: '9px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="type-meta num-tabular" style={{ fontSize: '12px', color: 'var(--accent)', fontWeight: 650 }}>
                          {ev.date}
                        </span>
                        <span style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>{ev.category}</span>
                      </div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: '14px', fontWeight: 650, color: 'var(--ink-primary)' }}>
                        {ev.headline}
                      </div>
                    </button>
                  ))
                )
              ) : (
                allBundleMilestones.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bg-canvas)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                        <span className="type-meta num-tabular" style={{ fontSize: '12px', color: 'var(--accent)', fontWeight: 650 }}>
                          {ev.date}
                        </span>
                        <span style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>{ev.category}</span>
                      </div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: '13.5px', fontWeight: 650, color: 'var(--ink-primary)' }}>
                        {ev.headline}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setArchiveOpen(false);
                        onJumpToTimestamp?.(ev.ts);
                      }}
                      className="ui-interactive type-meta"
                      style={{
                        flexShrink: 0,
                        padding: '5px 10px',
                        borderRadius: '7px',
                        border: '1px solid var(--accent)',
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        fontWeight: 650,
                        cursor: 'pointer',
                      }}
                    >
                      回放前夜 →
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
