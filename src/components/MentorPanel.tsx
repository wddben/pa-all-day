import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Sparkles,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import type { PAEvent, PAMarketBundle, UserProgressState } from '../types/schema';
import type { ComposedPACommentary } from '../engine/commentaryComposer';
import { formatPrice } from '../engine/commentaryComposer';
import type { CausalPAFrameSnapshot } from '../engine/replayController';
import type { IntuitionPin } from '../canvas/paChartRenderer';
import { getProgressToNextRealm } from '../engine/progressionEngine';
import { RichInlineText } from './RichInlineText';

interface MentorPanelProps {
  bundle: PAMarketBundle;
  snap: CausalPAFrameSnapshot;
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
  snap,
  commentary,
  recentEvents,
  progress,
  quizMaskActive,
  mobileQuizSlot,
  isCurrentBookmarked,
  onToggleBookmark,
  onJumpToBar,
  onOpenUnit,
  onTargetCore,
  onOpenMastery,
}: MentorPanelProps) {
  const [expandedAnatomy, setExpandedAnatomy] = useState(true);
  const [anatomyTab, setAnatomyTab] = useState<'TRAP' | 'NEXT' | 'EQ' | 'PITFALL'>('TRAP');

  const realmProg = getProgressToNextRealm(progress);
  const ms = snap.masterState;
  const digits = bundle.meta.digits;

  const at = ms.activeTrade;
  const sk = ms.activeSkipped;
  const fz = ms.activeFocusZone;

  const masterToneColor = at
    ? at.stage === 'STALKING'
      ? 'var(--accent)'
      : at.stage === 'JUST_CLOSED'
      ? at.trade.rMult > 0.10
        ? 'var(--bull)'
        : 'var(--bear)'
      : at.trade.side > 0
      ? 'var(--bull)'
      : 'var(--bear)'
    : sk
    ? 'var(--accent)'
    : fz?.kind === 'TREND_UP' || fz?.kind === 'CHANNEL_UP'
    ? 'var(--bull)'
    : fz?.kind === 'TREND_DOWN' || fz?.kind === 'CHANNEL_DOWN'
    ? 'var(--bear)'
    : 'var(--accent)';

  const masterToneSoft =
    masterToneColor === 'var(--bull)'
      ? 'var(--bull-soft)'
      : masterToneColor === 'var(--bear)'
      ? 'var(--bear-soft)'
      : 'var(--accent-soft)';

  return (
    <aside className="mentor-pane" aria-label="大师实盘心法与20年交割手记">
      {/* Top Serene Header (Sequential Companion Mode — no jump-ahead archive tabs) */}
      <div
        style={{
          flexShrink: 0,
          padding: '8px 13px',
          borderBottom: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div
          className="type-meta"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color: 'var(--ink-primary)',
            fontWeight: 650,
            fontSize: '12.5px',
          }}
        >
          <Sparkles size={13} color="var(--accent)" />
          <span>大师心法 · 全程伴游</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onOpenMastery}
            className="ui-interactive type-meta num-tabular"
            title="查看 48 小时六境精修进度"
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              cursor: 'pointer',
              color: 'var(--ink-muted)',
              fontWeight: 600,
              fontSize: '11.5px',
            }}
          >
            {progress.preferences.sandboxMode ? '自由沙盒' : `${realmProg.current.badge} · ${realmProg.hoursNow.toFixed(1)}h`}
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
            {isCurrentBookmarked ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div
        className="editorial-scroll"
        style={{ flex: 1, padding: '12px 13px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}
      >
        {/* Apprentice Sync Card — docked cleanly inside right panel on ALL viewports so 100% of the chart & Focus Zone stay crystal clear! */}
        {mobileQuizSlot && <div>{mobileQuizSlot}</div>}

        {quizMaskActive ? (
          !mobileQuizSlot ? (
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
                先听听你自己的第一直觉
              </div>
              <div className="type-meta" style={{ color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
                已暂时遮住大师笔记——看完左侧结构选出你的想法后，立刻展开大师此刻的真实思考。
              </div>
            </div>
          ) : null
        ) : (
          <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
            {/* 1. MASTER'S LIVE INNER MONOLOGUE CARD (Editorial Craft) */}
            <div
              className="master-status-card"
              style={{
                borderTop: `2.5px solid ${masterToneColor}`,
              }}
            >
              {/* Tinted Status Header Ribbon */}
              <div
                style={{
                  padding: '8px 12px',
                  backgroundColor: masterToneSoft,
                  borderBottom: '1px solid var(--border-hairline)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  className="type-meta"
                  style={{
                    color: masterToneColor,
                    fontWeight: 700,
                    fontSize: '11.5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    letterSpacing: '0.01em',
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '99px',
                      backgroundColor: masterToneColor,
                      boxShadow: `0 0 0 3px var(--bg-canvas)`,
                      flexShrink: 0,
                    }}
                  />
                  {at
                    ? `大师实盘 · ${at.stageLabel}`
                    : sk
                    ? `大师空仓 · ${sk.note.reasonTag}`
                    : fz
                    ? `大师定势 · ${fz.label}`
                    : '大师陪看 · 静候清晰结构'}
                </span>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                  {at?.trade.tradeStyle && (
                    <span
                      className="type-meta"
                      style={{
                        padding: '1.5px 6px',
                        borderRadius: '99px',
                        fontSize: '10.5px',
                        fontWeight: 650,
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {at.trade.tradeStyle === 'SCALP'
                        ? '短波 Scalp'
                        : at.trade.tp1Px !== undefined
                        ? '分批波段'
                        : '波段 Swing'}
                    </span>
                  )}
                  {at && at.stage === 'OPEN' && (at.scaledOut || at.addedOn) && (
                    <span
                      className="type-meta num-tabular"
                      style={{
                        padding: '1.5px 6px',
                        borderRadius: '99px',
                        fontSize: '10.5px',
                        fontWeight: 650,
                        backgroundColor: 'var(--bg-canvas)',
                        border: `1px solid ${at.scaledOut ? 'var(--bull)' : 'var(--accent)'}`,
                        color: at.scaledOut ? 'var(--bull)' : 'var(--accent)',
                      }}
                    >
                      {at.scaledOut
                        ? `已锁 +${at.lockedR.toFixed(2)}R · 余 ${at.positionSize}×`
                        : `滚仓 ${at.positionSize}×`}
                    </span>
                  )}
                  {at && at.stage !== 'STALKING' && (
                    <span
                      className="type-meta num-tabular"
                      style={{
                        padding: '1.5px 7px',
                        borderRadius: '99px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        backgroundColor: at.liveR >= 0 ? 'var(--bull)' : 'var(--bear)',
                        color: '#FFFFFF',
                      }}
                    >
                      {at.liveR >= 0 ? '+' : ''}
                      {at.liveR.toFixed(2)}R
                    </span>
                  )}
                </div>
              </div>

              {/* Card Body */}
              <div style={{ padding: '11px 12px 11px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                {/* Headline */}
                <h2
                  className="type-serif-heading"
                  style={{ margin: 0, color: 'var(--ink-primary)', fontSize: '16.5px', lineHeight: 1.36 }}
                >
                  {at
                    ? at.trade.setupLabel
                    : sk
                    ? sk.resolved
                      ? '按住手，躲过含糊波动'
                      : '先多看一两根，不急着伸手'
                    : fz
                    ? fz.kind === 'BARBWIRE'
                      ? '铁丝网重叠 · 手放键盘外'
                      : fz.kind === 'RANGE'
                      ? '宽幅箱体 · 只盯上下沿 ≥1:1'
                      : fz.kind === 'TREND_UP' || fz.kind === 'CHANNEL_UP'
                      ? '多头主导 · 耐心等顺势回调'
                      : '空头主导 · 耐心等反弹遇阻'
                    : commentary.headline}
                </h2>

                {/* Wise-Elder Monologue Prose with Desk-Margin Accent Line */}
                <div
                  style={{
                    color: 'var(--ink-primary)',
                    fontSize: '13.5px',
                    lineHeight: 1.7,
                    letterSpacing: '0.01em',
                    paddingLeft: '9px',
                    borderLeft: `2px solid ${masterToneColor}`,
                  }}
                >
                  {at
                    ? at.liveThought
                    : sk
                    ? sk.text
                    : fz
                    ? fz.note
                    : '盘面正在酝酿，多空还没有走出特别清晰的失衡。顺着 20 EMA 往左边看，等价格自己走出干净的腿和缺口。'}
                </div>

                {/* Active Trade Details (Confluence Reasons + Structural Stop / Target Strip) */}
                {at && (
                  <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {at.trade.reasons.map((r, i) => (
                        <span
                          key={i}
                          className="type-meta"
                          style={{
                            padding: '2px 7px',
                            borderRadius: '6px',
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-hairline)',
                            color: 'var(--ink-secondary)',
                            fontSize: '11px',
                          }}
                        >
                          {r}
                        </span>
                      ))}
                    </div>

                    {at.stage === 'STALKING' ? (
                      <div
                        className="type-meta"
                        style={{
                          padding: '7px 10px',
                          borderRadius: '9px',
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px dashed var(--border-strong)',
                          color: 'var(--ink-secondary)',
                          fontSize: '11.5px',
                          lineHeight: 1.5,
                        }}
                      >
                        {at.trade.orderStyle === 'WAIT_CONFIRM'
                          ? `尚未下单 · 先观察接下来 1–2 根收盘跟进，确认有效再定入场与结构止损。`
                          : at.trade.orderStyle === 'LIMIT'
                          ? `限价挂单中 · 已在关键位 ${formatPrice(at.trade.entryPx, digits)} 放好${at.trade.side > 0 ? '限价买单' : '限价卖单'}，耐心等价格回踩触及，若前提破坏则撤单。`
                          : `等待次根越过信号 K ${at.trade.side > 0 ? '高点' : '低点'} 触发 Stop 单，未触及则自动作废。`}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                        {/* Price Strip: Entry / Stop / TP1 (when open) or Target (+ Exit when closed) */}
                        <div
                          className="num-tabular"
                          style={{
                            display: 'grid',
                            gridTemplateColumns:
                              at.stage === 'JUST_CLOSED' || at.trade.tp1Px !== undefined
                                ? 'repeat(4, minmax(0, 1fr))'
                                : 'repeat(3, minmax(0, 1fr))',
                            gap: '5px',
                            padding: '7px 9px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          <div>
                            <div className="type-meta" style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>
                              开单价
                            </div>
                            <div style={{ fontSize: '11.5px', fontWeight: 680, color: 'var(--ink-primary)', whiteSpace: 'nowrap' }}>
                              {formatPrice(at.trade.entryPx, digits)}
                            </div>
                          </div>
                          <div>
                            <div className="type-meta" style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>
                              {at.addedOn ? '统一损' : at.scaledOut ? '保本损' : at.trailed ? '移损位' : '止损位'}
                            </div>
                            <div
                              style={{
                                fontSize: '11.5px',
                                fontWeight: 680,
                                color: at.trailed ? 'var(--accent)' : 'var(--bear)',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {formatPrice(at.liveStopPx, digits)}
                            </div>
                          </div>
                          {at.stage !== 'JUST_CLOSED' && at.trade.tp1Px !== undefined && (
                            <div>
                              <div className="type-meta" style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>
                                {at.scaledOut ? '已平半' : '一目标半'}
                              </div>
                              <div
                                style={{
                                  fontSize: '11.5px',
                                  fontWeight: 680,
                                  color: at.scaledOut ? 'var(--bull)' : 'var(--accent)',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {formatPrice(at.trade.tp1Px, digits)}
                              </div>
                            </div>
                          )}
                          <div>
                            <div className="type-meta" style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>
                              {at.stage !== 'JUST_CLOSED' && at.trade.tp1Px !== undefined ? '远目标' : '目标位'}
                            </div>
                            <div style={{ fontSize: '11.5px', fontWeight: 680, color: 'var(--bull)', whiteSpace: 'nowrap' }}>
                              {formatPrice(at.trade.targetPx, digits)}
                            </div>
                          </div>
                          {at.stage === 'JUST_CLOSED' && (
                            <div>
                              <div className="type-meta" style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>
                                平仓价
                              </div>
                              <div
                                style={{
                                  fontSize: '11.5px',
                                  fontWeight: 680,
                                  color: at.trade.rMult > 0.10 ? 'var(--bull)' : 'var(--bear)',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {formatPrice(at.trade.exitPx, digits)}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Transparent Entry / Stop / Target / Exit Plan vs. Intuition Breakdown */}
                        <div
                          style={{
                            padding: '8px 9px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-hairline)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '5px',
                          }}
                        >
                          <div className="type-meta" style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-muted)', letterSpacing: '0.02em' }}>
                            交易计划依据（计划 vs 临场盘感）
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                              <span className="type-meta" style={{ fontSize: '11px', fontWeight: 680, color: 'var(--ink-primary)' }}>
                                开单依据
                              </span>
                              <span
                                className="type-meta"
                                style={{
                                  padding: '1px 6px',
                                  borderRadius: '99px',
                                  fontSize: '10px',
                                  fontWeight: 600,
                                  backgroundColor: 'var(--bg-canvas)',
                                  border: '1px solid var(--border-hairline)',
                                  color: 'var(--ink-secondary)',
                                }}
                              >
                                {at.trade.entryBasis ??
                                  (at.trade.orderStyle === 'LIMIT'
                                    ? '计划 · 关键位限价接回踩'
                                    : at.trade.orderStyle === 'DIRECT_CLOSE'
                                    ? '计划 · 强跟进收盘直进'
                                    : '计划 · 信号突破入场')}
                              </span>
                            </div>
                            <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                              {at.trade.entryReason ?? at.trade.entryNote}
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingTop: '5px', borderTop: '1px dashed var(--border-hairline)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                              <span className="type-meta" style={{ fontSize: '11px', fontWeight: 680, color: 'var(--bear)' }}>
                                止损依据
                              </span>
                              <span
                                className="type-meta"
                                style={{
                                  padding: '1px 6px',
                                  borderRadius: '99px',
                                  fontSize: '10px',
                                  fontWeight: 600,
                                  backgroundColor: 'var(--bear-soft)',
                                  color: 'var(--bear)',
                                }}
                              >
                                {at.trade.stopBasis ?? '计划 · 结构极值外'}
                              </span>
                            </div>
                            <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                              {at.trade.stopReason ?? `初始结构止损放在 ${formatPrice(at.trade.stopPx, digits)}，未打穿前维持原判断。`}
                              {at.trailed && (
                                <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                                  {' '}· 已动态移损至 {formatPrice(at.liveStopPx, digits)} 护利。
                                </span>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingTop: '5px', borderTop: '1px dashed var(--border-hairline)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                              <span className="type-meta" style={{ fontSize: '11px', fontWeight: 680, color: 'var(--bull)' }}>
                                目标依据
                              </span>
                              <span
                                className="type-meta"
                                style={{
                                  padding: '1px 6px',
                                  borderRadius: '99px',
                                  fontSize: '10px',
                                  fontWeight: 600,
                                  backgroundColor: 'var(--bull-soft)',
                                  color: 'var(--bull)',
                                }}
                              >
                                {at.trade.targetBasis ?? '计划 · 结构磁力目标'}
                              </span>
                            </div>
                            <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                              {at.trade.targetReason ?? `盈利目标预设在 ${formatPrice(at.trade.targetPx, digits)}。`}
                            </div>
                          </div>

                          {at.addedOn && at.trade.addOnEvent && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingTop: '5px', borderTop: '1px dashed var(--border-hairline)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                <span className="type-meta" style={{ fontSize: '11px', fontWeight: 680, color: 'var(--accent)' }}>
                                  顺势滚仓
                                </span>
                                <span
                                  className="type-meta num-tabular"
                                  style={{
                                    padding: '1px 6px',
                                    borderRadius: '99px',
                                    fontSize: '10px',
                                    fontWeight: 600,
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  {formatPrice(at.trade.addOnEvent.price, digits)} 加 {at.trade.addOnEvent.addSize}× · 统一损 {formatPrice(at.trade.addOnEvent.newStopPx, digits)}
                                </span>
                              </div>
                              <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                                {at.trade.addOnEvent.basis}
                              </div>
                            </div>
                          )}

                          {at.scaledOut && at.trade.scaleOutEvent && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingTop: '5px', borderTop: '1px dashed var(--border-hairline)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                <span className="type-meta" style={{ fontSize: '11px', fontWeight: 680, color: 'var(--bull)' }}>
                                  分批止盈
                                </span>
                                <span
                                  className="type-meta num-tabular"
                                  style={{
                                    padding: '1px 6px',
                                    borderRadius: '99px',
                                    fontSize: '10px',
                                    fontWeight: 600,
                                    backgroundColor: 'var(--bull-soft)',
                                    color: 'var(--bull)',
                                  }}
                                >
                                  {formatPrice(at.trade.scaleOutEvent.price, digits)} 平 {at.trade.scaleOutEvent.pct}%（锁 +{at.trade.scaleOutEvent.lockedR.toFixed(2)}R）
                                </span>
                              </div>
                              <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                                {at.trade.scaleOutEvent.basis}，余仓保本损移至 {formatPrice(at.trade.scaleOutEvent.newStopPx, digits)}。
                              </div>
                            </div>
                          )}

                          {at.stage === 'JUST_CLOSED' && at.trade.exitBasis && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingTop: '5px', borderTop: '1px dashed var(--border-hairline)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                <span
                                  className="type-meta"
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    color:
                                      at.trade.outcome === 'PREMISE_EXIT' || at.trade.outcome === 'TIME_EXIT'
                                        ? 'var(--accent)'
                                        : at.trade.rMult > 0.10
                                        ? 'var(--bull)'
                                        : 'var(--bear)',
                                  }}
                                >
                                  {at.trade.outcome === 'PREMISE_EXIT' || at.trade.outcome === 'TIME_EXIT'
                                    ? '临场直觉/盘感平仓'
                                    : at.trade.outcome === 'TARGET_HIT' && at.trade.targetReacted
                                    ? '按计划平仓 · 磁力反应兑现 ✓'
                                    : '按计划平仓'}
                                </span>
                              </div>
                              <div
                                className="type-meta"
                                style={{
                                  fontSize: '11.5px',
                                  color: 'var(--ink-primary)',
                                  fontWeight: 550,
                                  lineHeight: 1.48,
                                }}
                              >
                                {at.trade.exitBasis}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Recessed Focus-Range Footer Band + 3 Live Causal Judgment Criteria */}
              {(() => {
                const useTradeFocus =
                  at && (at.stage === 'STALKING' || (at.stage === 'OPEN' && snap.cursorIdx - at.trade.signalIdx <= 6));
                const activeCriteria = useTradeFocus
                  ? at.trade.focusRange.criteria
                  : fz?.criteria ?? at?.trade.focusRange.criteria;
                const focusText = useTradeFocus
                  ? `左侧视线框 · ${at.trade.focusRange.label}（#${at.trade.focusRange.startIdx}–#${at.trade.focusRange.endIdx}）`
                  : fz
                  ? `实时视线框 · ${fz.label}（#${fz.startIdx}–#${fz.endIdx}）`
                  : `当前第 #${snap.cursorIdx} 根 K 线`;
                return (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                      padding: '8px 12px 9px',
                      backgroundColor: 'var(--bg-surface)',
                      borderTop: '1px solid var(--border-hairline)',
                    }}
                  >
                    <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11px', fontWeight: 600 }}>
                      {focusText}
                    </span>
                    {activeCriteria && activeCriteria.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {activeCriteria.map((item, idx) => (
                          <span
                            key={idx}
                            className="type-meta num-tabular"
                            style={{
                              padding: '1.5px 7px',
                              borderRadius: '6px',
                              backgroundColor: 'var(--bg-canvas)',
                              border: '1px solid var(--border-hairline)',
                              color: 'var(--ink-secondary)',
                              fontSize: '10.5px',
                              fontWeight: 550,
                            }}
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* 2. AL BROOKS FIRST-PRINCIPLES ANATOMY (Expanded by Default!) */}
            <div
              style={{
                borderRadius: '11px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                overflow: 'hidden',
              }}
            >
              <button
                type="button"
                onClick={() => setExpandedAnatomy((v) => !v)}
                className="ui-interactive"
                style={{
                  width: '100%',
                  padding: '10px 13px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
                    Al Brooks 第一性原理解剖
                  </div>
                  <div
                    className="type-meta"
                    style={{
                      fontSize: '12.5px',
                      fontWeight: 600,
                      color: 'var(--ink-primary)',
                      lineHeight: 1.4,
                    }}
                  >
                    {(() => {
                      const b = commentary.badge.trim();
                      const h = commentary.headline.trim();
                      const lastSeg = b.split('·').pop()?.trim() ?? '';
                      if (lastSeg && h.startsWith(lastSeg)) {
                        const rest = h.slice(lastSeg.length).replace(/^[\s·：:]+/, '');
                        return rest ? `${b}：${rest}` : b;
                      }
                      const twoSeg = b.split('·').slice(-2).join('·').trim();
                      if (twoSeg && h.startsWith(twoSeg)) {
                        const rest = h.slice(twoSeg.length).replace(/^[\s·：:]+/, '');
                        return rest ? `${b}：${rest}` : b;
                      }
                      return `${b} · ${h}`;
                    })()}
                  </div>
                </div>
                {expandedAnatomy ? (
                  <ChevronUp size={15} color="var(--ink-muted)" />
                ) : (
                  <ChevronDown size={15} color="var(--ink-muted)" />
                )}
              </button>

              {expandedAnatomy && (
                <div
                  className="cinema-fade"
                  style={{
                    borderTop: '1px solid var(--border-hairline)',
                    display: 'flex',
                    flexDirection: 'column',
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
                          fontSize: '11.5px',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="type-meta" style={{ padding: '10px 13px', color: 'var(--ink-secondary)', lineHeight: 1.66 }}>
                    {anatomyTab === 'TRAP' && <RichInlineText text={commentary.whoIsTrapped ?? commentary.leadParagraph} />}
                    {anatomyTab === 'NEXT' && <RichInlineText text={commentary.nextBarWatch ?? commentary.keyRule} />}
                    {anatomyTab === 'EQ' && <RichInlineText text={commentary.probabilityNote ?? commentary.keyRule} />}
                    {anatomyTab === 'PITFALL' && <RichInlineText text={commentary.commonPitfall ?? '先看左侧背景，再看单根 K 线。'} />}
                  </div>
                  <div
                    style={{
                      padding: '8px 13px 11px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      borderTop: '1px solid var(--border-hairline)',
                    }}
                  >
                    {commentary.recommendedUnit ? (
                      <button
                        type="button"
                        onClick={() => onOpenUnit(commentary.recommendedUnit!.id)}
                        title={`深读：${commentary.recommendedUnit.title}`}
                        className="ui-interactive type-meta"
                        style={{
                          border: 'none',
                          background: 'none',
                          padding: 0,
                          color: 'var(--accent)',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11.5px',
                          minWidth: 0,
                          flex: '1 1 auto',
                          overflow: 'hidden',
                        }}
                      >
                        <BookOpen size={12} style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          深读：{commentary.recommendedUnit.title}
                        </span>
                        <ArrowUpRight size={12} style={{ flexShrink: 0 }} />
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => onTargetCore(commentary.coreId)}
                      className="ui-interactive type-meta"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 8px',
                        borderRadius: '7px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        color: 'var(--ink-secondary)',
                        cursor: 'pointer',
                        fontSize: '11.5px',
                      }}
                    >
                      <Target size={11} />
                      <span>靶向连看</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ICT Dual-Lens Box when enabled */}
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

            {/* Recent Confirmed Structure Timeline */}
            {recentEvents.length > 0 && (
              <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border-hairline)' }}>
                <div className="type-meta" style={{ color: 'var(--ink-muted)', marginBottom: '6px', fontWeight: 600, fontSize: '11.5px' }}>
                  近期盘面结构节点
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {recentEvents.slice(-5).reverse().map((ev) => {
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
                          padding: '5px 8px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: 'transparent',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: '12px',
                        }}
                      >
                        <span style={{ color: col, fontWeight: 600 }}>{ev.shortLabel}</span>
                        <span className="num-tabular" style={{ color: 'var(--ink-muted)' }}>
                          #{ev.barIdx} · {ev.price.toFixed(digits)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
