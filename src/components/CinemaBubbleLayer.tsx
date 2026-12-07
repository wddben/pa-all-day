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
 * Near-Bar Self-Contained Callout Card Layer:
 * Always stays tethered close to its target candle (NEVER flies 1,000px to the far corner!),
 * clears the top X-Ray HUD bar cleanly, and displays a complete 2-point PA insight without "..." clipping.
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
    // Keep only the latest crisp callout card so the stage stays calm, uncluttered, and near-bar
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
      : 'var(--border-strong)';

  const candleHalfW = Math.max(4, viewport.candleWidth * 0.6) + 4;
  const candleBoxes: { left: number; right: number; top: number; bottom: number; weight: number }[] = [];
  for (let i = viewport.startIdx; i <= viewport.endIdx; i++) {
    const cx = viewport.indexToX(i);
    const yTop = viewport.priceToY(bars.h[i]) - 6;
    const yBot = viewport.priceToY(bars.l[i]) + 6;
    const isRecent = viewport.endIdx - i <= 10;
    candleBoxes.push({
      left: cx - candleHalfW,
      right: cx + candleHalfW,
      top: yTop,
      bottom: yBot,
      weight: isRecent ? 3.5 : 0.85,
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

  const minX = viewport.plotLeft + 12;
  const maxX = viewport.plotLeft + viewport.plotWidth - 12;
  // Stay cleanly BELOW the top X-Ray HUD strip (~42px) so it never collides with hover/symbol header
  const minY = viewport.plotTop + 48;
  // Stay strictly above floating dock + subtitle overlay
  const bottomReserved = viewport.width >= 768 ? 196 : 24;
  const maxY = Math.max(minY + 96, viewport.plotTop + viewport.plotHeight - bottomReserved);

  for (const item of bubbles) {
    if (item.barIdx < viewport.startIdx || item.barIdx > viewport.endIdx) continue;
    const ax = viewport.indexToX(item.barIdx);
    const ay = viewport.priceToY(item.price);
    const bw = Math.min(296, Math.max(246, viewport.plotWidth * 0.34));
    const bh = item.watchNext ? 102 : 76;

    // Strictly local neighborhood candidates anchored close to (ax, ay) — ZERO far-corner flying!
    const candidates: [number, number][] = [
      [ax - bw - 26, ay - bh - 18],
      [ax - bw - 26, ay + 20],
      [ax - bw - 30, ay - bh * 0.5],
      [ax - bw * 0.68, ay - bh - 34],
      [ax - bw * 0.68, ay + 34],
      [ax - bw - 64, ay - bh - 48],
      [ax - bw - 64, ay + 48],
      [ax + 24, ay - bh - 18],
      [ax + 24, ay + 20],
      [ax - bw * 0.95, minY + 6],
      [ax - bw * 0.95, maxY - bh - 4],
    ];

    let bestPos: [number, number] = [
      Math.max(minX, Math.min(maxX - bw, ax - bw - 26)),
      Math.max(minY, Math.min(maxY - bh, ay - bh * 0.5)),
    ];
    let bestCost = Infinity;

    for (const [rx, ry] of candidates) {
      const left = Math.max(minX, Math.min(maxX - bw, rx));
      const top = Math.max(minY, Math.min(maxY - bh, ry));
      const box = { left, top, right: left + bw, bottom: top + bh };

      // Strong proximity pull: penalize distance heavily so leader line stays short & immediately readable!
      const nearestX = Math.max(left, Math.min(left + bw, ax));
      const nearestY = Math.max(top, Math.min(top + bh, ay));
      const edgeDist = Math.hypot(nearestX - ax, nearestY - ay);
      let cost = edgeDist * 6.5 + (edgeDist > 210 ? (edgeDist - 210) * 18 : 0);

      // Avoid covering the target candle itself
      const targetBox = { left: ax - 14, right: ax + 14, top: ay - 26, bottom: ay + 26 };
      cost += overlapArea(box, targetBox) * 35;

      for (const cb of candleBoxes) {
        cost += overlapArea(box, cb) * cb.weight;
      }
      for (const ob of obstacles) {
        cost +=
          overlapArea(box, {
            left: ob.x - 4,
            top: ob.y - 4,
            right: ob.x + ob.w + 4,
            bottom: ob.y + ob.h + 4,
          }) * 12;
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
          // Connect leader cleanly from the target bar to the closest point on the bubble perimeter
          const cx = Math.max(left + 12, Math.min(left + w - 12, ax));
          const cy = Math.max(top + 10, Math.min(top + h - 10, ay));
          const col = toneColor(item.tone);
          const fade = item.elapsedMs > item.ttlMs - 900 ? Math.max(0.15, (item.ttlMs - item.elapsedMs) / 900) : 1;
          return (
            <g key={`l_${item.uid}`} opacity={fade}>
              <line
                x1={ax}
                y1={ay}
                x2={cx}
                y2={cy}
                stroke={col}
                strokeWidth={1.35}
                strokeDasharray="3 3"
                opacity={0.82}
              />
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
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: `1px solid ${col}`,
              borderLeftWidth: '3.5px',
              borderRadius: '11px',
              padding: '8px 11px',
              boxShadow: 'var(--shadow-dock)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            {item.badge && (
              <div className="type-meta" style={{ color: col, fontWeight: 700, fontSize: '12px', lineHeight: 1.3 }}>
                {item.badge}
              </div>
            )}
            <div
              className="type-meta"
              style={{
                color: 'var(--ink-primary)',
                lineHeight: 1.48,
                fontSize: '12px',
              }}
            >
              {item.text}
            </div>
            {item.watchNext && (
              <div
                className="type-meta"
                style={{
                  color: 'var(--ink-secondary)',
                  lineHeight: 1.45,
                  fontSize: '11.5px',
                  paddingTop: '3px',
                  borderTop: '1px dashed var(--border-hairline)',
                }}
              >
                <strong style={{ color: col, fontWeight: 650 }}>盯下步：</strong>
                {item.watchNext}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
