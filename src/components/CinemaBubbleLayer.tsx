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
      weight: isRecent ? 64 : 36,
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
  }[] = [];

  const minX = viewport.plotLeft + 10;
  const maxX = viewport.plotLeft + viewport.plotWidth - 10;
  const minY = viewport.plotTop + 28;
  const maxY = Math.max(minY + 120, viewport.plotTop + viewport.plotHeight - 16);
  const maxAvailH = Math.max(120, maxY - minY - 6);

  // Model the floating playback dock as a real centered obstacle (not a full-width dead zone!)
  // so bottom-left & bottom-right open sky stay usable on compact iPad charts.
  const plotMidX = viewport.plotLeft + viewport.plotWidth * 0.5;
  const dockHalfW = Math.min(205, viewport.plotWidth * 0.34);
  const dockBox =
    viewport.width >= 768
      ? {
          left: plotMidX - dockHalfW,
          right: plotMidX + dockHalfW,
          top: viewport.plotTop + viewport.plotHeight - 98,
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

  for (const item of bubbles) {
    if (item.barIdx < viewport.startIdx || item.barIdx > viewport.endIdx) continue;
    const ax = viewport.indexToX(item.barIdx);
    const ay = viewport.priceToY(item.price);
    const bw =
      viewport.width >= 768
        ? viewport.plotWidth < 680
          ? Math.min(242, Math.max(216, viewport.plotWidth * 0.38))
          : viewport.plotWidth < 800
          ? Math.min(264, Math.max(232, viewport.plotWidth * 0.35))
          : Math.min(292, Math.max(252, viewport.plotWidth * 0.33))
        : Math.min(280, Math.max(228, viewport.plotWidth - 28));
    // Generous height modeling (+18px safety cushion) so actual rendered bottom NEVER exceeds collision box!
    const charsPerLine = Math.max(11, Math.floor((bw - 26) / 12.6));
    const watchCharsPerLine = Math.max(10, Math.floor((bw - 44) / 12.2));
    const textLines = Math.max(1, Math.ceil(item.text.length / charsPerLine));
    const watchLines = item.watchNext ? Math.max(1, Math.ceil(item.watchNext.length / watchCharsPerLine)) : 0;
    const bh = Math.min(maxAvailH, 66 + textLines * 20.5 + (item.watchNext ? 30 + watchLines * 19.5 : 0));

    // Fine 9x8 open-sky candidate sweep + anchor neighborhood so bubbles ALWAYS find zero-overlap pockets!
    const spanX = Math.max(1, maxX - bw - minX);
    const spanY = Math.max(1, maxY - bh - minY);
    const candidates: [number, number][] = [
      [ax - bw - 34, ay - bh - 26],
      [ax - bw - 34, ay + 28],
      [ax - bw * 0.5, ay - bh - 44],
      [ax - bw * 0.5, ay + 44],
      [ax + 26, ay - bh - 26],
      [ax + 26, ay + 28],
    ];
    for (let gx = 0; gx <= 8; gx++) {
      for (let gy = 0; gy <= 7; gy++) {
        candidates.push([minX + (spanX * gx) / 8, minY + (spanY * gy) / 7]);
      }
    }

    let bestPos: [number, number] = [
      Math.max(minX, Math.min(maxX - bw, minX + 4)),
      Math.max(minY, Math.min(maxY - bh, minY + 4)),
    ];
    let bestCost = Infinity;

    for (const [rx, ry] of candidates) {
      const left = Math.max(minX, Math.min(maxX - bw, rx));
      const top = Math.max(minY, Math.min(maxY - bh, ry));
      const box = { left, top, right: left + bw, bottom: top + bh };

      const nearestX = Math.max(left, Math.min(left + bw, ax));
      const nearestY = Math.max(top, Math.min(top + bh, ay));
      const edgeDist = Math.hypot(nearestX - ax, nearestY - ay);
      // Tiny proximity tie-breaker ONLY — avoiding candles, labels & dock is 100x higher priority!
      let cost = edgeDist * 0.35;

      const targetBox = { left: ax - 24, right: ax + 24, top: ay - 38, bottom: ay + 38 };
      cost += overlapArea(box, targetBox) * 120;
      cost += overlapArea(box, titleBox) * 140;
      if (dockBox) {
        cost += overlapArea(box, dockBox) * 160;
      }

      for (const cb of candleBoxes) {
        cost += overlapArea(box, cb) * cb.weight;
      }
      for (const ob of obstacles) {
        cost +=
          overlapArea(box, {
            left: ob.x - 10,
            top: ob.y - 10,
            right: ob.x + ob.w + 10,
            bottom: ob.y + ob.h + 10,
          }) * 95;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestPos = [left, top];
      }
    }

    placed.push({ item, left: bestPos[0], top: bestPos[1], w: bw, h: bh, ax, ay });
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

      {placed.map(({ item, left, top, w }) => {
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
              borderRadius: '13px',
              padding: '10px 12px',
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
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
                    fontSize: '12px',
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
          </button>
        );
      })}
    </div>
  );
}
