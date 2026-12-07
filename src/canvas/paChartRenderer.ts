import type { PAMarketBundle, PARealm, ThemeId, TimeframeCode } from '../types/schema';
import type { CausalPAFrameSnapshot } from '../engine/replayController';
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
    for (let k = 1; k <= 6; k++) {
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

  const priceAxisWidth = isCompact ? 64 : 74;
  const timeAxisHeight = 24;
  const plotLeft = 8;
  const plotTop = isCompact ? 38 : 42;
  const plotWidth = Math.max(60, W - plotLeft - priceAxisWidth);
  const plotHeight = Math.max(60, H - plotTop - timeAxisHeight);

  const rightFutureGapBars = isCompact ? 3.5 : 6.5;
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
  const placer = new LabelPlacer();

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Background
  ctx.fillStyle = pal.bgCanvas;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Market Cycle background strips (Realm >= 2, hidden during quiz mask!)
  if (opts.showOverlays && !opts.quizMaskActive && effectiveRealm >= 2) {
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

  // 3. Horizontal price grid + right axis ticks
  const step = computeNicePriceStep(priceSpan, isCompact ? 5 : 7);
  const firstTick = Math.ceil(targetMin / step) * step;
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

    ctx.fillStyle = pal.inkMuted;
    ctx.fillText(formatPrice(p, meta.digits), plotLeft + plotWidth + 8, y);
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

  // 4. Underlay Structures (FVGs/Measuring Gaps, Day Magnets, Trendlines, Measured Moves)
  if (opts.showOverlays && !opts.quizMaskActive) {
    const cursorRightX = indexToX(snap.cursorIdx) + barSpacing * 1.4;

    // 4a. Brooks Measuring Gaps & ICT FVGs
    const confirmedCutoff = snap.barSettled ? snap.cursorIdx : Math.max(0, snap.cursorIdx - 1);
    for (const z of snap.activeFvgs) {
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
        ctx.setLineDash([]);
        ctx.globalAlpha = isMitigated ? 0.72 : 0.88;
        ctx.fillStyle = baseColor;
        ctx.font = '600 10px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(z.isMeasuringGap ? '缺口/FVG' : isMitigated ? 'FVG(已回补)' : 'FVG', x2 - 4, yMid);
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

    // 4b. Day Magnets (PDH / PDL / Day Open) — Realm >= 4
    if (snap.todayMagnet && effectiveRealm >= 4) {
      const isLight = theme === 'gallery' || theme === 'paper';
      const openCol = isLight ? '#8C5A08' : pal.accent;
      const mLines: [number, string, string][] = [
        [snap.todayMagnet.pdh, 'PDH 昨高', pal.bear],
        [snap.todayMagnet.pdl, 'PDL 昨低', pal.bull],
        [snap.todayMagnet.dayOpen, '今开', openCol],
      ];
      ctx.save();
      ctx.font = '600 11px Inter, sans-serif';
      for (const [px, lbl, col] of mLines) {
        const y = priceToY(px);
        if (y < plotTop + 18 || y > plotTop + plotHeight - 14) continue;
        ctx.strokeStyle = col;
        ctx.globalAlpha = isLight ? 0.48 : 0.36;
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(plotLeft, Math.floor(y) + 0.5);
        ctx.lineTo(plotLeft + plotWidth, Math.floor(y) + 0.5);
        ctx.stroke();

        ctx.globalAlpha = isLight ? 0.92 : 0.78;
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.fillText(lbl, plotLeft + 6, y - 8);
      }
      ctx.restore();
    }

    // 4c. Auto Trendlines — Realm >= 4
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

    // 4d. Measured Move Projections — Realm >= 4
    for (const mm of snap.activeMeasuredMoves) {
      const yT = priceToY(mm.targetPx);
      if (yT < plotTop + 26 || yT > plotTop + plotHeight - 24) continue;
      const x1 = Math.max(plotLeft, indexToX(mm.cIdx));
      const x2 = Math.min(plotLeft + plotWidth - 4, cursorRightX + barSpacing * 2);
      if (x2 <= x1 + 10) continue;
      const col = mm.side > 0 ? pal.bull : pal.bear;
      const hsId = `mm_${mm.id}`;

      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, Math.floor(yT) + 0.5);
      ctx.lineTo(x2, Math.floor(yT) + 0.5);
      ctx.stroke();

      ctx.font = '600 11px Inter, sans-serif';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.9;
      ctx.textAlign = 'right';
      const mmText = `MM ${mm.side > 0 ? '↑' : '↓'} ${formatPrice(mm.targetPx, meta.digits)}`;
      const mmW = Math.ceil(ctx.measureText(mmText).width) + 8;
      ctx.fillText(mmText, x2, yT - 8);
      ctx.restore();

      placer.reserve(x2 - mmW, yT - 17, mmW + 2, 18);

      hotspots.push({
        id: hsId,
        kind: 'MM',
        priority: 4,
        x: x2 - mmW,
        y: yT - 17,
        w: mmW,
        h: 20,
        anchorX: x2 - 40,
        anchorY: yT,
        tone: mm.side > 0 ? 'bull' : 'bear',
        shortTitle: '等距运动目标 MM',
        mm,
      });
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
        ctx.fillStyle = color;
        ctx.globalAlpha = Math.min(1, alpha + 0.08);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const lx = Math.min(plotLeft + plotWidth - 28, lastX + Math.max(10, candleWidth * 0.95));
        ctx.fillText(endLabel, lx, lastY);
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

  // 7. Foreground PA / ICT Event Markers & Swings (STRICTLY MASKED during unanswered blind quiz!)
  if (opts.showOverlays && !opts.quizMaskActive) {
    // 7a. Causal Swing Tags (HH/HL/LH/LL/DT/DB)
    if (effectiveRealm >= 4) {
      ctx.font = '600 10.5px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const sw of snap.visibleSwings.slice(-8)) {
        if (sw.barIdx < startIdx || sw.barIdx > endIdx) continue;
        const x = indexToX(sw.barIdx);
        const rawY = sw.isHigh ? priceToY(sw.price) - 18 : priceToY(sw.price) + 18;
        const tw = ctx.measureText(sw.tag).width + 8;
        const pos = placer.place(x - tw * 0.5, rawY - 8, tw, 16, plotTop + 8, plotTop + plotHeight - 54, sw.isHigh ? 'up' : 'down');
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

    // 7b. Confirmed PA & ICT Events (zero candle/pill/MM overlap — skips crowded duplicates cleanly!)
    ctx.font = '600 11px Inter, "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const maxPills = isCompact ? 5 : 9;
    const inViewEvents = snap.visibleEvents.filter((e) => e.barIdx >= startIdx && e.barIdx <= endIdx);
    const ictCandidates = opts.ictLensEnabled
      ? inViewEvents.filter((e) => e.realm === 5).slice(-3).reverse()
      : [];
    const ictIds = new Set(ictCandidates.map((e) => e.id));
    const paCandidates = inViewEvents
      .filter((e) => !ictIds.has(e.id))
      .slice(-14)
      .reverse();
    // Always prioritize active ICT pills first when ICT lens is ON so users get immediate purple visual feedback
    const candidates = [...ictCandidates, ...paCandidates];

    let drawnPills = 0;
    for (const ev of candidates) {
      if (drawnPills >= maxPills) break;
      const x = indexToX(ev.barIdx);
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
      if (!pos.clean && !isCurrent) continue;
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
          verdict = `外包强阳趋势 K · 单根洗盘后多方控盘 (${rangeAtr}×ATR)`;
        else if (bk === 6 && !isBull && bodyPct >= 55 && closePosPct <= 25)
          verdict = `外包强阴趋势 K · 单根洗盘后空方主导 (${rangeAtr}×ATR)`;
        else if (bk === 6) verdict = `双边外包 K 线 · 单根双边洗盘 (${rangeAtr}×ATR)`;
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

  return { viewport: vp, hotspots, liveBar, hoveredBar };
}
