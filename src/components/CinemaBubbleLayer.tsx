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
  text: string;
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
 * Zero-Occlusion Chart-Anchored Callout Bubble Layer:
 * Scans visible candles and automatically floats into open sky/floor/right whitespace
 * with an SVG hairline leader pointing straight to the exact PA event candle.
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
    const ttlMs = latestBubble.ttlMs ?? 9200;
    setBubbles((prev) => {
      const filtered = prev.filter((b) => b.barIdx !== latestBubble.barIdx);
      return [...filtered.slice(-1), { ...latestBubble, uid, elapsedMs: 0, ttlMs }];
    });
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
      : 'var(--border-strong)';

  const candleHalfW = Math.max(4, viewport.candleWidth * 0.6) + 5;
  const candleBoxes: { left: number; right: number; top: number; bottom: number; weight: number }[] = [];
  for (let i = viewport.startIdx; i <= viewport.endIdx; i++) {
    const cx = viewport.indexToX(i);
    const yTop = viewport.priceToY(bars.h[i]) - 6;
    const yBot = viewport.priceToY(bars.l[i]) + 6;
    const isRecent = viewport.endIdx - i <= 14;
    candleBoxes.push({
      left: cx - candleHalfW,
      right: cx + candleHalfW,
      top: yTop,
      bottom: yBot,
      weight: isRecent ? 4 : 1,
    });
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
  const minY = viewport.plotTop + 14;
  // Stay strictly above BOTH the floating dock (bottom 34px) AND subtitle toast (bottom 94px + ~76px height)
  const bottomReserved = viewport.width >= 768 ? 196 : 24;
  const maxY = Math.max(minY + 64, viewport.plotTop + viewport.plotHeight - bottomReserved);

  for (const item of bubbles) {
    if (item.barIdx < viewport.startIdx || item.barIdx > viewport.endIdx) continue;
    const ax = viewport.indexToX(item.barIdx);
    const ay = viewport.priceToY(item.price);
    const bw = Math.min(238, Math.max(162, viewport.plotWidth * 0.3));
    const bh = item.badge ? 56 : 42;

    const candidates: [number, number][] = [
      [maxX - bw, minY + 6],
      [minX + 8, minY + 6],
      [ax + 26, ay - bh - 34],
      [ax - bw - 26, ay - bh - 34],
      [ax + 26, ay + 30],
      [ax - bw - 26, ay + 30],
      [minX + 8, maxY - bh],
      [maxX - bw, maxY - bh],
    ];

    let bestPos = candidates[0];
    let bestCost = Infinity;

    for (const [rx, ry] of candidates) {
      const left = Math.max(minX, Math.min(maxX - bw, rx));
      const top = Math.max(minY, Math.min(maxY - bh, ry));
      const box = { left, top, right: left + bw, bottom: top + bh };

      let cost = Math.hypot(left + bw * 0.5 - ax, top + bh * 0.5 - ay) * 0.05;
      for (const cb of candleBoxes) {
        cost += overlapArea(box, cb) * cb.weight;
      }
      for (const ob of obstacles) {
        cost += overlapArea(box, { left: ob.x - 4, top: ob.y - 4, right: ob.x + ob.w + 4, bottom: ob.y + ob.h + 4 }) * 16;
      }
      for (const pl of placed) {
        cost += overlapArea(box, { left: pl.left, top: pl.top, right: pl.left + pl.w, bottom: pl.top + pl.h }) * 14;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestPos = [left, top];
      }
    }

    if (bestCost > 4800) continue;

    placed.push({ item, left: bestPos[0], top: bestPos[1], w: bw, h: bh, ax, ay });
  }

  if (placed.length === 0) return null;

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 14, overflow: 'hidden' }}>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {placed.map(({ item, left, top, w, h, ax, ay }) => {
          const cx = Math.max(left + 12, Math.min(left + w - 12, ax));
          const cy = ay < top ? top : ay > top + h ? top + h : top + h * 0.5;
          const col = toneColor(item.tone);
          const fade = item.elapsedMs > item.ttlMs - 900 ? Math.max(0.15, (item.ttlMs - item.elapsedMs) / 900) : 1;
          return (
            <g key={`l_${item.uid}`} opacity={fade}>
              <line x1={ax} y1={ay} x2={cx} y2={cy} stroke={col} strokeWidth={1.25} strokeDasharray="3 3" opacity={0.78} />
              <circle cx={ax} cy={ay} r={4.2} fill="var(--bg-canvas)" stroke={col} strokeWidth={2} />
            </g>
          );
        })}
      </svg>

      {placed.map(({ item, left, top, w }) => {
        const col = toneColor(item.tone);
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
              opacity: fade,
              pointerEvents: 'auto',
              textAlign: 'left',
              cursor: 'pointer',
              backgroundColor: 'var(--bg-dock)',
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
              border: `1px solid ${col}`,
              borderLeftWidth: '3px',
              borderRadius: '10px',
              padding: '7px 10px',
              boxShadow: 'var(--shadow-dock)',
            }}
          >
            {item.badge && (
              <div className="type-meta" style={{ color: col, fontWeight: 700, marginBottom: '2px', fontSize: '12px' }}>
                {item.badge}
              </div>
            )}
            <div
              className="type-meta"
              style={{
                color: 'var(--ink-primary)',
                lineHeight: 1.42,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {item.text}
            </div>
          </button>
        );
      })}
    </div>
  );
}
