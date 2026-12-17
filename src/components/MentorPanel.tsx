import {
  ArrowLeftRight,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Layers,
  Sparkles,
  Target,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PAEvent, PAMarketBundle, UserProgressState } from '../types/schema';
import type { ComposedPACommentary } from '../engine/commentaryComposer';
import { formatPrice } from '../engine/commentaryComposer';
import type { CausalHtfContext, CausalSessionContext } from '../engine/multiTimeframe';
import type { CausalPAFrameSnapshot } from '../engine/replayController';
import { getLiveBarReadingView } from '../engine/barReadingEngine';
import { getVisibleShadowReviews } from '../engine/shadowReviewEngine';
import { getProgressToNextRealm } from '../engine/progressionEngine';
import { RichInlineText } from './RichInlineText';

interface MentorPanelProps {
  bundle: PAMarketBundle;
  snap: CausalPAFrameSnapshot;
  commentary: ComposedPACommentary;
  recentEvents: PAEvent[];
  progress: UserProgressState;
  htfContext: CausalHtfContext | null;
  sessionContext: CausalSessionContext | null;
  autoWatch: boolean;
  onToggleAutoWatch: () => void;
  blindMode: boolean;
  quizMaskActive: boolean;
  mobileQuizSlot?: React.ReactNode;
  isCurrentBookmarked: boolean;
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
  htfContext,
  sessionContext,
  autoWatch,
  onToggleAutoWatch,
  blindMode,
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
  const [expandedMtf, setExpandedMtf] = useState(true);
  const [anatomyTab, setAnatomyTab] = useState<'TRAP' | 'NEXT' | 'EQ' | 'PITFALL'>('TRAP');

  const realmProg = getProgressToNextRealm(progress);
  const ms = snap.masterState;
  const digits = bundle.meta.digits;
  const confirmedCutoff = snap.barSettled ? snap.cursorIdx : Math.max(0, snap.cursorIdx - 1);

  const readingView = useMemo(
    () => getLiveBarReadingView(bundle, confirmedCutoff, htfContext),
    [bundle, confirmedCutoff, htfContext],
  );
  const shadowReviews = useMemo(
    () => getVisibleShadowReviews(bundle, confirmedCutoff, 6),
    [bundle, confirmedCutoff],
  );
  const barPlan = bundle.master?.barPlans?.[String(confirmedCutoff)] ?? null;

  const at = ms.activeTrade;
  const sk = ms.activeSkipped;
  const fz = ms.activeFocusZone;

  const masterToneColor = at
    ? at.stage === 'JUST_CLOSED'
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
    <aside className="mentor-pane" aria-label="历史行情模拟与结构复盘">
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
            minWidth: 0,
          }}
        >
          <Sparkles size={13} color="var(--accent)" />
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {autoWatch ? '自动观摩中' : '规则模拟 · 观摩学习'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onToggleAutoWatch}
            aria-pressed={autoWatch}
            title="一键纯观摩：自动连续播放、不弹暂停问答，退出后原样恢复偏好 (A)"
            className="ui-interactive type-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              borderRadius: '99px',
              border: `1px solid ${autoWatch ? 'var(--accent)' : 'var(--border-hairline)'}`,
              backgroundColor: autoWatch ? 'var(--accent-soft)' : 'var(--bg-canvas)',
              color: autoWatch ? 'var(--accent)' : 'var(--ink-secondary)',
              fontSize: '11px',
              fontWeight: 650,
              cursor: 'pointer',
            }}
          >
            <Eye size={12} />
            <span>{autoWatch ? '退出观摩' : '自动观摩'}</span>
          </button>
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
                {progress.preferences.blindMode
                  ? '盲测遮罩开启中：先观察左侧结构、20 EMA 与最近两根跟进，再关闭「盲测」对照规则解读。'
                  : '思考推演暂停中：先完成问答选择，随后立即展开完整结构剖析。'}
              </div>
            </div>
          ) : null
        ) : (
          <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
            {ms.cancelledPlan && (
              <div
                style={{
                  padding: '8px 11px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px dashed var(--border-strong)',
                  fontSize: '12px',
                  color: 'var(--ink-secondary)',
                  lineHeight: 1.55,
                }}
                className="type-meta num-tabular"
              >
                <strong style={{ color: 'var(--ink-primary)' }}>挂单已撤销 · </strong>
                #{ms.cancelledPlan.signalIdx} 的{ms.cancelledPlan.orderStyle === 'STOP' ? '突破' : '限价'}计划（
                {formatPrice(ms.cancelledPlan.plannedEntry, digits)}）未成交，未计入模拟交易。
              </div>
            )}
            {ms.pendingPlan && (
              <div
                className="master-status-card"
                style={{
                  borderTop: `2.5px solid ${ms.pendingPlan.side > 0 ? 'var(--bull)' : 'var(--bear)'}`,
                }}
              >
                <div
                  style={{
                    padding: '7px 12px',
                    backgroundColor: ms.pendingPlan.side > 0 ? 'var(--bull-soft)' : 'var(--bear-soft)',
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
                      color: ms.pendingPlan.side > 0 ? 'var(--bull)' : 'var(--bear)',
                      fontWeight: 700,
                      fontSize: '11.5px',
                    }}
                  >
                    待触发挂单 · {ms.pendingPlan.setupLabel}
                  </span>
                  <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11px' }}>
                    有效至 #{ms.pendingPlan.validUntil}
                  </span>
                </div>
                <div style={{ padding: '9px 12px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div
                    className="type-meta num-tabular"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px', fontSize: '12px' }}
                  >
                    <div>
                      <div style={{ color: 'var(--ink-muted)', fontSize: '11px' }}>
                        {ms.pendingPlan.orderStyle === 'STOP' ? '突破触发' : '限价回测'}
                      </div>
                      <strong style={{ color: 'var(--ink-primary)' }}>{formatPrice(ms.pendingPlan.plannedEntry, digits)}</strong>
                    </div>
                    <div>
                      <div style={{ color: 'var(--ink-muted)', fontSize: '11px' }}>结构止损</div>
                      <strong style={{ color: 'var(--bear)' }}>{formatPrice(ms.pendingPlan.stopPx, digits)}</strong>
                    </div>
                    <div>
                      <div style={{ color: 'var(--ink-muted)', fontSize: '11px' }}>预设目标</div>
                      <strong style={{ color: 'var(--bull)' }}>{formatPrice(ms.pendingPlan.targetPx, digits)}</strong>
                    </div>
                  </div>
                  {ms.pendingPlan.stalkNote && (
                    <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '12px', lineHeight: 1.55 }}>
                      {ms.pendingPlan.stalkNote}
                    </div>
                  )}
                  {ms.pendingPlan.reasons && ms.pendingPlan.reasons.length > 0 && (
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {ms.pendingPlan.reasons.map((r, ri) => (
                        <span
                          key={ri}
                          className="type-meta"
                          style={{
                            padding: '1px 7px',
                            borderRadius: '99px',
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
                  )}
                  <div className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '11px', lineHeight: 1.45 }}>
                    尚未成交。开盘越过计划边界时撤销，跳空触发时成交价可能不同。
                  </div>
                </div>
              </div>
            )}
            {/* 0.5. ULTRA-CLEAN 3-LINE CAUSAL LIVE BAR-READING STRIP (Computed Lazily in Memory) */}
            {readingView && (
              <div
                style={{
                  borderRadius: '11px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  padding: '9px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                    <span
                      className="type-meta"
                      style={{
                        padding: '1.5px 7px',
                        borderRadius: '99px',
                        fontSize: '10.5px',
                        fontWeight: 700,
                        backgroundColor:
                          readingView.tone === 'bull'
                            ? 'var(--bull-soft)'
                            : readingView.tone === 'bear'
                            ? 'var(--bear-soft)'
                            : 'var(--bg-surface)',
                        color:
                          readingView.tone === 'bull'
                            ? 'var(--bull)'
                            : readingView.tone === 'bear'
                            ? 'var(--bear)'
                            : 'var(--ink-secondary)',
                      }}
                    >
                      {readingView.phaseLabel}
                    </span>
                    <span className="type-meta num-tabular" style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>
                      #{readingView.barIdx}
                    </span>
                    {readingView.phaseTransition && (
                      <span
                        className="type-meta"
                        style={{
                          padding: '1px 6px',
                          borderRadius: '99px',
                          fontSize: '10px',
                          fontWeight: 650,
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        {readingView.phaseTransition}
                      </span>
                    )}
                  </div>

                  {/* 12-bar causal micro pressure tape */}
                  <div
                    title={`近 ${readingView.tape.length} 根 K 线多空压力带（压力 ${readingView.frame.pressure > 0 ? '+' : ''}${readingView.frame.pressure}）`}
                    aria-label="近 12 根 K 线多空压力带"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}
                  >
                    {readingView.tape.map((cell, ci) => (
                      <span
                        key={ci}
                        style={{
                          width: '4px',
                          height: ci === readingView.tape.length - 1 ? '12px' : '9px',
                          borderRadius: '2px',
                          backgroundColor:
                            cell.group > 0
                              ? 'var(--bull)'
                              : cell.group < 0
                              ? 'var(--bear)'
                              : 'var(--border-strong)',
                          opacity: cell.group === 0 ? 0.5 : cell.opacity,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div
                  className="type-meta"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '32px minmax(0, 1fr)',
                    gap: '4px 7px',
                    fontSize: '11.5px',
                    lineHeight: 1.48,
                    alignItems: 'baseline',
                  }}
                >
                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-muted)' }}>验证</span>
                  <span style={{ color: 'var(--ink-primary)' }}>{readingView.verifyText}</span>
                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--accent)' }}>预期</span>
                  <span style={{ color: 'var(--ink-secondary)' }}>{readingView.expectText}</span>
                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--bear)' }}>反证</span>
                  <span style={{ color: 'var(--ink-secondary)' }}>{readingView.invalidText}</span>
                </div>

                {readingView.htfDivergenceText && (
                  <div
                    className="type-meta"
                    style={{
                      padding: '4px 8px',
                      borderRadius: '7px',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      fontSize: '11px',
                      lineHeight: 1.45,
                      fontWeight: 550,
                    }}
                  >
                    {readingView.htfDivergenceText}
                  </div>
                )}
              </div>
            )}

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
                    ? `模拟交易 · ${at.stageLabel}`
                    : sk
                    ? `规则观望 · ${sk.note.reasonTag}`
                    : fz
                    ? `背景估计 · ${fz.label}`
                    : '读盘练习 · 静候清晰结构'}
                </span>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0, flexWrap: 'wrap' }}>
                  {ms.concurrentOpenCount > 1 && (
                    <span
                      className="type-meta num-tabular"
                      style={{
                        padding: '1.5px 6px',
                        borderRadius: '99px',
                        fontSize: '10.5px',
                        fontWeight: 650,
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--bull)',
                        color: 'var(--bull)',
                      }}
                    >
                      含保本底仓 ×{ms.concurrentOpenCount}
                    </span>
                  )}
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
                        : `加仓 ${at.positionSize}×`}
                    </span>
                  )}
                  {at && (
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
                      ? '回看观望的依据'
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
                              {at.addedOn ? '统一止损' : at.scaledOut ? '余仓保护' : at.trailed ? '移动止损' : '止损位'}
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
                            入场依据与持仓管理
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
                                  {' '}· 止损已调整至 {formatPrice(at.liveStopPx, digits)}。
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
                                  顺势加仓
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
                                  {formatPrice(at.trade.addOnEvent.price, digits)} 加 {at.trade.addOnEvent.addSize}× · 统一止损 {formatPrice(at.trade.addOnEvent.newStopPx, digits)}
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
                                {at.trade.scaleOutEvent.basis}，减仓后余仓保护价调整至 {formatPrice(at.trade.scaleOutEvent.newStopPx, digits)}。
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
                                    ? '按退出条件平仓'
                                    : at.trade.outcome === 'TARGET_HIT' && at.trade.targetReacted
                                    ? '按计划平仓 · 目标棒反向影线 ✓'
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
                                {at.trade.ambiguous ? '（棒内先后顺序不明，已按保守路径记账）' : ''}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                  </>
                )}
              </div>

              {/* Recessed Focus-Range Footer Band + 3 Live Causal Judgment Criteria */}
              {(() => {
                const useTradeFocus =
                  at && at.stage === 'OPEN' && snap.cursorIdx - at.trade.signalIdx <= 6;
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

            {/* 1.2. AUTOMATIC DUAL-PATH SHADOW EXIT REVIEW (Strictly Visible Only After Both Paths Settle) */}
            {shadowReviews.length > 0 && (
              <div
                className="cinema-fade"
                style={{
                  borderRadius: '11px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  padding: '9px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <span
                    className="type-meta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: 'var(--ink-primary)',
                    }}
                  >
                    <ArrowLeftRight size={12} color="var(--accent)" />
                    <span>动态管理 vs 原计划不动</span>
                  </span>
                  <span className="type-meta" style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>
                    双路径已结清
                  </span>
                </div>

                {shadowReviews.slice(0, 2).map((rev) => {
                  const deltaColor = rev.deltaR > 0 ? 'var(--bull)' : rev.deltaR < 0 ? 'var(--bear)' : 'var(--ink-secondary)';
                  return (
                    <div
                      key={`${rev.tradeId}_${rev.settledIdx}`}
                      style={{
                        padding: '8px 9px',
                        borderRadius: '9px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => onJumpToBar(rev.signalIdx)}
                          className="ui-interactive type-meta num-tabular"
                          style={{
                            border: 'none',
                            background: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            color: 'var(--ink-primary)',
                            textAlign: 'left',
                          }}
                          title="点击跳回该笔交易信号棒"
                        >
                          #{rev.signalIdx} · {rev.setupLabel}
                        </button>
                        <span className="type-meta num-tabular" style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>
                          #{rev.settledIdx} 对照结清
                        </span>
                      </div>

                      <div
                        className="type-meta num-tabular"
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                          gap: '5px',
                          fontSize: '11.5px',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>动态管理 (#{rev.managedExitIdx})</div>
                          <strong style={{ color: rev.managedR >= 0 ? 'var(--bull)' : 'var(--bear)' }}>
                            {rev.managedR >= 0 ? '+' : ''}
                            {rev.managedR.toFixed(2)}R
                          </strong>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>原计划不动 (#{rev.fixedExitIdx})</div>
                          <strong style={{ color: rev.fixedR >= 0 ? 'var(--bull)' : 'var(--bear)' }}>
                            {rev.fixedR >= 0 ? '+' : ''}
                            {rev.fixedR.toFixed(2)}R
                          </strong>
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', color: 'var(--ink-muted)' }}>管理差值</div>
                          <strong style={{ color: deltaColor }}>
                            {rev.deltaR >= 0 ? '+' : ''}
                            {rev.deltaR.toFixed(2)}R
                          </strong>
                        </div>
                      </div>

                      <div className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)', lineHeight: 1.48 }}>
                        {rev.summary}
                      </div>

                      {(rev.gapPrice !== undefined || rev.ambiguous) && (
                        <div className="type-meta num-tabular" style={{ fontSize: '10.5px', color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                          注：
                          {rev.gapPrice !== undefined
                            ? `原计划路径遇跳空按开盘 ${formatPrice(rev.gapPrice, digits)} 结算`
                            : ''}
                          {rev.gapPrice !== undefined && rev.ambiguous ? '，且' : ''}
                          {rev.ambiguous ? '棒内先后顺序不明，按保守路径估算' : ''}。
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* 1.3. CONCISE PER-BAR ALTERNATIVES & STRUCTURAL REJECTIONS (Collapsed by Default) */}
            {barPlan && (barPlan.items.length > 0 || barPlan.rejected.length > 0) && (
              <details
                style={{
                  borderRadius: '11px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  overflow: 'hidden',
                }}
              >
                <summary
                  className="ui-interactive type-meta"
                  style={{
                    padding: '8px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    fontSize: '11.5px',
                    fontWeight: 620,
                    color: 'var(--ink-primary)',
                    listStyle: 'none',
                  }}
                >
                  <span>
                    {barPlan.items.length > 0
                      ? `同棒备选与筛除 · ${barPlan.items.length} 方案${barPlan.rejected.length > 0 ? ` / ${barPlan.rejected.length} 筛除` : ''}`
                      : `本棒为何观望 · ${barPlan.rejected.length} 项结构筛除`}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                    {barPlan.blocked && (
                      <span
                        style={{
                          padding: '1px 6px',
                          borderRadius: '99px',
                          fontSize: '10px',
                          fontWeight: 650,
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        门控生效
                      </span>
                    )}
                    <span style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>展开</span>
                  </span>
                </summary>

                <div
                  style={{
                    borderTop: '1px solid var(--border-hairline)',
                    padding: '8px 11px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  {barPlan.items.map((opt, oi) => (
                    <div
                      key={`opt_${oi}`}
                      style={{
                        padding: '6px 8px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--bg-surface)',
                        border: `1px solid ${opt.status === 'SELECTED' ? 'var(--accent)' : 'var(--border-hairline)'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '3px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                        <span className="type-meta" style={{ fontSize: '11px', fontWeight: 680, color: 'var(--ink-primary)' }}>
                          <span style={{ color: opt.side > 0 ? 'var(--bull)' : 'var(--bear)', marginRight: '4px' }}>
                            {opt.side > 0 ? '做多' : '做空'}
                          </span>
                          {opt.label}
                        </span>
                        <span
                          className="type-meta"
                          style={{
                            padding: '0.5px 6px',
                            borderRadius: '99px',
                            fontSize: '10px',
                            fontWeight: 650,
                            backgroundColor: opt.status === 'SELECTED' ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            color: opt.status === 'SELECTED' ? 'var(--accent)' : 'var(--ink-muted)',
                          }}
                        >
                          {opt.status === 'SELECTED' ? '已入选' : '备选'} ·{' '}
                          {opt.style === 'STOP' ? '突破' : opt.style === 'LIMIT' ? '限价' : '收盘'} ·{' '}
                          {opt.horizon === 'SCALP' ? '短波' : '波段'}
                        </span>
                      </div>
                      <div className="type-meta num-tabular" style={{ fontSize: '10.5px', color: 'var(--ink-secondary)' }}>
                        入 {formatPrice(opt.entry, digits)} · 损 {formatPrice(opt.stop, digits)} · 标 {formatPrice(opt.target, digits)} · 盈亏比 {opt.rr.toFixed(1)}R
                      </div>
                    </div>
                  ))}

                  {barPlan.rejected.map((rej, ri) => (
                    <div
                      key={`rej_${ri}`}
                      style={{
                        padding: '6px 8px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px dashed var(--border-strong)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                        <span className="type-meta" style={{ fontSize: '11px', fontWeight: 650, color: 'var(--ink-secondary)' }}>
                          {rej.side > 0 ? '多' : '空'} · {rej.label}
                        </span>
                        <span
                          className="type-meta"
                          style={{
                            padding: '0.5px 6px',
                            borderRadius: '99px',
                            fontSize: '10px',
                            fontWeight: 650,
                            backgroundColor: 'var(--bear-soft)',
                            color: 'var(--bear)',
                          }}
                        >
                          {rej.reason}
                        </span>
                      </div>
                      <div className="type-meta" style={{ fontSize: '10.5px', color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                        {rej.detail}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {/* 1.5. CAUSAL MULTI-TIMEFRAME & CONTINUOUS SESSION CONTEXT */}
            {(htfContext || sessionContext) && (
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
                  onClick={() => setExpandedMtf((v) => !v)}
                  aria-expanded={expandedMtf}
                  className="ui-interactive"
                  style={{
                    width: '100%',
                    padding: '9px 13px',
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
                    <div
                      className="type-meta"
                      style={{
                        fontSize: '11.5px',
                        color: 'var(--ink-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <Layers size={12} color="var(--accent)" />
                      <span>{sessionContext ? '多周期协同 · 连续交易日' : '多周期协同 · 高周期视野'}</span>
                    </div>
                    <div
                      className="type-meta num-tabular"
                      style={{
                        fontSize: '12px',
                        fontWeight: 620,
                        color: 'var(--ink-primary)',
                        lineHeight: 1.4,
                      }}
                    >
                      {[
                        htfContext ? `${htfContext.targetLabel} ${htfContext.regimeLabel} · ${htfContext.progressLabel}` : '',
                        sessionContext
                          ? `${blindMode ? `盲日 #${sessionContext.dayNumber}` : sessionContext.dateLabel.slice(5)} · 第${sessionContext.barInDay}根 (${sessionContext.phaseLabel})`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' ｜ ')}
                    </div>
                  </div>
                  {expandedMtf ? (
                    <ChevronUp size={15} color="var(--ink-muted)" />
                  ) : (
                    <ChevronDown size={15} color="var(--ink-muted)" />
                  )}
                </button>

                {expandedMtf && (
                  <div
                    className="cinema-fade"
                    style={{
                      borderTop: '1px solid var(--border-hairline)',
                      padding: '10px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    {htfContext && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                          <span
                            className="type-meta"
                            style={{
                              padding: '1.5px 7px',
                              borderRadius: '99px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              backgroundColor:
                                htfContext.htfBias > 0
                                  ? 'var(--bull-soft)'
                                  : htfContext.htfBias < 0
                                  ? 'var(--bear-soft)'
                                  : 'var(--bg-surface)',
                              color:
                                htfContext.htfBias > 0
                                  ? 'var(--bull)'
                                  : htfContext.htfBias < 0
                                  ? 'var(--bear)'
                                  : 'var(--ink-secondary)',
                            }}
                          >
                            {htfContext.targetLabel} {htfContext.regimeLabel}
                          </span>
                          <span
                            className="type-meta num-tabular"
                            style={{
                              padding: '1.5px 7px',
                              borderRadius: '99px',
                              fontSize: '10.5px',
                              fontWeight: 650,
                              backgroundColor: htfContext.isForming ? 'var(--accent-soft)' : 'var(--bg-surface)',
                              color: htfContext.isForming ? 'var(--accent)' : 'var(--ink-secondary)',
                              border: `1px solid ${htfContext.isForming ? 'var(--accent)' : 'var(--border-hairline)'}`,
                            }}
                          >
                            {htfContext.progressLabel}
                          </span>
                          <span
                            className="type-meta"
                            style={{
                              padding: '1.5px 7px',
                              borderRadius: '99px',
                              fontSize: '10.5px',
                              fontWeight: 650,
                              backgroundColor:
                                htfContext.alignment === 'ALIGNED_BULL'
                                  ? 'var(--bull-soft)'
                                  : htfContext.alignment === 'ALIGNED_BEAR'
                                  ? 'var(--bear-soft)'
                                  : 'var(--accent-soft)',
                              color:
                                htfContext.alignment === 'ALIGNED_BULL'
                                  ? 'var(--bull)'
                                  : htfContext.alignment === 'ALIGNED_BEAR'
                                  ? 'var(--bear)'
                                  : 'var(--accent)',
                            }}
                          >
                            {htfContext.alignmentLabel}
                          </span>
                        </div>

                        <div className="type-meta" style={{ color: 'var(--ink-primary)', fontSize: '12px', lineHeight: 1.55 }}>
                          {htfContext.formingSummary}
                        </div>

                        <div
                          className="type-meta"
                          style={{
                            color: 'var(--ink-secondary)',
                            fontSize: '11.5px',
                            lineHeight: 1.55,
                            paddingLeft: '8px',
                            borderLeft: '2px solid var(--accent)',
                          }}
                        >
                          {htfContext.alignmentNote}
                        </div>
                      </div>
                    )}

                    {sessionContext && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '7px',
                          paddingTop: htfContext ? '9px' : 0,
                          borderTop: htfContext ? '1px dashed var(--border-hairline)' : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                          <span className="type-meta num-tabular" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                            {blindMode ? `盲测交易日 #${sessionContext.dayNumber}` : sessionContext.dateLabel} · {sessionContext.phaseLabel} · 今日 H/L {formatPrice(sessionContext.hod, digits)} / {formatPrice(sessionContext.lod, digits)}
                          </span>
                          <span
                            className="type-meta num-tabular"
                            style={{
                              padding: '1px 6px',
                              borderRadius: '99px',
                              fontSize: '10px',
                              fontWeight: 650,
                              backgroundColor: sessionContext.openingGapFilled ? 'var(--bg-surface)' : 'var(--accent-soft)',
                              color: sessionContext.openingGapFilled ? 'var(--ink-muted)' : 'var(--accent)',
                              border: '1px solid var(--border-hairline)',
                            }}
                          >
                            {sessionContext.openingGapLabel} · {sessionContext.openingGapFilled ? '缺口已补' : '缺口未补'}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '5px' }}>
                          {sessionContext.magnets.map((mag) => {
                            const magCol =
                              mag.state === 'BROKEN'
                                ? mag.id === 'PDH'
                                  ? 'var(--bull)'
                                  : 'var(--bear)'
                                : mag.state === 'HELD_REJECT' || mag.state === 'TESTING'
                                ? 'var(--accent)'
                                : 'var(--ink-muted)';
                            return (
                              <div key={mag.id} className="mtf-magnet-chip num-tabular">
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                                  <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--ink-muted)' }}>{mag.label}</span>
                                  <span style={{ fontSize: '10px', color: 'var(--ink-secondary)' }}>
                                    {mag.distAtr >= 0 ? '+' : ''}
                                    {mag.distAtr.toFixed(1)}A
                                  </span>
                                </div>
                                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--ink-primary)' }}>
                                  {formatPrice(mag.price, digits)}
                                </div>
                                <div style={{ fontSize: '10px', fontWeight: 600, color: magCol }}>
                                  {mag.stateLabel}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div className="type-meta" style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-muted)' }}>
                            今日开盘至今决策轨迹（点击跳转当时盘面）
                          </div>
                          {sessionContext.orderTimeline.length === 0 ? (
                            <div className="type-meta" style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>
                              今日开盘至今暂无挂单或交易触发，先跟踪开盘磁力位反应。
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {sessionContext.orderTimeline.slice(-6).map((ev) => {
                                const badgeCol =
                                  ev.kind === 'CANCELLED' || ev.kind === 'SKIPPED'
                                    ? 'var(--ink-muted)'
                                    : ev.kind === 'PREMISE_EXIT' || ev.kind === 'PENDING'
                                    ? 'var(--accent)'
                                    : ev.rMult !== undefined
                                    ? ev.rMult >= 0
                                      ? 'var(--bull)'
                                      : 'var(--bear)'
                                    : ev.side > 0
                                    ? 'var(--bull)'
                                    : 'var(--bear)';
                                return (
                                  <button
                                    key={ev.key}
                                    type="button"
                                    onClick={() => onJumpToBar(ev.barIdx)}
                                    className="mtf-timeline-row ui-interactive"
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                      <span className="type-meta num-tabular" style={{ fontSize: '11px', fontWeight: 650, color: 'var(--ink-primary)' }}>
                                        #{ev.barIdx} · {ev.label}
                                      </span>
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                                        {ev.isFlip && (
                                          <span
                                            className="type-meta"
                                            style={{
                                              padding: '0 5px',
                                              borderRadius: '99px',
                                              fontSize: '9.5px',
                                              fontWeight: 700,
                                              backgroundColor: 'var(--accent-soft)',
                                              color: 'var(--accent)',
                                            }}
                                          >
                                            改口反手
                                          </span>
                                        )}
                                        <span className="type-meta num-tabular" style={{ fontSize: '10.5px', fontWeight: 700, color: badgeCol }}>
                                          {ev.badge}
                                        </span>
                                      </span>
                                    </div>
                                    <span className="type-meta" style={{ fontSize: '10.5px', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                                      {ev.detail}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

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
                    价格行为 · 规则解读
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
                        ['TRAP', '套牢与证据'],
                        ['NEXT', '下K盯啥'],
                        ['EQ', '概率与样本'],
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
                    {anatomyTab === 'TRAP' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {commentary.whoIsTrapped && <RichInlineText text={commentary.whoIsTrapped} />}
                        {commentary.evidence && (
                          <div style={{ color: 'var(--ink-muted)', fontSize: '11.5px', paddingTop: commentary.whoIsTrapped ? '5px' : 0, borderTop: commentary.whoIsTrapped ? '1px dashed var(--border-hairline)' : 'none' }}>
                            <RichInlineText text={commentary.evidence} />
                          </div>
                        )}
                        {!commentary.whoIsTrapped && !commentary.evidence && <RichInlineText text={commentary.leadParagraph} />}
                      </div>
                    )}
                    {anatomyTab === 'NEXT' && <RichInlineText text={commentary.nextBarWatch ?? commentary.keyRule} />}
                    {anatomyTab === 'EQ' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <RichInlineText text={commentary.probabilityNote ?? '当前没有近期确认的形态可供对照。'} />
                        {commentary.empiricalSampleNote && (
                          <div style={{ color: 'var(--ink-muted)', fontSize: '11.5px', paddingTop: '5px', borderTop: '1px dashed var(--border-hairline)' }}>
                            <RichInlineText text={commentary.empiricalSampleNote} />
                          </div>
                        )}
                      </div>
                    )}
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
