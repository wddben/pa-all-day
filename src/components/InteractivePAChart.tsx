import { useEffect, useRef, useState } from 'react';
import type { ThemeId, V4ChartMark } from '../types/schema';
import { readPAChartPalette } from '../canvas/paChartRenderer';
import { simulateLiveBarAtProgress } from '../canvas/liveBarSim';
import { formatPrice } from '../engine/commentaryComposer';

export interface InteractivePAChartProps {
  /** Compact [O, H, L, C] tuples from real market data */
  bars: [number, number, number, number][];
  /** Aligned strictly causal 20 EMA values */
  ema20: number[];
  /** Number of bars currently allowed to be revealed (1-based count, animated smoothly when streamFloat is omitted) */
  visibleCount: number;
  /** Optional external 60fps continuous float playhead (e.g. 24.35 = 24 closed bars + bar 25 at 35% live formation) */
  streamFloat?: number;
  /** True while externally streaming at 60fps (enables silky camera follow + live close guide) */
  isStreaming?: boolean;
  digits: number;
  theme: ThemeId;
  showEma20?: boolean;
  marks?: V4ChartMark[];
  /** Optional vertical decision divider at 1-based bar index (shown when blind or post-reveal) */
  decisionBar?: number;
  /** True while future bars are hidden behind decision cut */
  blindEdgeActive?: boolean;
  /** Click-Hunter interactive picking mode */
  clickSelectEnabled?: boolean;
  /** Highlighted user-picked 1-based bar index (in Click-Hunter mode) */
  pickedBar?: number | null;
  /** Correct target bars to highlight after reveal (in Click-Hunter mode) */
  correctBars?: number[];
  onPickBar?: (bar1Based: number) => void;
  /** Animation speed in ms per bar when visibleCount increases (non-stream mode) */
  msPerBar?: number;
  /** Optional minimum canvas height */
  height?: number | string;
  /** Optional header caption strip inside top-left */
  symbolLabel?: string;
  dateLabel?: string;
}

interface HoveredInfo {
  idx1: number;
  o: number;
  h: number;
  l: number;
  c: number;
  isBull: boolean;
  bodyPct: number;
  closePosPct: number;
  aboveEma: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function InteractivePAChart({
  bars,
  ema20,
  visibleCount,
  streamFloat,
  isStreaming = false,
  digits,
  theme,
  showEma20 = true,
  marks = [],
  decisionBar,
  blindEdgeActive = false,
  clickSelectEnabled = false,
  pickedBar = null,
  correctBars = [],
  onPickBar,
  msPerBar = 64,
  height = '100%',
  symbolLabel,
  dateLabel,
}: InteractivePAChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const shownFloatRef = useRef<number>(
    Math.max(1, Math.min(bars.length, typeof streamFloat === 'number' ? streamFloat : visibleCount)),
  );
  const yCamRef = useRef<{ lo: number; hi: number; init: boolean }>({ lo: 0, hi: 1, init: false });
  const barsIdentityRef = useRef<unknown>(bars);
  const geomRef = useRef<{ pL: number; slotW: number; maxIdx: number; W: number; H: number }>({
    pL: 14,
    slotW: 12,
    maxIdx: 1,
    W: 300,
    H: 200,
  });

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoveredInfo | null>(null);
  const [resizeTick, setResizeTick] = useState(0);

  // Reset smooth camera whenever dataset changes
  if (barsIdentityRef.current !== bars) {
    barsIdentityRef.current = bars;
    shownFloatRef.current = Math.max(
      1,
      Math.min(bars.length, typeof streamFloat === 'number' ? streamFloat : visibleCount),
    );
    yCamRef.current = { lo: 0, hi: 1, init: false };
  }

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setResizeTick((t) => t + 1));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || bars.length === 0) return;
    const pal = readPAChartPalette(theme);
    const externalDriven = typeof streamFloat === 'number';
    const targetN = Math.max(1, Math.min(bars.length, externalDriven ? streamFloat : visibleCount));
    const startFloat = shownFloatRef.current > targetN ? targetN : shownFloatRef.current;

    const mapTone = (t?: V4ChartMark['tone']) => {
      if (t === 'bull') return pal.bull;
      if (t === 'bear') return pal.bear;
      if (t === 'ict') return pal.ict;
      if (t === 'accent') return pal.accent;
      if (t === 'muted') return pal.inkMuted;
      return pal.inkPrimary;
    };

    const drawFrame = (shownF: number) => {
      const rect = cv.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const cw = Math.round(rect.width * dpr);
      const ch = Math.round(rect.height * dpr);
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
      }
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const W = rect.width;
      const H = rect.height;
      const pL = 14;
      const pR = W < 440 ? 54 : 68;
      const pT = symbolLabel ? 36 : 20;
      const pB = 24;
      const plotW = Math.max(40, W - pL - pR);
      const plotH = Math.max(40, H - pT - pB);

      const full = Math.floor(shownF);
      const rem = shownF - full;
      const hasForming = rem > 0.008 && full < bars.length;
      const visCount = Math.min(bars.length, Math.max(1, hasForming ? full + 1 : full));

      // Compute forming bar organically using realistic intra-bar tick simulator
      let liveSnap: { o: number; h: number; l: number; c: number } | null = null;
      if (hasForming) {
        const [fo, fh, fl, fc] = bars[full];
        const sim = simulateLiveBarAtProgress(fo, fh, fl, fc, full, rem);
        liveSnap = { o: sim.o, h: sim.h, l: sim.l, c: sim.c };
      }

      // Harmonious candle density across phone, iPad, and 1920px desktop (zero sparse matchsticks!)
      const idealMaxSlotW = W >= 1150 ? 33 : W >= 740 ? 29 : 25;
      const densityMinSlots = Math.min(
        bars.length + 5,
        Math.max(20, Math.ceil(plotW / idealMaxSlotW)),
      );
      const rightPadSlots = blindEdgeActive ? 4.2 : 2.5;
      const slots = Math.max(densityMinSlots, Math.min(bars.length + 2.5, shownF + rightPadSlots));
      const slotW = plotW / slots;
      const bw = Math.max(3.5, Math.min(22, slotW * 0.62));
      const xOf = (i1: number) => pL + (i1 - 0.5) * slotW;
      geomRef.current = { pL, slotW, maxIdx: visCount, W, H };

      // Strictly causal Y bounds using ONLY closed bars + live forming bar's current H/L
      let rawLo = Infinity;
      let rawHi = -Infinity;
      const closedLim = Math.min(bars.length, full);
      for (let k = 0; k < closedLim; k++) {
        const b = bars[k];
        if (b[2] < rawLo) rawLo = b[2];
        if (b[1] > rawHi) rawHi = b[1];
        if (showEma20 && ema20[k] !== undefined) {
          if (ema20[k] < rawLo) rawLo = ema20[k];
          if (ema20[k] > rawHi) rawHi = ema20[k];
        }
      }
      if (liveSnap) {
        if (liveSnap.l < rawLo) rawLo = liveSnap.l;
        if (liveSnap.h > rawHi) rawHi = liveSnap.h;
      }

      const activeMarks = marks.filter((m) => {
        if (m.i && m.i > shownF + 0.12) return false;
        if (m.from && m.from > shownF + 0.12) return false;
        return true;
      });
      activeMarks.forEach((m) => {
        if (m.t === 'hline' && typeof m.p === 'number') {
          if (m.p >= rawLo - (rawHi - rawLo) * 0.35 && m.p <= rawHi + (rawHi - rawLo) * 0.35) {
            rawLo = Math.min(rawLo, m.p);
            rawHi = Math.max(rawHi, m.p);
          }
        }
      });
      if (!Number.isFinite(rawLo) || rawHi <= rawLo) {
        rawLo = 0;
        rawHi = 100;
      }
      const span = rawHi - rawLo;
      const tgtLo = rawLo - span * 0.14;
      const tgtHi = rawHi + span * 0.16;

      if (!yCamRef.current.init) {
        yCamRef.current = { lo: tgtLo, hi: tgtHi, init: true };
      } else {
        const damp = isStreaming ? 0.12 : 0.24;
        yCamRef.current.lo += (tgtLo - yCamRef.current.lo) * damp;
        yCamRef.current.hi += (tgtHi - yCamRef.current.hi) * damp;
      }
      const lo = yCamRef.current.lo;
      const hi = Math.max(lo + 1e-6, yCamRef.current.hi);
      const yOf = (p: number) => pT + ((hi - p) / (hi - lo)) * plotH;

      // Clear background
      ctx.fillStyle = pal.bgCanvas;
      ctx.fillRect(0, 0, W, H);

      // Horizontal price grid + right axis
      const gridTarget = H > 460 ? 6 : 5;
      const rawStep = (hi - lo) / gridTarget;
      const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(1e-9, rawStep))));
      const frac = rawStep / pow10;
      const stepVal = (frac < 1.5 ? 1 : frac < 3 ? 2 : frac < 7 ? 5 : 10) * pow10;
      ctx.font = '500 10.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (let p = Math.ceil(lo / stepVal) * stepVal; p <= hi; p += stepVal) {
        const y = Math.floor(yOf(p)) + 0.5;
        if (y < pT - 4 || y > H - pB + 4) continue;
        ctx.strokeStyle = pal.gridLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pL, y);
        ctx.lineTo(W - pR, y);
        ctx.stroke();
        ctx.fillStyle = pal.inkMuted;
        ctx.fillText(formatPrice(p, digits), W - pR + 7, y);
      }

      // Highlight zones (smoothly sweep right edge as candles unfold!)
      activeMarks
        .filter((m) => m.t === 'zone' && m.from && m.to)
        .forEach((m) => {
          const zFrom = m.from!;
          const zTo = Math.min(shownF, m.to!);
          if (zTo < zFrom - 0.1) return;
          const alpha = clamp01((shownF - zFrom + 0.4) / 0.8);
          const x1 = xOf(zFrom) - bw * 0.72;
          const x2 = xOf(zTo) + bw * 0.72;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle =
            m.tone === 'bull'
              ? pal.bullSoft
              : m.tone === 'bear'
              ? pal.bearSoft
              : m.tone === 'ict'
              ? pal.ictSoft
              : pal.accentSoft;
          ctx.fillRect(x1, pT, Math.max(4, x2 - x1), plotH);
          ctx.restore();
        });

      // Sleek Blind Future Veil: only draw once candles have reached decisionBar (no floating future spoiler line on Act 1!)
      if (blindEdgeActive && decisionBar && decisionBar <= visCount + 0.5) {
        const edgeX = xOf(decisionBar) + slotW * 0.55;
        if (edgeX < W - pR - 4) {
          ctx.fillStyle = pal.accentSoft;
          ctx.globalAlpha = 0.38;
          ctx.fillRect(edgeX, pT, W - pR - edgeX, plotH);
          ctx.globalAlpha = 1;

          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 1.3;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(edgeX, pT);
          ctx.lineTo(edgeX, pT + plotH);
          ctx.stroke();
          ctx.setLineDash([]);

          if (W - pR - edgeX > 64) {
            ctx.fillStyle = pal.accent;
            ctx.globalAlpha = 0.82;
            ctx.font = '600 11px Inter, "PingFang SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('未来未发生', edgeX + (W - pR - edgeX) * 0.5, pT + plotH * 0.5);
            ctx.globalAlpha = 1;
          }
        }
      } else if (decisionBar && decisionBar < visCount) {
        // Post-reveal dashed anchor line marking where decision happened
        const edgeX = xOf(decisionBar) + slotW * 0.5;
        ctx.strokeStyle = pal.accent;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(edgeX, pT);
        ctx.lineTo(edgeX, pT + plotH);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      // Click-Hunter hover highlight column & picked/correct rings
      if (hoverIdx !== null && hoverIdx >= 1 && hoverIdx <= visCount) {
        const hx = xOf(hoverIdx);
        ctx.fillStyle = clickSelectEnabled ? pal.accentSoft : pal.gridLine;
        ctx.globalAlpha = clickSelectEnabled ? 0.85 : 0.4;
        ctx.fillRect(hx - slotW * 0.5, pT, slotW, plotH);
        ctx.globalAlpha = 1;
      }

      if (correctBars.length > 0) {
        correctBars.forEach((cb) => {
          if (cb <= visCount) {
            const cx = xOf(cb);
            ctx.fillStyle = pal.bullSoft;
            ctx.fillRect(cx - slotW * 0.52, pT, slotW * 1.04, plotH);
          }
        });
      }

      if (pickedBar !== null && pickedBar >= 1 && pickedBar <= visCount) {
        const px = xOf(pickedBar);
        const isHit = correctBars.length === 0 || correctBars.includes(pickedBar);
        ctx.strokeStyle = isHit ? pal.bull : pal.bear;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(px - slotW * 0.5, pT + 2, slotW, plotH - 4);
        ctx.setLineDash([]);
      }

      // 20 EMA smooth curve — extends fluidly with forming bar progress!
      if (showEma20 && ema20.length >= closedLim && closedLim >= 1) {
        ctx.strokeStyle = pal.ema20;
        ctx.lineWidth = 1.75;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let k = 1; k <= closedLim; k++) {
          const ex = xOf(k);
          const ey = yOf(ema20[k - 1]);
          if (k === 1) ctx.moveTo(ex, ey);
          else ctx.lineTo(ex, ey);
        }
        if (hasForming && ema20[full] !== undefined && closedLim >= 1) {
          const prevX = xOf(closedLim);
          const prevY = yOf(ema20[closedLim - 1]);
          const nextX = xOf(full + 1);
          const nextY = yOf(ema20[full]);
          ctx.lineTo(prevX + (nextX - prevX) * rem, prevY + (nextY - prevY) * rem);
        }
        ctx.stroke();
      }

      // Organic Real Candlesticks
      for (let i1 = 1; i1 <= visCount; i1++) {
        let o: number;
        let curH: number;
        let curL: number;
        let curC: number;
        const isFormingBar = hasForming && i1 === full + 1 && liveSnap !== null;
        if (isFormingBar && liveSnap) {
          o = liveSnap.o;
          curH = liveSnap.h;
          curL = liveSnap.l;
          curC = liveSnap.c;
        } else {
          const b = bars[i1 - 1];
          o = b[0];
          curH = b[1];
          curL = b[2];
          curC = b[3];
        }

        const up = curC >= o;
        const X = xOf(i1);
        const yTop = yOf(Math.max(o, curC));
        const yBot = yOf(Math.min(o, curC));
        const bodyH = Math.max(1.6, yBot - yTop);
        const col = up ? pal.bull : pal.bear;

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(X, yOf(curH));
        ctx.lineTo(X, yOf(curL));
        ctx.stroke();

        ctx.fillStyle = col;
        ctx.fillRect(X - bw * 0.5, yTop, bw, bodyH);

        // Live streaming horizontal tick guide & right-axis price pill
        if (isFormingBar && isStreaming) {
          const cy = Math.floor(yOf(curC)) + 0.5;
          ctx.save();
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(X + bw * 0.5 + 2, cy);
          ctx.lineTo(W - pR, cy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;

          const pTxt = formatPrice(curC, digits);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(W - pR + 3, cy - 9, pR - 6, 18, 4);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '650 10px Inter, system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(pTxt, W - pR + 7, cy + 0.5);
          ctx.restore();
        }

        // X-axis bar numbers every 5 bars — suppress multiple-of-5 when within ±1 of highlighted special bars
        const isSpecial = i1 === hoverIdx || i1 === decisionBar || i1 === pickedBar;
        const nearSpecial =
          (decisionBar !== undefined && Math.abs(i1 - decisionBar) <= 1 && i1 !== decisionBar) ||
          (hoverIdx !== null && Math.abs(i1 - hoverIdx) <= 1 && i1 !== hoverIdx) ||
          (pickedBar !== null && Math.abs(i1 - pickedBar) <= 1 && i1 !== pickedBar);
        if (isSpecial || (!nearSpecial && (i1 === 1 || i1 % 5 === 0))) {
          ctx.fillStyle = isSpecial ? pal.accent : pal.inkMuted;
          ctx.font = isSpecial ? '700 10px Inter, sans-serif' : '500 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(i1), X, H - pB + 12);
        }
      }

      // Smoothly fading Vector Chinese Overlays (lines, hlines, tags — ZERO pop-in flicker!)
      const placedTags: { x: number; y: number; w: number; h: number }[] = [];

      activeMarks.forEach((m) => {
        const col = mapTone(m.tone);
        if (m.t === 'hline' && typeof m.p === 'number') {
          const y = Math.floor(yOf(m.p)) + 0.5;
          if (y < pT - 2 || y > pT + plotH + 2) return;
          const startI = Math.max(1, m.from || 1);
          const alpha = clamp01((shownF - startI + 0.6) / 0.75);
          const x1 = xOf(startI) - bw * 0.5;
          const maxRightI = m.to ? Math.min(shownF, m.to) : shownF;
          const x2 = m.to ? xOf(maxRightI) + bw * 0.5 : W - pR - 2;
          if (x2 <= x1 + 4) return;

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.25;
          ctx.setLineDash(m.dash !== false ? [5, 4] : []);
          ctx.beginPath();
          ctx.moveTo(x1, y);
          ctx.lineTo(Math.max(x1 + 10, x2), y);
          ctx.stroke();
          ctx.setLineDash([]);
          if (m.label && alpha > 0.25) {
            ctx.font = '600 11px Inter, "PingFang SC", sans-serif';
            const tw = ctx.measureText(m.label).width + 10;
            const lx = Math.min(W - pR - tw - 2, Math.max(pL + 2, x2 - tw));
            const ly = m.labelBelow ? y + 11 : y - 11;
            ctx.fillStyle = pal.bgSurface;
            ctx.globalAlpha = 0.9 * alpha;
            ctx.fillRect(lx, ly - 8, tw, 16);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = col;
            ctx.textAlign = 'left';
            ctx.fillText(m.label, lx + 5, ly);
          }
          ctx.restore();
        } else if (m.t === 'line' && m.a && m.b) {
          const [i1, p1] = m.a;
          const [i2, p2] = m.b;
          if (i1 > shownF || i2 > shownF) return;
          const alpha = clamp01((shownF - Math.max(i1, i2) + 0.2) / 0.6);
          let x2 = xOf(i2);
          let y2 = yOf(p2);
          if (m.extend && xOf(i2) !== xOf(i1)) {
            const sl = (yOf(p2) - yOf(p1)) / (xOf(i2) - xOf(i1));
            x2 = W - pR - 4;
            y2 = yOf(p1) + sl * (x2 - xOf(i1));
          }
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.5;
          ctx.setLineDash(m.dash ? [5, 4] : []);
          ctx.beginPath();
          ctx.moveTo(xOf(i1), yOf(p1));
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else if (m.t === 'tag' && m.i && m.i <= shownF + 0.08 && m.text) {
          const alpha = clamp01((shownF - m.i + 0.35) / 0.55);
          if (alpha <= 0.02) return;
          const b = bars[m.i - 1];
          const above = m.pos !== 'below';
          const ax = xOf(m.i);
          const anchorY = above ? yOf(b[1]) : yOf(b[2]);
          ctx.font = '650 11px Inter, "PingFang SC", sans-serif';
          const tw = ctx.measureText(m.text).width + 14;
          const th = 20;
          let tx = Math.max(pL + 4, Math.min(W - pR - tw - 4, ax - tw * 0.5));
          let ty = above ? anchorY - th - 10 : anchorY + 10;
          for (const prev of placedTags) {
            const horizHit = tx < prev.x + prev.w + 4 && tx + tw + 4 > prev.x;
            const vertHit = ty < prev.y + prev.h + 3 && ty + th + 3 > prev.y;
            if (horizHit && vertHit) {
              ty = above ? prev.y - th - 4 : prev.y + prev.h + 4;
            }
          }
          ty = Math.max(pT + 2, Math.min(pT + plotH - th - 2, ty));
          placedTags.push({ x: tx, y: ty, w: tw, h: th });

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(ax, anchorY + (above ? -2 : 2));
          ctx.lineTo(ax, above ? ty + th : ty);
          ctx.stroke();

          ctx.fillStyle = pal.bgSurface;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(tx, ty, tw, th, 6);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = col;
          ctx.textAlign = 'center';
          ctx.fillText(m.text, tx + tw * 0.5, ty + th * 0.5 + 0.5);
          ctx.restore();
        }
      });
    };

    // External 60fps stream mode: render immediately with zero competing animation loop!
    if (externalDriven) {
      shownFloatRef.current = targetN;
      drawFrame(targetN);
      return;
    }

    if (targetN <= startFloat) {
      shownFloatRef.current = targetN;
      drawFrame(targetN);
      return;
    }

    let raf = 0;
    const t0 = performance.now();
    const diff = targetN - startFloat;
    const totalDur = Math.min(1350, Math.max(220, diff * msPerBar));
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / totalDur);
      // Silky gentle ease-out over final 25%
      const eased = u < 0.75 ? u : 0.75 + 0.25 * (1 - Math.pow(1 - (u - 0.75) / 0.25, 2));
      const cur = startFloat + diff * eased;
      shownFloatRef.current = cur;
      drawFrame(cur);
      if (u < 1) {
        raf = requestAnimationFrame(step);
      } else {
        shownFloatRef.current = targetN;
        drawFrame(targetN);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [
    bars,
    ema20,
    visibleCount,
    streamFloat,
    isStreaming,
    digits,
    theme,
    showEma20,
    marks,
    decisionBar,
    blindEdgeActive,
    clickSelectEnabled,
    pickedBar,
    correctBars,
    msPerBar,
    hoverIdx,
    resizeTick,
    symbolLabel,
  ]);

  const computeBarAtClientX = (clientX: number): number | null => {
    const cv = canvasRef.current;
    if (!cv) return null;
    const rect = cv.getBoundingClientRect();
    const x = clientX - rect.left;
    const { pL, slotW, maxIdx } = geomRef.current;
    const idx1 = Math.floor((x - pL) / slotW) + 1;
    if (idx1 < 1 || idx1 > maxIdx) return null;
    return idx1;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const idx1 = computeBarAtClientX(e.clientX);
    if (idx1 === null) {
      setHoverIdx(null);
      setHoverInfo(null);
      return;
    }
    setHoverIdx(idx1);
    const b = bars[idx1 - 1];
    if (b) {
      const [o, h, l, c] = b;
      const rng = Math.max(1e-9, h - l);
      setHoverInfo({
        idx1,
        o,
        h,
        l,
        c,
        isBull: c >= o,
        bodyPct: Math.round((Math.abs(c - o) / rng) * 100),
        closePosPct: Math.round(((c - l) / rng) * 100),
        aboveEma: ema20[idx1 - 1] !== undefined ? c >= ema20[idx1 - 1] : true,
      });
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!clickSelectEnabled || !onPickBar) return;
    const idx1 = computeBarAtClientX(e.clientX);
    if (idx1 !== null) {
      onPickBar(idx1);
    }
  };

  return (
    <div
      ref={wrapRef}
      style={{
        position: 'relative',
        width: '100%',
        height: typeof height === 'number' ? `${height}px` : height,
        minHeight: '160px',
        overflow: 'hidden',
      }}
    >
      {(symbolLabel || hoverInfo) && (
        <div
          style={{
            position: 'absolute',
            top: '7px',
            left: '10px',
            right: '74px',
            zIndex: 5,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            pointerEvents: 'none',
          }}
        >
          {symbolLabel && (
            <span
              className="type-meta num-tabular"
              style={{
                fontSize: '11.5px',
                fontWeight: 650,
                padding: '2px 8px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--ink-primary)',
              }}
            >
              {symbolLabel}
              {dateLabel ? ` · ${dateLabel}` : ''}
            </span>
          )}
          {hoverInfo && (
            <span
              className="type-meta num-tabular"
              style={{
                fontSize: '11.5px',
                padding: '2px 8px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              <strong style={{ color: hoverInfo.isBull ? 'var(--bull)' : 'var(--bear)' }}>
                #{hoverInfo.idx1} {hoverInfo.isBull ? '阳线' : '阴线'}
              </strong>{' '}
              · 实体 {hoverInfo.bodyPct}% · 收盘 {hoverInfo.closePosPct}% ·{' '}
              {hoverInfo.aboveEma ? 'EMA上' : 'EMA下'}
            </span>
          )}
        </div>
      )}

      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          setHoverIdx(null);
          setHoverInfo(null);
        }}
        onClick={handleClick}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: clickSelectEnabled ? 'crosshair' : 'default',
        }}
      />
    </div>
  );
}
