import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  EyeOff,
  FastForward,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PAEvent, PAMarketBundle, UserProgressState } from '../types/schema';
import type { ComposedPACommentary } from '../engine/commentaryComposer';
import type { IntuitionPin } from '../canvas/paChartRenderer';
import { formatWatchDuration, getProgressToNextRealm } from '../engine/progressionEngine';
import { RichInlineText } from './RichInlineText';

interface MentorPanelProps {
  bundle: PAMarketBundle;
  commentary: ComposedPACommentary;
  recentEvents: PAEvent[];
  progress: UserProgressState;
  quizMaskActive: boolean;
  mobileQuizSlot?: React.ReactNode;
  isCurrentBookmarked: boolean;
  intuitionPin: IntuitionPin | null;
  onCastIntuitionVote: (vote: 'LONG' | 'RANGE' | 'SHORT') => void;
  onAdvanceVerifyIntuition: () => void;
  onClearIntuitionPin: () => void;
  onToggleBookmark: () => void;
  onJumpToBar: (barIdx: number) => void;
  onOpenUnit: (unitId: string) => void;
  onTargetCore: (coreId: string) => void;
  onOpenMastery: () => void;
}

export function MentorPanel({
  bundle,
  commentary,
  recentEvents,
  progress,
  quizMaskActive,
  mobileQuizSlot,
  isCurrentBookmarked,
  intuitionPin,
  onCastIntuitionVote,
  onAdvanceVerifyIntuition,
  onClearIntuitionPin,
  onToggleBookmark,
  onJumpToBar,
  onOpenUnit,
  onTargetCore,
  onOpenMastery,
}: MentorPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [anatomyTab, setAnatomyTab] = useState<'TRAP' | 'NEXT' | 'EQ' | 'PITFALL'>('TRAP');
  const realmProg = getProgressToNextRealm(progress);

  useEffect(() => {
    setExpanded(false);
  }, [commentary.dedupeKey]);

  const accentColor =
    commentary.tone === 'bull'
      ? 'var(--bull)'
      : commentary.tone === 'bear'
      ? 'var(--bear)'
      : commentary.tone === 'ict'
      ? 'var(--ict)'
      : commentary.tone === 'accent'
      ? 'var(--accent)'
      : 'var(--border-strong)';

  return (
    <aside className="mentor-pane" aria-label="PA 深度原理导师阅读区">
      {/* Top Compact Realm Status Bar */}
      <div
        style={{
          flexShrink: 0,
          padding: '9px 18px',
          borderBottom: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <button
          type="button"
          onClick={onOpenMastery}
          className="ui-interactive type-meta"
          style={{
            border: 'none',
            background: 'none',
            padding: 0,
            cursor: 'pointer',
            color: 'var(--ink-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            minWidth: 0,
          }}
        >
          <span style={{ color: 'var(--accent)', fontWeight: 700, flexShrink: 0 }}>
            {progress.preferences.sandboxMode ? '沙盒模式' : realmProg.current.badge}
          </span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {realmProg.next && !progress.preferences.sandboxMode
              ? `距${realmProg.next.badge} · ${Math.round(realmProg.overallPct)}%`
              : `已沉浸 ${formatWatchDuration(progress.totalWatchSec)}`}
          </span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => onTargetCore(commentary.coreId)}
            title="只在真实行情中连续跳转演练当前 PA 能力"
            className="ui-interactive type-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              borderRadius: '7px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
            }}
          >
            <Target size={13} />
            <span>靶向练</span>
          </button>
          <button
            type="button"
            onClick={onToggleBookmark}
            aria-label={isCurrentBookmarked ? '取消收藏当前盘面' : '收藏当前盘面'}
            className="ui-interactive"
            style={{
              border: 'none',
              background: 'none',
              padding: '3px',
              color: isCurrentBookmarked ? 'var(--accent)' : 'var(--ink-muted)',
              cursor: 'pointer',
            }}
          >
            {isCurrentBookmarked ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
          </button>
        </div>
      </div>

      {/* Main Scrollable Editorial Prose */}
      <div className="editorial-scroll" style={{ flex: 1, padding: '16px 18px 28px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Mobile Quiz Slot (renders cleanly inside bottom pane on narrow screens) */}
        {mobileQuizSlot && <div className="lg:hidden">{mobileQuizSlot}</div>}

        {quizMaskActive ? (
          <div
            className="cinema-fade"
            style={{
              padding: '22px 16px',
              borderRadius: '12px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px dashed var(--border-strong)',
              textAlign: 'center',
            }}
          >
            <EyeOff size={22} color="var(--accent)" style={{ margin: '0 auto 8px' }} />
            <div className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)', marginBottom: '4px' }}>
              盲读面纱已开启
            </div>
            <div className="type-meta" style={{ color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
              已隐藏结构标签，先读裸 K 线与均线关系。
            </div>
          </div>
        ) : (
          <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Headline & Source */}
            <div style={{ borderLeft: `2.5px solid ${accentColor}`, paddingLeft: '12px' }}>
              <div className="type-meta" style={{ color: accentColor, fontWeight: 650, marginBottom: '3px' }}>
                {commentary.badge}
              </div>
              <h2 className="type-serif-heading" style={{ margin: 0, color: 'var(--ink-primary)' }}>
                {commentary.headline}
              </h2>
            </div>

            {/* Executive Key Rule + 1-Second Muscle Cue */}
            <div
              style={{
                padding: '11px 13px',
                borderRadius: '10px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, marginBottom: '3px' }}>
                肌肉记忆铁律
              </div>
              <div className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 500, lineHeight: 1.65 }}>
                <RichInlineText text={commentary.keyRule} />
              </div>
              {commentary.muscleCue && (
                <div
                  className="type-meta"
                  style={{
                    marginTop: '7px',
                    paddingTop: '7px',
                    borderTop: '1px solid var(--border-hairline)',
                    color: 'var(--ink-secondary)',
                    fontStyle: 'italic',
                  }}
                >
                  读图要点：{commentary.muscleCue}
                </div>
              )}
            </div>

            {/* Real-Time 5-Bar Calm Context Verification (ZERO PnL — pure tape feel!) */}
            <div
              style={{
                padding: '11px 13px',
                borderRadius: '10px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <span className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Compass size={13} color="var(--accent)" />
                  此刻语境预判 · 5K 推演验证
                </span>
                {progress.intuitionStats.total > 0 && (
                  <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)' }}>
                    吻合 {Math.round((progress.intuitionStats.aligned / progress.intuitionStats.total) * 100)}% ({progress.intuitionStats.aligned}/{progress.intuitionStats.total})
                  </span>
                )}
              </div>

              {!intuitionPin || intuitionPin.bundleId !== bundle.meta.id ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => onCastIntuitionVote('LONG')}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '6px 6px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bull-soft)',
                      color: 'var(--bull)',
                      fontWeight: 650,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '3px',
                    }}
                  >
                    <TrendingUp size={13} />
                    <span>偏多</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCastIntuitionVote('RANGE')}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '6px 6px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      fontWeight: 650,
                      cursor: 'pointer',
                    }}
                  >
                    区间观望
                  </button>
                  <button
                    type="button"
                    onClick={() => onCastIntuitionVote('SHORT')}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '6px 6px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bear-soft)',
                      color: 'var(--bear)',
                      fontWeight: 650,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '3px',
                    }}
                  >
                    <TrendingDown size={13} />
                    <span>偏空</span>
                  </button>
                </div>
              ) : intuitionPin.status === 'PENDING' ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="type-meta" style={{ color: 'var(--ink-secondary)' }}>
                    已锁定「{intuitionPin.vote === 'LONG' ? 'Always In 多' : intuitionPin.vote === 'SHORT' ? 'Always In 空' : '震荡观望'}」· 等待第 #{intuitionPin.targetBarIdx} 根
                  </span>
                  <button
                    type="button"
                    onClick={onAdvanceVerifyIntuition}
                    className="ui-interactive type-meta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'var(--accent)',
                      color: 'var(--bg-canvas)',
                      fontWeight: 700,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <FastForward size={13} />
                    <span>揭晓 5K</span>
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span
                      className="type-meta"
                      style={{
                        color: intuitionPin.status === 'ALIGNED' ? 'var(--bull)' : 'var(--accent)',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <CheckCircle2 size={13} />
                      {intuitionPin.status === 'ALIGNED' ? '直觉与机构订单流同频' : '盘面现实校准'}
                    </span>
                    <button
                      type="button"
                      onClick={onClearIntuitionPin}
                      className="ui-interactive type-meta"
                      style={{
                        border: 'none',
                        background: 'none',
                        color: 'var(--ink-muted)',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      再测一次
                    </button>
                  </div>
                  {intuitionPin.summary && (
                    <div className="type-meta" style={{ color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                      {intuitionPin.summary}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 4D Masterclass Deep Anatomy Tabs (Who is Trapped / Next Bar / Trader's Equation / Pitfall) */}
            {(commentary.whoIsTrapped || commentary.nextBarWatch || commentary.probabilityNote) && (
              <div
                style={{
                  borderRadius: '10px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    borderBottom: '1px solid var(--border-hairline)',
                    backgroundColor: 'var(--seg-track-bg)',
                  }}
                >
                  {(
                    [
                      ['TRAP', '谁被套了'],
                      ['NEXT', '下K盯啥'],
                      ['EQ', '概率方程'],
                      ['PITFALL', '防踩坑'],
                    ] as const
                  ).map(([tabId, label]) => (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setAnatomyTab(tabId)}
                      className="ui-interactive type-meta"
                      style={{
                        padding: '6px 4px',
                        border: 'none',
                        borderBottom: anatomyTab === tabId ? '2px solid var(--accent)' : '2px solid transparent',
                        backgroundColor: anatomyTab === tabId ? 'var(--bg-canvas)' : 'transparent',
                        color: anatomyTab === tabId ? 'var(--ink-primary)' : 'var(--ink-muted)',
                        fontWeight: anatomyTab === tabId ? 650 : 500,
                        cursor: 'pointer',
                        fontSize: '12px',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="type-meta" style={{ padding: '10px 12px', color: 'var(--ink-secondary)', lineHeight: 1.65 }}>
                  {anatomyTab === 'TRAP' && (commentary.whoIsTrapped ?? commentary.leadParagraph)}
                  {anatomyTab === 'NEXT' && (commentary.nextBarWatch ?? commentary.keyRule)}
                  {anatomyTab === 'EQ' && (commentary.probabilityNote ?? commentary.keyRule)}
                  {anatomyTab === 'PITFALL' && (commentary.commonPitfall ?? '切忌脱离左侧背景孤立看单根 K 线。')}
                </div>
              </div>
            )}

            {/* Lead Paragraph + One-Tap Expand Deep Prose */}
            <div className="type-body" style={{ color: 'var(--ink-secondary)', margin: 0 }}>
              <p style={{ margin: '0 0 8px' }}>
                <RichInlineText text={commentary.leadParagraph} />
              </p>

              {expanded && (
                <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {commentary.deepParagraphs.map((para, idx) => (
                    <p key={idx} style={{ margin: 0 }}>
                      <RichInlineText text={para} />
                    </p>
                  ))}
                  <div className="type-meta" style={{ color: 'var(--ink-muted)' }}>
                    出处：{commentary.bookRef}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="ui-interactive type-meta"
                style={{
                  marginTop: '4px',
                  border: 'none',
                  background: 'none',
                  padding: '2px 0',
                  color: 'var(--accent)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontWeight: 600,
                }}
              >
                {expanded ? (
                  <>
                    收起精讲 <ChevronUp size={14} />
                  </>
                ) : (
                  <>
                    展开完整精讲 <ChevronDown size={14} />
                  </>
                )}
              </button>
            </div>

            {/* ICT Dual-Lens Box */}
            {commentary.ictBridge && (
              <div
                style={{
                  padding: '10px 13px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--ict-soft)',
                  borderLeft: '2.5px solid var(--ict)',
                }}
              >
                <div className="type-meta" style={{ color: 'var(--ict)', fontWeight: 700, marginBottom: '2px' }}>
                  ICT ↔ Brooks 双语对照
                </div>
                <div className="type-meta" style={{ color: 'var(--ink-primary)', lineHeight: 1.6 }}>
                  {commentary.ictBridge}
                </div>
              </div>
            )}

            {/* Contextual Vault Unit Deep-Dive Trigger */}
            {commentary.recommendedUnit && (
              <button
                type="button"
                onClick={() => onOpenUnit(commentary.recommendedUnit!.id)}
                className="ui-interactive"
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '11px 13px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <BookOpen size={13} />
                    情境原创精读
                  </span>
                  <ArrowUpRight size={14} color="var(--ink-muted)" />
                </div>
                <div className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 600, lineHeight: 1.4 }}>
                  {commentary.recommendedUnit.title}
                </div>
                <div
                  className="type-meta"
                  style={{
                    color: 'var(--ink-muted)',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {commentary.recommendedUnit.keyLead}
                </div>
              </button>
            )}
          </div>
        )}

        {/* Recent Confirmed PA Events Micro-Timeline (Click any item to replay!) */}
        {recentEvents.length > 0 && !quizMaskActive && (
          <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border-hairline)' }}>
            <div className="type-meta" style={{ color: 'var(--ink-muted)', marginBottom: '8px', fontWeight: 600 }}>
              近期盘面演进
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {recentEvents.slice(-6).reverse().map((ev) => {
                const col =
                  ev.realm === 5
                    ? 'var(--ict)'
                    : ev.side > 0
                    ? 'var(--bull)'
                    : ev.side < 0
                    ? 'var(--bear)'
                    : 'var(--accent)';
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onJumpToBar(ev.confirmIdx)}
                    className="ui-interactive type-meta"
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '6px 9px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'transparent',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ color: col, fontWeight: 600 }}>{ev.shortLabel}</span>
                    <span className="num-tabular" style={{ color: 'var(--ink-muted)' }}>
                      #{ev.barIdx} · {ev.price.toFixed(bundle.meta.digits)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
