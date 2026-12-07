interface CinemaSubtitleOverlayProps {
  enabled: boolean;
  suppressed?: boolean;
  cues: string[];
  activeCueIdx: number;
  badge?: string;
}

export function CinemaSubtitleOverlay({
  enabled,
  suppressed = false,
  cues,
  activeCueIdx,
  badge,
}: CinemaSubtitleOverlayProps) {
  if (!enabled || suppressed || cues.length === 0) return null;
  const idx = Math.max(0, Math.min(cues.length - 1, activeCueIdx));
  const text = cues[idx];
  if (!text) return null;

  return (
    <div
      className="hidden md:flex"
      style={{
        position: 'absolute',
        left: '14px',
        right: '86px',
        bottom: '94px',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 18,
      }}
    >
      <div
        className="cinema-fade"
        style={{
          maxWidth: '640px',
          padding: '8px 14px',
          borderRadius: '10px',
          backgroundColor: 'var(--bg-dock)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          border: '1px solid var(--border-hairline)',
          boxShadow: 'var(--shadow-dock)',
          textAlign: 'center',
        }}
      >
        {badge && (
          <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, fontSize: '12.5px', marginBottom: '2px' }}>
            {badge}
          </div>
        )}
        <div className="type-meta" style={{ color: 'var(--ink-primary)', lineHeight: 1.5, fontWeight: 500 }}>
          {text}
        </div>
      </div>
    </div>
  );
}
