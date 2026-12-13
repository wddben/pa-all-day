import { formatPrice } from '../engine/commentaryComposer';
import type { CausalHtfBar, CausalHtfSeries, HtfTargetCode } from '../engine/multiTimeframe';
import type { ThemeId } from '../types/schema';
import { computeNicePriceStep, drawRoundedRect, readPAChartPalette } from './paChartRenderer';
import type { CrosshairState } from './touchController';

export interface HtfHoveredBar {
  htfIdx: number;
  o: number;
  h: number;
  l: number;
  c: number;
  isBull: boolean;
  bodyPct: number;
  upperWickPct: number;
  lowerWickPct: number;
  isForming: boolean;
  constituentCount: number;
  expectedCount: number;
  emaRel: 'EMA上方' | '贴近EMA' | 'EMA下方';
}

export interface HtfChartRenderOptions {
  series: CausalHtfSeries;
  theme: ThemeId;
  digits: number;
  showEma20: boolean;
  blindMode: boolean;
  todayMagnet?: { pdh: number; pdl: number; dayOpen: number } | null;
  syncPrice?: number | null;
  crosshair: CrosshairState;
}

export interface HtfChartRenderResult {
  hoveredBar: HtfHoveredBar | null;
  hoveredPrice: number | null;
}

function formatHtfAxisTime(tsSec: number, code: HtfTargetCode): string {
  const d = new Date(tsSec * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  if (code === '1W' || code === '1M' || code === '1D') {
    return `${mm}-${dd}`;
  }
  if (code === '15m') {
    return `${hh}:${mi}`;
  }
  return `${mm}-${dd} ${hh}h`;
}

export function renderCausalHtfChart(
  canvas: HTMLCanvasElement,
  opts: HtfChartRenderOptions,
): HtfChartRenderResult | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 20) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const { series, theme, digits, showEma20, blindMode, todayMagnet, syncPrice, crosshair } = opts;
  const pal = readPAChartPalette(theme);
  const W = rect.width;
  const H = rect.height;

  const priceAxisWidth = W < 300 ? 52 : 60;
  const timeAxisHeight = 22;
  const plotLeft = 6;
  const plotTop = 30;
  const plotWidth = Math.max(40, W - plotLeft - priceAxisWidth);
  const plotHeight = Math.max(40, H - plotTop - timeAxisHeight);

  const visibleCount = Math.max(14, Math.min(36, Math.floor(plotWidth / 11)));
  const visBars: CausalHtfBar[] = series.bars.slice(-visibleCount);

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = pal.bgCanvas;
  ctx.fillRect(0, 0, W, H);

  if (visBars.length === 0) {
    ctx.restore();
    return { hoveredBar: null, hoveredPrice: null };
  }

  let lo = Infinity;
  let hi = -Infinity;
  for (const b of visBars) {
    if (b.h > hi) hi = b.h;
    if (b.l < lo) lo = b.l;
    if (showEma20 && Number.isFinite(b.ema20) && b.ema20 > 0) {
      if (b.ema20 > hi) hi = b.ema20;
      if (b.ema20 < lo) lo = b.ema20;
    }
  }
  const lastBar = visBars[visBars.length - 1];
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
    lo = lastBar.c * 0.99;
    hi = lastBar.c * 1.01;
  }

  const pad = Math.max((hi - lo) * 0.12, lastBar.atr14 * 0.35, 1e-6);
  const minPrice = lo - pad;
  const maxPrice = hi + pad;
  const priceSpan = Math.max(1e-9, maxPrice - minPrice);

  const rightPadSlots = 1.6;
  const barSpacing = plotWidth / Math.max(8, visBars.length + rightPadSlots);
  const candleWidth = Math.max(3.5, Math.min(18, barSpacing * 0.64));
  const rightAnchorX = plotLeft + plotWidth - rightPadSlots * barSpacing;
  const indexToX = (visIdx: number) => rightAnchorX - (visBars.length - 1 - visIdx) * barSpacing;
  const priceToY = (px: number) => plotTop + ((maxPrice - px) / priceSpan) * plotHeight;

  // 1. Horizontal price grid & right price ticks
  const step = computeNicePriceStep(priceSpan, H < 220 ? 4 : 5);
  const firstTick = Math.ceil(minPrice / step) * step;
  const liveY = priceToY(lastBar.c);

  ctx.font = '500 10.5px Inter, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (let p = firstTick; p <= maxPrice; p += step) {
    const y = Math.floor(priceToY(p)) + 0.5;
    if (y < plotTop + 4 || y > plotTop + plotHeight - 4) continue;
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotLeft + plotWidth, y);
    ctx.stroke();

    if (Math.abs(y - liveY) >= 14) {
      ctx.fillStyle = pal.inkMuted;
      ctx.fillText(formatPrice(p, digits), plotLeft + plotWidth + 6, y);
    }
  }

  // Axis divider lines
  ctx.strokeStyle = pal.borderHairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plotLeft + plotWidth + 0.5, 0);
  ctx.lineTo(plotLeft + plotWidth + 0.5, H - timeAxisHeight);
  ctx.moveTo(0, H - timeAxisHeight + 0.5);
  ctx.lineTo(W, H - timeAxisHeight + 0.5);
  ctx.stroke();

  // Clip plot region
  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, plotTop - 4, plotWidth, plotHeight + 8);
  ctx.clip();

  // 2. Highlight column for the active/forming rightmost HTF candle
  const lastX = indexToX(visBars.length - 1);
  const colLeft = lastX - barSpacing * 0.5;
  ctx.save();
  if (lastBar.isForming) {
    ctx.fillStyle = pal.accentSoft;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(colLeft, plotTop, barSpacing, plotHeight);
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(colLeft + 0.5, plotTop + 0.5, barSpacing - 1, plotHeight - 1);
  } else if (lastBar.isJustClosed) {
    ctx.fillStyle = lastBar.c >= lastBar.o ? pal.bullSoft : pal.bearSoft;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(colLeft, plotTop, barSpacing, plotHeight);
  }
  ctx.restore();

  // 3. Subtle PDH / PDL / Day Open magnet levels when in viewport
  if (todayMagnet && !blindMode) {
    const isLight = theme === 'gallery' || theme === 'paper';
    const openCol = isLight ? '#8C5A08' : pal.accent;
    const guides: [number, string, string][] = [
      [todayMagnet.pdh, 'PDH', pal.bear],
      [todayMagnet.pdl, 'PDL', pal.bull],
      [todayMagnet.dayOpen, '开盘', openCol],
    ];
    ctx.save();
    ctx.font = '600 9.5px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const [px, lbl, col] of guides) {
      const y = Math.floor(priceToY(px)) + 0.5;
      if (y < plotTop + 12 || y > plotTop + plotHeight - 10) continue;
      ctx.strokeStyle = col;
      ctx.globalAlpha = isLight ? 0.36 : 0.28;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotLeft + plotWidth, y);
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.globalAlpha = 0.72;
      ctx.fillText(lbl, plotLeft + 4, y - 2);
    }
    ctx.restore();
  }

  // 4. Causal HTF 20 EMA
  if (showEma20) {
    ctx.save();
    ctx.strokeStyle = pal.ema20;
    ctx.lineWidth = 1.55;
    ctx.globalAlpha = 0.9;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < visBars.length; i++) {
      const e = visBars[i].ema20;
      if (!Number.isFinite(e) || e <= 0) continue;
      const x = indexToX(i);
      const y = priceToY(e);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    if (started) ctx.stroke();
    ctx.restore();
  }

  // 5. HTF Candlesticks (dashed halo on still-forming candle)
  for (let i = 0; i < visBars.length; i++) {
    const b = visBars[i];
    const x = indexToX(i);
    if (x + candleWidth < plotLeft || x - candleWidth > plotLeft + plotWidth) continue;

    const up = b.c >= b.o;
    const col = up ? pal.bull : pal.bear;
    const yH = priceToY(b.h);
    const yL = priceToY(b.l);
    const yO = priceToY(b.o);
    const yC = priceToY(b.c);
    const bodyTop = Math.min(yO, yC);
    const bodyH = Math.max(1.5, Math.abs(yC - yO));

    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.floor(x) + 0.5, yH);
    ctx.lineTo(Math.floor(x) + 0.5, yL);
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.fillRect(x - candleWidth * 0.5, bodyTop, candleWidth, bodyH);

    if (i === visBars.length - 1 && b.isForming) {
      ctx.save();
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([2.5, 2]);
      ctx.strokeRect(
        x - candleWidth * 0.5 - 1.5,
        bodyTop - 1.5,
        candleWidth + 3,
        bodyH + 3,
      );
      ctx.restore();
    }
  }

  // 6. External primary-chart sync price guide (when hovering 5m canvas)
  if (
    syncPrice !== undefined &&
    syncPrice !== null &&
    Number.isFinite(syncPrice) &&
    !crosshair.active
  ) {
    const sy = priceToY(syncPrice);
    if (sy >= plotTop + 2 && sy <= plotTop + plotHeight - 2) {
      ctx.save();
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plotLeft, Math.floor(sy) + 0.5);
      ctx.lineTo(plotLeft + plotWidth, Math.floor(sy) + 0.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore(); // end plot clip

  // 7. Live price dashed line + right-axis pill
  if (liveY >= plotTop && liveY <= plotTop + plotHeight) {
    const liveCol = lastBar.c >= lastBar.o ? pal.bull : pal.bear;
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
    drawRoundedRect(ctx, plotLeft + plotWidth + 2, liveY - 9, priceAxisWidth - 4, 18, 4.5);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 10.5px Inter, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatPrice(lastBar.c, digits), plotLeft + plotWidth + priceAxisWidth * 0.5, liveY + 0.5);
    ctx.restore();
  }

  // Sync price pill on right axis (when external hover is far enough from liveY)
  if (
    syncPrice !== undefined &&
    syncPrice !== null &&
    Number.isFinite(syncPrice) &&
    !crosshair.active
  ) {
    const sy = priceToY(syncPrice);
    if (sy >= plotTop + 2 && sy <= plotTop + plotHeight - 2 && Math.abs(sy - liveY) >= 18) {
      ctx.save();
      ctx.fillStyle = pal.accent;
      drawRoundedRect(ctx, plotLeft + plotWidth + 2, sy - 9, priceAxisWidth - 4, 18, 4.5);
      ctx.fill();
      ctx.fillStyle = pal.bgCanvas;
      ctx.font = '600 10px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatPrice(syncPrice, digits), plotLeft + plotWidth + priceAxisWidth * 0.5, sy + 0.5);
      ctx.restore();
    }
  }

  // 8. Bottom Time Axis
  ctx.font = '500 10px Inter, -apple-system, sans-serif';
  ctx.fillStyle = pal.inkMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tickEvery = Math.max(4, Math.round(74 / Math.max(5, barSpacing)));
  for (let i = 0; i < visBars.length; i++) {
    if (i % tickEvery !== 0 && i !== visBars.length - 1) continue;
    const x = indexToX(i);
    if (x < plotLeft + 24 || x > plotLeft + plotWidth - 20) continue;
    const b = visBars[i];
    const lbl = blindMode ? `#H${b.htfIdx + 1}` : formatHtfAxisTime(b.openTime, series.target.code);
    ctx.fillText(lbl, x, H - timeAxisHeight * 0.5 + 1);
  }

  // 9. Local HTF Crosshair & HoveredBar X-Ray computation
  let hoveredBar: HtfHoveredBar | null = null;
  let hoveredPrice: number | null = null;
  if (crosshair.active) {
    const cx = crosshair.x;
    const cy = crosshair.y;
    if (cx >= plotLeft && cx <= plotLeft + plotWidth && cy >= plotTop && cy <= plotTop + plotHeight) {
      const hoverPx = maxPrice - ((cy - plotTop) / plotHeight) * priceSpan;
      hoveredPrice = hoverPx;
      const rawVisIdx = Math.round(visBars.length - 1 - (rightAnchorX - cx) / barSpacing);
      const visIdx = Math.max(0, Math.min(visBars.length - 1, rawVisIdx));
      const b = visBars[visIdx];
      const rng = Math.max(1e-9, b.h - b.l);
      const body = Math.abs(b.c - b.o);
      const bodyPct = Math.round((body / rng) * 100);
      const upperWickPct = Math.round(((b.h - Math.max(b.o, b.c)) / rng) * 100);
      const lowerWickPct = Math.round(((Math.min(b.o, b.c) - b.l) / rng) * 100);
      const isBull = b.c >= b.o;
      const emaRel: HtfHoveredBar['emaRel'] =
        b.l > b.ema20 ? 'EMA上方' : b.h < b.ema20 ? 'EMA下方' : '贴近EMA';

      hoveredBar = {
        htfIdx: b.htfIdx,
        o: b.o,
        h: b.h,
        l: b.l,
        c: b.c,
        isBull,
        bodyPct,
        upperWickPct,
        lowerWickPct,
        isForming: b.isForming,
        constituentCount: b.constituentCount,
        expectedCount: b.expectedCount,
        emaRel,
      };

      const lineX = indexToX(visIdx);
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

      ctx.fillStyle = pal.inkPrimary;
      drawRoundedRect(ctx, plotLeft + plotWidth + 2, cy - 9, priceAxisWidth - 4, 18, 4.5);
      ctx.fill();
      ctx.fillStyle = pal.bgCanvas;
      ctx.font = '600 10px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatPrice(hoverPx, digits), plotLeft + plotWidth + priceAxisWidth * 0.5, cy + 0.5);

      const timeLbl = blindMode ? `#H${b.htfIdx + 1}` : formatHtfAxisTime(b.openTime, series.target.code);
      ctx.font = '600 10px Inter, -apple-system, sans-serif';
      const tw = Math.ceil(ctx.measureText(timeLbl).width) + 12;
      const tx = Math.max(plotLeft + 2, Math.min(plotLeft + plotWidth - tw - 2, lineX - tw * 0.5));
      const ty = H - timeAxisHeight + 2;
      ctx.fillStyle = pal.inkPrimary;
      drawRoundedRect(ctx, tx, ty, tw, timeAxisHeight - 4, 4.5);
      ctx.fill();
      ctx.fillStyle = pal.bgCanvas;
      ctx.fillText(timeLbl, tx + tw * 0.5, ty + (timeAxisHeight - 4) * 0.5 + 0.5);
      ctx.restore();
    }
  }

  // 10. Top-left HTF Status Pill inside canvas
  const badgeText = lastBar.isForming
    ? `${series.target.label} · 形成中 ${lastBar.constituentCount}/${lastBar.expectedCount}`
    : `${series.target.label} · 已定型 ${lastBar.constituentCount}/${lastBar.expectedCount}`;
  ctx.save();
  ctx.font = '650 11px Inter, -apple-system, sans-serif';
  const bw = Math.ceil(ctx.measureText(badgeText).width) + 16;
  const bh = 20;
  const bx = 8;
  const by = 6;
  ctx.fillStyle = lastBar.isForming ? pal.accentSoft : lastBar.c >= lastBar.o ? pal.bullSoft : pal.bearSoft;
  drawRoundedRect(ctx, bx, by, bw, bh, 6);
  ctx.fill();
  ctx.strokeStyle = lastBar.isForming ? pal.accent : lastBar.c >= lastBar.o ? pal.bull : pal.bear;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 6);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = lastBar.isForming ? pal.accent : lastBar.c >= lastBar.o ? pal.bull : pal.bear;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, bx + 8, by + bh * 0.5 + 0.5);

  if (showEma20 && bx + bw + 56 < plotLeft + plotWidth) {
    ctx.fillStyle = pal.ema20;
    ctx.font = '600 10px Inter, -apple-system, sans-serif';
    ctx.fillText('— EMA20', bx + bw + 8, by + bh * 0.5 + 0.5);
  }
  ctx.restore();

  ctx.restore();
  return { hoveredBar, hoveredPrice };
}
