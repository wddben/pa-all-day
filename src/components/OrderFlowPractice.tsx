import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Eye, Layers, RefreshCw } from 'lucide-react';
import {
  MARKET_CATALOG,
  type ContrastRound,
  type ForwardReading,
  type MarketBundleId,
  type PAMarketBundle,
  type ThemeId,
} from '../types/schema';
import { loadMarketBundle } from '../engine/dataLoader';
import { HISTORY, HORIZON, readPath } from '../engine/forwardPractice';
import {
  CUT,
  STEPS,
  eligible,
  evaluate,
  exercises,
  facts,
  geometry,
  instruments,
  level,
  patterns,
  pivot,
  px,
  type Deck,
  type Exercise,
  type Pair,
  type Side,
} from '../engine/contrastPractice';
import { pathLabel, tradeTerms } from '../engine/contrastTerms';
import {
  analyzeContrastOrderFlow,
  analyzeMarketOrderFlow,
  analyzeRevealReactions,
  buildOrderFlowMarks,
  DIAGNOSIS_OPTIONS,
  findContrastStopBar,
  formatClipPrice,
  pickSingleGameAnchor,
  toContrastRound,
  toForwardReading,
  type GameStance,
  type OrderFlowAnatomy,
  type PairDraft,
  type SampleMix,
  type TrappedDiagnosis,
} from '../engine/orderFlowGame';
import { InteractivePAChart } from './InteractivePAChart';
import '../styles/practice.css';

export interface OrderFlowPracticeProps {
  theme: ThemeId;
  showEma: boolean;
  market: MarketBundleId;
  initialSubMode?: 'SINGLE' | 'PAIR';
  forwardHistory: ForwardReading[];
  contrastHistory: ContrastRound[];
  onReading: (reading: ForwardReading) => void;
  onContrast: (round: ContrastRound) => void;
}

const DIAG_KEYS = ['Q', 'W', 'E', 'R'] as const;

const DIAG_SHORT: Record<TrappedDiagnosis, string> = {
  BULLS_TRAPPED: '追多被套 / 上方扫流动',
  BEARS_TRAPPED: '追空被套 / 下方扫流动',
  TREND_PRESSURE: '逆势失守 / 顺势碾压',
  BALANCED_NO_TRAP: '双边拉锯 / 没人被套',
};

const MIX_LABELS: { id: SampleMix; label: string }[] = [
  { id: 'MIXED', label: '70/30 混合' },
  { id: 'CONFLICT', label: '专练博弈' },
  { id: 'RANDOM', label: '纯随机' },
];

const signedAtr = (x: number) => `${x > 0 ? '+' : ''}${x.toFixed(2)} ATR`;

function ConfluenceBreakdown({
  anatomy,
  liquidityHeader,
}: {
  anatomy: OrderFlowAnatomy;
  liquidityHeader: string;
}) {
  const strengthClass =
    anatomy.confluenceCount >= 3 ? 'is-high' : anatomy.confluenceCount === 2 ? 'is-mid' : 'is-low';

  return (
    <>
      <div className={`of-confluence-head ${strengthClass}`}>
        <span className="of-confluence-count num-tabular">
          {anatomy.confluenceCount > 0 ? `${anatomy.confluenceCount} 类线索` : '拉锯均衡'}
        </span>
        <strong>{anatomy.confluenceHeadline}</strong>
      </div>

      {anatomy.confluenceFactors.length > 0 && (
        <section className="of-factor-wrap">
          <div className="of-factor-heading">同向线索 · 相近价位与同类已合并</div>
          <div className="of-factor-list">
            {anatomy.confluenceFactors.map((f, idx) => (
              <div className="of-factor-item" key={`${f.category}-${idx}`}>
                <div className="of-factor-title">
                  <span className="of-factor-badge">{f.badge}</span>
                  <strong>{f.title}</strong>
                </div>
                <p>{f.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {anatomy.counterFactors.length > 0 && (
        <section className="of-factor-wrap">
          <div className="of-factor-heading">对侧制约 / 风险提醒</div>
          <div className="of-factor-list">
            {anatomy.counterFactors.map((cf, idx) => (
              <div className="of-counter-item" key={`${cf.category}-c-${idx}`}>
                <div className="of-factor-title">
                  <span className="of-factor-badge is-warn">{cf.badge}</span>
                  <strong>{cf.title}</strong>
                </div>
                <p>{cf.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="of-lens-card">
        <header>Brooks 视角 · 博弈假设（仅凭价格推演）</header>
        <p>{anatomy.brooksNote}</p>
      </section>

      <section className="of-lens-card">
        <header>{liquidityHeader}</header>
        <p>{anatomy.liquidityNote}</p>
      </section>
    </>
  );
}

function SubTabs({
  subMode,
  onChange,
}: {
  subMode: 'SINGLE' | 'PAIR';
  onChange: (next: 'SINGLE' | 'PAIR') => void;
}) {
  return (
    <div className="of-subtabs" role="tablist" aria-label="练习形态切换">
      <button
        type="button"
        aria-pressed={subMode === 'SINGLE'}
        onClick={() => onChange('SINGLE')}
      >
        单图快刷
      </button>
      <button
        type="button"
        aria-pressed={subMode === 'PAIR'}
        onClick={() => onChange('PAIR')}
      >
        双图对照
      </button>
    </div>
  );
}

export function OrderFlowPractice({
  theme,
  showEma,
  market: defaultMarket,
  initialSubMode = 'SINGLE',
  forwardHistory,
  contrastHistory,
  onReading,
  onContrast,
}: OrderFlowPracticeProps) {
  const [subMode, setSubMode] = useState<'SINGLE' | 'PAIR'>(initialSubMode);

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  if (subMode === 'PAIR') {
    return (
      <PairWorkbench
        theme={theme}
        showEma={showEma}
        subMode={subMode}
        onSubMode={setSubMode}
        contrastHistory={contrastHistory}
        onContrast={onContrast}
      />
    );
  }

  return (
    <SingleWorkbench
      theme={theme}
      showEma={showEma}
      defaultMarket={defaultMarket}
      subMode={subMode}
      onSubMode={setSubMode}
      forwardHistory={forwardHistory}
      onReading={onReading}
    />
  );
}

// =============================================================================
// MODE A: SINGLE-CHART 70/30 ORDER-FLOW QUICK WORKBENCH
// =============================================================================

function SingleWorkbench({
  theme,
  showEma,
  defaultMarket,
  subMode,
  onSubMode,
  forwardHistory,
  onReading,
}: {
  theme: ThemeId;
  showEma: boolean;
  defaultMarket: MarketBundleId;
  subMode: 'SINGLE' | 'PAIR';
  onSubMode: (m: 'SINGLE' | 'PAIR') => void;
  forwardHistory: ForwardReading[];
  onReading: (r: ForwardReading) => void;
}) {
  const [market, setMarket] = useState<MarketBundleId>(defaultMarket);
  const [mix, setMix] = useState<SampleMix>('MIXED');
  const [bundle, setBundle] = useState<PAMarketBundle>();
  const [error, setError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [drawn, setDrawn] = useState<{ anchor: number | null; isConflict: boolean; conflictCount: number; totalCount: number }>({
    anchor: null,
    isConflict: false,
    conflictCount: 0,
    totalCount: 0,
  });

  const histRef = useRef(forwardHistory);
  histRef.current = forwardHistory;

  const drawNext = (data: PAMarketBundle, nextMix: SampleMix = mix) => {
    setDrawn(pickSingleGameAnchor(data, histRef.current, nextMix));
  };

  useEffect(() => {
    let alive = true;
    setError(false);
    loadMarketBundle(market)
      .then((data) => {
        if (!alive) return;
        setBundle(data);
        drawNext(data, mix);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
    };
  }, [market, reloadNonce]);

  const selectorBar = (
    <div className="of-toolbar">
      <div className="of-toolbar-left">
        <SubTabs subMode={subMode} onChange={onSubMode} />
        <select
          aria-label="盲读品种"
          value={market}
          onChange={(e) => setMarket(e.target.value as MarketBundleId)}
        >
          {MARKET_CATALOG.map((m) => (
            <option key={m.id} value={m.id}>
              {m.shortLabel}
            </option>
          ))}
        </select>
        <select
          aria-label="抽题配比"
          value={mix}
          onChange={(e) => {
            const nextMix = e.target.value as SampleMix;
            setMix(nextMix);
            if (bundle && bundle.meta.id === market) drawNext(bundle, nextMix);
          }}
        >
          {MIX_LABELS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  if (error || !bundle || bundle.meta.id !== market || drawn.anchor === null) {
    return (
      <div className="of-workbench" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        {selectorBar}
        <div className="forward-empty">
          {error ? (
            <button type="button" onClick={() => setReloadNonce((n) => n + 1)}>
              行情加载失败，点击重试
            </button>
          ) : bundle?.meta.id === market ? (
            <span>本行情可用锚点已练完，请切换品种或配比。</span>
          ) : (
            <span>正在载入 {market} 行情…</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <SingleRound
      key={`${market}:${drawn.anchor}:${mix}`}
      theme={theme}
      showEma={showEma}
      data={bundle}
      anchor={drawn.anchor}
      isConflictSample={drawn.isConflict}
      subMode={subMode}
      onSubMode={onSubMode}
      market={market}
      onMarketChange={setMarket}
      mix={mix}
      onMixChange={(nextMix) => {
        setMix(nextMix);
        drawNext(bundle, nextMix);
      }}
      forwardHistory={forwardHistory}
      onReading={onReading}
      onNext={() => drawNext(bundle, mix)}
    />
  );
}

function SingleRound({
  theme,
  showEma,
  data,
  anchor,
  isConflictSample,
  subMode,
  onSubMode,
  market,
  onMarketChange,
  mix,
  onMixChange,
  forwardHistory,
  onReading,
  onNext,
}: {
  theme: ThemeId;
  showEma: boolean;
  data: PAMarketBundle;
  anchor: number;
  isConflictSample: boolean;
  subMode: 'SINGLE' | 'PAIR';
  onSubMode: (m: 'SINGLE' | 'PAIR') => void;
  market: MarketBundleId;
  onMarketChange: (m: MarketBundleId) => void;
  mix: SampleMix;
  onMixChange: (m: SampleMix) => void;
  forwardHistory: ForwardReading[];
  onReading: (r: ForwardReading) => void;
  onNext: () => void;
}) {
  const { bars: b, meta } = data;
  const anatomy = useMemo(() => analyzeMarketOrderFlow(data, anchor), [data, anchor]);

  const [diagnosis, setDiagnosis] = useState<TrappedDiagnosis | null>(null);
  const [stance, setStance] = useState<GameStance | null>(null);
  const [stopBar, setStopBar] = useState<number>(anatomy.defaultLongStopBar);
  const [pickWarn, setPickWarn] = useState<string>('');
  const [step, setStep] = useState<number>(0);
  const [reviewCut, setReviewCut] = useState<boolean>(false);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const start = anchor - HISTORY + 1;
  const end = reviewCut ? anchor : anchor + step;

  const fullSlice = useMemo(() => {
    const out: [number, number, number, number][] = [];
    for (let k = start; k <= anchor + HORIZON; k++) {
      out.push([b.o[k], b.h[k], b.l[k], b.c[k]]);
    }
    return out;
  }, [b, start, anchor]);

  const visibleSlice = useMemo(() => fullSlice.slice(0, end - start + 1), [fullSlice, end, start]);
  const visibleEma = useMemo(() => b.ema20.slice(start, end + 1), [b, start, end]);
  const breaks = useMemo(
    () =>
      meta.tfMinutes >= 1440
        ? []
        : visibleSlice.flatMap((_, j) =>
            j && b.t[start + j] - b.t[start + j - 1] > meta.tfMinutes * 60 ? [j + 1] : [],
          ),
    [b, start, visibleSlice, meta.tfMinutes],
  );

  const entryClose = b.c[anchor];
  const atr = b.atr[anchor];
  const side: 1 | -1 | undefined = stance === 'LONG' ? 1 : stance === 'SHORT' ? -1 : undefined;
  const stopPrice = useMemo(() => {
    if (!side) return undefined;
    const bar = fullSlice[stopBar - 1];
    if (!bar) return undefined;
    return side === 1 ? bar[2] : bar[1];
  }, [side, fullSlice, stopBar]);

  const stopRiskAtr =
    side && stopPrice !== undefined ? Math.abs(entryClose - stopPrice) / Math.max(1e-9, atr) : null;
  const activeBarrier =
    side === 1 ? anatomy.nearestBullBarrier : side === -1 ? anatomy.nearestBearBarrier : undefined;
  const roomInR =
    side && stopPrice !== undefined && activeBarrier && Math.abs(entryClose - stopPrice) > 1e-9
      ? Math.abs(activeBarrier.price - entryClose) / Math.abs(entryClose - stopPrice)
      : null;

  const reveal = useMemo(
    () =>
      step > 0
        ? analyzeRevealReactions(
            fullSlice,
            HISTORY,
            step,
            atr,
            anatomy,
            stance ?? 'PASS',
            stopPrice,
          )
        : null,
    [step, fullSlice, atr, anatomy, stance, stopPrice],
  );

  const marks = useMemo(
    () =>
      buildOrderFlowMarks({
        cutBar: HISTORY,
        totalVisibleBars: visibleSlice.length,
        revealed: step > 0,
        showOverlay,
        anatomy,
        stance: stance ?? undefined,
        stopPrice,
        stopBar,
        reactions: reveal?.reactions ?? [],
      }),
    [visibleSlice.length, step, showOverlay, anatomy, stance, stopPrice, stopBar, reveal],
  );

  const selectStance = (nextStance: GameStance) => {
    if (step > 0) return;
    setStance(nextStance);
    setPickWarn('');
    if (nextStance === 'LONG') {
      setStopBar(anatomy.defaultLongStopBar);
    } else if (nextStance === 'SHORT') {
      setStopBar(anatomy.defaultShortStopBar);
    }
  };

  const handlePickBar = (bar1Based: number) => {
    if (step > 0 || !side || bar1Based < 1 || bar1Based > HISTORY) return;
    const bar = fullSlice[bar1Based - 1];
    if (!bar) return;
    const valid = side === 1 ? bar[2] < entryClose : bar[1] > entryClose;
    if (!valid) {
      setPickWarn(
        side === 1
          ? `#${bar1Based} 低点未低于 #40 收盘，不能作做多反证位`
          : `#${bar1Based} 高点未高于 #40 收盘，不能作做空反证位`,
      );
      return;
    }
    setPickWarn('');
    setStopBar(bar1Based);
  };

  const ready = diagnosis !== null && stance !== null;

  const advance = (nextStep: number) => {
    if (!ready) return;
    if (step === 0) {
      onReading(toForwardReading(data, anchor, diagnosis, stance));
    }
    setReviewCut(false);
    setStep(Math.min(HORIZON, nextStep));
    if (scrollRef.current && step === 0) scrollRef.current.scrollTop = 0;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (typeof document !== 'undefined' && document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (step === 0) {
        const dk = DIAG_KEYS.indexOf(e.key.toUpperCase() as (typeof DIAG_KEYS)[number]);
        if (dk >= 0 && DIAGNOSIS_OPTIONS[dk]) {
          e.preventDefault();
          setDiagnosis(DIAGNOSIS_OPTIONS[dk].id);
        } else if (e.key === '1') selectStance('LONG');
        else if (e.key === '2') selectStance('SHORT');
        else if (e.key === '3') selectStance('PASS');
        else if (e.key === 'Enter' && ready) {
          e.preventDefault();
          advance(1);
        }
      } else {
        if (e.key === ' ') {
          e.preventDefault();
          if (step < HORIZON) advance(step + 1);
          else onNext();
        } else if (e.key === 'ArrowRight' && step >= HORIZON) {
          e.preventDefault();
          onNext();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const marketHistory = forwardHistory.filter((x) => x.market === meta.id);
  const hits = marketHistory.filter((x) => x.prediction === x.actual).length;
  const pathFinal = step === HORIZON ? readPath(data, anchor) : null;
  const stamp = new Date(b.t[anchor] * 1000)
    .toISOString()
    .slice(0, meta.tfMinutes === 1440 ? 10 : 16)
    .replace('T', ' ');
  const aligned = diagnosis !== null && anatomy.acceptable.includes(diagnosis);

  return (
    <div className="workspace-main of-workbench">
      <section className="stage-pane">
        <div className="of-toolbar">
          <div className="of-toolbar-left">
            <SubTabs subMode={subMode} onChange={onSubMode} />
            <select
              aria-label="盲读品种"
              value={market}
              onChange={(e) => onMarketChange(e.target.value as MarketBundleId)}
            >
              {MARKET_CATALOG.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shortLabel}
                </option>
              ))}
            </select>
            <select
              aria-label="抽题配比"
              value={mix}
              onChange={(e) => onMixChange(e.target.value as SampleMix)}
            >
              {MIX_LABELS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </div>
          <div className="of-toolbar-right">
            <span className="of-stage-badge num-tabular">
              {step === 0
                ? '#40 盲读 · 谁被套了？'
                : `${isConflictSample ? anatomy.eventLabel ?? '博弈节点' : '随机切面'} · +${step}/${HORIZON}`}
            </span>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0 }}>
          <InteractivePAChart
            bars={visibleSlice}
            ema20={visibleEma}
            visibleCount={visibleSlice.length}
            streamFloat={visibleSlice.length}
            theme={theme}
            digits={meta.digits}
            showEma20={showEma}
            decisionBar={HISTORY}
            marks={marks}
            breakBefore={breaks}
            blindEdgeActive={step === 0 || reviewCut}
            clickSelectEnabled={step === 0 && !!side}
            pickedBar={step === 0 && side ? stopBar : null}
            onPickBar={handlePickBar}
            symbolLabel={
              step > 0
                ? `${meta.shortLabel} · ${stamp} UTC`
                : breaks.length
                ? '#40 决策切面 · 灰虚线为时段分隔'
                : '#40 决策切面 · 盯住刚被刺破或挤压的价位'
            }
          />
        </div>

        <div className="of-caption num-tabular">
          <span>
            收盘 {entryClose.toFixed(meta.digits)} · ATR₁₄ {atr.toFixed(meta.digits + 1)}
          </span>
          {step === 0 ? (
            <span>{side ? `点左侧 K 线可改反证位（当前 #${stopBar}）` : '先判断谁最难受，再站队'}</span>
          ) : (
            <button
              type="button"
              className="of-overlay-btn"
              aria-pressed={showOverlay}
              onClick={() => setShowOverlay((v) => !v)}
            >
              <Layers size={12} />
              博弈图层 {showOverlay ? '开' : '关'}
            </button>
          )}
        </div>
      </section>

      <aside className="mentor-pane">
        <div className="editorial-scroll of-form" ref={scrollRef}>
          {step === 0 ? (
            <>
              <h2>此刻谁最难受？</h2>
              <div>
                <p className="of-step-label">01 · 一眼定博弈（10 秒直觉 · 快捷键 Q / W / E / R）</p>
                <div className="of-diag-grid">
                  {DIAGNOSIS_OPTIONS.map((opt, idx) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="of-diag-card"
                      aria-pressed={diagnosis === opt.id}
                      onClick={() => setDiagnosis(opt.id)}
                    >
                      <strong>
                        {opt.title} [{DIAG_KEYS[idx]}]
                      </strong>
                      <span>{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="of-step-label">02 · 站队 & 点选反证线（快捷键 1 / 2 / 3）</p>
                <div className="of-btn-row">
                  <button
                    type="button"
                    aria-pressed={stance === 'LONG'}
                    onClick={() => selectStance('LONG')}
                  >
                    做多 [1]
                  </button>
                  <button
                    type="button"
                    aria-pressed={stance === 'SHORT'}
                    onClick={() => selectStance('SHORT')}
                  >
                    做空 [2]
                  </button>
                  <button
                    type="button"
                    aria-pressed={stance === 'PASS'}
                    onClick={() => selectStance('PASS')}
                  >
                    观望 [3]
                  </button>
                </div>
              </div>

              {side && stopPrice !== undefined && (
                <div className="of-stop-box num-tabular">
                  <strong>
                    反证/止损位：#{stopBar}（{stopPrice.toFixed(meta.digits)}）
                  </strong>
                  <div>
                    1R 距离 {stopRiskAtr?.toFixed(2)} ATR ·{' '}
                    {activeBarrier && roomInR !== null
                      ? `前方${activeBarrier.label} #${activeBarrier.bar} 空间 ${roomInR.toFixed(2)}R`
                      : '图内前方无近处波段阻碍'}
                  </div>
                  <div className="of-muted">直接点击左侧 K 线可立即微调反证位置</div>
                  {pickWarn && <div className="of-stop-warn">{pickWarn}</div>}
                </div>
              )}

              {stance === 'PASS' && (
                <p className="of-muted">
                  观望同样是主动决策：确认没有被套燃料或前方空间太挤时，空仓避开拉锯最省学费。
                </p>
              )}

              <button
                type="button"
                className="of-primary"
                disabled={!ready}
                onClick={() => advance(1)}
              >
                锁定判断，看下一根 <ArrowRight size={15} />
              </button>
            </>
          ) : (
            <>
              <div className="of-btn-row">
                <button type="button" onClick={() => setReviewCut((v) => !v)}>
                  <RefreshCw size={13} />
                  {reviewCut ? '恢复后续' : '回看 #40'}
                </button>
                {step < HORIZON && (
                  <button type="button" onClick={() => advance(step + 1)}>
                    再走 1 根 [Space]
                  </button>
                )}
                <button
                  type="button"
                  className="of-primary"
                  style={{ flex: '1.3 1 0' }}
                  onClick={() => (step < HORIZON ? advance(HORIZON) : onNext())}
                >
                  {step < HORIZON ? '看完 5 根' : '下一张 [→]'}
                  <ArrowRight size={14} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <div className={`of-verdict-pill ${aligned ? 'is-match' : 'is-diff'}`}>
                  {aligned
                    ? `判断吻合 · ${DIAG_SHORT[anatomy.primary]}`
                    : `你判「${diagnosis ? DIAG_SHORT[diagnosis] : ''}」· 结构倾向「${DIAG_SHORT[anatomy.primary]}」`}
                </div>
                {!aligned && (
                  <button
                    type="button"
                    style={{ fontSize: '11.5px', padding: '4px 9px' }}
                    onClick={() => onSubMode('PAIR')}
                  >
                    去双图对照强化辨伪 →
                  </button>
                )}
              </div>

              {reveal && (
                <>
                  <div className="of-metrics num-tabular">
                    <div>
                      <span>{stance === 'PASS' ? '价格净变化' : '选定方向净变化'}</span>
                      <b>{signedAtr(stance === 'PASS' ? (b.c[anchor + step] - entryClose) / atr : reveal.netAtr)}</b>
                    </div>
                    <div>
                      <span>{stance === 'PASS' ? '最大上行' : '最大顺向'}</span>
                      <b>
                        {signedAtr(
                          stance === 'PASS' && anatomy.trappedZone?.trappedSide === 1
                            ? reveal.maxAdvAtr
                            : reveal.maxFavAtr,
                        )}
                      </b>
                    </div>
                    <div>
                      <span>{stance === 'PASS' ? '最大下行' : '最大逆向'}</span>
                      <b>
                        {signedAtr(
                          stance === 'PASS' && anatomy.trappedZone?.trappedSide === 1
                            ? reveal.maxFavAtr
                            : reveal.maxAdvAtr,
                        )}
                      </b>
                    </div>
                  </div>
                  <p className="of-muted" style={{ color: 'var(--ink-primary)' }}>
                    {reveal.summary}
                    {pathFinal ? `（第 5 根收盘判定：${pathFinal.actual}）` : ''}
                  </p>
                </>
              )}

              <ConfluenceBreakdown
                anatomy={anatomy}
                liquidityHeader="流动性假设 · 参考位与前方空间（OHLC 不可见真实挂单）"
              />

              <details className="of-history-bar">
                <summary className="num-tabular">
                  本品种记录 · 已练 {marketHistory.length} 局（方向命中 {hits}/{marketHistory.length}）
                </summary>
                <p className="of-muted" style={{ marginTop: '6px' }}>
                  已练过的 40 根历史窗口与后续 5 根验证区间均已自动隔离，不会重复抽取相同行情片段。
                </p>
              </details>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

// =============================================================================
// MODE B: PAIR COMPARISON WORKBENCH (STREAMLESS SIDE-BY-SIDE TRAPPED-TRADER DIFF)
// =============================================================================

function PairWorkbench({
  theme,
  showEma,
  subMode,
  onSubMode,
  contrastHistory,
  onContrast,
}: {
  theme: ThemeId;
  showEma: boolean;
  subMode: 'SINGLE' | 'PAIR';
  onSubMode: (m: 'SINGLE' | 'PAIR') => void;
  contrastHistory: ContrastRound[];
  onContrast: (r: ContrastRound) => void;
}) {
  const [deck, setDeck] = useState<Deck>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [family, setFamily] = useState<string>('');
  const [activeId, setActiveId] = useState<string>('');

  useEffect(() => {
    let alive = true;
    setError(false);
    fetch('./data/v4/contrast.json')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d: Deck) => {
        if (alive) setDeck(d);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
    };
  }, [retry]);

  const pairExercises = useMemo(
    () =>
      deck
        ? exercises(deck).filter((e): e is Exercise & { pair: Pair } => !!e.pair)
        : [],
    [deck],
  );

  const filtered = useMemo(
    () => (family ? pairExercises.filter((e) => e.pair.kind === family) : pairExercises),
    [pairExercises, family],
  );

  const attemptedIds = useMemo(
    () => new Set(contrastHistory.filter((r) => !r.retry).map((r) => r.id)),
    [contrastHistory],
  );

  useEffect(() => {
    if (filtered.length === 0) return;
    if (!filtered.some((e) => e.id === activeId)) {
      const nextUnseen = filtered.find((e) => !attemptedIds.has(e.id)) ?? filtered[0];
      setActiveId(nextUnseen.id);
    }
  }, [filtered, activeId, attemptedIds]);

  const current = filtered.find((e) => e.id === activeId) ?? filtered[0];

  if (!deck || !current) {
    return (
      <div className="of-workbench" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div className="of-toolbar">
          <SubTabs subMode={subMode} onChange={onSubMode} />
        </div>
        <div className="forward-empty">
          {error ? (
            <button type="button" onClick={() => setRetry((n) => n + 1)}>
              对照题库加载失败，点击重试
            </button>
          ) : (
            <span>载入双图对照题库…</span>
          )}
        </div>
      </div>
    );
  }

  const nextPair = () => {
    const idx = filtered.findIndex((e) => e.id === current.id);
    const unseen = filtered.find((e) => e.id !== current.id && !attemptedIds.has(e.id));
    const fallback = filtered[(idx + 1) % filtered.length];
    if (unseen) setActiveId(unseen.id);
    else if (fallback) setActiveId(fallback.id);
  };

  const nextSameFamily = () => {
    const kind = current.pair.kind;
    setFamily(kind);
    const sameList = pairExercises.filter((e) => e.pair.kind === kind && e.id !== current.id);
    const unseen = sameList.find((e) => !attemptedIds.has(e.id));
    const pick = unseen ?? sameList[0];
    if (pick) setActiveId(pick.id);
  };

  return (
    <PairRound
      key={current.id}
      theme={theme}
      showEma={showEma}
      subMode={subMode}
      onSubMode={onSubMode}
      exercise={current}
      filtered={filtered}
      family={family}
      onFamilyChange={(f) => {
        setFamily(f);
      }}
      onSelectId={setActiveId}
      attemptedIds={attemptedIds}
      onContrast={onContrast}
      onNext={nextPair}
      onNextSameFamily={nextSameFamily}
    />
  );
}

const PAIR_FAMILY_NAMES: Record<keyof typeof patterns, string> = {
  FAILED_BREAKOUT_TRAP: '假突破陷阱',
  H2_L2_PB: 'H2 / L2 回调',
  WEDGE_THREE_PUSH: '三推楔形',
  BREAKOUT_FT_OK: '突破强跟进',
};

function PairRound({
  theme,
  showEma,
  subMode,
  onSubMode,
  exercise,
  filtered,
  family,
  onFamilyChange,
  onSelectId,
  attemptedIds,
  onContrast,
  onNext,
  onNextSameFamily,
}: {
  theme: ThemeId;
  showEma: boolean;
  subMode: 'SINGLE' | 'PAIR';
  onSubMode: (m: 'SINGLE' | 'PAIR') => void;
  exercise: Exercise & { pair: Pair };
  filtered: (Exercise & { pair: Pair })[];
  family: string;
  onFamilyChange: (f: string) => void;
  onSelectId: (id: string) => void;
  attemptedIds: Set<string>;
  onContrast: (r: ContrastRound) => void;
  onNext: () => void;
  onNextSameFamily: () => void;
}) {
  const { pair, clips } = exercise;
  const side = pair.side;
  const dirZh = side === 1 ? '多' : '空';
  const patternLabel = patterns[pair.kind][side === 1 ? 0 : 1];

  const anatomies = useMemo(
    () =>
      [
        analyzeContrastOrderFlow(clips[0], pair),
        analyzeContrastOrderFlow(clips[1], pair),
      ] as const,
    [clips, pair],
  );

  const defaultStops = useMemo(
    () => [findContrastStopBar(clips[0], side), findContrastStopBar(clips[1], side)] as const,
    [clips, side],
  );

  const [which, setWhich] = useState<0 | 1>(0);
  const [drafts, setDrafts] = useState<[PairDraft, PairDraft]>(() => [
    { stopBar: defaultStops[0] },
    { stopBar: defaultStops[1] },
  ]);
  const [savedRound, setSavedRound] = useState<ContrastRound | null>(null);
  const [step, setStep] = useState<number>(0);
  const [reviewCut, setReviewCut] = useState<boolean>(false);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [pickWarn, setPickWarn] = useState<string>('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const locked = savedRound !== null;
  const viewStep = reviewCut ? 0 : step;

  const patchDraft = (idx: 0 | 1, patch: Partial<PairDraft>) => {
    setPickWarn('');
    setDrafts((prev) => [
      idx === 0 ? { ...prev[0], ...patch } : prev[0],
      idx === 1 ? { ...prev[1], ...patch } : prev[1],
    ]);
  };

  const handlePickBar = (idx: 0 | 1, bar1: number) => {
    if (idx !== which) setWhich(idx);
    if (locked || bar1 < 1 || bar1 > CUT) return;
    const clip = clips[idx];
    const opp: Side = side === 1 ? -1 : 1;
    if (!eligible(clip, opp, bar1)) {
      setPickWarn(
        side === 1
          ? `#${bar1} 低点未低于 #32 收盘，不能作为做多反证位`
          : `#${bar1} 高点未高于 #32 收盘，不能作为做空反证位`,
      );
      return;
    }
    patchDraft(idx, { stopBar: bar1 });
  };

  const draftReady = (d: PairDraft) => Boolean(d.diagnosis && d.stance);
  const bothReady = draftReady(drafts[0]) && draftReady(drafts[1]);

  const lockPair = () => {
    if (!bothReady) {
      setWhich(draftReady(drafts[0]) ? 1 : 0);
      return;
    }
    const built = toContrastRound(exercise, drafts);
    if (!built) return;
    if (!attemptedIds.has(exercise.id)) {
      onContrast(built);
    }
    setSavedRound(built);
    setReviewCut(false);
    setStep(1);
    setWhich(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (typeof document !== 'undefined' && document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const upper = e.key.toUpperCase();
      if (upper === 'A') {
        e.preventDefault();
        setWhich(0);
        return;
      }
      if (upper === 'B') {
        e.preventDefault();
        setWhich(1);
        return;
      }
      if (!locked) {
        const dk = DIAG_KEYS.indexOf(upper as (typeof DIAG_KEYS)[number]);
        if (dk >= 0 && DIAGNOSIS_OPTIONS[dk]) {
          e.preventDefault();
          patchDraft(which, { diagnosis: DIAGNOSIS_OPTIONS[dk].id });
        } else if (e.key === '1') patchDraft(which, { stance: 'FOLLOW' });
        else if (e.key === '2') patchDraft(which, { stance: 'PASS' });
        else if (e.key === 'Enter' && draftReady(drafts[which])) {
          e.preventDefault();
          lockPair();
        }
      } else {
        if (e.key === ' ') {
          e.preventDefault();
          if (step < STEPS) {
            setReviewCut(false);
            setStep((n) => Math.min(STEPS, n + 1));
          } else {
            onNext();
          }
        } else if (e.key === 'ArrowRight' && step >= STEPS) {
          e.preventDefault();
          onNext();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Precompute float slices, stops, rooms, and reveal summaries for A & B
  const chartData = ([0, 1] as const).map((idx) => {
    const clip = clips[idx];
    const factor = 10 ** clip.dp;
    const fullBars = clip.bars.map(
      (r) => [r[0] / factor, r[1] / factor, r[2] / factor, r[3] / factor] as [number, number, number, number],
    );
    const visBars = fullBars.slice(0, CUT + viewStep);
    const visEma = clip.ema.slice(0, CUT + viewStep).map((v) => v / factor);
    const d = drafts[idx];
    const stopBar = d.stopBar ?? defaultStops[idx];
    const opp: Side = side === 1 ? -1 : 1;
    const stopPx = level(clip, stopBar, opp) / factor;
    const atrVal = facts(clip).atr / factor;
    const barBarrier = pivot(clip, side);
    const g = geometry(clip, {
      side,
      stop: eligible(clip, opp, stopBar) ? stopBar : defaultStops[idx],
      barrier: barBarrier,
      goal: 1,
    });
    const stance: GameStance = d.stance === 'PASS' ? 'PASS' : side === 1 ? 'LONG' : 'SHORT';
    const reveal =
      locked && viewStep > 0
        ? analyzeRevealReactions(fullBars, CUT, viewStep, atrVal, anatomies[idx], stance, stopPx)
        : null;
    const evalOutcome =
      savedRound && viewStep > 0
        ? evaluate(clip, savedRound.plans[idx], viewStep)
        : null;
    const marks = buildOrderFlowMarks({
      cutBar: CUT,
      totalVisibleBars: visBars.length,
      revealed: locked && viewStep > 0,
      showOverlay,
      anatomy: anatomies[idx],
      stance: d.stance ? (d.stance === 'PASS' ? 'PASS' : side === 1 ? 'LONG' : 'SHORT') : undefined,
      stopPrice: d.stance === 'FOLLOW' ? stopPx : undefined,
      stopBar,
      reactions: reveal?.reactions ?? [],
    });

    return {
      clip,
      visBars,
      visEma,
      stopBar,
      stopPx,
      atrVal,
      riskAtr: g.risk / facts(clip).atr,
      roomR: g.nearRoom,
      reveal,
      evalOutcome,
      marks,
    };
  });

  const activeDraft = drafts[which];
  const activeAnatomy = anatomies[which];
  const activeData = chartData[which];
  const aligned =
    activeDraft.diagnosis !== undefined &&
    activeAnatomy.acceptable.includes(activeDraft.diagnosis);

  return (
    <div className="workspace-main of-workbench of-pair-stage">
      <section className="stage-pane">
        <div className="of-toolbar">
          <div className="of-toolbar-left">
            <SubTabs subMode={subMode} onChange={onSubMode} />
            <select
              aria-label="筛选对照形态"
              value={family}
              onChange={(e) => onFamilyChange(e.target.value)}
            >
              <option value="">全部形态</option>
              {(Object.keys(PAIR_FAMILY_NAMES) as (keyof typeof patterns)[]).map((k) => (
                <option key={k} value={k}>
                  {PAIR_FAMILY_NAMES[k]}
                </option>
              ))}
            </select>
            <select
              aria-label="选择对照题组"
              value={exercise.id}
              onChange={(e) => onSelectId(e.target.value)}
            >
              {filtered.map((item, i) => (
                <option key={item.id} value={item.id}>
                  {attemptedIds.has(item.id) ? '✓ ' : ''}
                  第 {i + 1} 组 · {patterns[item.pair.kind][item.pair.side === 1 ? 0 : 1]}
                </option>
              ))}
            </select>
          </div>
          <div className="of-toolbar-right">
            <span className="of-stage-badge num-tabular">
              {locked ? `${patternLabel} · +${step}/${STEPS}` : `${patternLabel} · 对照 #32`}
            </span>
          </div>
        </div>

        <div className="of-pair-switch">
          {([0, 1] as const).map((idx) => {
            const letter = idx === 0 ? 'A' : 'B';
            const done = draftReady(drafts[idx]);
            const endState =
              locked && step === STEPS && chartData[idx].evalOutcome
                ? pathLabel[chartData[idx].evalOutcome.path.state]
                : locked
                ? '展开中'
                : done
                ? '已定'
                : '待判';
            return (
              <button
                key={letter}
                type="button"
                aria-pressed={which === idx}
                onClick={() => setWhich(idx)}
              >
                <span>
                  {letter} · {instruments[clips[idx].symbol]} 5m
                </span>
                <span>{endState}</span>
              </button>
            );
          })}
        </div>

        <div className="of-pair-grid">
          {([0, 1] as const).map((idx) => {
            const d = chartData[idx];
            const letter = idx === 0 ? 'A' : 'B';
            const clickable =
              !locked && drafts[idx].stance === 'FOLLOW';
            return (
              <div
                key={d.clip.id}
                className={`of-pair-cell ${which === idx ? 'is-active' : ''}`}
                onClick={() => {
                  if (which !== idx) setWhich(idx);
                }}
              >
                <InteractivePAChart
                  bars={d.visBars}
                  ema20={d.visEma}
                  visibleCount={d.visBars.length}
                  streamFloat={d.visBars.length}
                  theme={theme}
                  digits={d.clip.dp}
                  showEma20={showEma}
                  decisionBar={CUT}
                  marks={d.marks}
                  planLabels
                  blindEdgeActive={!locked || reviewCut}
                  clickSelectEnabled={clickable}
                  pickedBar={clickable ? d.stopBar : null}
                  onPickBar={(b1) => handlePickBar(idx, b1)}
                  symbolLabel={`${letter} · #32 ${px(d.clip, d.clip.bars[CUT - 1][3])}`}
                />
              </div>
            );
          })}
        </div>

        <div className="of-caption num-tabular">
          <span>
            当前焦点 {which === 0 ? 'A' : 'B'} · 收 {px(activeData.clip, activeData.clip.bars[CUT - 1][3])} · ATR{' '}
            {activeData.atrVal.toFixed(activeData.clip.dp)}
          </span>
          {!locked ? (
            <span>同形态同方向，重点对比「谁套得更死、谁前方有阻挡」</span>
          ) : (
            <button
              type="button"
              className="of-overlay-btn"
              aria-pressed={showOverlay}
              onClick={() => setShowOverlay((v) => !v)}
            >
              <Layers size={12} />
              博弈图层 {showOverlay ? '开' : '关'}
            </button>
          )}
        </div>
      </section>

      <aside className="mentor-pane">
        <div className="editorial-scroll of-form" ref={scrollRef}>
          {!locked ? (
            <>
              <h2>
                {which === 0 ? '图 A' : '图 B'} · {patternLabel}
              </h2>
              <p className="of-muted">
                两张图同一品种、同一候选形态，但左侧背景与可用空间不同——选出哪张才真正把对手逼进绝境。
              </p>

              <div>
                <p className="of-step-label">
                  01 · {which === 0 ? 'A 图' : 'B 图'}此刻谁最难受？（快捷键 Q / W / E / R · A / B 切图）
                </p>
                <div className="of-diag-grid">
                  {DIAGNOSIS_OPTIONS.map((opt, idx) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="of-diag-card"
                      aria-pressed={activeDraft.diagnosis === opt.id}
                      onClick={() => patchDraft(which, { diagnosis: opt.id })}
                    >
                      <strong>
                        {opt.title} [{DIAG_KEYS[idx]}]
                      </strong>
                      <span>{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="of-step-label">02 · 表态与反证位（快捷键 1 / 2）</p>
                <div className="of-btn-row">
                  <button
                    type="button"
                    aria-pressed={activeDraft.stance === 'FOLLOW'}
                    onClick={() => patchDraft(which, { stance: 'FOLLOW' })}
                  >
                    顺势跟进（做{dirZh}）[1]
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeDraft.stance === 'PASS'}
                    onClick={() => patchDraft(which, { stance: 'PASS' })}
                  >
                    放弃观望 [2]
                  </button>
                </div>
              </div>

              {activeDraft.stance === 'FOLLOW' && (
                <div className="of-stop-box num-tabular">
                  <strong>
                    反证位：#{activeData.stopBar}（{formatClipPrice(activeData.clip, activeData.stopPx)}）
                  </strong>
                  <div>
                    1R 风险 {activeData.riskAtr.toFixed(2)} ATR ·{' '}
                    {activeData.roomR !== null
                      ? `前方最近波段障碍 ${activeData.roomR.toFixed(2)}R`
                      : '图内前方无明显波段障碍'}
                  </div>
                  <div className="of-muted">直接点击图 {which === 0 ? 'A' : 'B'} 任意 K 线可微调位置</div>
                  {pickWarn && <div className="of-stop-warn">{pickWarn}</div>}
                </div>
              )}

              <button
                type="button"
                className="of-primary"
                disabled={!draftReady(activeDraft)}
                onClick={() => {
                  if (!bothReady) {
                    setWhich(which === 0 ? 1 : 0);
                  } else {
                    lockPair();
                  }
                }}
              >
                {bothReady ? (
                  <>
                    锁定 A / B，看博弈展开 <ArrowRight size={15} />
                  </>
                ) : (
                  <>
                    继续看{which === 0 ? ' B ' : ' A '}图 <ArrowRight size={15} />
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <div className="of-btn-row">
                <button type="button" onClick={() => setReviewCut((v) => !v)}>
                  <RefreshCw size={13} />
                  {reviewCut ? '恢复后续' : '回看 #32'}
                </button>
                {step < STEPS && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewCut(false);
                      setStep((n) => Math.min(STEPS, n + 1));
                    }}
                  >
                    走 1 根 [Space]
                  </button>
                )}
                <button
                  type="button"
                  className="of-primary"
                  style={{ flex: '1.3 1 0' }}
                  onClick={() => {
                    if (step < STEPS) {
                      setReviewCut(false);
                      setStep(STEPS);
                    } else {
                      onNext();
                    }
                  }}
                >
                  {step < STEPS ? '走完 8 根' : '下一组 [→]'}
                  <ArrowRight size={14} />
                </button>
              </div>

              {step === STEPS && (
                <div className="of-compare-grid num-tabular">
                  <span className="hd">对照指标</span>
                  <span className="hd">A</span>
                  <span className="hd">B</span>

                  <span className="hd">结构诊断</span>
                  <span>{DIAG_SHORT[anatomies[0].primary].split(' / ')[0]}</span>
                  <span>{DIAG_SHORT[anatomies[1].primary].split(' / ')[0]}</span>

                  <span className="hd">线索类别</span>
                  <span>{anatomies[0].confluenceCount} 类线索</span>
                  <span>{anatomies[1].confluenceCount} 类线索</span>

                  <span className="hd">前方空间</span>
                  <span>{chartData[0].roomR !== null ? `${chartData[0].roomR.toFixed(2)}R` : '开阔'}</span>
                  <span>{chartData[1].roomR !== null ? `${chartData[1].roomR.toFixed(2)}R` : '开阔'}</span>

                  <span className="hd">你的表态</span>
                  <span>{drafts[0].stance === 'FOLLOW' ? `做${dirZh}` : '观望'}</span>
                  <span>{drafts[1].stance === 'FOLLOW' ? `做${dirZh}` : '观望'}</span>

                  <span className="hd">8 根结局</span>
                  <span>{chartData[0].evalOutcome ? pathLabel[chartData[0].evalOutcome.path.state] : '—'}</span>
                  <span>{chartData[1].evalOutcome ? pathLabel[chartData[1].evalOutcome.path.state] : '—'}</span>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <div className={`of-verdict-pill ${aligned ? 'is-match' : 'is-diff'}`}>
                  {which === 0 ? '图 A' : '图 B'} · {aligned ? '判断吻合' : `结构倾向「${DIAG_SHORT[activeAnatomy.primary].split(' / ')[0]}」`}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {step === STEPS && (
                    <button
                      type="button"
                      style={{ fontSize: '11.5px', padding: '4px 9px' }}
                      onClick={onNextSameFamily}
                    >
                      同形态再练一组（{PAIR_FAMILY_NAMES[pair.kind]}）
                    </button>
                  )}
                  <button
                    type="button"
                    style={{ fontSize: '11.5px', padding: '4px 9px' }}
                    onClick={() => setWhich(which === 0 ? 1 : 0)}
                  >
                    <Eye size={12} style={{ marginRight: '4px' }} />
                    切看{which === 0 ? ' B' : ' A'}
                  </button>
                </div>
              </div>

              {activeData.reveal && (
                <p className="of-muted" style={{ color: 'var(--ink-primary)' }}>
                  {activeData.reveal.summary}（净变化 {signedAtr(activeData.reveal.netAtr)}，顺向{' '}
                  {signedAtr(activeData.reveal.maxFavAtr)}，逆向 {signedAtr(activeData.reveal.maxAdvAtr)}）
                </p>
              )}

              <ConfluenceBreakdown
                anatomy={activeAnatomy}
                liquidityHeader={`流动性视角 · ${tradeTerms(side).level}与止损燃料`}
              />
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
