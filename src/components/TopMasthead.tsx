import {
  BookOpen,
  ChevronDown,
  Compass,
  Film,
  Layers,
  Music2,
  SlidersHorizontal,
  Volume2,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  MARKET_CATALOG,
  type BgmMode,
  type MarketBundleId,
  type PARealm,
  type UserProgressState,
} from '../types/schema';
import {
  getProgressToNextRealm,
  getRealmDef,
  isMarketUnlocked,
  TOTAL_PA_BUDGET_HOURS,
} from '../engine/progressionEngine';
import { BGM_TRACKS, bgmEngine } from '../engine/bgmEngine';

export type StudioView = 'CINEMA' | 'LABS' | 'THEATER' | 'DOJO' | 'VAULT';

interface TopMastheadProps {
  activeView: StudioView;
  onChangeView: (view: StudioView) => void;
  bundleId: MarketBundleId;
  onSelectBundle: (id: MarketBundleId) => void;
  onLockedHint: (msg: string) => void;
  progress: UserProgressState;
  effectiveRealm: PARealm;
  onOpenMastery: () => void;
  onOpenProfile: () => void;
}

export function TopMasthead({
  activeView,
  onChangeView,
  bundleId,
  onSelectBundle,
  onLockedHint,
  progress,
  effectiveRealm,
  onOpenMastery,
  onOpenProfile,
}: TopMastheadProps) {
  const realmDef = getRealmDef(effectiveRealm);
  const realmProg = getProgressToNextRealm(progress);
  const [bgmSnap, setBgmSnap] = useState(() => bgmEngine.getSnapshot());
  const [musicMenuOpen, setMusicMenuOpen] = useState(false);
  const musicWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => bgmEngine.subscribe(setBgmSnap), []);

  useEffect(() => {
    if (!musicMenuOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (musicWrapRef.current && !musicWrapRef.current.contains(e.target as Node)) {
        setMusicMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDocDown);
    return () => window.removeEventListener('pointerdown', onDocDown);
  }, [musicMenuOpen]);

  const hoursNow = realmProg.hoursNow;
  const targetHours = progress.preferences.sandboxMode
    ? TOTAL_PA_BUDGET_HOURS
    : realmProg.next
    ? realmProg.next.requiredHours
    : TOTAL_PA_BUDGET_HOURS;
  const hoursBarPct = progress.preferences.sandboxMode
    ? Math.max(0, Math.min(100, (hoursNow / TOTAL_PA_BUDGET_HOURS) * 100))
    : realmProg.next
    ? realmProg.hoursPct
    : Math.max(0, Math.min(100, (hoursNow / TOTAL_PA_BUDGET_HOURS) * 100));

  const navItems: { id: StudioView; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { id: 'LABS', label: '成长工坊', mobileLabel: '工坊', icon: <Zap size={13} /> },
    { id: 'VAULT', label: '原创六卷', mobileLabel: '六卷', icon: <BookOpen size={13} /> },
    { id: 'THEATER', label: '实盘剧场', mobileLabel: '剧场', icon: <Layers size={13} /> },
    { id: 'CINEMA', label: '实盘影院', mobileLabel: '影院', icon: <Film size={13} /> },
    { id: 'DOJO', label: '实战道场', mobileLabel: '道场', icon: <Compass size={13} /> },
  ];

  const assetGroups = ['日内经典', '20年长河', '波段经典'] as const;

  return (
    <header
      style={{
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-hairline)',
        zIndex: 30,
      }}
    >
      {/* Mathematically Centered 3-Column Header: Brand+Market | Fixed Center Nav | Realm+Hours + Music + Settings */}
      <div className="masthead-row">
        {/* Left: Brand Wordmark + Market Selector (fixed left slot so center nav NEVER shifts!) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '9px',
            minWidth: 0,
            justifySelf: 'start',
          }}
        >
          <button
            type="button"
            onClick={() => onChangeView('CINEMA')}
            className="ui-interactive"
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              flexShrink: 0,
            }}
          >
            {/* Subtle Architectural Naked-K Brand Mark */}
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
              <rect x="2" y="2" width="20" height="20" rx="5.5" fill="var(--bg-canvas)" stroke="var(--border-strong)" strokeWidth="1.2" />
              <line x1="8" y1="9" x2="8" y2="18" stroke="var(--bear)" strokeWidth="1.5" strokeLinecap="round" />
              <rect x="6.5" y="11" width="3" height="4.5" rx="0.8" fill="var(--bear)" />
              <line x1="12.5" y1="8.5" x2="12.5" y2="16.5" stroke="var(--bull)" strokeWidth="1.5" strokeLinecap="round" />
              <rect x="11" y="10.2" width="3" height="3.8" rx="0.8" fill="var(--bull)" />
              <line x1="17" y1="5.5" x2="17" y2="14.5" stroke="var(--bull)" strokeWidth="1.5" strokeLinecap="round" />
              <rect x="15.5" y="7" width="3" height="5.5" rx="0.8" fill="var(--bull)" />
              <path d="M5.5 17.2 Q12 14.2 18.8 10.6" fill="none" stroke="var(--accent)" strokeWidth="1.35" strokeLinecap="round" />
            </svg>
            <span
              className="masthead-brand-text"
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: '16.5px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: 'var(--ink-primary)',
                whiteSpace: 'nowrap',
              }}
            >
              PA All Day
            </span>
          </button>

          {activeView === 'CINEMA' && (
            <select
              aria-label="选择真实市场与周期"
              value={bundleId}
              onChange={(e) => {
                const next = e.target.value as MarketBundleId;
                if (!isMarketUnlocked(next, progress)) {
                  const item = MARKET_CATALOG.find((m) => m.id === next);
                  onLockedHint(`「${item?.displayName}」在第 ${item?.minRealm} 境开放（可在六境中切换自由沙盒提前解锁）`);
                  return;
                }
                onSelectBundle(next);
              }}
              className="type-meta num-tabular ui-interactive"
              style={{
                height: '30px',
                minWidth: '86px',
                maxWidth: '126px',
                padding: '0 7px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              {assetGroups.map((cls) => (
                <optgroup key={cls} label={cls}>
                  {MARKET_CATALOG.filter((m) => m.assetClass === cls).map((m) => {
                    const unlocked = isMarketUnlocked(m.id, progress);
                    return (
                      <option key={m.id} value={m.id}>
                        {unlocked ? m.shortLabel : `🔒 ${m.shortLabel} (${m.minRealm}境)`}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>
          )}
        </div>

        {/* Wide screens keep all five sections on the same row. */}
        <nav aria-label="主功能视图切换" className="masthead-nav">
          {navItems.map((it) => {
            const active = activeView === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => onChangeView(it.id)}
                className={`ui-interactive type-meta masthead-nav-btn${active ? ' is-active' : ''}`}
              >
                <span style={{ color: active ? 'var(--accent)' : 'currentColor', display: 'inline-flex', alignItems: 'center' }}>
                  {it.icon}
                </span>
                <span>{it.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Realm + Hours Screen-Time Progress Bar | Standalone Ambient Music | Settings */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexShrink: 0,
            justifySelf: 'end',
          }}
        >
          {/* Realm Badge + Screen-Time Progress Bar (hours) */}
          <button
            type="button"
            onClick={onOpenMastery}
            title={`六境盘感时长：已累计 ${hoursNow.toFixed(2)} 小时 / 目标 ${targetHours} 小时（点击查看 48 小时精修地图）`}
            className="ui-interactive type-meta"
            style={{
              height: '32px',
              padding: '0 9px',
              borderRadius: '9px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <span
              style={{
                padding: '1px 6px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
                fontWeight: 700,
                fontSize: '12px',
                lineHeight: 1.35,
              }}
            >
              {progress.preferences.sandboxMode ? '沙盒' : realmDef.badge}
            </span>
            <span
              className="hidden sm:inline-flex masthead-hours"
              style={{
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: '40px',
                  height: '4.5px',
                  borderRadius: '99px',
                  backgroundColor: 'var(--seg-track-bg)',
                  overflow: 'hidden',
                  display: 'inline-block',
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    display: 'block',
                    height: '100%',
                    width: `${Math.max(hoursNow > 0 ? 6 : 0, hoursBarPct)}%`,
                    borderRadius: '99px',
                    backgroundColor: 'var(--accent)',
                    transition: 'width 300ms var(--ease-cinema)',
                  }}
                />
              </span>
              <span
                className="num-tabular"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'var(--ink-secondary)',
                }}
              >
                {hoursNow.toFixed(1)}h/{targetHours}h
              </span>
            </span>
          </button>

          {/* Standalone Ambient Music Toggle + Quick Track Picker */}
          <div ref={musicWrapRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <div
              style={{
                height: '32px',
                borderRadius: '9px',
                border: `1px solid ${bgmSnap.playing ? 'var(--accent)' : 'var(--border-hairline)'}`,
                backgroundColor: bgmSnap.playing ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                color: bgmSnap.playing ? 'var(--accent)' : 'var(--ink-secondary)',
                display: 'inline-flex',
                alignItems: 'center',
                overflow: 'hidden',
              }}
            >
              <button
                type="button"
                onClick={() => bgmEngine.toggle()}
                aria-label={bgmSnap.playing ? '暂停静心背景雅乐' : '播放静心背景雅乐'}
                title={bgmSnap.playing ? '暂停静心背景雅乐（快捷键 M）' : '播放静心背景雅乐（快捷键 M）'}
                className="ui-interactive"
                style={{
                  height: '100%',
                  padding: '0 8px',
                  border: 'none',
                  background: 'none',
                  color: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  cursor: 'pointer',
                }}
              >
                {bgmSnap.playing ? (
                  <span className="bgm-eq" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                ) : (
                  <Music2 size={14} />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMusicMenuOpen((v) => !v)}
                aria-label="选择背景雅乐曲目"
                title="切换曲目与音量"
                className="ui-interactive"
                style={{
                  height: '100%',
                  width: '20px',
                  padding: 0,
                  border: 'none',
                  borderLeft: `1px solid ${bgmSnap.playing ? 'rgba(184, 125, 20, 0.25)' : 'var(--border-hairline)'}`,
                  background: 'none',
                  color: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <ChevronDown size={11} />
              </button>
            </div>

            {musicMenuOpen && (
              <div
                role="menu"
                aria-label="静心背景雅乐选曲"
                className="cinema-fade"
                style={{
                  position: 'absolute',
                  top: '38px',
                  right: 0,
                  width: '236px',
                  padding: '10px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--bg-card-glass)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-card)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  zIndex: 55,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px 4px', borderBottom: '1px solid var(--border-hairline)' }}>
                  <span className="type-meta" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-primary)' }}>
                    静心背景雅乐
                  </span>
                  <button
                    type="button"
                    onClick={() => bgmEngine.toggle()}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '2px 8px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: bgmSnap.playing ? 'var(--bull)' : 'var(--accent)',
                      color: '#FFFFFF',
                      fontSize: '11px',
                      fontWeight: 650,
                      cursor: 'pointer',
                    }}
                  >
                    {bgmSnap.playing ? '播放中' : '开启'}
                  </button>
                </div>

                {BGM_TRACKS.map((trk) => {
                  const active = bgmSnap.mode === trk.id;
                  return (
                    <button
                      key={trk.id}
                      type="button"
                      onClick={() => {
                        bgmEngine.setMode(trk.id as BgmMode);
                        if (!bgmSnap.playing) bgmEngine.start();
                      }}
                      className="ui-interactive type-meta"
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        border: `1px solid ${active ? 'var(--accent)' : 'transparent'}`,
                        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                        color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1px',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: active ? 680 : 550 }}>{trk.title}</span>
                      <span style={{ fontSize: '10.5px', color: 'var(--ink-muted)' }}>{trk.desc}</span>
                    </button>
                  );
                })}

                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', paddingTop: '5px', borderTop: '1px solid var(--border-hairline)' }}>
                  <Volume2 size={13} color="var(--ink-muted)" />
                  <input
                    type="range"
                    min={5}
                    max={75}
                    value={Math.round(bgmSnap.volume * 100)}
                    onChange={(e) => bgmEngine.setVolume(Number(e.target.value) / 100)}
                    aria-label="背景雅乐音量"
                    style={{ flex: 1, accentColor: 'var(--accent)', cursor: 'pointer' }}
                  />
                  <span className="num-tabular type-meta" style={{ fontSize: '11px', color: 'var(--ink-muted)', width: '28px', textAlign: 'right' }}>
                    {Math.round(bgmSnap.volume * 100)}%
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="设置与更多工具"
            title="主题皮肤、全站搜索与画布偏好"
            className="ui-interactive"
            style={{
              height: '32px',
              width: '32px',
              borderRadius: '9px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </div>

      {/* Narrow windows use a separate row to keep the controls clickable. */}
      <nav
        aria-label="移动端主功能导航"
        className="flex lg:hidden"
        style={{
          padding: '0 10px 7px',
          gap: '4px',
        }}
      >
        {navItems.map((it) => {
          const active = activeView === it.id;
          return (
            <button
              key={`mob_${it.id}`}
              type="button"
              onClick={() => onChangeView(it.id)}
              className="ui-interactive type-meta"
              style={{
                flex: 1,
                height: '30px',
                padding: '0 4px',
                borderRadius: '7px',
                border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                backgroundColor: active ? 'var(--seg-active-bg)' : 'var(--seg-track-bg)',
                color: active ? 'var(--ink-primary)' : 'var(--ink-muted)',
                fontWeight: active ? 650 : 500,
              }}
            >
              <span>{it.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
