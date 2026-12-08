import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  EyeOff,
  FastForward,
  History,
  Sparkles,
  Target,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { MasterSkippedNote, MasterTrade, PAEvent, PAMarketBundle, UserProgressState } from '../types/schema';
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

type DeskTab = 'MIND' | 'LEDGER';
type LedgerFilter = 'ALL' | 'SCALP' | 'SWING' | 'WAIT' | 'LOSS' | 'SKIP';

function formatBarStamp(tsSec: number, tfMinutes: number): string {
  const d = new Date(tsSec * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  if (tfMinutes >= 1440) return `${y}-${m}-${day}`;
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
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
  const [deskTab, setDeskTab] = useState<DeskTab>('MIND');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('ALL');
  const [expandedAnatomy, setExpandedAnatomy] = useState(false);
  const [anatomyTab, setAnatomyTab] = useState<'TRAP' | 'NEXT' | 'EQ' | 'PITFALL'>('TRAP');

  const realmProg = getProgressToNextRealm(progress);
  const ledger = bundle.master;
  const ms = snap.masterState;
  const digits = bundle.meta.digits;

  useEffect(() => {
    setExpandedAnatomy(false);
  }, [commentary.dedupeKey]);

  const nextMasterTrade = useMemo<MasterTrade | null>(() => {
    if (!ledger || ledger.trades.length === 0) return null;
    const after = ledger.trades.find((t) => t.signalIdx > snap.cursorIdx + 2);
    return after ?? ledger.trades[0];
  }, [ledger, snap.cursorIdx]);

  const filteredTrades = useMemo<MasterTrade[]>(() => {
    if (!ledger) return [];
    if (ledgerFilter === 'SCALP') return ledger.trades.filter((t) => t.tradeStyle === 'SCALP');
    if (ledgerFilter === 'SWING') return ledger.trades.filter((t) => t.tradeStyle === 'SWING' || (!t.tradeStyle && t.rMult >= 1.25));
    if (ledgerFilter === 'WAIT') return ledger.trades.filter((t) => t.waitBars > 0);
    if (ledgerFilter === 'LOSS') return ledger.trades.filter((t) => t.rMult <= 0.12);
    return ledger.trades;
  }, [ledger, ledgerFilter]);

  const jumpToCampaign = (targetSignalIdx: number) => {
    const startBar = Math.max(bundle.meta.warmupEndIdx, targetSignalIdx - 6);
    onJumpToBar(startBar);
    setDeskTab('MIND');
  };

  const at = ms.activeTrade;
  const sk = ms.activeSkipped;
  const fz = ms.activeFocusZone;

  const masterToneColor = at
    ? at.stage === 'STALKING'
      ? 'var(--accent)'
      : at.stage === 'JUST_CLOSED'
      ? at.trade.rMult > 0.12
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

  return (
    <aside className="mentor-pane" aria-label="大师实盘心法与20年交割手记">
      {/* Top Serene Desk Switcher */}
      <div
        style={{
          flexShrink: 0,
          padding: '8px 14px',
          borderBottom: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            padding: '2px',
            borderRadius: '9px',
            backgroundColor: 'var(--seg-track-bg)',
            border: '1px solid var(--border-hairline)',
            gap: '2px',
          }}
        >
          <button
            type="button"
            onClick={() => setDeskTab('MIND')}
            className="ui-interactive type-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 10px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: deskTab === 'MIND' ? 'var(--seg-active-bg)' : 'transparent',
              color: deskTab === 'MIND' ? 'var(--ink-primary)' : 'var(--ink-muted)',
              fontWeight: deskTab === 'MIND' ? 650 : 500,
              cursor: 'pointer',
              fontSize: '12.5px',
            }}
          >
            <Sparkles size={12} />
            <span>大师心法</span>
          </button>
          <button
            type="button"
            onClick={() => setDeskTab('LEDGER')}
            className="ui-interactive type-meta num-tabular"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 10px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: deskTab === 'LEDGER' ? 'var(--seg-active-bg)' : 'transparent',
              color: deskTab === 'LEDGER' ? 'var(--ink-primary)' : 'var(--ink-muted)',
              fontWeight: deskTab === 'LEDGER' ? 650 : 500,
              cursor: 'pointer',
              fontSize: '12.5px',
            }}
          >
            <History size={12} />
            <span>足迹 ({ledger?.stats.totalTrades ?? 0})</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onOpenMastery}
            className="ui-interactive type-meta"
            title="查看 48 小时六境精修进度"
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              cursor: 'pointer',
              color: 'var(--accent)',
              fontWeight: 650,
              fontSize: '12px',
            }}
          >
            {progress.preferences.sandboxMode ? '沙盒' : realmProg.current.badge}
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
            {isCurrentBookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div
        className="editorial-scroll"
        style={{ flex: 1, padding: '14px 16px 26px', display: 'flex', flexDirection: 'column', gap: '14px' }}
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
        ) : deskTab === 'MIND' ? (
          <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
            {/* 1. MASTER'S LIVE INNER MONOLOGUE CARD */}
            <div
              style={{
                padding: '14px 15px',
                borderRadius: '14px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                borderLeft: `3px solid ${masterToneColor}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {/* Status Kicker + Live R */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  className="type-meta"
                  style={{
                    color: masterToneColor,
                    fontWeight: 700,
                    fontSize: '12px',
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
                      backgroundColor: masterToneColor,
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

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                  {at?.trade.tradeStyle && (
                    <span
                      className="type-meta"
                      style={{
                        padding: '2px 7px',
                        borderRadius: '99px',
                        fontSize: '11px',
                        fontWeight: 650,
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {at.trade.tradeStyle === 'SCALP' ? '短波 Scalp' : '波段 Swing'}
                    </span>
                  )}
                  {at && at.stage !== 'STALKING' && (
                    <span
                      className="type-meta num-tabular"
                      style={{
                        padding: '2px 8px',
                        borderRadius: '99px',
                        fontSize: '12px',
                        fontWeight: 700,
                        backgroundColor: at.liveR >= 0 ? 'var(--bull-soft)' : 'var(--bear-soft)',
                        color: at.liveR >= 0 ? 'var(--bull)' : 'var(--bear)',
                      }}
                    >
                      {at.liveR >= 0 ? '+' : ''}
                      {at.liveR.toFixed(2)}R
                    </span>
                  )}
                </div>
              </div>

              {/* Headline */}
              <h2
                className="type-serif-heading"
                style={{ margin: 0, color: 'var(--ink-primary)', fontSize: '17px', lineHeight: 1.38 }}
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
                    ? '宽幅箱体 · 只盯上下边缘'
                    : fz.kind === 'TREND_UP' || fz.kind === 'CHANNEL_UP'
                    ? '多头主导 · 耐心等顺势回调'
                    : '空头主导 · 耐心等反弹遇阻'
                  : commentary.headline}
              </h2>

              {/* Wise-Elder Monologue Prose */}
              <div
                style={{
                  color: 'var(--ink-primary)',
                  fontSize: '14px',
                  lineHeight: 1.72,
                  letterSpacing: '0.01em',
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
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {at.trade.reasons.map((r, i) => (
                      <span
                        key={i}
                        className="type-meta"
                        style={{
                          padding: '2px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                          fontSize: '11.5px',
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
                        padding: '8px 11px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px dashed var(--border-strong)',
                        color: 'var(--ink-secondary)',
                        fontSize: '12px',
                        lineHeight: 1.5,
                      }}
                    >
                      {at.trade.orderStyle === 'WAIT_CONFIRM'
                        ? `尚未下单 · 先观察接下来 1–2 根收盘跟进，确认有效再定入场与结构止损。`
                        : `等待次根越过信号 K ${at.trade.side > 0 ? '高点' : '低点'} 触发 Stop 单，未触及则自动作废。`}
                    </div>
                  ) : (
                    <div
                      className="num-tabular"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                        gap: '6px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div>
                        <div className="type-meta" style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>
                          入场价
                        </div>
                        <div style={{ fontSize: '12.5px', fontWeight: 650, color: 'var(--ink-primary)' }}>
                          {formatPrice(at.trade.entryPx, digits)}
                        </div>
                      </div>
                      <div>
                        <div className="type-meta" style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>
                          {at.trailed ? '移损保护' : '结构止损'}
                        </div>
                        <div
                          style={{
                            fontSize: '12.5px',
                            fontWeight: 650,
                            color: at.trailed ? 'var(--accent)' : 'var(--bear)',
                          }}
                        >
                          {formatPrice(at.liveStopPx, digits)}
                        </div>
                      </div>
                      <div>
                        <div className="type-meta" style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>
                          {at.stage === 'JUST_CLOSED' ? '平仓价' : '目标位'}
                        </div>
                        <div style={{ fontSize: '12.5px', fontWeight: 650, color: 'var(--bull)' }}>
                          {formatPrice(at.stage === 'JUST_CLOSED' ? at.trade.exitPx : at.trade.targetPx, digits)}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Quiet Focus-Range Footer + Jump to Next Master Trade */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  paddingTop: '8px',
                  borderTop: '1px solid var(--border-hairline)',
                  flexWrap: 'wrap',
                }}
              >
                <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
                  {at
                    ? `左侧参考：${at.trade.focusRange.label}`
                    : fz
                    ? `盯左侧 #${fz.startIdx}–#${fz.endIdx}`
                    : `当前 #${snap.cursorIdx}`}
                </span>
                {nextMasterTrade && (
                  <button
                    type="button"
                    onClick={() => jumpToCampaign(nextMasterTrade.signalIdx)}
                    className="ui-interactive type-meta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      borderRadius: '99px',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--ink-primary)',
                      fontWeight: 600,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    <FastForward size={12} color="var(--accent)" />
                    <span>下一笔大师出手</span>
                  </button>
                )}
              </div>
            </div>

            {/* 2. RUNNING MASTER LEDGER SUMMARY BAR (Causal!) */}
            {ledger && (
              <button
                type="button"
                onClick={() => setDeskTab('LEDGER')}
                className="ui-interactive"
                style={{
                  width: '100%',
                  padding: '10px 13px',
                  borderRadius: '11px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                  <span className="type-meta" style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
                    {bundle.meta.displayName} · 大师实盘档案
                  </span>
                  <span className="type-meta num-tabular" style={{ fontSize: '12.5px', color: 'var(--ink-primary)', fontWeight: 650 }}>
                    共 {ledger.stats.totalTrades} 笔 · 胜率 {ledger.stats.winRatePct}% · 均 {ledger.stats.avgR >= 0 ? '+' : ''}
                    {ledger.stats.avgR}R
                  </span>
                </div>
                <span
                  className="type-meta"
                  style={{
                    color: 'var(--accent)',
                    fontSize: '12px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                    flexShrink: 0,
                  }}
                >
                  <span>全集</span>
                  <ChevronRight size={14} />
                </span>
              </button>
            )}

            {/* 3. SUBORDINATE AL BROOKS FIRST-PRINCIPLES ANATOMY (Collapsible, Calm) */}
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
                      fontSize: '13px',
                      fontWeight: 600,
                      color: 'var(--ink-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {commentary.badge} · {commentary.headline}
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
                          fontSize: '12px',
                        }}
                      >
                        <BookOpen size={12} />
                        <span>深读：{commentary.recommendedUnit.title.slice(0, 14)}</span>
                        <ArrowUpRight size={12} />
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
        ) : (
          /* TAB 2: MASTER'S FULL 20-YEAR / INTRADAY TRADE & SKIPPED ARCHIVE */
          <div className="cinema-fade" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {ledger && (
              <div
                className="num-tabular"
                style={{
                  padding: '11px 13px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: '8px',
                }}
              >
                <div>
                  <div className="type-meta" style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>精选胜率</div>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--bull)' }}>
                    {ledger.stats.winRatePct}%
                  </div>
                </div>
                <div>
                  <div className="type-meta" style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>平均期望</div>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink-primary)' }}>
                    +{ledger.stats.avgR}R
                  </div>
                </div>
                <div>
                  <div className="type-meta" style={{ fontSize: '11px', color: 'var(--ink-muted)' }}>跳过陷阱</div>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--accent)' }}>
                    {ledger.stats.skippedCount} 处
                  </div>
                </div>
              </div>
            )}

            {/* Category Filters */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
              {(
                [
                  ['ALL', `全部 (${ledger?.stats.totalTrades ?? 0})`],
                  ['SCALP', `短波 Scalp (${ledger?.stats.scalpCount ?? 0})`],
                  ['SWING', `波段 Swing (${ledger?.stats.swingCount ?? 0})`],
                  ['WAIT', `等1-2根 (${ledger?.stats.waitConfirmCount ?? 0})`],
                  ['LOSS', `失手 (${ledger?.stats.losses ?? 0})`],
                  ['SKIP', `跳过 (${ledger?.stats.skippedCount ?? 0})`],
                ] as const
              ).map(([fid, label]) => {
                const active = ledgerFilter === fid;
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setLedgerFilter(fid)}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '4px 9px',
                      borderRadius: '99px',
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border-hairline)'}`,
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                      fontWeight: active ? 650 : 500,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
              点击任意一笔，立刻跳到信号出现前 6 根，亲眼跟着大师从观察到平仓走一遍。
            </div>

            {ledgerFilter === 'SKIP' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                {(ledger?.skipped ?? []).map((item: MasterSkippedNote) => {
                  const stamp = formatBarStamp(bundle.bars.t[item.signalIdx] ?? 0, bundle.meta.tfMinutes);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => jumpToCampaign(item.signalIdx)}
                      className="ui-interactive"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: '11px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <span className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, fontSize: '12.5px' }}>
                          {item.reasonTag}
                        </span>
                        <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
                          {stamp}
                        </span>
                      </div>
                      <div className="type-meta" style={{ color: 'var(--ink-secondary)', fontSize: '12px', lineHeight: 1.5 }}>
                        {item.passNote}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                {filteredTrades.map((tr) => {
                  const isWin = tr.rMult > 0.12;
                  const isCurrent = snap.cursorIdx >= tr.signalIdx - 6 && snap.cursorIdx <= tr.exitIdx + 4;
                  const stamp = formatBarStamp(bundle.bars.t[tr.entryIdx] ?? 0, bundle.meta.tfMinutes);
                  const styleBadge =
                    tr.orderStyle === 'WAIT_CONFIRM'
                      ? `等${tr.waitBars}根确认`
                      : tr.orderStyle === 'DIRECT_CLOSE'
                      ? '强跟进直进'
                      : 'Stop触发';
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => jumpToCampaign(tr.signalIdx)}
                      className="ui-interactive"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: '11px',
                        border: `1px solid ${isCurrent ? 'var(--accent)' : 'var(--border-hairline)'}`,
                        backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '5px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span className="type-meta" style={{ fontWeight: 650, color: 'var(--ink-primary)', fontSize: '12.5px' }}>
                          {tr.side > 0 ? '▲' : '▼'} {tr.setupLabel}
                        </span>
                        <span
                          className="type-meta num-tabular"
                          style={{
                            padding: '1px 7px',
                            borderRadius: '99px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            backgroundColor: isWin ? 'var(--bull-soft)' : 'var(--bear-soft)',
                            color: isWin ? 'var(--bull)' : 'var(--bear)',
                            flexShrink: 0,
                          }}
                        >
                          {tr.rMult >= 0 ? '+' : ''}
                          {tr.rMult.toFixed(2)}R
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <span className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
                          {tr.tradeStyle === 'SCALP' ? '短波' : '波段'} · {styleBadge} · {tr.outcome === 'PREMISE_EXIT' ? '提前认错' : tr.outcome === 'STOP_LOSS' ? '触发止损' : tr.outcome === 'TRAIL_WIN' ? '移损落袋' : '抵达目标'}
                        </span>
                        <span className="type-meta num-tabular" style={{ color: 'var(--ink-muted)', fontSize: '11px' }}>
                          {stamp}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
