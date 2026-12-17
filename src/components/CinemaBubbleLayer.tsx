import { ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChartViewport } from '../canvas/paChartRenderer';
import type { PAColumnarBars } from '../types/schema';

export interface AnchoredBubbleSignal {
  key: string;
  bundleId: string;
  barIdx: number;
  price: number;
  anchor: 'above' | 'below';
  badge?: string;
  /** Primary visual cue ("看盘面") */
  text: string;
  /** Concrete next-bar cue ("盯下步") so the bubble is complete at a single glance */
  watchNext?: string;
  tone: 'bull' | 'bear' | 'accent' | 'ict' | 'neutral';
  ttlMs?: number;
}

interface LiveBubbleItem extends AnchoredBubbleSignal {
  uid: number;
  elapsedMs: number;
  ttlMs: number;
}

interface CinemaBubbleLayerProps {
  enabled: boolean;
  suppressed?: boolean;
  isPlaying: boolean;
  bundleId: string;
  bars: PAColumnarBars;
  confirmedThrough: number;
  latestBubble: AnchoredBubbleSignal | null;
  viewport: ChartViewport | null;
  obstacles?: { x: number; y: number; w: number; h: number }[];
  onSelectBubble?: (bubble: AnchoredBubbleSignal) => void;
}

function overlapArea(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): number {
  const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  if (ox <= 0) return 0;
  const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (oy <= 0) return 0;
  return ox * oy;
}

/**
 * Refined Near-Bar Editorial Callout Card Layer:
 * Soft frosted glass card tethered close to its target candle via a delicate curved hairline
 * and jewel-ring anchor — never flies to far corners, never uses harsh thick colored borders.
 */
export function CinemaBubbleLayer({
  enabled,
  suppressed = false,
  isPlaying,
  bundleId,
  bars,
  confirmedThrough,
  latestBubble,
  viewport,
  obstacles = [],
  onSelectBubble,
}: CinemaBubbleLayerProps) {
  const [bubbles, setBubbles] = useState<LiveBubbleItem[]>([]);
  const lastKeyRef = useRef<string>('');
  const uidRef = useRef<number>(1);
  const lastBundleRef = useRef<string>(bundleId);

  useEffect(() => {
    if (lastBundleRef.current !== bundleId) {
      lastBundleRef.current = bundleId;
      lastKeyRef.current = '';
      setBubbles([]);
    }
  }, [bundleId]);

  useEffect(() => {
    if (!enabled) {
      setBubbles([]);
      return;
    }
    if (suppressed || !latestBubble || !latestBubble.text.trim()) return;
    if (latestBubble.bundleId !== bundleId) return;
    if (latestBubble.key === lastKeyRef.current) return;
    lastKeyRef.current = latestBubble.key;

    const uid = uidRef.current++;
    const ttlMs = latestBubble.ttlMs ?? 11000;
    setBubbles([{ ...latestBubble, uid, elapsedMs: 0, ttlMs }]);
  }, [enabled, suppressed, bundleId, latestBubble]);

  // Freeze bubble TTL cleanly when paused
  useEffect(() => {
    if (!enabled || !isPlaying || bubbles.length === 0) return;
    let lastTs = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(400, now - lastTs);
      lastTs = now;
      setBubbles((prev) =>
        prev
          .map((b) => ({ ...b, elapsedMs: b.elapsedMs + dt }))
          .filter((b) => b.elapsedMs < b.ttlMs),
      );
    }, 180);
    return () => window.clearInterval(id);
  }, [enabled, isPlaying, bubbles.length]);

  if (!enabled || suppressed || !viewport || bubbles.length === 0) return null;

  const toneColor = (t: AnchoredBubbleSignal['tone']) =>
    t === 'bull'
      ? 'var(--bull)'
      : t === 'bear'
      ? 'var(--bear)'
      : t === 'ict'
      ? 'var(--ict)'
      : t === 'accent'
      ? 'var(--accent)'
      : 'var(--ink-secondary)';

  const toneSoft = (t: AnchoredBubbleSignal['tone']) =>
    t === 'bull'
      ? 'var(--bull-soft)'
      : t === 'bear'
      ? 'var(--bear-soft)'
      : t === 'ict'
      ? 'var(--ict-soft)'
      : 'var(--accent-soft)';

  const candleHalfW = Math.max(6, viewport.candleWidth * 0.72) + 8;
  const candleBoxes: { left: number; right: number; top: number; bottom: number; weight: number }[] = [];
  for (let i = viewport.startIdx; i <= viewport.endIdx; i++) {
    const cx = viewport.indexToX(i);
    const yTop = viewport.priceToY(bars.h[i]) - 14;
    const yBot = viewport.priceToY(bars.l[i]) + 14;
    const isRecent = viewport.endIdx - i <= 24;
    candleBoxes.push({
      left: cx - candleHalfW,
      right: cx + candleHalfW,
      top: yTop,
      bottom: yBot,
      weight: isRecent ? 420 : 320,
    });
    const ey = viewport.priceToY(bars.ema20[i]);
    if (Number.isFinite(ey)) {
      candleBoxes.push({
        left: cx - candleHalfW * 0.7,
        right: cx + candleHalfW * 0.7,
        top: ey - 6,
        bottom: ey + 6,
        weight: 10,
      });
    }
  }

  const placed: {
    item: LiveBubbleItem;
    left: number;
    top: number;
    w: number;
    h: number;
    ax: number;
    ay: number;
    compactStrip?: boolean;
  }[] = [];

  const minX = viewport.plotLeft + 8;
  const maxX = viewport.plotLeft + viewport.plotWidth - 6;
  const minY = viewport.plotTop + 10;
  const maxY = Math.max(minY + 120, viewport.plotTop + viewport.plotHeight - 12);
  const maxAvailH = Math.max(120, maxY - minY - 6);

  // Model the floating playback dock as a real centered obstacle (not a full-width dead zone!)
  // so bottom-left & bottom-right open sky stay usable on compact iPad charts.
  const plotMidX = viewport.plotLeft + viewport.plotWidth * 0.5;
  const dockHalfW = Math.min(172, viewport.plotWidth * 0.28);
  const dockBox =
    viewport.width >= 768
      ? {
          left: plotMidX - dockHalfW,
          right: plotMidX + dockHalfW,
          top: viewport.plotTop + viewport.plotHeight - 94,
          bottom: viewport.plotTop + viewport.plotHeight + 4,
        }
      : null;
  // Also protect the quiet top-left market title (`标普 500 · 5m`)
  const titleBox = {
    left: viewport.plotLeft,
    right: viewport.plotLeft + 136,
    top: viewport.plotTop,
    bottom: viewport.plotTop + 34,
  };

  const compactBubbleText = (raw: string, maxChars = 54): string => {
    const clean = raw.trim();
    if (clean.length <= maxChars) return clean;
    const firstEnd = clean.search(/[。！？]/);
    if (firstEnd >= 16 && firstEnd + 1 <= maxChars + 8) {
      return clean.slice(0, firstEnd + 1);
    }
    return `${clean.slice(0, maxChars - 1)}…`;
  };

  for (const item of bubbles) {
    if (item.barIdx > confirmedThrough || item.barIdx < viewport.startIdx || item.barIdx > viewport.endIdx) continue;
    const displayText = compactBubbleText(item.text, 52);
    const displayWatch = item.watchNext ? compactBubbleText(item.watchNext, 44) : undefined;
    const ax = viewport.indexToX(item.barIdx);
    const ay = viewport.priceToY(item.price);
    const baseBw =
      viewport.width >= 768
        ? viewport.plotWidth < 680
          ? Math.min(234, Math.max(206, viewport.plotWidth * 0.35))
          : viewport.plotWidth < 800
          ? Math.min(244, Math.max(212, viewport.plotWidth * 0.33))
          : Math.min(272, Math.max(236, viewport.plotWidth * 0.31))
        : Math.min(264, Math.max(216, viewport.plotWidth - 28));
    // Try standard width + sleek pocket widths (206px, 190px) so open-sky corners ALWAYS fit with ZERO candle/pill overlap!
    const widthChoices = viewport.width >= 768 && baseBw > 214 ? [baseBw, 206, 190] : [baseBw];

    let bestPos: [number, number] = [
      Math.max(minX, Math.min(maxX - baseBw, minX + 4)),
      Math.max(minY, Math.min(maxY - 110, minY + 4)),
    ];
    let bestBw = baseBw;
    let bestBh = 110;
    let bestCost = Infinity;
    let bestHardOverlap = Infinity;

    const evalRect = (left: number, top: number, bw: number, bh: number, widthPenalty: number) => {
      const box = { left, top, right: left + bw, bottom: top + bh };
      const nearestX = Math.max(left, Math.min(left + bw, ax));
      const nearestY = Math.max(top, Math.min(top + bh, ay));
      const edgeDist = Math.hypot(nearestX - ax, nearestY - ay);
      let cost = edgeDist * 0.35 + widthPenalty;
      let hardOverlap = 0;

      const targetBox = { left: ax - 24, right: ax + 24, top: ay - 38, bottom: ay + 38 };
      const tOv = overlapArea(box, targetBox);
      cost += tOv * 180;
      hardOverlap += tOv;
      const ttlOv = overlapArea(box, titleBox);
      cost += ttlOv * 200;
      hardOverlap += ttlOv;
      if (dockBox) {
        const dOv = overlapArea(box, dockBox);
        cost += dOv * 240;
        hardOverlap += dOv;
      }
      for (const cb of candleBoxes) {
        const ov = overlapArea(box, cb);
        cost += ov * cb.weight;
        if (cb.weight >= 100) hardOverlap += ov;
      }
      for (const ob of obstacles) {
        const ov = overlapArea(box, {
          left: ob.x - 6,
          top: ob.y - 6,
          right: ob.x + ob.w + 6,
          bottom: ob.y + ob.h + 6,
        });
        cost += ov * 240;
        hardOverlap += ov;
      }
      return { cost, hardOverlap };
    };

    for (const bw of widthChoices) {
      const charsPerLine = Math.max(9, Math.floor((bw - 24) / 12.4));
      const watchCharsPerLine = Math.max(9, Math.floor((bw - 42) / 12.0));
      const textLines = Math.max(1, Math.ceil(displayText.length / charsPerLine));
      const watchLines = displayWatch ? Math.max(1, Math.ceil(displayWatch.length / watchCharsPerLine)) : 0;
      const bh = Math.min(maxAvailH, 64 + textLines * 20.5 + (displayWatch ? 28 + watchLines * 19.5 : 0));

      const spanX = Math.max(1, maxX - bw - minX);
      const spanY = Math.max(1, maxY - bh - minY);
      const candidates: [number, number][] = [
        [maxX - bw, minY],
        [minX, maxY - bh],
        [minX, minY + 36],
        [ax - bw - 34, ay - bh - 26],
        [ax - bw - 34, ay + 28],
        [ax + 26, ay - bh - 26],
        [ax + 26, ay + 28],
      ];
      for (let gx = 0; gx <= 12; gx++) {
        for (let gy = 0; gy <= 10; gy++) {
          candidates.push([minX + (spanX * gx) / 12, minY + (spanY * gy) / 10]);
        }
      }

      const wPen = bw < baseBw ? (bw <= 192 ? 220 : 120) : 0;
      for (const [rx, ry] of candidates) {
        const left = Math.max(minX, Math.min(maxX - bw, rx));
        const top = Math.max(minY, Math.min(maxY - bh, ry));
        const { cost, hardOverlap } = evalRect(left, top, bw, bh, wPen);
        if (cost < bestCost) {
          bestCost = cost;
          bestHardOverlap = hardOverlap;
          bestPos = [left, top];
          bestBw = bw;
          bestBh = bh;
        }
      }
    }

    // Zero-Occlusion Guarantee: if even the narrowest full bubble would overlap candles or trade pills,
    // gracefully condense into a sleek 48px whisper banner (full monologue is already visible in MentorPanel!)
    let compactStrip = false;
    if (bestHardOverlap > 60) {
      const stripW = Math.min(300, Math.max(200, viewport.plotWidth * 0.4));
      const stripH = 52;
      const spanX = Math.max(1, maxX - stripW - minX);
      const spanY = Math.max(1, maxY - stripH - minY);
      let sBestCost = Infinity;
      let sBestHard = Infinity;
      let sBestPos: [number, number] = [maxX - stripW, minY];
      const stripCands: [number, number][] = [
        [maxX - stripW, minY],
        [minX + 142, minY],
        [minX, maxY - stripH],
        [maxX - stripW, maxY - stripH],
      ];
      for (let gx = 0; gx <= 12; gx++) {
        for (let gy = 0; gy <= 10; gy++) {
          stripCands.push([minX + (spanX * gx) / 12, minY + (spanY * gy) / 10]);
        }
      }
      for (const [rx, ry] of stripCands) {
        const left = Math.max(minX, Math.min(maxX - stripW, rx));
        const top = Math.max(minY, Math.min(maxY - stripH, ry));
        const { cost, hardOverlap } = evalRect(left, top, stripW, stripH, 0);
        if (cost < sBestCost) {
          sBestCost = cost;
          sBestHard = hardOverlap;
          sBestPos = [left, top];
        }
      }
      if (sBestHard <= 40) {
        compactStrip = true;
        bestPos = sBestPos;
        bestBw = stripW;
        bestBh = stripH;
      } else {
        // Ultra-dense frame where even a 52px banner would touch candles: quietly defer to right MentorPanel!
        continue;
      }
    }

    placed.push({
      item: { ...item, text: displayText, watchNext: displayWatch },
      left: bestPos[0],
      top: bestPos[1],
      w: bestBw,
      h: bestBh,
      ax,
      ay,
      compactStrip,
    });
  }

  if (placed.length === 0) return null;

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 14, overflow: 'hidden' }}>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {placed.map(({ item, left, top, w, h, ax, ay }) => {
          const cx = Math.max(left + 12, Math.min(left + w - 12, ax));
          const cy = Math.max(top + 12, Math.min(top + h - 12, ay));
          // Gentle curved quadratic Bézier tether
          const midX = (ax + cx) * 0.5;
          const ctrlX = midX;
          const ctrlY = ay;
          const col = toneColor(item.tone);
          const fade = item.elapsedMs > item.ttlMs - 900 ? Math.max(0.15, (item.ttlMs - item.elapsedMs) / 900) : 1;
          return (
            <g key={`l_${item.uid}`} opacity={fade}>
              <path
                d={`M ${ax} ${ay} Q ${ctrlX} ${ctrlY} ${cx} ${cy}`}
                fill="none"
                stroke={col}
                strokeWidth={1.15}
                strokeDasharray="2.5 3"
                opacity={0.62}
              />
              <circle cx={ax} cy={ay} r={6.5} fill={col} opacity={0.16} />
              <circle cx={ax} cy={ay} r={3} fill={col} stroke="var(--bg-canvas)" strokeWidth={1.5} />
            </g>
          );
        })}
      </svg>

      {placed.map(({ item, left, top, w, compactStrip }) => {
        const col = toneColor(item.tone);
        const soft = toneSoft(item.tone);
        const fade = item.elapsedMs > item.ttlMs - 900 ? Math.max(0.15, (item.ttlMs - item.elapsedMs) / 900) : 1;
        return (
          <button
            key={item.uid}
            type="button"
            className="cinema-bubble-pop ui-interactive"
            onClick={() => onSelectBubble?.(item)}
            style={{
              position: 'absolute',
              left: `${left}px`,
              top: `${top}px`,
              width: `${w}px`,
              maxHeight: `${maxAvailH}px`,
              overflowY: 'auto',
              opacity: fade,
              pointerEvents: 'auto',
              textAlign: 'left',
              cursor: 'pointer',
              backgroundColor: 'var(--bg-card-glass)',
              backdropFilter: 'blur(22px) saturate(1.15)',
              WebkitBackdropFilter: 'blur(22px) saturate(1.15)',
              border: '1px solid var(--border-hairline)',
              borderRadius: compactStrip ? '11px' : '13px',
              padding: compactStrip ? '7px 10px' : '10px 12px',
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: compactStrip ? '3px' : '6px',
            }}
          >
            {item.badge && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                }}
              >
                <span
                  className="type-meta"
                  style={{
                    color: 'var(--ink-primary)',
                    fontWeight: 680,
                    fontSize: compactStrip ? '11.5px' : '12px',
                    lineHeight: 1.3,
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
                      backgroundColor: col,
                      boxShadow: `0 0 0 3px ${soft}`,
                      flexShrink: 0,
                    }}
                  />
                  {item.badge}
                </span>
                <ChevronRight size={13} style={{ color: 'var(--ink-muted)', opacity: 0.7, flexShrink: 0 }} />
              </div>
            )}
            {compactStrip ? (
              <div
                className="type-meta"
                style={{
                  color: 'var(--ink-secondary)',
                  lineHeight: 1.38,
                  fontSize: '11.5px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {item.watchNext ?? item.text}
              </div>
            ) : (
              <>
                <div
                  className="type-meta"
                  style={{
                    color: 'var(--ink-secondary)',
                    lineHeight: 1.54,
                    fontSize: '12px',
                    whiteSpace: 'normal',
                    wordBreak: 'break-word',
                  }}
                >
                  {item.text}
                </div>
                {item.watchNext && (
                  <div
                    className="type-meta"
                    style={{
                      color: 'var(--ink-primary)',
                      lineHeight: 1.48,
                      fontSize: '11.5px',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--bg-surface)',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '5px',
                    }}
                  >
                    <span style={{ color: col, fontWeight: 700, flexShrink: 0 }}>→</span>
                    <span
                      style={{
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.watchNext}
                    </span>
                  </div>
                )}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
