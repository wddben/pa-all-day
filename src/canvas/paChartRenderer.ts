import type { PAMarketBundle, PAMeasuredMove, PARealm, ThemeId, TimeframeCode } from '../types/schema';
import { resolveCausalMasterStopAndR, type CausalPAFrameSnapshot } from '../engine/replayController';
import { formatPrice } from '../engine/commentaryComposer';
import { simulateLiveBarAtProgress, type LiveBarSnapshot } from './liveBarSim';
import type { CrosshairState } from './touchController';
import type { PAChartHotspot } from './paAnnotations';

export interface PAChartPalette {
  bgCanvas: string;
  bgSurface: string;
  borderHairline: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  bull: string;
  bullSoft: string;
  bear: string;
  bearSoft: string;
  accent: string;
  accentSoft: string;
  ict: string;
  ictSoft: string;
  ema20: string;
  ema200: string;
  gridLine: string;
  crosshair: string;
}

export interface ChartViewport {
  width: number;
  height: number;
  plotLeft: number;
  plotTop: number;
  plotWidth: number;
  plotHeight: number;
  priceAxisWidth: number;
  timeAxisHeight: number;
  startIdx: number;
  endIdx: number;
  barSpacing: number;
  candleWidth: number;
  minPrice: number;
  maxPrice: number;
  indexToX: (barIdx: number) => number;
  priceToY: (price: number) => number;
}

export interface SmoothedCameraRef {
  bundleId: string;
  lastCursorIdx: number;
  minPrice: number;
  maxPrice: number;
}

export type SketchTool = 'none' | 'trendline' | 'hline' | 'mm';

export type UserSketchShape =
  | { id: string; kind: 'hline'; price: number }
  | { id: string; kind: 'trendline'; bar1: number; price1: number; bar2: number; price2: number }
  | { id: string; kind: 'mm'; bar1: number; price1: number; bar2: number; price2: number };

export interface IntuitionPin {
  id: string;
  bundleId: string;
  anchorBarIdx: number;
  targetBarIdx: number;
  anchorPrice: number;
  vote: 'LONG' | 'RANGE' | 'SHORT';
  status: 'PENDING' | 'ALIGNED' | 'MISALIGNED';
  summary?: string;
}

export interface HoveredBarXRay {
  barIdx: number;
  o: number;
  h: number;
  l: number;
  c: number;
  isBull: boolean;
  bodyPct: number;
  closePosPct: number;
  rangeAtr: number;
  emaRel: 'EMA上方' | '贴近EMA' | 'EMA下方';
  verdict: string;
}

export interface PAChartRenderOptions {
  bundle: PAMarketBundle;
  snap: CausalPAFrameSnapshot;
  theme: ThemeId;
  effectiveRealm: PARealm;
  barSpacing: number;
  panOffsetBars: number;
  showEma20: boolean;
  showEma200: boolean;
  showOverlays: boolean;
  pureNakedChart?: boolean;
  ictLensEnabled: boolean;
  blindMode: boolean;
  quizMaskActive: boolean;
  growthProgress: number;
  liveTickSim: boolean;
  cameraRef?: SmoothedCameraRef;
  crosshair: CrosshairState;
  highlightedHotspotId?: string | null;
  sketches?: UserSketchShape[];
  draftSketch?: UserSketchShape | null;
  intuitionPin?: IntuitionPin | null;
}

export interface PAChartRenderResult {
  viewport: ChartViewport;
  hotspots: PAChartHotspot[];
  bubbleObstacles: { x: number; y: number; w: number; h: number }[];
  liveBar: LiveBarSnapshot;
  hoveredBar: HoveredBarXRay | null;
}

const THEME_PALETTES: Record<ThemeId, PAChartPalette> = {
  obsidian: {
    bgCanvas: '#0B0F17',
    bgSurface: '#111621',
    borderHairline: '#1F2737',
    inkPrimary: '#E6EDF3',
    inkSecondary: '#9AA6B8',
    inkMuted: '#6C788D',
    bull: '#0EA68C',
    bullSoft: 'rgba(14, 166, 140, 0.14)',
    bear: '#F04452',
    bearSoft: 'rgba(240, 68, 82, 0.14)',
    accent: '#D9A441',
    accentSoft: 'rgba(217, 164, 65, 0.14)',
    ict: '#9B7EF7',
    ictSoft: 'rgba(155, 126, 247, 0.14)',
    ema20: '#5B9BD5',
    ema200: '#8B95A7',
    gridLine: 'rgba(31, 39, 55, 0.56)',
    crosshair: 'rgba(230, 237, 243, 0.34)',
  },
  gallery: {
    bgCanvas: '#FFFFFF',
    bgSurface: '#F7F9FC',
    borderHairline: '#E5EAF2',
    inkPrimary: '#131722',
    inkSecondary: '#4D5668',
    inkMuted: '#6B7588',
    bull: '#089981',
    bullSoft: 'rgba(8, 153, 129, 0.11)',
    bear: '#E53945',
    bearSoft: 'rgba(229, 57, 69, 0.11)',
    accent: '#B87D14',
    accentSoft: 'rgba(184, 125, 20, 0.12)',
    ict: '#6D4DE6',
    ictSoft: 'rgba(109, 77, 230, 0.11)',
    ema20: '#2962FF',
    ema200: '#606B7D',
    gridLine: 'rgba(229, 234, 242, 0.85)',
    crosshair: 'rgba(19, 23, 34, 0.28)',
  },
  paper: {
    bgCanvas: '#FBF9F4',
    bgSurface: '#F3EFE6',
    borderHairline: '#E4DEC9',
    inkPrimary: '#1D1B18',
    inkSecondary: '#534E46',
    inkMuted: '#706A60',
    bull: '#0D7A67',
    bullSoft: 'rgba(13, 122, 103, 0.11)',
    bear: '#C8323E',
    bearSoft: 'rgba(200, 50, 62, 0.11)',
    accent: '#A66D12',
    accentSoft: 'rgba(166, 109, 18, 0.13)',
    ict: '#6A49B8',
    ictSoft: 'rgba(106, 73, 184, 0.12)',
    ema20: '#356699',
    ema200: '#6E685F',
    gridLine: 'rgba(228, 222, 201, 0.78)',
    crosshair: 'rgba(29, 27, 24, 0.28)',
  },
  sovereign: {
    bgCanvas: '#090807',
    bgSurface: '#12100D',
    borderHairline: '#2B241A',
    inkPrimary: '#F5EFE6',
    inkSecondary: '#C5B9A5',
    inkMuted: '#8C7F6B',
    bull: '#22B588',
    bullSoft: 'rgba(34, 181, 136, 0.15)',
    bear: '#E04F5F',
    bearSoft: 'rgba(224, 79, 95, 0.15)',
    accent: '#D4AF37',
    accentSoft: 'rgba(212, 175, 55, 0.16)',
    ict: '#B396FF',
    ictSoft: 'rgba(179, 150, 255, 0.16)',
    ema20: '#D4AF37',
    ema200: '#8B7D68',
    gridLine: 'rgba(52, 43, 30, 0.56)',
    crosshair: 'rgba(245, 239, 230, 0.36)',
  },
};

export function readPAChartPalette(theme: ThemeId): PAChartPalette {
  return THEME_PALETTES[theme] ?? THEME_PALETTES.obsidian;
}

class LabelPlacer {
  private rects: { x: number; y: number; w: number; h: number }[] = [];

  reserve(x: number, y: number, w: number, h: number): void {
    this.rects.push({ x, y, w, h });
  }

  private collides(x: number, y: number, w: number, h: number, pad = 3): boolean {
    for (let i = 0; i < this.rects.length; i++) {
      const r = this.rects[i];
      if (x < r.x + r.w + pad && x + w + pad > r.x && y < r.y + r.h + pad && y + h + pad > r.y) return true;
    }
    return false;
  }

  place(
    x: number,
    y: number,
    w: number,
    h: number,
    minY: number,
    maxY: number,
    preferDir: 'up' | 'down' = 'up',
  ): { x: number; y: number; clean: boolean } {
    const clampedY = Math.max(minY, Math.min(maxY, y));
    if (!this.collides(x, clampedY, w, h)) {
      this.rects.push({ x, y: clampedY, w, h });
      return { x, y: clampedY, clean: true };
    }
    const step = h + 5;
    const dirs = preferDir === 'up' ? [-1, 1] : [1, -1];
    for (let k = 1; k <= 10; k++) {
      for (const d of dirs) {
        const candY = clampedY + d * k * step;
        if (candY < minY || candY > maxY) continue;
        if (!this.collides(x, candY, w, h)) {
          this.rects.push({ x, y: candY, w, h });
          return { x, y: candY, clean: true };
        }
      }
    }
    return { x, y: clampedY, clean: false };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function computeNicePriceStep(range: number, targetTicks: number): number {
  if (range <= 0) return 1;
  const rough = range / Math.max(2, targetTicks);
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow10;
  const nice = frac <= 1.2 ? 1 : frac <= 2.4 ? 2 : frac <= 5.5 ? 5 : 10;
  return nice * pow10;
}

function formatAxisTime(tsSec: number, tf: TimeframeCode): string {
  const d = new Date(tsSec * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  if (tf === '1D') return `${yyyy}-${mm}-${dd}`;
  if (tf === '5m' || tf === '15m') return `${mm}-${dd} ${hh}:${mi}`;
  return `${mm}-${dd} ${hh}h`;
}

export function renderPACandlestickFrame(
  canvas: HTMLCanvasElement,
  opts: PAChartRenderOptions,
): PAChartRenderResult | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const { bundle, snap, theme, effectiveRealm, barSpacing, panOffsetBars } = opts;
  const { bars, meta } = bundle;
  const pal = readPAChartPalette(theme);
  const W = rect.width;
  const H = rect.height;
  const isCompact = W < 540;
  const isPureNaked = opts.pureNakedChart ?? true;

  const priceAxisWidth = isCompact ? 64 : 74;
  const timeAxisHeight = 24;
  const plotLeft = 8;
  const plotTop = isCompact ? 38 : 42;
  const plotWidth = Math.max(60, W - plotLeft - priceAxisWidth);
  const plotHeight = Math.max(60, H - plotTop - timeAxisHeight);

  const rightFutureGapBars = isCompact ? 6.5 : 7.5;
  const visibleCount = Math.max(12, Math.floor(plotWidth / barSpacing));
  const safePan = Math.max(0, Math.min(Math.max(0, snap.cursorIdx - 8), panOffsetBars));
  const endFloat = snap.cursorIdx - safePan;
  const endIdx = Math.max(1, Math.min(snap.cursorIdx, Math.ceil(endFloat + rightFutureGapBars + 1)));
  const startIdx = Math.max(0, Math.floor(endFloat - visibleCount + rightFutureGapBars));

  const liveBar: LiveBarSnapshot = opts.liveTickSim
    ? simulateLiveBarAtProgress(
        bars.o[snap.cursorIdx],
        bars.h[snap.cursorIdx],
        bars.l[snap.cursorIdx],
        bars.c[snap.cursorIdx],
        snap.cursorIdx,
        opts.growthProgress,
      )
    : {
        o: bars.o[snap.cursorIdx],
        h: bars.h[snap.cursorIdx],
        l: bars.l[snap.cursorIdx],
        c: bars.c[snap.cursorIdx],
        isDeveloping: false,
      };

  // Price bounds over visible slice (strictly <= endIdx!)
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    const bh = i === snap.cursorIdx ? liveBar.h : bars.h[i];
    const bl = i === snap.cursorIdx ? liveBar.l : bars.l[i];
    if (bh > hi) hi = bh;
    if (bl < lo) lo = bl;
    if (opts.showEma20) {
      const e20 = bars.ema20[i];
      if (Number.isFinite(e20) && e20 > 0) {
        if (e20 > hi) hi = e20;
        if (e20 < lo) lo = e20;
      }
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
    lo = bars.c[endIdx] * 0.99;
    hi = bars.c[endIdx] * 1.01;
  }
  // Strictly causal Y-axis auto-framing: include active trade Stop, Target, and 0%-50%-100% MM Caliper
  // so vertical 1:1 caliper symmetry & target line stay clearly inside the viewport (never clipped/compressed)!
  const activeFramingTrade = snap.masterState.activeTrade;
  if (activeFramingTrade && activeFramingTrade.stage !== 'STALKING') {
    const candleSpan = Math.max(1e-9, hi - lo);
    const maxExtend = candleSpan * 1.35;
    const includePx = (px: number) => {
      if (!Number.isFinite(px)) return;
      if (px > hi && px - hi <= maxExtend) hi = px;
      if (px < lo && lo - px <= maxExtend) lo = px;
    };
    includePx(activeFramingTrade.liveStopPx);
    includePx(activeFramingTrade.trade.targetPx);
    if (activeFramingTrade.trade.mmGuide) {
      includePx(activeFramingTrade.trade.mmGuide.aPx);
      includePx(activeFramingTrade.trade.mmGuide.bPx);
      includePx(activeFramingTrade.trade.mmGuide.cPx);
      includePx(activeFramingTrade.trade.mmGuide.dPx);
    }
  } else if (
    activeFramingTrade &&
    activeFramingTrade.stage === 'STALKING' &&
    activeFramingTrade.trade.orderStyle === 'LIMIT'
  ) {
    const candleSpan = Math.max(1e-9, hi - lo);
    const maxExtend = candleSpan * 0.85;
    const px = activeFramingTrade.trade.entryPx;
    if (Number.isFinite(px)) {
      if (px > hi && px - hi <= maxExtend) hi = px;
      if (px < lo && lo - px <= maxExtend) lo = px;
    }
  }
  const rawPad = (hi - lo) * 0.14;
  let targetMin = lo - rawPad;
  let targetMax = hi + rawPad;

  // Smooth camera Y-axis easing
  if (opts.cameraRef) {
    const cam = opts.cameraRef;
    const targetSpan = Math.max(1e-9, targetMax - targetMin);
    const jumped =
      cam.bundleId !== meta.id ||
      Math.abs(cam.lastCursorIdx - snap.cursorIdx) > 12 ||
      (Number.isFinite(cam.minPrice) &&
        (Math.abs(targetMin - cam.minPrice) > targetSpan * 0.85 ||
          Math.abs(targetMax - cam.maxPrice) > targetSpan * 0.85));
    if (jumped || !Number.isFinite(cam.minPrice) || cam.maxPrice <= cam.minPrice) {
      cam.bundleId = meta.id;
      cam.minPrice = targetMin;
      cam.maxPrice = targetMax;
    } else {
      const lerp = 0.22;
      cam.minPrice += (targetMin - cam.minPrice) * lerp;
      cam.maxPrice += (targetMax - cam.maxPrice) * lerp;
      // Ensure live bar is always comfortably inside viewport
      if (lo < cam.minPrice + rawPad * 0.25) cam.minPrice = targetMin;
      if (hi > cam.maxPrice - rawPad * 0.25) cam.maxPrice = targetMax;
    }
    cam.lastCursorIdx = snap.cursorIdx;
    targetMin = cam.minPrice;
    targetMax = cam.maxPrice;
  }

  const priceSpan = Math.max(1e-9, targetMax - targetMin);
  const candleWidth = Math.max(3, Math.min(18, barSpacing * 0.64));
  const rightAnchorX = plotLeft + plotWidth - rightFutureGapBars * barSpacing;
  const indexToX = (barIdx: number) => rightAnchorX - (endFloat - barIdx) * barSpacing;
  const priceToY = (price: number) => plotTop + ((targetMax - price) / priceSpan) * plotHeight;

  const vp: ChartViewport = {
    width: W,
    height: H,
    plotLeft,
    plotTop,
    plotWidth,
    plotHeight,
    priceAxisWidth,
    timeAxisHeight,
    startIdx,
    endIdx,
    barSpacing,
    candleWidth,
    minPrice: targetMin,
    maxPrice: targetMax,
    indexToX,
    priceToY,
  };

  const hotspots: PAChartHotspot[] = [];
  const bubbleObstacles: { x: number; y: number; w: number; h: number }[] = [];
  const placer = new LabelPlacer();
  if (!isCompact) {
    const dockMidX = plotLeft + plotWidth * 0.5;
    const dockHalfW = Math.min(212, plotWidth * 0.36);
    placer.reserve(dockMidX - dockHalfW, plotTop + plotHeight - 96, dockHalfW * 2, 100);
  }
  const deferredMagnetLabels: { y: number; lbl: string; col: string; x?: number }[] = [];
  const deferredMmLabels: { x2: number; yT: number; col: string; text: string; mm: PAMeasuredMove; hsId: string }[] = [];

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Background
  ctx.fillStyle = pal.bgCanvas;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Market Cycle background strips (Full Overlay mode only, hidden in Pure Naked-K or during quiz mask!)
  if (opts.showOverlays && !isPureNaked && !opts.quizMaskActive && effectiveRealm >= 2) {
    for (let i = startIdx; i <= endIdx; i++) {
      const r = bars.regime[i];
      if (r === 0 || Math.abs(r) === 1) continue;
      const x = indexToX(i) - barSpacing * 0.5;
      if (x + barSpacing < plotLeft || x > plotLeft + plotWidth) continue;
      if (r === 9) {
        ctx.fillStyle = pal.inkMuted;
        ctx.globalAlpha = 0.06;
      } else if (r === 3 || r === 2) {
        ctx.fillStyle = pal.bull;
        ctx.globalAlpha = r === 3 ? 0.055 : 0.026;
      } else if (r === -3 || r === -2) {
        ctx.fillStyle = pal.bear;
        ctx.globalAlpha = r === -3 ? 0.055 : 0.026;
      }
      ctx.fillRect(x, plotTop, barSpacing + 0.5, plotHeight);
    }
    ctx.globalAlpha = 1;
  }

  // 3. Horizontal price grid + right axis ticks (hide any tick text within 15px of live price pill!)
  const step = computeNicePriceStep(priceSpan, isCompact ? 5 : 7);
  const firstTick = Math.ceil(targetMin / step) * step;
  const liveAxisY = priceToY(liveBar.c);
  ctx.font = '500 11.5px Inter, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  for (let p = firstTick; p <= targetMax; p += step) {
    const y = Math.floor(priceToY(p)) + 0.5;
    if (y < plotTop + 4 || y > plotTop + plotHeight - 4) continue;
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotLeft + plotWidth, y);
    ctx.stroke();

    if (Math.abs(y - liveAxisY) >= 15) {
      ctx.fillStyle = pal.inkMuted;
      ctx.fillText(formatPrice(p, meta.digits), plotLeft + plotWidth + 8, y);
    }
  }

  // Vertical hairline separating price axis
  ctx.strokeStyle = pal.borderHairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plotLeft + plotWidth + 0.5, 0);
  ctx.lineTo(plotLeft + plotWidth + 0.5, H - timeAxisHeight);
  ctx.moveTo(0, H - timeAxisHeight + 0.5);
  ctx.lineTo(W, H - timeAxisHeight + 0.5);
  ctx.stroke();

  // Clip plot area for overlays + candles
  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, plotTop - 8, plotWidth, plotHeight + 12);
  ctx.clip();

  // 4. Underlay Structures: Master Focus Bracket (stays visible during Apprentice Sync!), Gaps, FVGs, Magnets
  const cursorRightX = indexToX(snap.cursorIdx) + barSpacing * 1.4;
  const confirmedCutoff = snap.barSettled ? snap.cursorIdx : Math.max(0, snap.cursorIdx - 1);
  const ms = snap.masterState;

  if (opts.showOverlays && !opts.blindMode) {
    // 4.0a Live Dynamic Left-Side Focus Zone ("What exact range is the Master looking at right now?")
    // During STALKING or the first 6 bars of OPEN, anchor to the trade's setup focusRange;
    // otherwise glide smoothly with the live dynamic Focus Zone right up to the current bar!
    const useTradeFocus =
      ms.activeTrade &&
      (ms.activeTrade.stage === 'STALKING' ||
        (ms.activeTrade.stage === 'OPEN' && snap.cursorIdx - ms.activeTrade.trade.signalIdx <= 6));
    const activeZone = useTradeFocus && ms.activeTrade
      ? {
          startIdx: ms.activeTrade.trade.focusRange.startIdx,
          endIdx: ms.activeTrade.trade.focusRange.endIdx,
          highPx: ms.activeTrade.trade.focusRange.highPx,
          lowPx: ms.activeTrade.trade.focusRange.lowPx,
          kind: ms.activeTrade.trade.focusRange.kind,
          label: ms.activeTrade.trade.focusRange.label,
          side: ms.activeTrade.trade.side,
        }
      : ms.activeFocusZone
      ? {
          startIdx: ms.activeFocusZone.startIdx,
          endIdx: ms.activeFocusZone.endIdx,
          highPx: ms.activeFocusZone.highPx,
          lowPx: ms.activeFocusZone.lowPx,
          kind: ms.activeFocusZone.kind,
          label: ms.activeFocusZone.label,
          side:
            ms.activeFocusZone.kind === 'TREND_UP' || ms.activeFocusZone.kind === 'CHANNEL_UP'
              ? 1
              : ms.activeFocusZone.kind === 'TREND_DOWN' || ms.activeFocusZone.kind === 'CHANNEL_DOWN'
              ? -1
              : 0,
        }
      : null;

    if (activeZone && activeZone.endIdx >= startIdx && activeZone.startIdx <= endIdx) {
      const zx1 = Math.max(plotLeft + 2, indexToX(activeZone.startIdx) - candleWidth * 0.65);
      const zx2 = Math.min(plotLeft + plotWidth - 2, indexToX(activeZone.endIdx) + candleWidth * 0.65);
      const zy1 = Math.max(plotTop + 10, priceToY(activeZone.highPx) - 6);
      const zy2 = Math.min(plotTop + plotHeight - 16, priceToY(activeZone.lowPx) + 6);
      const zw = zx2 - zx1;
      const zh = zy2 - zy1;
      if (zw > 22 && zh > 18) {
        const zCol = opts.quizMaskActive
          ? pal.accent
          : activeZone.kind === 'TREND_UP' ||
            activeZone.kind === 'CHANNEL_UP' ||
            ((activeZone.kind === 'TREND' || activeZone.kind === 'CHANNEL') && activeZone.side > 0)
          ? pal.bull
          : activeZone.kind === 'TREND_DOWN' ||
            activeZone.kind === 'CHANNEL_DOWN' ||
            ((activeZone.kind === 'TREND' || activeZone.kind === 'CHANNEL') && activeZone.side < 0)
          ? pal.bear
          : pal.accent;
        ctx.save();
        if (!isPureNaked) {
          ctx.fillStyle = zCol;
          ctx.globalAlpha = 0.038;
          drawRoundedRect(ctx, zx1, zy1, zw, zh, 8);
          ctx.fill();

          if (activeZone.kind === 'RANGE' && zh > 54) {
            const mTop = zy1 + zh / 3;
            const mH = zh / 3;
            ctx.fillStyle = pal.inkMuted;
            ctx.globalAlpha = 0.05;
            ctx.fillRect(zx1 + 1, mTop, zw - 2, mH);
          }

          ctx.strokeStyle = zCol;
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          drawRoundedRect(ctx, zx1 + 0.5, zy1 + 0.5, zw - 1, zh - 1, 8);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const br = isPureNaked ? Math.min(7, zw * 0.12, zh * 0.12) : Math.min(10, zw * 0.18, zh * 0.18);
        ctx.strokeStyle = zCol;
        ctx.globalAlpha = isPureNaked ? (opts.quizMaskActive || useTradeFocus ? 0.28 : 0.16) : 0.62;
        ctx.lineWidth = isPureNaked ? 1.0 : 1.4;
        ctx.beginPath();
        ctx.moveTo(zx1, zy1 + br);
        ctx.lineTo(zx1, zy1);
        ctx.lineTo(zx1 + br, zy1);
        ctx.moveTo(zx2 - br, zy1);
        ctx.lineTo(zx2, zy1);
        ctx.lineTo(zx2, zy1 + br);
        ctx.moveTo(zx1, zy2 - br);
        ctx.lineTo(zx1, zy2);
        ctx.lineTo(zx1 + br, zy2);
        ctx.moveTo(zx2 - br, zy2);
        ctx.lineTo(zx2, zy2);
        ctx.lineTo(zx2, zy2 - br);
        ctx.stroke();

        if (!isPureNaked && zw > 80) {
          const capText = opts.quizMaskActive
            ? '大师关注参考区间'
            : isCompact
            ? '大师视线'
            : `大师视线 · ${activeZone.label}`;
          ctx.font = '600 10px Inter, "PingFang SC", sans-serif';
          const capW = Math.ceil(ctx.measureText(capText).width) + 12;
          const capH = 16;
          const capX = Math.max(plotLeft + 6, Math.min(plotLeft + plotWidth - capW - 6, zx1 + 4));
          const capY = Math.max(plotTop + 4, zy1 - capH - 3);
          ctx.fillStyle = pal.bgCanvas;
          ctx.globalAlpha = 0.9;
          drawRoundedRect(ctx, capX, capY, capW, capH, 5);
          ctx.fill();
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = zCol;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(capText, capX + 6, capY + capH * 0.5);
          placer.reserve(capX - 2, capY - 2, capW + 4, capH + 4);
          bubbleObstacles.push({ x: capX - 4, y: capY - 4, w: capW + 8, h: capH + 8 });
        } else if (isPureNaked && opts.quizMaskActive && zw > 80) {
          ctx.font = '500 9.5px Inter, "PingFang SC", sans-serif';
          ctx.fillStyle = zCol;
          ctx.globalAlpha = 0.55;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText('参考区间', Math.max(plotLeft + 6, zx1 + 4), Math.max(plotTop + 14, zy1 - 3));
        }
        ctx.restore();
      }
    }
  }

  if (opts.showOverlays && !opts.quizMaskActive) {
    if (!opts.blindMode) {

      // 4.0b Master Breakout Gap Lines (at most 2 clean open gaps — never crowds candles!)
      const openGapsToDraw = ms.visibleGaps
        .filter((g) => !(g.closedIdx !== null && g.closedIdx <= confirmedCutoff))
        .slice(-2);
      if (openGapsToDraw.length > 0) {
        ctx.save();
        ctx.font = '600 9.5px Inter, "PingFang SC", sans-serif';
        for (const g of openGapsToDraw) {
          const x1 = Math.max(plotLeft, indexToX(g.refIdx));
          const x2 = Math.min(plotLeft + plotWidth - 4, cursorRightX);
          const y = Math.floor(priceToY(g.level)) + 0.5;
          if (x2 <= x1 + 14 || y < plotTop + 16 || y > plotTop + plotHeight - 24) continue;
          const col = g.side > 0 ? pal.bull : pal.bear;
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 1.1;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.moveTo(x1, y);
          ctx.lineTo(x2, y);
          ctx.stroke();
          if (x2 - x1 > 52) {
            const gw = 44;
            const gx =
              x2 + gw + 10 <= plotLeft + plotWidth
                ? x2 + 6
                : Math.min(plotLeft + plotWidth - gw - 4, Math.max(plotLeft + 4, x1 + 4));
            const gy = g.side > 0 ? y + 2 : y - 15;
            deferredMagnetLabels.push({ y: gy + 15, lbl: '突破缺口', col, x: gx });
          }
        }
        ctx.restore();
      }

      // 4.0c Active Open Master Trade Risk/Reward Soft Shading (strictly behind candles!)
      if (ms.activeTrade && ms.activeTrade.stage === 'OPEN') {
        const at = ms.activeTrade;
        const tr = at.trade;
        const tx1 = Math.max(plotLeft, indexToX(tr.entryIdx));
        const tx2 = Math.min(plotLeft + plotWidth - 2, indexToX(snap.cursorIdx) + barSpacing * 2.2);
        if (tx2 > tx1 + 4) {
          const yEn = priceToY(tr.entryPx);
          const ySt = priceToY(at.liveStopPx);
          const yTg = priceToY(tr.targetPx);
          ctx.save();
          // Risk band (entry -> stop)
          const rTop = Math.max(plotTop, Math.min(yEn, ySt));
          const rBot = Math.min(plotTop + plotHeight, Math.max(yEn, ySt));
          if (rBot > rTop + 1) {
            ctx.fillStyle = at.trailed ? pal.accent : pal.bear;
            ctx.globalAlpha = isPureNaked ? 0.04 : 0.055;
            ctx.fillRect(tx1, rTop, tx2 - tx1, rBot - rTop);
          }
          // Reward band (entry -> target)
          const wTop = Math.max(plotTop, Math.min(yEn, yTg));
          const wBot = Math.min(plotTop + plotHeight, Math.max(yEn, yTg));
          if (wBot > wTop + 1) {
            ctx.fillStyle = pal.bull;
            ctx.globalAlpha = isPureNaked ? 0.04 : 0.055;
            ctx.fillRect(tx1, wTop, tx2 - tx1, wBot - wTop);
          }
          ctx.restore();
        }
      }
    }

    // 4a. Brooks Measuring Gaps & ICT FVGs (in Pure Naked-K mode, only shown when ICT Lens is explicitly active)
    if (!isPureNaked || opts.ictLensEnabled) {
      for (const z of snap.activeFvgs) {
        if (isPureNaked && z.isMeasuringGap) continue;
        const isMitigated = z.mitigatedIdx !== undefined && z.mitigatedIdx <= confirmedCutoff;
        const x1 = Math.max(plotLeft, indexToX(z.startIdx) - candleWidth * 0.4);
        const rawX2 = isMitigated && z.mitigatedIdx !== undefined ? indexToX(z.mitigatedIdx) + candleWidth * 0.3 : cursorRightX;
        const x2 = Math.min(plotLeft + plotWidth - 2, rawX2);
        const yTop = priceToY(z.top);
        const yBot = priceToY(z.bottom);
        const hBox = Math.max(3, yBot - yTop);
        if (x2 <= x1 + 4 || yBot < plotTop || yTop > plotTop + plotHeight) continue;

        const isIctOnly = !z.isMeasuringGap;
        const baseColor = isIctOnly && opts.ictLensEnabled ? pal.ict : z.side > 0 ? pal.bull : pal.bear;
        const hsId = `fvg_${z.id}`;
        const isHi = opts.highlightedHotspotId === hsId;

        ctx.save();
        ctx.fillStyle = baseColor;
        ctx.globalAlpha = isHi ? 0.28 : isMitigated ? 0.1 : 0.19;
        ctx.fillRect(x1, yTop, x2 - x1, hBox);

        ctx.strokeStyle = baseColor;
        ctx.globalAlpha = isHi ? 0.95 : isMitigated ? 0.48 : 0.72;
        ctx.lineWidth = isHi ? 1.6 : 1.15;
        if (isMitigated) ctx.setLineDash([4, 3]);
        ctx.strokeRect(x1 + 0.5, yTop + 0.5, x2 - x1 - 1, hBox - 1);

        // Midpoint CE line
        const yMid = 0.5 * (yTop + yBot);
        ctx.setLineDash([3, 3]);
        ctx.globalAlpha = isMitigated ? 0.32 : 0.54;
        ctx.beginPath();
        ctx.moveTo(x1, yMid);
        ctx.lineTo(x2, yMid);
        ctx.stroke();

        if (hBox >= 12 && x2 - x1 >= 36) {
          const fvgLbl = z.isMeasuringGap ? '缺口/FVG' : isMitigated ? 'FVG(已回补)' : 'FVG';
          ctx.font = '600 10px Inter, sans-serif';
          const fvgW = Math.ceil(ctx.measureText(fvgLbl).width) + 10;
          const fvgX = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - fvgW - 4, x2 - fvgW - 2));
          deferredMagnetLabels.push({ y: yMid + 8, lbl: fvgLbl, col: baseColor, x: fvgX });
        }
        ctx.restore();

        hotspots.push({
          id: hsId,
          kind: 'FVG',
          priority: 2,
          x: x1,
          y: yTop,
          w: x2 - x1,
          h: hBox,
          anchorX: Math.min(x2 - 12, x1 + (x2 - x1) * 0.5),
          anchorY: yMid,
          tone: isIctOnly ? 'ict' : z.side > 0 ? 'bull' : 'bear',
          shortTitle: z.isMeasuringGap ? '测量缺口 / FVG' : 'ICT FVG',
          fvg: z,
        });
      }
    }

    // 4b. Day Magnets (PDH / PDL / Day Open) — clean subtle PDH/PDL dashed lines when near price in Pure Naked-K
    if (snap.todayMagnet && effectiveRealm >= 4) {
      const isLight = theme === 'gallery' || theme === 'paper';
      const openCol = isLight ? '#8C5A08' : pal.accent;
      const mLines: [number, string, string][] = isPureNaked
        ? [
            [snap.todayMagnet.pdh, 'PDH 昨高', pal.bear],
            [snap.todayMagnet.pdl, 'PDL 昨低', pal.bull],
          ]
        : [
            [snap.todayMagnet.pdh, 'PDH 昨高', pal.bear],
            [snap.todayMagnet.pdl, 'PDL 昨低', pal.bull],
            [snap.todayMagnet.dayOpen, '今开', openCol],
          ];
      const curAtr = Math.max(1e-9, bars.atr[snap.cursorIdx] || priceSpan * 0.08);
      const nearPriceThreshold = Math.max(priceSpan * 0.45, curAtr * 5.0);
      ctx.save();
      for (const [px, lbl, col] of mLines) {
        if (isPureNaked && Math.abs(px - liveBar.c) > nearPriceThreshold) continue;
        const y = priceToY(px);
        if (y < plotTop + 18 || y > plotTop + plotHeight - 14) continue;
        ctx.strokeStyle = col;
        ctx.globalAlpha = isPureNaked ? (isLight ? 0.32 : 0.24) : isLight ? 0.48 : 0.36;
        ctx.lineWidth = 1;
        ctx.setLineDash(isPureNaked ? [4, 5] : [5, 5]);
        ctx.beginPath();
        ctx.moveTo(plotLeft, Math.floor(y) + 0.5);
        ctx.lineTo(plotLeft + plotWidth, Math.floor(y) + 0.5);
        ctx.stroke();
        deferredMagnetLabels.push({ y, lbl, col });
      }
      ctx.restore();
    }

    // 4c. Auto Trendlines — Full Overlay mode only (Realm >= 4)
    if (!isPureNaked) {
      for (const tl of snap.activeTrendlines) {
        const x1 = indexToX(tl.x1);
        const y1 = priceToY(tl.y1);
        const dx = Math.max(1, tl.x2 - tl.x1);
        // Strictly causal visual clamp: never reveal a future endIdx/brokenIdx truncation ahead of cursor!
        const causalEnd = tl.brokenIdx && tl.brokenIdx <= snap.cursorIdx ? tl.endIdx : snap.cursorIdx + 3;
        const endBar = Math.min(snap.cursorIdx + 3, causalEnd);
        const xEnd = indexToX(endBar);
        const yEnd = priceToY(tl.y1 + (tl.y2 - tl.y1) * ((endBar - tl.x1) / dx));
        const col = tl.side > 0 ? pal.bull : pal.bear;
        const hsId = `tl_${tl.id}`;
        const isHi = opts.highlightedHotspotId === hsId;

        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = tl.brokenIdx && tl.brokenIdx <= snap.cursorIdx ? 0.35 : isHi ? 0.95 : 0.65;
        ctx.lineWidth = isHi ? 2.2 : 1.4;
        if (tl.brokenIdx && tl.brokenIdx <= snap.cursorIdx) ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(xEnd, yEnd);
        ctx.stroke();
        ctx.restore();

        const midX = 0.5 * (Math.max(plotLeft, x1) + Math.min(plotLeft + plotWidth, xEnd));
        const midY = 0.5 * (y1 + yEnd);
        hotspots.push({
          id: hsId,
          kind: 'TRENDLINE',
          priority: 3,
          x: midX - 24,
          y: midY - 12,
          w: 48,
          h: 24,
          anchorX: midX,
          anchorY: midY,
          tone: tl.side > 0 ? 'bull' : 'bear',
          shortTitle: tl.side > 0 ? '多头趋势线' : '空头趋势线',
          trendline: tl,
        });
      }

      // 4d. Measured Move Projections — Full Overlay mode only (Realm >= 4)
      const activeTradeHasOwnMm = Boolean(
        snap.masterState.activeTrade &&
          snap.masterState.activeTrade.stage !== 'STALKING' &&
          snap.masterState.activeTrade.trade.mmGuide,
      );
      for (const mm of snap.activeMeasuredMoves) {
        if (activeTradeHasOwnMm) continue;
        const yT = priceToY(mm.targetPx);
        if (yT < plotTop + 26 || yT > plotTop + plotHeight - 24) continue;
        const x1 = Math.max(plotLeft, indexToX(mm.cIdx));
        const x2 = Math.min(plotLeft + plotWidth - 4, cursorRightX + barSpacing * 2);
        if (x2 <= x1 + 10) continue;
        const col = mm.side > 0 ? pal.bull : pal.bear;
        const hsId = `mm_${mm.id}`;

        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.58;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, Math.floor(yT) + 0.5);
        ctx.lineTo(x2, Math.floor(yT) + 0.5);
        ctx.stroke();
        ctx.restore();

        deferredMmLabels.push({
          x2,
          yT,
          col,
          text: `MM ${mm.side > 0 ? '↑' : '↓'} ${formatPrice(mm.targetPx, meta.digits)}`,
          mm,
          hsId,
        });
      }
    }
  }

  // 5. EMA20 & EMA200 curves (always respect user toggles in ALL realms — 20 EMA is core from Bar 1!)
  const drawLine = (arr: number[], color: string, width: number, alpha: number, endLabel?: string) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let started = false;
    let lastX = 0;
    let lastY = 0;
    for (let i = startIdx; i <= endIdx; i++) {
      const val = arr[i];
      if (!Number.isFinite(val) || val <= 0) continue;
      const x = indexToX(i);
      const y = priceToY(val);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
      lastX = x;
      lastY = y;
    }
    if (started) {
      ctx.stroke();
      if (endLabel && lastY >= plotTop + 12 && lastY <= plotTop + plotHeight - 12) {
        ctx.font = '600 10px Inter, -apple-system, sans-serif';
        const ew = Math.ceil(ctx.measureText(endLabel).width) + 6;
        const lx = Math.min(plotLeft + plotWidth - ew - 2, lastX + Math.max(10, candleWidth * 0.95));
        const ePos = placer.place(lx, lastY - 7, ew, 14, plotTop + 8, plotTop + plotHeight - 16, 'up');
        if (ePos.clean) {
          ctx.fillStyle = pal.bgCanvas;
          ctx.globalAlpha = 0.86;
          drawRoundedRect(ctx, ePos.x, ePos.y, ew, 14, 3);
          ctx.fill();
          ctx.fillStyle = color;
          ctx.globalAlpha = Math.min(1, alpha + 0.08);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(endLabel, ePos.x + ew * 0.5, ePos.y + 7);
        }
      } else if (endLabel === '200' && Number.isFinite(arr[endIdx]) && arr[endIdx] > 0) {
        // When 200 EMA is toggled ON but outside current Y-zoom, show a subtle edge compass indicator
        const isAbove = arr[endIdx] > targetMax;
        const edgeY = isAbove ? plotTop + 14 : plotTop + plotHeight - 14;
        ctx.font = '600 10px Inter, -apple-system, sans-serif';
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.78;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `200 EMA ${isAbove ? '↑' : '↓'} ${formatPrice(arr[endIdx], meta.digits)}`,
          plotLeft + plotWidth - 8,
          edgeY,
        );
      }
    }
    ctx.restore();
  };

  if (opts.showEma200) {
    drawLine(bars.ema200, pal.ema200, 1.45, 0.62, '200');
  }
  if (opts.showEma20) {
    drawLine(bars.ema20, pal.ema20, 1.85, 0.92, '20');
  }

  // 6. Candlesticks (with crisp Brooks anatomy nuance & live developing candle!)
  for (let i = startIdx; i <= endIdx; i++) {
    const isLive = i === snap.cursorIdx;
    const o = isLive ? liveBar.o : bars.o[i];
    const h = isLive ? liveBar.h : bars.h[i];
    const l = isLive ? liveBar.l : bars.l[i];
    const c = isLive ? liveBar.c : bars.c[i];

    const x = indexToX(i);
    if (x + candleWidth < plotLeft || x - candleWidth > plotLeft + plotWidth) continue;

    const up = c >= o;
    const yH = priceToY(h);
    const yL = priceToY(l);
    const yO = priceToY(o);
    const yC = priceToY(c);
    const bodyTop = Math.min(yO, yC);
    const bodyH = Math.max(1.4, Math.abs(yC - yO));

    const kind = isLive && liveBar.isDeveloping ? 0 : bars.barKind[i];
    const isStrong = kind === 1 || kind === -1;

    const baseCol = up ? pal.bull : pal.bear;
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = isStrong ? 1.45 : 1.15;

    // Wick
    ctx.beginPath();
    ctx.moveTo(Math.floor(x) + 0.5, yH);
    ctx.lineTo(Math.floor(x) + 0.5, yL);
    ctx.stroke();

    // Body
    ctx.fillStyle = baseCol;
    ctx.fillRect(x - candleWidth * 0.5, bodyTop, candleWidth, bodyH);

    // Reserve every visible candlestick box in LabelPlacer so pills NEVER paint over candles!
    placer.reserve(x - candleWidth * 0.65, Math.min(yH, yL) - 3, candleWidth * 1.3, Math.abs(yL - yH) + 6);
  }

  // 7. Foreground PA / ICT Event Markers, Master Footprints & Swings (STRICTLY MASKED during unanswered blind quiz!)
  if (opts.showOverlays && !opts.quizMaskActive) {
    // 7.0 Master Mind Order Trails, Wait-Confirm Arcs & Skipped Trap Footprints (Priority Layer!)
    const msFore = snap.masterState;
    const confirmedCutoffFore = snap.barSettled ? snap.cursorIdx : Math.max(0, snap.cursorIdx - 1);
    if (!opts.blindMode) {
      // 7.0a Master Trades (Stalking / Open / Closed)
      for (const tr of msFore.visibleTrades) {
        const hsId = `mtrade_${tr.id}`;
        const isHi = opts.highlightedHotspotId === hsId;
        const entered = confirmedCutoffFore >= tr.entryIdx;
        const closed = confirmedCutoffFore >= tr.exitIdx;
        const posNow = resolveCausalMasterStopAndR(tr, closed ? tr.exitIdx : confirmedCutoffFore, liveBar.c);
        const trailed = posNow.trailed;
        const scaledOut = posNow.scaledOut;
        const addedOn = posNow.addedOn;
        const liveStop = posNow.liveStopPx;
        const isLong = tr.side > 0;
        const tradeCol = isLong ? pal.bull : pal.bear;
        const isWin = tr.rMult > 0.10;
        const resCol = isWin ? pal.bull : pal.bear;

        // Order Stalking Visuals: LIMIT (horizontal limit line + pill), WAIT_CONFIRM (1-2 bar arc), or pending STOP
        if (!entered && tr.orderStyle === 'LIMIT' && tr.signalIdx <= endIdx) {
          const sx = Math.max(plotLeft + 2, indexToX(tr.signalIdx));
          const ex = Math.min(
            plotLeft + plotWidth - 4,
            Math.max(sx + barSpacing * 1.4, indexToX(snap.cursorIdx) + barSpacing * 1.2),
          );
          const yLim = Math.floor(priceToY(tr.entryPx)) + 0.5;
          const lbl = isLong ? '限价挂多' : '限价挂空';
          ctx.save();
          if (yLim >= plotTop + 8 && yLim <= plotTop + plotHeight - 10) {
            ctx.strokeStyle = tradeCol;
            ctx.globalAlpha = 0.88;
            ctx.lineWidth = 1.35;
            ctx.setLineDash([5, 3]);
            ctx.beginPath();
            ctx.moveTo(sx, yLim);
            ctx.lineTo(ex, yLim);
            ctx.stroke();
            ctx.setLineDash([]);
            if (tr.signalIdx >= startIdx - 1) {
              ctx.fillStyle = tradeCol;
              ctx.globalAlpha = 0.95;
              ctx.beginPath();
              ctx.arc(indexToX(tr.signalIdx), yLim, 2.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          const clampedY = Math.max(plotTop + 12, Math.min(plotTop + plotHeight - 36, yLim));
          ctx.font = '600 10.5px Inter, "PingFang SC", sans-serif';
          const tw = Math.ceil(ctx.measureText(lbl).width) + 12;
          const rawPx = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - tw - 4, ex - tw));
          const rawPy = isLong ? clampedY + 5 : clampedY - 24;
          let pos = placer.place(rawPx, rawPy, tw, 19, plotTop + 10, plotTop + plotHeight - 54, isLong ? 'down' : 'up');
          if (!pos.clean) {
            pos = placer.place(
              Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - tw - 4, sx - tw * 0.5)),
              rawPy,
              tw,
              19,
              plotTop + 10,
              plotTop + plotHeight - 54,
              isLong ? 'down' : 'up',
            );
          }
          placer.reserve(pos.x - 2, pos.y - 2, tw + 4, 23);
          bubbleObstacles.push({ x: pos.x - 4, y: pos.y - 4, w: tw + 8, h: 27 });
          ctx.fillStyle = pal.bgSurface;
          ctx.globalAlpha = 0.95;
          drawRoundedRect(ctx, pos.x, pos.y, tw, 19, 6);
          ctx.fill();
          ctx.strokeStyle = tradeCol;
          ctx.globalAlpha = 0.9;
          ctx.lineWidth = 1.15;
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = tradeCol;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, pos.x + tw * 0.5, pos.y + 9.5);
          ctx.restore();
          hotspots.push({
            id: hsId,
            kind: 'MASTER_TRADE',
            priority: 12,
            x: pos.x,
            y: pos.y,
            w: tw,
            h: 19,
            anchorX: Math.min(plotLeft + plotWidth - 10, ex),
            anchorY: clampedY,
            tone: isLong ? 'bull' : 'bear',
            shortTitle: `${lbl} · ${formatPrice(tr.entryPx, meta.digits)}`,
            masterTrade: tr,
          });
        } else if (tr.orderStyle !== 'LIMIT' && tr.waitBars > 0 && tr.signalIdx >= startIdx - 2 && tr.signalIdx <= endIdx) {
          const sx = indexToX(tr.signalIdx);
          const sy = isLong ? priceToY(bars.l[tr.signalIdx]) + 11 : priceToY(bars.h[tr.signalIdx]) - 11;
          ctx.save();
          ctx.strokeStyle = pal.accent;
          ctx.fillStyle = pal.bgCanvas;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(sx, sy, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (entered && tr.entryIdx <= endIdx + 2) {
            const ex = indexToX(tr.entryIdx);
            const ey = isLong ? priceToY(bars.l[tr.entryIdx]) + 11 : priceToY(bars.h[tr.entryIdx]) - 11;
            const cpx = (sx + ex) * 0.5;
            const cpy = isLong ? Math.max(sy, ey) + 12 : Math.min(sy, ey) - 12;
            ctx.strokeStyle = pal.accent;
            ctx.globalAlpha = 0.65;
            ctx.setLineDash([3, 2]);
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(cpx, cpy, ex, ey);
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (!entered) {
            // Currently stalking — show crisp "多看 1-2 根确认" pill
            const lbl = `大师观察 · 等确认`;
            ctx.font = '600 10.5px Inter, "PingFang SC", sans-serif';
            const tw = Math.ceil(ctx.measureText(lbl).width) + 12;
            const pos = placer.place(
              Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - tw - 4, sx - tw * 0.5)),
              isLong ? sy + 8 : sy - 26,
              tw,
              19,
              plotTop + 10,
              plotTop + plotHeight - 54,
              isLong ? 'down' : 'up',
            );
            ctx.fillStyle = pal.bgSurface;
            ctx.globalAlpha = 0.94;
            drawRoundedRect(ctx, pos.x, pos.y, tw, 19, 6);
            ctx.fill();
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.fillStyle = pal.accent;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(lbl, pos.x + tw * 0.5, pos.y + 9.5);
            hotspots.push({
              id: hsId,
              kind: 'MASTER_TRADE',
              priority: 12,
              x: pos.x,
              y: pos.y,
              w: tw,
              h: 19,
              anchorX: sx,
              anchorY: sy,
              tone: 'accent',
              shortTitle: lbl,
              masterTrade: tr,
            });
          }
          ctx.restore();
        } else if (!entered && tr.signalIdx >= startIdx && tr.signalIdx <= endIdx) {
          // Pending STOP order on signal bar
          const sx = indexToX(tr.signalIdx);
          const sy = isLong ? priceToY(bars.l[tr.signalIdx]) + 14 : priceToY(bars.h[tr.signalIdx]) - 14;
          const lbl = isLong ? '挂多单待触发' : '挂空单待触发';
          ctx.save();
          ctx.font = '600 10.5px Inter, "PingFang SC", sans-serif';
          const tw = Math.ceil(ctx.measureText(lbl).width) + 12;
          const pos = placer.place(
            Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - tw - 4, sx - tw * 0.5)),
            isLong ? sy + 4 : sy - 22,
            tw,
            19,
            plotTop + 10,
            plotTop + plotHeight - 54,
            isLong ? 'down' : 'up',
          );
          ctx.fillStyle = pal.bgSurface;
          ctx.globalAlpha = 0.94;
          drawRoundedRect(ctx, pos.x, pos.y, tw, 19, 6);
          ctx.fill();
          ctx.strokeStyle = tradeCol;
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.fillStyle = tradeCol;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lbl, pos.x + tw * 0.5, pos.y + 9.5);
          ctx.restore();
          hotspots.push({
            id: hsId,
            kind: 'MASTER_TRADE',
            priority: 12,
            x: pos.x,
            y: pos.y,
            w: tw,
            h: 19,
            anchorX: sx,
            anchorY: sy,
            tone: isLong ? 'bull' : 'bear',
            shortTitle: lbl,
            masterTrade: tr,
          });
        }

        if (!entered) continue;

        // True Dual-Mode Measured Move Caliper (`LEG1_LEG2` vs `SYMMETRY_50_100`) in Clean Right-Edge Ruler Lane!
        const showMmGuide =
          tr.mmGuide &&
          (!closed || isHi || (msFore.activeTrade?.trade.id === tr.id && msFore.activeTrade.stage === 'JUST_CLOSED'));
        let activeCaliperX: number | null = null;
        if (showMmGuide && tr.mmGuide) {
          const mg = tr.mmGuide;
          const isLeg1Leg2Mode =
            (mg.mode === 'LEG1_LEG2' || mg.mmKind === 'LEG1_LEG2') &&
            (mg.cIdx !== mg.bIdx || Math.abs(mg.cPx - mg.bPx) > 1e-9);
          if (Math.max(mg.bIdx, mg.cIdx) >= startIdx - 14 && mg.aIdx <= endIdx) {
            const dockPad = isCompact ? 26 : 86;
            const clampY = (py: number) => Math.max(plotTop + 14, Math.min(plotTop + plotHeight - dockPad, py));
            const ax = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - 28, indexToX(mg.aIdx)));
            const bx = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - 28, indexToX(mg.bIdx)));
            const cx = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - 28, indexToX(mg.cIdx)));
            const y100Raw = priceToY(mg.dPx);
            const y100 = clampY(y100Raw);
            const y100InView = y100Raw >= plotTop + 12 && y100Raw <= plotTop + plotHeight - dockPad;
            // Dedicated clean right-edge symmetry ruler lane (strictly past the live candle!)
            const rightLaneX = plotLeft + plotWidth - (isCompact ? 10 : 14);
            const caliperX = Math.max(
              plotLeft + 40,
              Math.min(rightLaneX, Math.max(indexToX(snap.cursorIdx) + barSpacing * (isCompact ? 2.1 : 2.8), rightLaneX - 4)),
            );
            activeCaliperX = caliperX;

            ctx.save();
            // Guaranteed crisp micro-tags anchored cleanly beside the spine (NEVER silently dropped!)
            const drawSymTag = (py: number, col: string, lbl: string, preferUp: boolean, anchorX?: number) => {
              ctx.font = isCompact
                ? '600 8.5px Inter, "PingFang SC", sans-serif'
                : '600 9.5px Inter, "PingFang SC", sans-serif';
              const tw = Math.ceil(ctx.measureText(lbl).width) + (isCompact ? 7 : 9);
              const th = isCompact ? 13.5 : 15;
              const rawX = Math.max(
                plotLeft + 4,
                Math.min(caliperX - tw - (isCompact ? 6 : 8), anchorX !== undefined ? anchorX - tw * 0.5 : caliperX - tw - (isCompact ? 6 : 8)),
              );
              const rawY = Math.max(plotTop + 8, Math.min(plotTop + plotHeight - dockPad - th, py - th * 0.5));
              let pos = placer.place(rawX, rawY, tw, th, plotTop + 8, plotTop + plotHeight - dockPad, preferUp ? 'up' : 'down');
              if (!pos.clean || Math.abs(pos.y - rawY) > 20) {
                const altY = Math.max(plotTop + 8, Math.min(plotTop + plotHeight - dockPad - th, preferUp ? py - th - 2 : py + 3));
                pos = { x: rawX, y: altY, clean: true };
              }
              placer.reserve(pos.x - 2, pos.y - 2, tw + 4, th + 4);
              ctx.fillStyle = pal.bgCanvas;
              ctx.globalAlpha = 0.95;
              drawRoundedRect(ctx, pos.x, pos.y, tw, th, 4);
              ctx.fill();
              ctx.strokeStyle = col;
              ctx.globalAlpha = 0.58;
              ctx.lineWidth = 1.0;
              ctx.stroke();
              ctx.globalAlpha = 0.98;
              ctx.fillStyle = col;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(lbl, pos.x + tw * 0.5, pos.y + th * 0.5);
              bubbleObstacles.push({ x: pos.x - 2, y: pos.y - 2, w: tw + 4, h: th + 4 });
            };

            if (isLeg1Leg2Mode) {
              const yA = clampY(priceToY(mg.aPx));
              const yB = clampY(priceToY(mg.bPx));
              const yC = clampY(priceToY(mg.cPx));

              // 1. Clean structural Leg 1 bracket (A -> B)
              ctx.strokeStyle = pal.accent;
              ctx.globalAlpha = 0.64;
              ctx.lineWidth = 1.5;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(ax, yA);
              ctx.lineTo(bx, yB);
              ctx.stroke();
              // Bracket end-ticks & dots at A and B
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(ax - 4, Math.floor(yA) + 0.5);
              ctx.lineTo(ax + 4, Math.floor(yA) + 0.5);
              ctx.moveTo(bx - 4, Math.floor(yB) + 0.5);
              ctx.lineTo(bx + 4, Math.floor(yB) + 0.5);
              ctx.stroke();
              ctx.fillStyle = pal.accent;
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.arc(ax, yA, 2.5, 0, Math.PI * 2);
              ctx.arc(bx, yB, 2.5, 0, Math.PI * 2);
              ctx.fill();

              // Subtle faint dotted retracement connector B -> C
              ctx.strokeStyle = pal.accent;
              ctx.globalAlpha = 0.24;
              ctx.lineWidth = 1.0;
              ctx.setLineDash([2, 3]);
              ctx.beginPath();
              ctx.moveTo(bx, yB);
              ctx.lineTo(cx, yC);
              ctx.stroke();

              // Horizontal anchor hairline at C -> right-lane caliperX
              ctx.globalAlpha = 0.45;
              ctx.lineWidth = 1.05;
              ctx.setLineDash([3, 3]);
              ctx.beginPath();
              ctx.moveTo(cx, Math.floor(yC) + 0.5);
              ctx.lineTo(caliperX, Math.floor(yC) + 0.5);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.fillStyle = pal.accent;
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.arc(cx, yC, 2.8, 0, Math.PI * 2);
              ctx.fill();

              // 2. Projected Leg 2 equal-height ruler (C -> D) in clean right lane
              ctx.strokeStyle = pal.bull;
              ctx.globalAlpha = 0.88;
              ctx.lineWidth = 2.0;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(Math.floor(caliperX) + 0.5, yC);
              ctx.lineTo(Math.floor(caliperX) + 0.5, y100);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(caliperX - 6, Math.floor(yC) + 0.5);
              ctx.lineTo(caliperX + 6, Math.floor(yC) + 0.5);
              if (y100InView) {
                ctx.moveTo(caliperX - 6, Math.floor(y100) + 0.5);
                ctx.lineTo(caliperX + 6, Math.floor(y100) + 0.5);
              }
              ctx.stroke();

              // Horizontal dashed target reference at dPx
              if (y100InView) {
                ctx.globalAlpha = 0.44;
                ctx.lineWidth = 1.05;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(Math.max(plotLeft + 8, Math.min(caliperX - 18, cx, indexToX(tr.entryIdx))), Math.floor(y100) + 0.5);
                ctx.lineTo(caliperX, Math.floor(y100) + 0.5);
                ctx.stroke();
                ctx.setLineDash([]);
              }

              // Anchor diamond at C on ruler
              ctx.fillStyle = pal.bgCanvas;
              ctx.strokeStyle = pal.accent;
              ctx.globalAlpha = 0.98;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(caliperX, yC - 4.0);
              ctx.lineTo(caliperX + 4.0, yC);
              ctx.lineTo(caliperX, yC + 4.0);
              ctx.lineTo(caliperX - 4.0, yC);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // "Leg 1" tag on A -> B bracket & "Leg 2 = Leg 1" tag on C -> D ruler
              drawSymTag(0.5 * (yA + yB), pal.accent, 'Leg 1', !isLong, 0.5 * (ax + bx));
              const leg2TagY = Math.abs(y100 - yC) >= 28 ? 0.5 * (yC + y100) : yC;
              drawSymTag(leg2TagY, pal.bull, isCompact ? 'Leg 2' : 'Leg 2 = Leg 1', isLong);
              if (closed && y100InView && Math.abs(y100 - yC) >= 20) {
                drawSymTag(y100, pal.bull, '100% 等距', isLong);
              }
            } else {
              const y0 = clampY(priceToY(mg.aPx));
              const y50 = clampY(priceToY(mg.bPx));

              // 1. Subtle horizontal anchor hairline at 0% Base (from historical aIdx to right-lane caliperX)
              ctx.strokeStyle = pal.accent;
              ctx.globalAlpha = 0.34;
              ctx.lineWidth = 1.0;
              ctx.setLineDash([3, 3]);
              ctx.beginPath();
              ctx.moveTo(ax, Math.floor(y0) + 0.5);
              ctx.lineTo(caliperX, Math.floor(y0) + 0.5);
              ctx.stroke();

              // 2. Crisp horizontal mirror hairline at 50% Midpoint (from historical bIdx to right-lane caliperX)
              ctx.strokeStyle = pal.accent;
              ctx.globalAlpha = 0.54;
              ctx.lineWidth = 1.15;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(bx, Math.floor(y50) + 0.5);
              ctx.lineTo(caliperX, Math.floor(y50) + 0.5);
              ctx.stroke();

              // Small anchor dots at historical aIdx (0%) and bIdx (50%) so origin is unmistakable
              ctx.setLineDash([]);
              ctx.fillStyle = pal.accent;
              ctx.globalAlpha = 0.78;
              ctx.beginPath();
              ctx.arc(ax, y0, 2.5, 0, Math.PI * 2);
              ctx.arc(bx, y50, 2.8, 0, Math.PI * 2);
              ctx.fill();

              // 3. Lower 50% Vertical Symmetry Spine (0% -> 50%) in clean right lane
              ctx.strokeStyle = pal.accent;
              ctx.globalAlpha = 0.88;
              ctx.lineWidth = 2.0;
              ctx.beginPath();
              ctx.moveTo(Math.floor(caliperX) + 0.5, y0);
              ctx.lineTo(Math.floor(caliperX) + 0.5, y50);
              ctx.stroke();
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(caliperX - 6, Math.floor(y0) + 0.5);
              ctx.lineTo(caliperX + 6, Math.floor(y0) + 0.5);
              ctx.moveTo(caliperX - 7, Math.floor(y50) + 0.5);
              ctx.lineTo(caliperX + 7, Math.floor(y50) + 0.5);
              ctx.stroke();

              // 4. Upper 50% Projected Vertical Symmetry Spine (50% -> 100%) in clean right lane
              ctx.strokeStyle = pal.bull;
              ctx.globalAlpha = 0.88;
              ctx.lineWidth = 2.0;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(Math.floor(caliperX) + 0.5, y50);
              ctx.lineTo(Math.floor(caliperX) + 0.5, y100);
              ctx.stroke();
              ctx.setLineDash([]);
              if (y100InView) {
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(caliperX - 6, Math.floor(y100) + 0.5);
                ctx.lineTo(caliperX + 6, Math.floor(y100) + 0.5);
                ctx.stroke();
                // Subtle 100% horizontal line connecting exit/entry back to right-lane caliperX
                ctx.globalAlpha = 0.42;
                ctx.lineWidth = 1.05;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(Math.max(plotLeft + 8, Math.min(caliperX - 18, indexToX(tr.entryIdx))), Math.floor(y100) + 0.5);
                ctx.lineTo(caliperX, Math.floor(y100) + 0.5);
                ctx.stroke();
                ctx.setLineDash([]);
              }

              // Midpoint 50% symmetry diamond node on vertical spine
              ctx.fillStyle = pal.bgCanvas;
              ctx.strokeStyle = pal.accent;
              ctx.globalAlpha = 0.98;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(caliperX, y50 - 4.2);
              ctx.lineTo(caliperX + 4.2, y50);
              ctx.lineTo(caliperX, y50 + 4.2);
              ctx.lineTo(caliperX - 4.2, y50);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              const baseLbl =
                mg.mmKind === 'BOX_MM'
                  ? isLong
                    ? '0% 箱底'
                    : '0% 箱顶'
                  : mg.mmKind === 'DTDB_MM'
                  ? isLong
                    ? '0% 双底'
                    : '0% 双顶'
                  : mg.mmKind === 'SPIKE_MM'
                  ? '0% 脉冲起'
                  : '0% 基底';
              const midLbl =
                mg.mmKind === 'GAP_MM'
                  ? '50% 缺口'
                  : mg.mmKind === 'BOX_MM'
                  ? '50% 箱沿'
                  : mg.mmKind === 'DTDB_MM'
                  ? '50% 颈线'
                  : mg.mmKind === 'SPIKE_MM'
                  ? '50% 脉冲顶'
                  : '50% 脉冲';
              drawSymTag(y0, pal.accent, baseLbl, !isLong);
              drawSymTag(y50, pal.accent, midLbl, isLong);
              // On OPEN trades, the target pill itself displays "100% 等距 · {price}" to prevent duplicate-label collision!
              // On JUST_CLOSED / highlighted trades, draw the crisp "100% 等距" tag directly on the spine!
              if (closed && y100InView && Math.abs(y100 - y50) >= 20) {
                drawSymTag(y100, pal.bull, '100% 等距', isLong);
              }
            }
            ctx.restore();
          }
        }

        const enX = indexToX(tr.entryIdx);
        const enPxY = priceToY(tr.entryPx);
        const triY = isLong ? priceToY(bars.l[tr.entryIdx]) + 10 : priceToY(bars.h[tr.entryIdx]) - 10;

        // Crisp Entry Triangle Marker
        if (tr.entryIdx >= startIdx - 1 && tr.entryIdx <= endIdx + 1) {
          ctx.save();
          ctx.fillStyle = tradeCol;
          ctx.beginPath();
          if (isLong) {
            ctx.moveTo(enX, triY - 4);
            ctx.lineTo(enX - 5.5, triY + 5);
            ctx.lineTo(enX + 5.5, triY + 5);
          } else {
            ctx.moveTo(enX, triY + 4);
            ctx.lineTo(enX - 5.5, triY - 5);
            ctx.lineTo(enX + 5.5, triY - 5);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          hotspots.push({
            id: `${hsId}_en`,
            kind: 'MASTER_TRADE',
            priority: 11,
            x: enX - 10,
            y: triY - 10,
            w: 20,
            h: 20,
            anchorX: enX,
            anchorY: triY,
            tone: isLong ? 'bull' : 'bear',
            shortTitle: isLong ? '大师入场做多' : '大师入场做空',
            masterTrade: tr,
          });
        }

        // Open Trade Lines (Entry, Structural/Trailed Stop, Target, Live R Pill)
        if (!closed) {
          const rightCap = activeCaliperX !== null ? activeCaliperX - 8 : plotLeft + plotWidth - 4;
          const xStart = Math.max(plotLeft, enX);
          const xEnd = Math.min(rightCap, indexToX(snap.cursorIdx) + barSpacing * 2.4);
          const ySt = Math.floor(priceToY(liveStop)) + 0.5;
          const yTg = Math.floor(priceToY(tr.targetPx)) + 0.5;
          const yEn = Math.floor(enPxY) + 0.5;
          ctx.save();
          ctx.font = '600 10px Inter, "PingFang SC", sans-serif';
          ctx.textAlign = 'right';
          // Live R floating pill FIRST — anchored close to entry line yEn (NEVER drifts 150px off-price on mobile!)
          const liveR = posNow.liveR;
          const livePrefix = scaledOut
            ? '余仓'
            : addedOn
            ? '滚仓'
            : isLong
            ? '持多'
            : '持空';
          const liveLbl = `${livePrefix} ${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R`;
          const lw = Math.ceil(ctx.measureText(liveLbl).width) + 12;
          const liveCandleClearX = indexToX(snap.cursorIdx) + Math.max(candleWidth * 0.65 + 6, isCompact ? 8 : 11);
          const rawLx = Math.min(rightCap - lw, Math.max(plotLeft + 4, Math.max(liveCandleClearX, xEnd - lw)));
          const rawLy = Math.max(plotTop + 10, Math.min(plotTop + plotHeight - 30, yEn - 10));
          const livePrefDir: 'up' | 'down' = isCompact ? (isLong ? 'down' : 'up') : isLong ? 'up' : 'down';
          let livePos = placer.place(rawLx, rawLy, lw, 19, plotTop + 10, plotTop + plotHeight - 28, livePrefDir);
          if (!livePos.clean || Math.abs(livePos.y - rawLy) > (isCompact ? 18 : 32)) {
            // Try clean spot directly left of entry candle at exact entry Y so it stays anchored to entry price
            const leftEnX = Math.max(plotLeft + 4, Math.min(rightCap - lw, enX - lw - 10));
            const candidates: Array<[number, number]> = [
              [leftEnX, rawLy],
              [rawLx, Math.max(plotTop + 10, rawLy - 16)],
              [leftEnX, Math.max(plotTop + 10, rawLy - 14)],
            ];
            let found = false;
            for (const [cx, cy] of candidates) {
              const alt = placer.place(cx, cy, lw, 19, plotTop + 10, plotTop + plotHeight - 28, livePrefDir);
              if (alt.clean && Math.abs(alt.y - rawLy) <= (isCompact ? 22 : 36)) {
                livePos = alt;
                found = true;
                break;
              }
            }
            if (!found) {
              livePos = { x: leftEnX, y: rawLy, clean: true };
            }
          }
          const lx = livePos.x;
          const ly = livePos.y;
          placer.reserve(lx - 3, ly - 3, lw + 6, 25);
          bubbleObstacles.push({ x: lx - 3, y: ly - 3, w: lw + 6, h: 25 });

          // Entry line
          if (yEn >= plotTop + 8 && yEn <= plotTop + plotHeight - 10) {
            ctx.strokeStyle = tradeCol;
            ctx.globalAlpha = 0.8;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(xStart, yEn);
            ctx.lineTo(xEnd, yEn);
            ctx.stroke();
          }
          // Stop line (stays anchored to ySt! Shifts horizontally left of Live R when BE stop ≈ entryPx!)
          if (ySt >= plotTop + 14 && ySt <= plotTop + plotHeight - 18) {
            ctx.strokeStyle = trailed ? pal.accent : pal.bear;
            ctx.globalAlpha = 0.78;
            ctx.lineWidth = 1.15;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(xStart, ySt);
            ctx.lineTo(xEnd, ySt);
            ctx.stroke();
            ctx.setLineDash([]);
            const stText = `${
              addedOn ? '统一保护损' : scaledOut ? '保本保护损' : trailed ? '移损保护' : '结构止损'
            } ${formatPrice(liveStop, meta.digits)}`;
            const stW = Math.ceil(ctx.measureText(stText).width) + 10;
            const clampStX = (cx: number) => Math.min(plotLeft + plotWidth - stW - 6, Math.max(plotLeft + 4, cx));
            const nearEntry = Math.abs(ySt - yEn) < 22;
            const rawStX = nearEntry ? clampStX(lx - stW - 8) : clampStX(xEnd - stW);
            const rawStY = Math.min(plotTop + plotHeight - 22, Math.max(plotTop + 10, isLong ? ySt + 5 : ySt - 20));
            let stPos = placer.place(rawStX, rawStY, stW, 16, plotTop + 10, plotTop + plotHeight - 24, isLong ? 'down' : 'up');
            if (!stPos.clean || Math.abs(stPos.y - rawStY) > 14) {
              for (const candX of [
                clampStX(lx - stW - 8),
                clampStX(xStart + 4),
                clampStX(plotLeft + plotWidth - stW - 6),
                clampStX(xStart - stW - 8),
              ]) {
                const altSt = placer.place(candX, rawStY, stW, 16, plotTop + 10, plotTop + plotHeight - 24, isLong ? 'down' : 'up');
                if (altSt.clean && Math.abs(altSt.y - rawStY) <= 16) {
                  stPos = altSt;
                  break;
                }
              }
            }
            if (stPos.clean && Math.abs(stPos.y - rawStY) <= 20) {
              ctx.fillStyle = pal.bgCanvas;
              ctx.globalAlpha = 0.94;
              drawRoundedRect(ctx, stPos.x, stPos.y, stW, 16, 4);
              ctx.fill();
              ctx.globalAlpha = 0.96;
              ctx.fillStyle = trailed ? pal.accent : pal.bear;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(stText, stPos.x + stW * 0.5, stPos.y + 8);
              bubbleObstacles.push({ x: stPos.x - 3, y: stPos.y - 3, w: stW + 6, h: 22 });
            }
          }
          // Target line (or subtle edge compass if slightly above/below current Y-zoom; includes TP1 if TP1 also off-screen!)
          const yTp1Raw = tr.tp1Px !== undefined ? Math.floor(priceToY(tr.tp1Px)) + 0.5 : null;
          const tp1InView =
            yTp1Raw !== null &&
            !scaledOut &&
            yTp1Raw >= plotTop + 20 &&
            yTp1Raw <= plotTop + plotHeight - 24 &&
            Math.abs(yTp1Raw - yEn) >= 16 &&
            Math.abs(yTp1Raw - yTg) >= 16;

          const tgTopMargin = isCompact ? 10 : 20;
          const tgBotMargin = isCompact ? 14 : 26;
          if (yTg >= plotTop + tgTopMargin && yTg <= plotTop + plotHeight - tgBotMargin) {
            ctx.strokeStyle = pal.bull;
            ctx.globalAlpha = 0.78;
            ctx.lineWidth = 1.15;
            ctx.setLineDash([5, 3]);
            ctx.beginPath();
            ctx.moveTo(xStart, yTg);
            ctx.lineTo(xEnd, yTg);
            ctx.stroke();
            ctx.setLineDash([]);
            const tgText =
              activeCaliperX !== null
                ? isCompact
                  ? '100% 等距'
                  : `100% 等距 · ${formatPrice(tr.targetPx, meta.digits)}`
                : `目标 ${formatPrice(tr.targetPx, meta.digits)}`;
            const tgW = Math.ceil(ctx.measureText(tgText).width) + (isCompact ? 9 : 12);
            const tgMaxX = activeCaliperX !== null ? activeCaliperX - tgW - (isCompact ? 6 : 8) : plotLeft + plotWidth - tgW - 4;
            const tgX = activeCaliperX !== null && isCompact
              ? Math.max(plotLeft + 4, tgMaxX)
              : Math.min(tgMaxX, Math.max(plotLeft + 4, xEnd - tgW));
            const placeBelow = isLong ? yTg < plotTop + 44 : true;
            const tgY = Math.min(
              plotTop + plotHeight - 24,
              Math.max(plotTop + 10, placeBelow ? yTg + 4 : yTg - 19),
            );
            const tgPos = placer.place(tgX, tgY, tgW, 16, plotTop + 8, plotTop + plotHeight - 24, placeBelow ? 'down' : 'up');
            ctx.fillStyle = pal.bgSurface;
            ctx.globalAlpha = 0.94;
            drawRoundedRect(ctx, tgPos.x, tgPos.y, tgW, 16, 5);
            ctx.fill();
            ctx.strokeStyle = pal.bull;
            ctx.globalAlpha = 0.55;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.globalAlpha = 0.96;
            ctx.fillStyle = pal.bull;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tgText, tgPos.x + tgW * 0.5, tgPos.y + 8);
            bubbleObstacles.push({ x: tgPos.x - 2, y: tgPos.y - 2, w: tgW + 4, h: 20 });
          } else {
            const isAbove = yTg < plotTop + 26;
            const tgText =
              !isCompact && tr.tp1Px !== undefined && !scaledOut && !tp1InView
                ? `一目标减半 ${formatPrice(tr.tp1Px, meta.digits)} · 终 ${formatPrice(tr.targetPx, meta.digits)} ${isAbove ? '↑' : '↓'}`
                : `目标 ${isAbove ? '↑' : '↓'} ${formatPrice(tr.targetPx, meta.digits)}`;
            const tgW = Math.ceil(ctx.measureText(tgText).width) + 12;
            const tgX = Math.max(plotLeft + 4, plotLeft + plotWidth - tgW - 6);
            const tgY = isAbove ? (isCompact ? plotTop + 24 : plotTop + 12) : plotTop + plotHeight - (isCompact ? 26 : 82);
            const tgBoundBot = plotTop + plotHeight - (isCompact ? 26 : 82);
            let tgPos = placer.place(tgX, tgY, tgW, 16, plotTop + 10, tgBoundBot, isAbove ? 'down' : 'up');
            if (!tgPos.clean || (isAbove && tgPos.y > plotTop + 56)) {
              for (const mult of [1, 2, 3]) {
                const leftTry = placer.place(
                  Math.max(plotLeft + 6, tgX - (tgW + 12) * mult),
                  tgY,
                  tgW,
                  16,
                  plotTop + 10,
                  tgBoundBot,
                  isAbove ? 'down' : 'up',
                );
                if (leftTry.clean) {
                  tgPos = leftTry;
                  break;
                }
              }
            }
            if (tgPos.clean || !isCompact) {
              ctx.fillStyle = pal.bgSurface;
              ctx.globalAlpha = 0.94;
              drawRoundedRect(ctx, tgPos.x, tgPos.y, tgW, 16, 5);
              ctx.fill();
              ctx.strokeStyle = pal.bull;
              ctx.globalAlpha = 0.65;
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.globalAlpha = 0.96;
              ctx.fillStyle = pal.bull;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(tgText, tgPos.x + tgW * 0.5, tgPos.y + 8);
              bubbleObstacles.push({ x: tgPos.x - 2, y: tgPos.y - 2, w: tgW + 4, h: 20 });
            }
          }
          // Planned First Partial Target (TP1) dotted guide while open & in view
          if (tp1InView && tr.tp1Px !== undefined && yTp1Raw !== null) {
            ctx.strokeStyle = pal.accent;
            ctx.globalAlpha = 0.58;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(xStart, yTp1Raw);
            ctx.lineTo(xEnd, yTp1Raw);
            ctx.stroke();
            ctx.setLineDash([]);
            const tp1Lbl = `一目标减半 ${formatPrice(tr.tp1Px, meta.digits)}`;
            const t1w = Math.ceil(ctx.measureText(tp1Lbl).width) + 10;
            const t1x = Math.min(plotLeft + plotWidth - t1w - 4, Math.max(plotLeft + 4, xEnd - t1w));
            const t1y = Math.min(plotTop + plotHeight - 22, Math.max(plotTop + 10, isLong ? yTp1Raw + 5 : yTp1Raw - 20));
            let t1pos = placer.place(t1x, t1y, t1w, 15, plotTop + 10, plotTop + plotHeight - 24, isLong ? 'down' : 'up');
            if (!t1pos.clean || Math.abs(t1pos.y - t1y) > 12) {
              for (const candX of [Math.max(plotLeft + 6, t1x - lw - 10), Math.max(plotLeft + 6, xStart + 4)]) {
                const altPos = placer.place(candX, t1y, t1w, 15, plotTop + 10, plotTop + plotHeight - 24, isLong ? 'down' : 'up');
                if (altPos.clean && Math.abs(altPos.y - t1y) <= 12) {
                  t1pos = altPos;
                  break;
                }
              }
            }
            if (t1pos.clean && Math.abs(t1pos.y - t1y) <= 16) {
              ctx.fillStyle = pal.bgCanvas;
              ctx.globalAlpha = 0.9;
              drawRoundedRect(ctx, t1pos.x, t1pos.y, t1w, 15, 4);
              ctx.fill();
              ctx.globalAlpha = 0.94;
              ctx.fillStyle = pal.accent;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(tp1Lbl, t1pos.x + t1w * 0.5, t1pos.y + 7.5);
              bubbleObstacles.push({ x: t1pos.x - 2, y: t1pos.y - 2, w: t1w + 4, h: 19 });
            }
          }
          // Trail dot
          if (trailed && tr.trailEvent && tr.trailEvent.idx >= startIdx && tr.trailEvent.idx <= endIdx) {
            const trx = indexToX(tr.trailEvent.idx);
            ctx.fillStyle = pal.accent;
            ctx.globalAlpha = 0.95;
            ctx.beginPath();
            ctx.arc(trx, ySt, 3.4, 0, Math.PI * 2);
            ctx.fill();
          }
          // Draw Live R floating pill
          ctx.fillStyle = pal.bgSurface;
          ctx.globalAlpha = 0.96;
          drawRoundedRect(ctx, lx, ly, lw, 19, 6);
          ctx.fill();
          ctx.strokeStyle = liveR >= 0 ? pal.bull : pal.bear;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = liveR >= 0 ? pal.bull : pal.bear;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(liveLbl, lx + lw * 0.5, ly + 9.5);
          ctx.restore();
        } else {
          // Closed Historical Master Trade Trajectory + Outcome Pill
          const exX = indexToX(tr.exitIdx);
          const exY = priceToY(tr.exitPx);
          ctx.save();
          ctx.strokeStyle = resCol;
          ctx.globalAlpha = isHi ? 0.92 : 0.62;
          ctx.lineWidth = isHi ? 1.8 : 1.3;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(Math.max(plotLeft, enX), enPxY);
          ctx.lineTo(Math.min(plotLeft + plotWidth, exX), exY);
          ctx.stroke();
          ctx.setLineDash([]);

          if (tr.exitIdx >= startIdx && tr.exitIdx <= endIdx) {
            if (tr.outcome === 'TARGET_HIT' && tr.targetReacted === true) {
              ctx.strokeStyle = resCol;
              ctx.globalAlpha = isHi ? 0.58 : 0.4;
              ctx.lineWidth = 1.25;
              ctx.beginPath();
              ctx.arc(exX, exY, isHi ? 8.2 : 6.8, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.fillStyle = resCol;
            ctx.globalAlpha = 0.96;
            ctx.beginPath();
            ctx.arc(exX, exY, isHi ? 4.2 : 3.2, 0, Math.PI * 2);
            ctx.fill();

            const outLbl =
              tr.outcome === 'PREMISE_EXIT'
                ? `认错 ${tr.rMult.toFixed(2)}R`
                : tr.outcome === 'STOP_LOSS'
                ? `损 ${tr.rMult.toFixed(2)}R`
                : tr.outcome === 'TARGET_HIT' && tr.targetReacted
                ? `${isLong ? '多' : '空'} ${tr.rMult >= 0 ? '+' : ''}${tr.rMult.toFixed(2)}R ✓`
                : `${isLong ? '多' : '空'} ${tr.rMult >= 0 ? '+' : ''}${tr.rMult.toFixed(2)}R`;
            ctx.font = '600 10.5px Inter, "PingFang SC", sans-serif';
            const tw = Math.ceil(ctx.measureText(outLbl).width) + 12;
            const prefAbove = isLong;
            const rawY = prefAbove ? Math.min(exY, priceToY(bars.h[tr.exitIdx])) - 24 : Math.max(exY, priceToY(bars.l[tr.exitIdx])) + 8;
            const pos = placer.place(
              Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - tw - 4, exX - tw * 0.5)),
              rawY,
              tw,
              19,
              plotTop + 10,
              plotTop + plotHeight - 54,
              prefAbove ? 'up' : 'down',
            );
            if (!pos.clean) placer.reserve(pos.x, pos.y, tw, 19);
            bubbleObstacles.push({ x: pos.x - 4, y: pos.y - 4, w: tw + 8, h: 27 });
            ctx.fillStyle = pal.bgSurface;
            ctx.globalAlpha = 0.95;
            drawRoundedRect(ctx, pos.x, pos.y, tw, 19, 6);
            ctx.fill();
            ctx.strokeStyle = resCol;
            ctx.globalAlpha = isHi ? 1 : 0.72;
            ctx.lineWidth = isHi ? 1.5 : 1.1;
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.fillStyle = resCol;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(outLbl, pos.x + tw * 0.5, pos.y + 9.5);

            hotspots.push({
              id: hsId,
              kind: 'MASTER_TRADE',
              priority: 12,
              x: pos.x,
              y: pos.y,
              w: tw,
              h: 19,
              anchorX: exX,
              anchorY: exY,
              tone: isWin ? 'bull' : 'bear',
              shortTitle: `${tr.setupLabel} (${outLbl})`,
              masterTrade: tr,
            });
          }
          ctx.restore();
        }

        // Safe Pyramid Add-on Marker (strictly causal: visible once addOnEvent.idx <= confirmedCutoffFore)
        if (addedOn && tr.addOnEvent && tr.addOnEvent.idx >= startIdx && tr.addOnEvent.idx <= endIdx) {
          const ax = indexToX(tr.addOnEvent.idx);
          const ay = isLong ? priceToY(bars.l[tr.addOnEvent.idx]) + 10 : priceToY(bars.h[tr.addOnEvent.idx]) - 10;
          ctx.save();
          ctx.fillStyle = pal.bgSurface;
          ctx.strokeStyle = tradeCol;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          if (isLong) {
            ctx.moveTo(ax, ay - 4.5);
            ctx.lineTo(ax - 5.5, ay + 5);
            ctx.lineTo(ax + 5.5, ay + 5);
          } else {
            ctx.moveTo(ax, ay + 4.5);
            ctx.lineTo(ax - 5.5, ay - 5);
            ctx.lineTo(ax + 5.5, ay - 5);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.font = '600 10px Inter, "PingFang SC", sans-serif';
          const aoLbl = '滚仓 +0.5';
          const aow = Math.ceil(ctx.measureText(aoLbl).width) + 10;
          const aopos = placer.place(
            Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - aow - 6, ax - aow * 0.5)),
            isLong ? ay + 8 : ay - 24,
            aow,
            17,
            plotTop + 10,
            plotTop + plotHeight - 54,
            isLong ? 'down' : 'up',
          );
          if (aopos.clean) {
            bubbleObstacles.push({ x: aopos.x - 2, y: aopos.y - 2, w: aow + 4, h: 21 });
            ctx.fillStyle = pal.bgSurface;
            ctx.globalAlpha = 0.94;
            drawRoundedRect(ctx, aopos.x, aopos.y, aow, 17, 5);
            ctx.fill();
            ctx.strokeStyle = tradeCol;
            ctx.globalAlpha = 0.85;
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.fillStyle = tradeCol;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(aoLbl, aopos.x + aow * 0.5, aopos.y + 8.5);
            hotspots.push({
              id: `${hsId}_ao`,
              kind: 'MASTER_TRADE',
              priority: 11,
              x: aopos.x,
              y: aopos.y,
              w: aow,
              h: 17,
              anchorX: ax,
              anchorY: ay,
              tone: isLong ? 'bull' : 'bear',
              shortTitle: `顺势滚仓 (${formatPrice(tr.addOnEvent.price, meta.digits)})`,
              masterTrade: tr,
            });
          }
          ctx.restore();
        }

        // Planned Scale-Out Marker (strictly causal: visible once scaleOutEvent.idx <= confirmedCutoffFore)
        if (scaledOut && tr.scaleOutEvent && tr.scaleOutEvent.idx >= startIdx && tr.scaleOutEvent.idx <= endIdx) {
          const sox = indexToX(tr.scaleOutEvent.idx);
          const soy = priceToY(tr.scaleOutEvent.price);
          ctx.save();
          ctx.fillStyle = pal.bgSurface;
          ctx.strokeStyle = pal.bull;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sox, soy - 4.8);
          ctx.lineTo(sox + 4.8, soy);
          ctx.lineTo(sox, soy + 4.8);
          ctx.lineTo(sox - 4.8, soy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.font = '600 10px Inter, "PingFang SC", sans-serif';
          const soLbl = `平${tr.scaleOutEvent.pct}% +${tr.scaleOutEvent.lockedR.toFixed(2)}R`;
          const sow = Math.ceil(ctx.measureText(soLbl).width) + 10;
          const prefUp = isLong;
          const rawSoY = prefUp
            ? Math.min(soy, priceToY(bars.h[tr.scaleOutEvent.idx])) - 22
            : Math.max(soy, priceToY(bars.l[tr.scaleOutEvent.idx])) + 7;
          const sopos = placer.place(
            Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - sow - 6, sox - sow * 0.5)),
            rawSoY,
            sow,
            17,
            plotTop + 10,
            plotTop + plotHeight - 54,
            prefUp ? 'up' : 'down',
          );
          if (sopos.clean) {
            bubbleObstacles.push({ x: sopos.x - 2, y: sopos.y - 2, w: sow + 4, h: 21 });
            ctx.fillStyle = pal.bgSurface;
            ctx.globalAlpha = 0.94;
            drawRoundedRect(ctx, sopos.x, sopos.y, sow, 17, 5);
            ctx.fill();
            ctx.strokeStyle = pal.bull;
            ctx.globalAlpha = 0.8;
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.fillStyle = pal.bull;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(soLbl, sopos.x + sow * 0.5, sopos.y + 8.5);
            hotspots.push({
              id: `${hsId}_so`,
              kind: 'MASTER_TRADE',
              priority: 11,
              x: sopos.x,
              y: sopos.y,
              w: sow,
              h: 17,
              anchorX: sox,
              anchorY: soy,
              tone: 'bull',
              shortTitle: `分批止盈 (${soLbl})`,
              masterTrade: tr,
            });
          }
          ctx.restore();
        }
      }

      // 7.0b Master Skipped Traps ("按住手跳过") — routed via placer so it NEVER clips Focus Zone title or pills!
      for (const sk of msFore.visibleSkipped) {
        if (sk.signalIdx < startIdx || sk.signalIdx > endIdx) continue;
        const sxRaw = indexToX(sk.signalIdx);
        const isLong = sk.side > 0;
        const syRaw = isLong ? priceToY(bars.l[sk.signalIdx]) + 11 : priceToY(bars.h[sk.signalIdx]) - 11;
        const hsId = `mskip_${sk.id}`;
        const isHi = opts.highlightedHotspotId === hsId || msFore.activeSkipped?.note.id === sk.id;
        const r = isHi ? 7 : 5.5;
        const skPos = placer.place(
          Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - 20, sxRaw - 8)),
          syRaw - 8,
          16,
          16,
          plotTop + 10,
          plotTop + plotHeight - (isCompact ? 20 : 64),
          isLong ? 'down' : 'up',
        );
        const sx = skPos.x + 8;
        const sy = skPos.y + 8;
        if (!skPos.clean) placer.reserve(skPos.x, skPos.y, 16, 16);
        bubbleObstacles.push({ x: sx - 12, y: sy - 12, w: 24, h: 24 });

        ctx.save();
        ctx.fillStyle = pal.bgSurface;
        ctx.strokeStyle = pal.accent;
        ctx.globalAlpha = isHi ? 0.96 : 0.68;
        ctx.lineWidth = isHi ? 1.5 : 1.1;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.accent;
        ctx.font = '600 8.5px Inter, "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('休', sx, sy + 0.5);
        ctx.restore();

        hotspots.push({
          id: hsId,
          kind: 'MASTER_SKIP',
          priority: 9,
          x: sx - 9,
          y: sy - 9,
          w: 18,
          h: 18,
          anchorX: sx,
          anchorY: sy,
          tone: 'accent',
          shortTitle: `大师观望 · ${sk.reasonTag}`,
          masterSkip: sk,
        });
      }
    }

    // 7a0. Foreground Day Magnet & Measured Move Pills (after candlesticks + Master overlays so zero collisions!)
    if (deferredMagnetLabels.length > 0) {
      ctx.save();
      ctx.font = '600 10.5px Inter, "PingFang SC", sans-serif';
      for (const ml of deferredMagnetLabels) {
        const lw = Math.ceil(ctx.measureText(ml.lbl).width) + 10;
        const pos = placer.place(ml.x ?? plotLeft + 6, ml.y - 16, lw, 15, plotTop + 12, plotTop + plotHeight - 24, 'up');
        if (!pos.clean) continue;
        ctx.fillStyle = pal.bgCanvas;
        ctx.globalAlpha = 0.88;
        drawRoundedRect(ctx, pos.x, pos.y, lw, 15, 4);
        ctx.fill();
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = ml.col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ml.lbl, pos.x + lw * 0.5, pos.y + 7.5);
        bubbleObstacles.push({ x: pos.x - 2, y: pos.y - 2, w: lw + 4, h: 19 });
      }
      ctx.restore();
    }
    if (deferredMmLabels.length > 0) {
      ctx.save();
      ctx.font = '600 10.5px Inter, "PingFang SC", sans-serif';
      for (const mml of deferredMmLabels) {
        const mmW = Math.ceil(ctx.measureText(mml.text).width) + 10;
        const rawX = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - mmW - 4, mml.x2 - mmW));
        const pos = placer.place(rawX, mml.yT - 17, mmW, 15, plotTop + 12, plotTop + plotHeight - 24, 'up');
        if (!pos.clean) continue;
        ctx.fillStyle = pal.bgCanvas;
        ctx.globalAlpha = 0.9;
        drawRoundedRect(ctx, pos.x, pos.y, mmW, 15, 4);
        ctx.fill();
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = mml.col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mml.text, pos.x + mmW * 0.5, pos.y + 7.5);
        bubbleObstacles.push({ x: pos.x - 2, y: pos.y - 2, w: mmW + 4, h: 19 });
        hotspots.push({
          id: mml.hsId,
          kind: 'MM',
          priority: 4,
          x: pos.x,
          y: pos.y,
          w: mmW,
          h: 16,
          anchorX: pos.x + mmW * 0.5,
          anchorY: mml.yT,
          tone: mml.mm.side > 0 ? 'bull' : 'bear',
          shortTitle: '等距运动目标 MM',
          mm: mml.mm,
        });
      }
      ctx.restore();
    }

    // 7a. Causal Swing Tags (HH/HL/LH/LL/DT/DB) — suppressed in Pure Naked-K mode
    if (!isPureNaked && effectiveRealm >= 4) {
      ctx.font = '600 10.5px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const sw of snap.visibleSwings.slice(-8)) {
        if (sw.barIdx < startIdx || sw.barIdx > endIdx) continue;
        const x = indexToX(sw.barIdx);
        const rawY = sw.isHigh ? priceToY(sw.price) - 18 : priceToY(sw.price) + 18;
        const tw = ctx.measureText(sw.tag).width + 8;
        const clampedX = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - tw - 4, x - tw * 0.5));
        const pos = placer.place(clampedX, rawY - 8, tw, 16, plotTop + 8, plotTop + plotHeight - 54, sw.isHigh ? 'up' : 'down');
        if (!pos.clean) continue;
        const col = sw.tag === 'DT' || sw.tag === 'DB' ? pal.accent : sw.isHigh ? pal.bear : pal.bull;

        ctx.fillStyle = pal.bgSurface;
        ctx.globalAlpha = 0.88;
        drawRoundedRect(ctx, pos.x, pos.y, tw, 16, 4);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        ctx.fillText(sw.tag, pos.x + tw * 0.5, pos.y + 8);

        hotspots.push({
          id: `sw_${sw.barIdx}_${sw.tag}`,
          kind: 'SWING',
          priority: 5,
          x: pos.x,
          y: pos.y,
          w: tw,
          h: 16,
          anchorX: x,
          anchorY: priceToY(sw.price),
          tone: sw.tag === 'DT' || sw.tag === 'DB' ? 'accent' : sw.isHigh ? 'bear' : 'bull',
          shortTitle: sw.tag,
          swing: sw,
        });
      }
    }

    // 7b. Confirmed PA & ICT Events (suppressed in Pure Naked-K except active ICT lens, and suppressed within ±2 bars of Master trade entry/exit even in full overlay mode!)
    ctx.font = '600 11px Inter, "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const maxPills = isCompact ? 5 : 9;
    const inViewEvents = snap.visibleEvents.filter((e) => e.barIdx >= startIdx && e.barIdx <= endIdx);
    const ictCandidates = opts.ictLensEnabled
      ? inViewEvents.filter((e) => e.realm === 5).slice(-3).reverse()
      : [];
    const ictIds = new Set(ictCandidates.map((e) => e.id));
    const isNearMasterTrade = (bIdx: number): boolean => {
      if (opts.blindMode) return false;
      for (const tr of msFore.visibleTrades) {
        if (msFore.activeTrade && tr.id === msFore.activeTrade.trade.id && Math.abs(bIdx - tr.signalIdx) <= 2) {
          return true;
        }
        if (confirmedCutoffFore >= tr.entryIdx && Math.abs(bIdx - tr.entryIdx) <= 2) {
          return true;
        }
        if (confirmedCutoffFore >= tr.exitIdx && Math.abs(bIdx - tr.exitIdx) <= 2) {
          return true;
        }
      }
      return false;
    };
    const paCandidates = isPureNaked
      ? []
      : inViewEvents
          .filter((e) => !ictIds.has(e.id) && !isNearMasterTrade(e.barIdx))
          .slice(-14)
          .reverse();
    // Always prioritize active ICT pills first when ICT lens is ON so users get immediate purple visual feedback
    const candidates = [...ictCandidates, ...paCandidates];

    let drawnPills = 0;
    for (const ev of candidates) {
      if (drawnPills >= maxPills) break;
      const x = indexToX(ev.barIdx);
      if (x < plotLeft + 10 || x > plotLeft + plotWidth - 8) continue;
      const isAbove = ev.anchor === 'above';
      const anchorY = priceToY(isAbove ? bars.h[ev.barIdx] : bars.l[ev.barIdx]);
      const isCurrent = ev.confirmIdx === snap.cursorIdx;
      const hsId = `ev_${ev.id}`;
      const isHi = opts.highlightedHotspotId === hsId || isCurrent;

      const tone: PAChartHotspot['tone'] =
        ev.realm === 5 ? 'ict' : ev.side > 0 ? 'bull' : ev.side < 0 ? 'bear' : 'accent';
      const col =
        tone === 'ict' ? pal.ict : tone === 'bull' ? pal.bull : tone === 'bear' ? pal.bear : pal.accent;

      const labelText = ev.shortLabel;
      const tw = Math.ceil(ctx.measureText(labelText).width) + 12;
      const th = 20;
      const desiredY = isAbove ? anchorY - 30 : anchorY + 12;
      const bottomMargin = isCompact ? 16 : 64;
      const pos = placer.place(
        Math.max(plotLeft + 2, Math.min(plotLeft + plotWidth - tw - 2, x - tw * 0.5)),
        desiredY,
        tw,
        th,
        plotTop + 10,
        plotTop + plotHeight - th - bottomMargin,
        isAbove ? 'up' : 'down',
      );
      if (!pos.clean) continue;
      drawnPills++;

      ctx.save();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, anchorY + (isAbove ? -4 : 4), isHi ? 3.2 : 2.3, 0, Math.PI * 2);
      ctx.fill();

      const pillCenterY = pos.y + th * 0.5;
      if (Math.abs(pillCenterY - anchorY) > 26) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.38;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(x, anchorY + (isAbove ? -5 : 5));
        ctx.lineTo(pos.x + tw * 0.5, pillCenterY < anchorY ? pos.y + th : pos.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = pal.bgSurface;
      ctx.globalAlpha = isHi ? 0.96 : 0.9;
      drawRoundedRect(ctx, pos.x, pos.y, tw, th, 6);
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.globalAlpha = isHi ? 0.95 : 0.6;
      ctx.lineWidth = isHi ? 1.4 : 1;
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = isHi ? pal.inkPrimary : col;
      ctx.fillText(labelText, pos.x + tw * 0.5, pos.y + th * 0.5 + 0.5);
      ctx.restore();

      bubbleObstacles.push({ x: pos.x - 4, y: pos.y - 4, w: tw + 8, h: th + 8 });

      hotspots.push({
        id: hsId,
        kind: 'EVENT',
        priority: isCurrent ? 10 : 8,
        x: pos.x,
        y: pos.y,
        w: tw,
        h: th,
        anchorX: x,
        anchorY,
        tone,
        shortTitle: labelText,
        event: ev,
      });
    }
  }

  // 7c. User Interactive Sketch Overlay (Hand-Drawn Trendlines, Horizontal Magnets, Measured Move Rulers)
  const allSketches = opts.draftSketch ? [...(opts.sketches ?? []), opts.draftSketch] : (opts.sketches ?? []);
  if (allSketches.length > 0) {
    ctx.save();
    for (const sk of allSketches) {
      const isDraft = opts.draftSketch && sk.id === opts.draftSketch.id;
      ctx.strokeStyle = pal.accent;
      ctx.fillStyle = pal.accent;
      ctx.lineWidth = isDraft ? 1.5 : 1.75;
      ctx.globalAlpha = isDraft ? 0.72 : 0.94;

      if (sk.kind === 'hline') {
        const y = Math.floor(priceToY(sk.price)) + 0.5;
        if (y >= plotTop && y <= plotTop + plotHeight) {
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(plotLeft, y);
          ctx.lineTo(plotLeft + plotWidth, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = '600 10.5px Inter, sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`手绘位 ${formatPrice(sk.price, meta.digits)}`, plotLeft + plotWidth - 8, y - 3);
        }
      } else if (sk.kind === 'trendline') {
        const x1 = indexToX(sk.bar1);
        const y1 = priceToY(sk.price1);
        const x2 = indexToX(sk.bar2);
        const y2 = priceToY(sk.price2);
        ctx.setLineDash(isDraft ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        if (Math.abs(x2 - x1) > 6) {
          const dx = x2 - x1;
          const dy = y2 - y1;
          ctx.globalAlpha = 0.42;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 + dx * 0.65, y2 + dy * 0.65);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(x1, y1, 3.2, 0, Math.PI * 2);
        ctx.arc(x2, y2, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (sk.kind === 'mm') {
        const x1 = indexToX(sk.bar1);
        const y1 = priceToY(sk.price1);
        const x2 = indexToX(sk.bar2);
        const y2 = priceToY(sk.price2);
        const delta = sk.price2 - sk.price1;
        const projPrice = sk.price2 + delta;
        const midPrice = sk.price1 + delta * 0.5;
        const yProj = priceToY(projPrice);
        const yMid = priceToY(midPrice);
        const xRight = Math.min(plotLeft + plotWidth - 6, Math.max(x1, x2) + barSpacing * 12);

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.globalAlpha = 0.4;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(Math.min(x1, x2), yMid);
        ctx.lineTo(xRight, yMid);
        ctx.stroke();
        ctx.globalAlpha = isDraft ? 0.72 : 0.92;
        ctx.setLineDash([6, 3]);
        ctx.beginPath();
        ctx.moveTo(x2, yProj);
        ctx.lineTo(xRight, yProj);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2, yProj);
        ctx.stroke();
        ctx.globalAlpha = 0.96;
        ctx.font = '600 10.5px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = delta >= 0 ? 'bottom' : 'top';
        ctx.fillText(
          `手绘 MM ${delta >= 0 ? '↑' : '↓'} ${formatPrice(projPrice, meta.digits)}`,
          xRight,
          delta >= 0 ? yProj - 3 : yProj + 4,
        );
      }
    }
    ctx.restore();
  }

  // 7d. Real-Time 5-Bar Intuition Pulse Pin (pure probability calibration, zero PnL!)
  if (opts.intuitionPin && opts.intuitionPin.bundleId === meta.id) {
    const pin = opts.intuitionPin;
    if (pin.anchorBarIdx >= startIdx - 5 && pin.anchorBarIdx <= endIdx) {
      const ax = indexToX(pin.anchorBarIdx);
      const ay = priceToY(pin.anchorPrice);
      const tx = indexToX(Math.min(snap.cursorIdx, pin.targetBarIdx));
      const pinCol =
        pin.status === 'ALIGNED'
          ? pal.bull
          : pin.status === 'MISALIGNED'
          ? pal.bear
          : pin.vote === 'LONG'
          ? pal.bull
          : pin.vote === 'SHORT'
          ? pal.bear
          : pal.accent;
      ctx.save();
      ctx.strokeStyle = pinCol;
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(ax, plotTop + 8);
      ctx.lineTo(ax, plotTop + plotHeight - 10);
      ctx.stroke();
      if (tx > ax + 2) {
        ctx.globalAlpha = 0.72;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tx, ay);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.98;
      ctx.fillStyle = pinCol;
      ctx.beginPath();
      ctx.moveTo(ax, ay - 6);
      ctx.lineTo(ax + 6, ay);
      ctx.lineTo(ax, ay + 6);
      ctx.lineTo(ax - 6, ay);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.bgCanvas;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const voteLbl =
        pin.status === 'ALIGNED'
          ? '直觉同频 ✓'
          : pin.status === 'MISALIGNED'
          ? '盘面校准'
          : pin.vote === 'LONG'
          ? '直觉·多 → 验证中'
          : pin.vote === 'SHORT'
          ? '直觉·空 → 验证中'
          : '直觉·观望 → 验证中';
      ctx.font = '600 10.5px Inter, "PingFang SC", sans-serif';
      const tw = ctx.measureText(voteLbl).width + 12;
      const bx = Math.max(plotLeft + 4, Math.min(plotLeft + plotWidth - tw - 4, ax - tw * 0.5));
      const by = plotTop + 6;
      ctx.fillStyle = pal.bgSurface;
      drawRoundedRect(ctx, bx, by, tw, 20, 6);
      ctx.fill();
      ctx.strokeStyle = pinCol;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = pinCol;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(voteLbl, bx + tw * 0.5, by + 10.5);
      ctx.restore();
    }
  }

  ctx.restore(); // end plot clip

  // 8. Current Live Price Line + Right Axis Pill
  const liveY = priceToY(liveBar.c);
  if (liveY >= plotTop && liveY <= plotTop + plotHeight) {
    const liveCol = liveBar.c >= liveBar.o ? pal.bull : pal.bear;
    ctx.save();
    ctx.strokeStyle = liveCol;
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, Math.floor(liveY) + 0.5);
    ctx.lineTo(plotLeft + plotWidth, Math.floor(liveY) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = 1;
    ctx.fillStyle = liveCol;
    drawRoundedRect(ctx, plotLeft + plotWidth + 3, liveY - 10, priceAxisWidth - 6, 20, 5);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 11.5px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatPrice(liveBar.c, meta.digits), plotLeft + plotWidth + priceAxisWidth * 0.5, liveY + 0.5);
    ctx.restore();
  }

  // 9. Bottom Time Axis
  ctx.font = '500 11px Inter, -apple-system, sans-serif';
  ctx.fillStyle = pal.inkMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tickEvery = Math.max(6, Math.round(92 / barSpacing));
  for (let i = startIdx; i <= endIdx; i++) {
    if (i % tickEvery !== 0) continue;
    const x = indexToX(i);
    if (x < plotLeft + 34 || x > plotLeft + plotWidth - 34) continue;
    const lbl = opts.blindMode ? `#${i}` : formatAxisTime(bars.t[i], meta.timeframe);
    ctx.fillText(lbl, x, H - timeAxisHeight * 0.5 + 1);
  }

  // 10. Crisp Interactive Crosshair + Bar X-Ray Microscope Computation
  let hoveredBar: HoveredBarXRay | null = null;
  if (opts.crosshair.active) {
    const cx = opts.crosshair.x;
    const cy = opts.crosshair.y;
    if (cx >= plotLeft && cx <= plotLeft + plotWidth && cy >= plotTop && cy <= plotTop + plotHeight) {
      const rawIdx = Math.round(endFloat - (rightAnchorX - cx) / barSpacing);
      if (rawIdx >= startIdx && rawIdx <= endIdx) {
        const isLiveHovered = rawIdx === snap.cursorIdx;
        const bo = isLiveHovered ? liveBar.o : bars.o[rawIdx];
        const bh = isLiveHovered ? liveBar.h : bars.h[rawIdx];
        const bl = isLiveHovered ? liveBar.l : bars.l[rawIdx];
        const bc = isLiveHovered ? liveBar.c : bars.c[rawIdx];
        const rng = Math.max(1e-9, bh - bl);
        const body = Math.abs(bc - bo);
        const bodyPct = Math.round((body / rng) * 100);
        const closePosPct = Math.round(((bc - bl) / rng) * 100);
        const atr = Math.max(1e-9, bars.atr[rawIdx] || rng);
        const rangeAtr = Number((rng / atr).toFixed(2));
        const e20 = bars.ema20[rawIdx];
        const emaRel: HoveredBarXRay['emaRel'] =
          bl > e20 ? 'EMA上方' : bh < e20 ? 'EMA下方' : '贴近EMA';
        const isBull = bc >= bo;
        const bk = bars.barKind[rawIdx];
        let verdict = '';
        if (bk === 4) verdict = '连续内包 (ii) · 突破蓄势模式';
        else if (bk === 5) verdict = '内-外-内 (ioi) · 压缩突破口';
        else if (bk === 6 && isBull && bodyPct >= 55 && closePosPct >= 75)
          verdict = `外包强阳趋势 K · 单根洗盘后多方控盘（约 ${rangeAtr} 倍均幅）`;
        else if (bk === 6 && !isBull && bodyPct >= 55 && closePosPct <= 25)
          verdict = `外包强阴趋势 K · 单根洗盘后空方主导（约 ${rangeAtr} 倍均幅）`;
        else if (bk === 6) verdict = `双边外包 K 线 · 单根双边洗盘（约 ${rangeAtr} 倍均幅）`;
        else if (bodyPct <= 25 || bk === 2) verdict = '十字星 · 单根微型震荡平衡';
        else if (isBull && closePosPct >= 75 && bodyPct >= 55)
          verdict = bk === 3 ? '内包强阳 K · 买盘蓄力推高' : '强多头趋势 K · 买方急迫控盘';
        else if (!isBull && closePosPct <= 25 && bodyPct >= 55)
          verdict = bk === 3 ? '内包强阴 K · 卖盘蓄力压低' : '强空头趋势 K · 卖方压制主导';
        else if (bk === 3) verdict = '内包 K 线 (i) · 短期平衡停顿';
        else if (isBull && closePosPct >= 62 && (Math.min(bo, bc) - bl) / rng >= 0.35)
          verdict = '长下影多头拒斥 · 下方买盘托举';
        else if (!isBull && closePosPct <= 38 && (bh - Math.max(bo, bc)) / rng >= 0.35)
          verdict = '长上影空头拒斥 · 上方抛压显露';
        else verdict = isBull ? '温和阳线 · 偏多但伴随双边博弈' : '温和阴线 · 偏空但仍有买盘抵抗';

        hoveredBar = {
          barIdx: rawIdx,
          o: bo,
          h: bh,
          l: bl,
          c: bc,
          isBull,
          bodyPct,
          closePosPct,
          rangeAtr,
          emaRel,
          verdict,
        };
      }

      const snappedBarIdx = hoveredBar ? hoveredBar.barIdx : null;
      const lineX = snappedBarIdx !== null ? indexToX(snappedBarIdx) : cx;

      ctx.save();
      ctx.strokeStyle = pal.crosshair;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(Math.floor(lineX) + 0.5, plotTop);
      ctx.lineTo(Math.floor(lineX) + 0.5, plotTop + plotHeight);
      ctx.moveTo(plotLeft, Math.floor(cy) + 0.5);
      ctx.lineTo(plotLeft + plotWidth, Math.floor(cy) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Right-axis price pill
      const hoverPrice = targetMax - ((cy - plotTop) / plotHeight) * priceSpan;
      ctx.fillStyle = pal.inkPrimary;
      drawRoundedRect(ctx, plotLeft + plotWidth + 3, cy - 10, priceAxisWidth - 6, 20, 5);
      ctx.fill();

      ctx.fillStyle = pal.bgCanvas;
      ctx.font = '600 11px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatPrice(hoverPrice, meta.digits), plotLeft + plotWidth + priceAxisWidth * 0.5, cy + 0.5);

      // Bottom-axis time pill (exact bar timestamp or #barIdx in blind mode)
      const timeIdx = snappedBarIdx ?? Math.max(startIdx, Math.min(endIdx, rawIdx));
      if (timeIdx >= 0 && timeIdx < bars.t.length) {
        const timeLbl = opts.blindMode ? `#${timeIdx}` : formatAxisTime(bars.t[timeIdx], meta.timeframe);
        ctx.font = '600 11px Inter, -apple-system, sans-serif';
        const tw = Math.ceil(ctx.measureText(timeLbl).width) + 14;
        const tx = Math.max(plotLeft + 2, Math.min(plotLeft + plotWidth - tw - 2, lineX - tw * 0.5));
        const ty = H - timeAxisHeight + 2;
        ctx.fillStyle = pal.inkPrimary;
        drawRoundedRect(ctx, tx, ty, tw, timeAxisHeight - 4, 5);
        ctx.fill();

        ctx.fillStyle = pal.bgCanvas;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(timeLbl, tx + tw * 0.5, ty + (timeAxisHeight - 4) * 0.5 + 0.5);
      }
      ctx.restore();
    }
  }

  ctx.restore();

  return { viewport: vp, hotspots, bubbleObstacles, liveBar, hoveredBar };
}
