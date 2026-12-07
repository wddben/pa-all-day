import { Music2, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BGM_TRACKS, bgmEngine } from '../engine/bgmEngine';
import type { BgmMode } from '../types/schema';

export function BgmPopoverButton() {
  const [snap, setSnap] = useState(() => bgmEngine.getSnapshot());
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => bgmEngine.subscribe(setSnap), []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const activeTrack = BGM_TRACKS.find((t) => t.id === snap.mode) ?? BGM_TRACKS[0];

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="ui-interactive type-meta"
        title="静心学习雅乐（《茉莉花》三乐章与静水慢板 · 快捷键 M）"
        style={{
          height: '30px',
          padding: '0 8px',
          borderRadius: '8px',
          border: snap.playing ? '1px solid var(--bull)' : '1px solid var(--border-hairline)',
          backgroundColor: snap.playing ? 'var(--bull-soft)' : 'var(--bg-canvas)',
          color: snap.playing ? 'var(--bull)' : 'var(--ink-secondary)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          cursor: 'pointer',
          fontWeight: snap.playing ? 650 : 500,
          whiteSpace: 'nowrap',
        }}
      >
        <Music2 size={13} />
        <span className="hidden sm:inline">{snap.playing ? activeTrack.shortLabel : '雅乐'}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="静心背景雅乐控制"
          className="cinema-fade"
          style={{
            position: 'absolute',
            top: '36px',
            right: 0,
            width: '264px',
            zIndex: 60,
            borderRadius: '12px',
            border: '1px solid var(--border-strong)',
            backgroundColor: 'var(--bg-elevated)',
            boxShadow: 'var(--shadow-dock)',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
              ✿ 静心雅乐
            </div>
            <button
              type="button"
              onClick={() => bgmEngine.toggle()}
              className="ui-interactive type-meta"
              style={{
                padding: '5px 11px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: snap.playing ? 'var(--bull)' : 'var(--accent)',
                color: '#FFFFFF',
                fontWeight: 650,
                cursor: 'pointer',
              }}
            >
              {snap.playing ? '暂停' : '奏响'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {BGM_TRACKS.map((tr) => {
              const active = snap.mode === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => {
                    bgmEngine.setMode(tr.id as BgmMode);
                    if (!snap.playing) bgmEngine.start();
                  }}
                  className="ui-interactive"
                  style={{
                    textAlign: 'left',
                    padding: '7px 9px',
                    borderRadius: '8px',
                    border: active ? '1px solid var(--bull)' : '1px solid var(--border-hairline)',
                    backgroundColor: active ? 'var(--bull-soft)' : 'var(--bg-canvas)',
                    cursor: 'pointer',
                  }}
                >
                  <div className="type-meta" style={{ fontWeight: active ? 700 : 600, color: active ? 'var(--bull)' : 'var(--ink-primary)', fontSize: '12.5px' }}>
                    {tr.title}
                  </div>
                  <div className="type-meta" style={{ fontSize: '11px', color: 'var(--ink-muted)', marginTop: '1px' }}>
                    {tr.desc}
                  </div>
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              paddingTop: '6px',
              borderTop: '1px solid var(--border-hairline)',
            }}
          >
            {snap.volume <= 0.03 ? (
              <VolumeX size={14} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
            ) : (
              <Volume2 size={14} style={{ color: 'var(--bull)', flexShrink: 0 }} />
            )}
            <input
              type="range"
              aria-label="雅乐音量"
              min={5}
              max={70}
              value={Math.round(snap.volume * 100)}
              onChange={(e) => bgmEngine.setVolume(Number(e.target.value) / 100)}
              style={{ flex: 1, accentColor: 'var(--bull)', cursor: 'pointer' }}
            />
            <span className="type-meta num-tabular" style={{ fontSize: '11.5px', color: 'var(--ink-muted)', minWidth: '30px', textAlign: 'right' }}>
              {Math.round(snap.volume * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
