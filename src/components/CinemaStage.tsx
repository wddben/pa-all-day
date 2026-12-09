import { EyeOff, Minus, PenTool, RotateCcw, Ruler, Target, Trash2, TrendingUp, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PAMarketBundle, PARealm, ThemeId } from '../types/schema';
import type { CausalPAFrameSnapshot } from '../engine/replayController';
import { REGIME_META } from '../content/paNarratives';
import {
  renderPACandlestickFrame,
  type ChartViewport,
  type HoveredBarXRay,
  type IntuitionPin,
  type SketchTool,
  type SmoothedCameraRef,
  type UserSketchShape,
} from '../canvas/paChartRenderer';
import { attachChartGestureController, type CrosshairState } from '../canvas/touchController';
import {
  buildPATeachingCard,
  hitTestPAHotspots,
  type PAChartHotspot,
  type PATeachingCard,
} from '../canvas/paAnnotations';
import { CinemaBubbleLayer, type AnchoredBubbleSignal } from './CinemaBubbleLayer';
import { ChartAnnotationPopover } from './ChartAnnotationPopover';

interface CinemaStageProps {
  bundle: PAMarketBundle;
  snap: CausalPAFrameSnapshot;
  theme: ThemeId;
  effectiveRealm: PARealm;
  isPlaying: boolean;
  tickDurationMs: number;
  liveTickSim: boolean;
  showEma20: boolean;
  showEma200: boolean;
  showOverlays: boolean;
  pureNakedChart: boolean;
  showBubbles: boolean;
  ictLensEnabled: boolean;
  blindMode: boolean;
  quizMaskActive: boolean;
  latestBubble: AnchoredBubbleSignal | null;
  targetedCoreLabel: string | null;
  sketchTool: SketchTool;
  intuitionPin: IntuitionPin | null;
  onChangeSketchTool: (tool: SketchTool) => void;
  onClearTargetCore: () => void;
  onToggleBlindMode: () => void;
  onBarSettled: (cursorKey: string) => void;
  onOpenCore: (coreId: string) => void;
  onTargetCore: (coreId: string) => void;
  children?: React.ReactNode; // Bottom dock / subtitle overlay / quiz bar slots
}

export function CinemaStage({
  bundle,
  snap,
  theme,
  effectiveRealm,
  isPlaying,
  tickDurationMs,
  liveTickSim,
  showEma20,
  showEma200,
  showOverlays,
  pureNakedChart,
  showBubbles,
  ictLensEnabled,
  blindMode,
  quizMaskActive,
  latestBubble,
  targetedCoreLabel,
  sketchTool,
  intuitionPin,
  onChangeSketchTool,
  onClearTargetCore,
  onToggleBlindMode,
  onBarSettled,
  onOpenCore,
  onTargetCore,
  children,
}: CinemaStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [barSpacing, setBarSpacing] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 9.5 : 12.5,
  );
  const [panOffsetBars, setPanOffsetBars] = useState<number>(0);
  const crosshairRef = useRef<CrosshairState>({ active: false, x: 0, y: 0 });
  const pendingCrosshairRafRef = useRef<number>(0);
  const [viewport, setViewport] = useState<ChartViewport | null>(null);
  const [selectedCard, setSelectedCard] = useState<PATeachingCard | null>(null);
  const [stageDims, setStageDims] = useState<{ w: number; h: number }>({ w: 800, h: 520 });
  const [hoveredBar, setHoveredBar] = useState<HoveredBarXRay | null>(null);
  const [sketches, setSketches] = useState<UserSketchShape[]>([]);
  const [draftSketch, setDraftSketch] = useState<UserSketchShape | null>(null);
  const sketchAnchorRef = useRef<{ bar: number; price: number } | null>(null);
  const viewportRef = useRef<ChartViewport | null>(null);
  viewportRef.current = viewport;

  const barSpacingRef = useRef(barSpacing);
  barSpacingRef.current = barSpacing;
  const panOffsetRef = useRef(panOffsetBars);
  panOffsetRef.current = panOffsetBars;
  const hotspotsRef = useRef<PAChartHotspot[]>([]);
  const bubbleObstaclesRef = useRef<{ x: number; y: number; w: number; h: number }[]>([]);
  const cameraRef = useRef<SmoothedCameraRef>({
    bundleId: bundle.meta.id,
    lastCursorIdx: snap.cursorIdx,
    minPrice: NaN,
    maxPrice: NaN,
  });

  // Intra-bar realistic tick animation progress (0..1)
  const growthRef = useRef<number>(1);
  const lastCursorKeyRef = useRef<string>('');
  const settledNotifiedRef = useRef<string>('');
  const wasPlayingRef = useRef<boolean>(isPlaying);

  const cursorKey = `${bundle.meta.id}_${snap.cursorIdx}`;

  // Always-fresh render props ref (zero stale closures inside 120fps rAF loops!)
  const renderStateRef = useRef({
    bundle,
    snap,
    theme,
    effectiveRealm,
    showEma20,
    showEma200,
    showOverlays,
    pureNakedChart,
    ictLensEnabled,
    blindMode,
    quizMaskActive,
    liveTickSim,
    highlightedHotspotId: selectedCard?.id ?? null,
    sketches,
    draftSketch,
    intuitionPin,
  });
  renderStateRef.current = {
    bundle,
    snap,
    theme,
    effectiveRealm,
    showEma20,
    showEma200,
    showOverlays,
    pureNakedChart,
    ictLensEnabled,
    blindMode,
    quizMaskActive,
    liveTickSim,
    highlightedHotspotId: selectedCard?.id ?? null,
    sketches,
    draftSketch,
    intuitionPin,
  };

  const paintCanvas = useCallback((syncViewportState: boolean) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const s = renderStateRef.current;
    const res = renderPACandlestickFrame(cv, {
      bundle: s.bundle,
      snap: s.snap,
      theme: s.theme,
      effectiveRealm: s.effectiveRealm,
      barSpacing: barSpacingRef.current,
      panOffsetBars: panOffsetRef.current,
      showEma20: s.showEma20,
      showEma200: s.showEma200,
      showOverlays: s.showOverlays,
      pureNakedChart: s.pureNakedChart,
      ictLensEnabled: s.ictLensEnabled,
      blindMode: s.blindMode,
      quizMaskActive: s.quizMaskActive,
      growthProgress: growthRef.current,
      liveTickSim: s.liveTickSim,
      cameraRef: cameraRef.current,
      crosshair: crosshairRef.current,
      highlightedHotspotId: s.highlightedHotspotId,
      sketches: s.sketches,
      draftSketch: s.draftSketch,
      intuitionPin: s.intuitionPin,
    });
    if (res) {
      hotspotsRef.current = res.hotspots;
      bubbleObstaclesRef.current = res.bubbleObstacles;
      viewportRef.current = res.viewport;
      if (syncViewportState) {
        setViewport(res.viewport);
      }
      setHoveredBar((prev) => {
        if (!res.hoveredBar && !prev) return prev;
        if (
          prev &&
          res.hoveredBar &&
          prev.barIdx === res.hoveredBar.barIdx &&
          prev.c === res.hoveredBar.c
        ) {
          return prev;
        }
        return res.hoveredBar;
      });
    }
  }, []);

  const scheduleFastPaint = useCallback(() => {
    if (pendingCrosshairRafRef.current) return;
    pendingCrosshairRafRef.current = requestAnimationFrame(() => {
      pendingCrosshairRafRef.current = 0;
      paintCanvas(false);
    });
  }, [paintCanvas]);

  useEffect(() => {
    return () => {
      if (pendingCrosshairRafRef.current) cancelAnimationFrame(pendingCrosshairRafRef.current);
    };
  }, []);

  // Reset pan, crosshair & hand sketches when switching bundle
  useEffect(() => {
    panOffsetRef.current = 0;
    setPanOffsetBars(0);
    crosshairRef.current = { active: false, x: 0, y: 0 };
    setHoveredBar(null);
    setSelectedCard(null);
    setSketches([]);
    setDraftSketch(null);
    sketchAnchorRef.current = null;
  }, [bundle.meta.id]);

  // Whenever playback resumes (e.g. Play or after answering a quiz), auto-snap back to live right edge
  // and clear stale crosshair so the developing current bar is ALWAYS visible!
  useEffect(() => {
    const started = isPlaying && !wasPlayingRef.current;
    wasPlayingRef.current = isPlaying;
    if (started) {
      if (panOffsetRef.current > 0) {
        panOffsetRef.current = 0;
        setPanOffsetBars(0);
      }
      if (crosshairRef.current.active) {
        crosshairRef.current = { active: false, x: 0, y: 0 };
        setHoveredBar(null);
      }
      paintCanvas(true);
    }
  }, [isPlaying, paintCanvas]);

  useEffect(() => {
    sketchAnchorRef.current = null;
    setDraftSketch(null);
  }, [sketchTool]);

  // Clear popover & stale crosshair on new quiz
  useEffect(() => {
    if (quizMaskActive) {
      setSelectedCard(null);
      if (crosshairRef.current.active) {
        crosshairRef.current = { active: false, x: 0, y: 0 };
        setHoveredBar(null);
      }
    }
  }, [quizMaskActive]);

  // Trigger smooth candle growth when advancing by +1 during active playback
  useEffect(() => {
    const prevKey = lastCursorKeyRef.current;
    lastCursorKeyRef.current = cursorKey;
    const prevParts = prevKey.split('_');
    const prevIdx = prevParts.length >= 2 ? Number(prevParts[prevParts.length - 1]) : -999;
    const steppedForwardOne = prevKey.startsWith(`${bundle.meta.id}_`) && snap.cursorIdx === prevIdx + 1;

    if (!liveTickSim || !isPlaying || tickDurationMs <= 80 || !steppedForwardOne) {
      growthRef.current = 1;
      paintCanvas(true);
      if (settledNotifiedRef.current !== cursorKey) {
        settledNotifiedRef.current = cursorKey;
        onBarSettled(cursorKey);
      }
      return;
    }

    growthRef.current = 0.04;
    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const p = Math.min(1, elapsed / Math.max(120, tickDurationMs));
      growthRef.current = p;

      paintCanvas(p >= 1);

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else if (settledNotifiedRef.current !== cursorKey) {
        settledNotifiedRef.current = cursorKey;
        onBarSettled(cursorKey);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursorKey, isPlaying, liveTickSim, tickDurationMs]);

  const drawNow = useCallback(() => {
    paintCanvas(true);
  }, [paintCanvas]);

  useEffect(() => {
    drawNow();
  }, [
    drawNow,
    bundle,
    snap,
    theme,
    effectiveRealm,
    barSpacing,
    panOffsetBars,
    showEma20,
    showEma200,
    showOverlays,
    pureNakedChart,
    ictLensEnabled,
    blindMode,
    quizMaskActive,
    liveTickSim,
    selectedCard?.id,
    sketches,
    draftSketch,
    intuitionPin,
  ]);

  // ResizeObserver for crisp 120Hz DPR scaling across orientation changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) {
        setStageDims({ w: r.width, h: r.height });
        drawNow();
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [drawNow]);

  // Attach touch + mouse gestures + clickable structure hit-test (disabled while actively drawing sketches)
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    if (sketchTool !== 'none') return;
    return attachChartGestureController(cv, {
      getBarSpacing: () => barSpacingRef.current,
      setBarSpacing: (v) => {
        barSpacingRef.current = v;
        setBarSpacing(v);
      },
      getPanOffset: () => panOffsetRef.current,
      setPanOffset: (v) => {
        const clamped = Math.max(0, Math.min(Math.max(0, renderStateRef.current.snap.cursorIdx - 8), v));
        panOffsetRef.current = clamped;
        setPanOffsetBars(clamped);
      },
      getCrosshair: () => crosshairRef.current,
      onCrosshairChange: (next) => {
        crosshairRef.current = next;
        scheduleFastPaint();
      },
      onResetFollow: () => {
        panOffsetRef.current = 0;
        setPanOffsetBars(0);
      },
      onHoverPoint: (x, y) => hitTestPAHotspots(hotspotsRef.current, x, y, false) !== null,
      onTapPoint: (x, y, isTouch) => {
        if (quizMaskActive) return false;
        const hit = hitTestPAHotspots(hotspotsRef.current, x, y, isTouch);
        if (hit) {
          setSelectedCard(buildPATeachingCard(hit, bundle, renderStateRef.current.snap.cursorIdx));
          return true;
        }
        setSelectedCard(null);
        return false;
      },
    });
  }, [bundle, quizMaskActive, sketchTool, scheduleFastPaint]);

  // Interactive Sketch Drawing Handlers (Trendline / Horizontal Magnet / Measured Move Ruler)
  const coordFromPointer = useCallback((clientX: number, clientY: number) => {
    const cv = canvasRef.current;
    const vp = viewportRef.current;
    if (!cv || !vp) return null;
    const rect = cv.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const clampedY = Math.max(vp.plotTop, Math.min(vp.plotTop + vp.plotHeight, y));
    const price = vp.maxPrice - ((clampedY - vp.plotTop) / vp.plotHeight) * (vp.maxPrice - vp.minPrice);
    // Invert indexToX linearly using two reference points
    const x0 = vp.indexToX(vp.startIdx);
    const bar = vp.startIdx + (x - x0) / vp.barSpacing;
    return { x, y, bar, price };
  }, []);

  const handleSketchPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (sketchTool === 'none') return;
    const pt = coordFromPointer(e.clientX, e.clientY);
    if (!pt) return;
    e.preventDefault();
    if (sketchTool === 'hline') {
      setSketches((prev) => [...prev, { id: `sk_${Date.now()}`, kind: 'hline', price: pt.price }]);
      return;
    }
    if (!sketchAnchorRef.current) {
      sketchAnchorRef.current = { bar: pt.bar, price: pt.price };
      setDraftSketch({
        id: 'draft',
        kind: sketchTool,
        bar1: pt.bar,
        price1: pt.price,
        bar2: pt.bar,
        price2: pt.price,
      });
    } else {
      const a = sketchAnchorRef.current;
      setSketches((prev) => [
        ...prev,
        {
          id: `sk_${Date.now()}`,
          kind: sketchTool,
          bar1: a.bar,
          price1: a.price,
          bar2: pt.bar,
          price2: pt.price,
        },
      ]);
      sketchAnchorRef.current = null;
      setDraftSketch(null);
    }
  };

  const handleSketchPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (sketchTool === 'none') return;
    const pt = coordFromPointer(e.clientX, e.clientY);
    if (!pt) return;
    crosshairRef.current = { active: true, x: pt.x, y: pt.y };
    scheduleFastPaint();
    if (sketchAnchorRef.current && (sketchTool === 'trendline' || sketchTool === 'mm')) {
      const a = sketchAnchorRef.current;
      setDraftSketch({
        id: 'draft',
        kind: sketchTool,
        bar1: a.bar,
        price1: a.price,
        bar2: pt.bar,
        price2: pt.price,
      });
    }
  };

  const regMeta = REGIME_META[snap.regime] ?? REGIME_META[0];
  const ambientPulseColor =
    snap.regime >= 2
      ? 'var(--bull)'
      : snap.regime <= -2
      ? 'var(--bear)'
      : snap.regime === 9
      ? 'var(--accent)'
      : 'var(--border-strong)';
  const aiText = snap.alwaysIn > 0 ? 'AIL 多' : snap.alwaysIn < 0 ? 'AIS 空' : '双向';
  const aiColor =
    snap.alwaysIn > 0 ? 'var(--bull)' : snap.alwaysIn < 0 ? 'var(--bear)' : 'var(--ink-muted)';

  return (
    <section
      ref={containerRef}
      className="stage-pane"
      aria-label="PA 真实行情解剖影院画布"
      style={{ userSelect: 'none', touchAction: 'none' }}
    >
      {/* Ambient 2px Market Cycle Pulse Line (peripheral awareness of regime temperature) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '2px',
          backgroundColor: quizMaskActive ? 'var(--border-hairline)' : ambientPulseColor,
          opacity: snap.regime === 0 ? 0.35 : 0.82,
          transition: 'background-color 320ms ease, opacity 320ms ease',
          zIndex: 15,
          pointerEvents: 'none',
        }}
      />

      {/* Top Minimal Telemetry Strip */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: '68px',
          height: '36px',
          padding: '0 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          zIndex: 12,
          pointerEvents: 'none',
        }}
      >
        <div
          className="no-scrollbar"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            pointerEvents: 'auto',
          }}
        >
          <span className="type-meta num-tabular" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
            {blindMode ? '盲测时空胶囊' : bundle.meta.displayName}
          </span>

          {!quizMaskActive && effectiveRealm >= 2 && (
            <>
              <span style={{ color: 'var(--border-strong)' }}>·</span>
              <span className="type-meta" style={{ color: aiColor, fontWeight: 650 }}>
                {aiText}
              </span>
              <span className="hidden sm:inline type-meta" style={{ color: 'var(--ink-secondary)' }}>
                {regMeta.short}
              </span>
            </>
          )}

          {!quizMaskActive && effectiveRealm >= 3 && (snap.hCount > 0 || snap.lCount > 0) && (
            <span className="hidden md:inline type-meta num-tabular" style={{ color: 'var(--accent)' }}>
              {snap.hCount > 0 ? `H${snap.hCount}` : `L${snap.lCount}`}
            </span>
          )}

          {targetedCoreLabel && (
            <button
              type="button"
              onClick={onClearTargetCore}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 8px',
                borderRadius: '6px',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
                cursor: 'pointer',
              }}
            >
              <Target size={12} />
              <span>靶向：{targetedCoreLabel}</span>
              <X size={12} />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', pointerEvents: 'auto', flexShrink: 0 }}>
          {panOffsetBars > 0.5 && (
            <button
              type="button"
              onClick={() => {
                panOffsetRef.current = 0;
                setPanOffsetBars(0);
              }}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '7px',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--bg-dock)',
                color: 'var(--accent)',
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={12} />
              <span>回现价</span>
            </button>
          )}
          {blindMode && (
            <button
              type="button"
              onClick={onToggleBlindMode}
              title="点击退出盲测，恢复品种与日期显示"
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '7px',
                border: '1px solid var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
                cursor: 'pointer',
              }}
            >
              <EyeOff size={13} />
              <span>盲测中</span>
            </button>
          )}
        </div>
      </div>

      {/* 120Hz Hi-DPI Canvas Wrapper (flex-1 so mobile dock sits cleanly underneath with 0 overlap!) */}
      <div style={{ position: 'relative', flex: '1 1 auto', minHeight: 0, width: '100%' }}>
        <canvas
          ref={canvasRef}
          onPointerDown={handleSketchPointerDown}
          onPointerMove={handleSketchPointerMove}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            cursor: sketchTool !== 'none' ? 'crosshair' : undefined,
          }}
        />

        {/* Bar X-Ray Microscope HUD (auto-hidden when Sketch Palette is active to guarantee 0 overlap!) */}
        {hoveredBar && sketchTool === 'none' && stageDims.w >= 640 && !quizMaskActive && (
          <div
            style={{
              position: 'absolute',
              top: '38px',
              left: '12px',
              zIndex: 13,
              pointerEvents: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '4px 10px',
              borderRadius: '8px',
              backgroundColor: 'var(--bg-dock)',
              border: '1px solid var(--border-hairline)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              maxWidth: 'calc(100% - 92px)',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
            }}
          >
            <span
              className="type-meta num-tabular"
              style={{
                color: hoveredBar.isBull ? 'var(--bull)' : 'var(--bear)',
                fontWeight: 700,
              }}
            >
              #{hoveredBar.barIdx}
            </span>
            <span className="type-meta num-tabular" style={{ color: 'var(--ink-secondary)' }}>
              实体 {hoveredBar.bodyPct}% · 收盘 {hoveredBar.closePosPct}% · 均幅 {hoveredBar.rangeAtr}× · {hoveredBar.emaRel}
            </span>
            <span style={{ color: 'var(--border-strong)' }}>|</span>
            <span className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {hoveredBar.verdict}
            </span>
          </div>
        )}

        {/* Interactive Sketch Palette (appears cleanly at top-right when drawing mode is active) */}
        {sketchTool !== 'none' && (
          <div
            className="cinema-fade"
            style={{
              position: 'absolute',
              top: '40px',
              right: '78px',
              zIndex: 19,
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 8px',
              borderRadius: '10px',
              backgroundColor: 'var(--bg-dock)',
              border: '1px solid var(--accent)',
              boxShadow: 'var(--shadow-dock)',
              backdropFilter: 'blur(14px)',
            }}
          >
            {(
              [
                ['trendline', '趋势线', TrendingUp],
                ['hline', '磁力位', Minus],
                ['mm', 'MM量尺', Ruler],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeSketchTool(id)}
                className="ui-interactive type-meta"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 8px',
                  borderRadius: '7px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: sketchTool === id ? 'var(--accent)' : 'transparent',
                  color: sketchTool === id ? 'var(--bg-canvas)' : 'var(--ink-secondary)',
                  fontWeight: sketchTool === id ? 700 : 500,
                }}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            ))}
            {sketches.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSketches([]);
                  setDraftSketch(null);
                  sketchAnchorRef.current = null;
                }}
                title="清空所有手绘线"
                className="ui-interactive type-meta"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '4px 7px',
                  borderRadius: '7px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: 'var(--bear)',
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={13} />
                <span>{sketches.length}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onChangeSketchTool('none')}
              className="ui-interactive type-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '4px 8px',
                borderRadius: '7px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--ink-primary)',
                cursor: 'pointer',
              }}
            >
              <PenTool size={12} />
              <span>完成</span>
            </button>
          </div>
        )}

        {/* Zero-Occlusion SVG Callout Bubbles (desktop/iPad only, avoids all pills & candles) */}
        <CinemaBubbleLayer
          enabled={showBubbles && stageDims.w >= 640}
          suppressed={quizMaskActive || selectedCard !== null}
          isPlaying={isPlaying}
          bundleId={bundle.meta.id}
          bars={bundle.bars}
          latestBubble={latestBubble}
          viewport={viewport}
          obstacles={[
            ...hotspotsRef.current.filter((h) => h.kind !== 'FVG' && h.kind !== 'TRENDLINE'),
            ...bubbleObstaclesRef.current,
          ]}
          onSelectBubble={() => {
            const activeTrade = snap.masterState.activeTrade;
            if (activeTrade) {
              const mhs = hotspotsRef.current.find((h) => h.masterTrade?.id === activeTrade.trade.id);
              if (mhs) {
                setSelectedCard(buildPATeachingCard(mhs, bundle, snap.cursorIdx));
                return;
              }
            }
            const activeSkip = snap.masterState.activeSkipped;
            if (activeSkip) {
              const skhs = hotspotsRef.current.find((h) => h.masterSkip?.id === activeSkip.note.id);
              if (skhs) {
                setSelectedCard(buildPATeachingCard(skhs, bundle, snap.cursorIdx));
                return;
              }
            }
            if (snap.latestEvent) {
              const hs = hotspotsRef.current.find((h) => h.event?.id === snap.latestEvent?.id);
              if (hs) setSelectedCard(buildPATeachingCard(hs, bundle, snap.cursorIdx));
            }
          }}
        />

        {/* Interactive Chart Structure Popover */}
        {selectedCard && !quizMaskActive && (
          <ChartAnnotationPopover
            card={selectedCard}
            containerWidth={stageDims.w}
            containerHeight={stageDims.h}
            onClose={() => setSelectedCard(null)}
            onOpenCore={onOpenCore}
            onTargetCore={onTargetCore}
          />
        )}
      </div>

      {/* Overlays passed from App (Subtitles, Responsive PlaybackDock, Desktop Quiz Bar) */}
      {children}
    </section>
  );
}
