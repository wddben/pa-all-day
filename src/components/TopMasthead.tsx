import { BookOpen, Compass, Film, Layers, SlidersHorizontal, Zap } from 'lucide-react';
import {
  MARKET_CATALOG,
  type MarketBundleId,
  type PARealm,
  type UserProgressState,
} from '../types/schema';
import { getRealmDef, isMarketUnlocked } from '../engine/progressionEngine';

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

  const navItems: { id: StudioView; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { id: 'LABS', label: '成长工坊', mobileLabel: '工坊', icon: <Zap size={13} /> },
    { id: 'VAULT', label: '原创六卷', mobileLabel: '六卷', icon: <BookOpen size={13} /> },
    { id: 'THEATER', label: '实盘剧场', mobileLabel: '剧场', icon: <Layers size={13} /> },
    { id: 'CINEMA', label: '实盘影院', mobileLabel: '影院', icon: <Film size={13} /> },
    { id: 'DOJO', label: '实战道场', mobileLabel: '道场', icon: <Compass size={13} /> },
  ];

  const assetGroups = ['历史日线', '股指', '贵金属', '加密', '外汇'] as const;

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
      {/* Ultra-Calm 3-Zone Header: Brand+Market | Minimal Nav | Realm+Settings */}
      <div
        style={{
          height: '46px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '0 14px',
        }}
      >
        {/* Left: Brand Wordmark + Market Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flexShrink: 1 }}>
          <button
            type="button"
            onClick={() => onChangeView('CINEMA')}
            className="ui-interactive"
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'baseline',
              gap: '6px',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: '17px',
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
                minWidth: '90px',
                maxWidth: '138px',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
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

        {/* Center Nav on Tablet / Desktop (>= 768px) */}
        <nav
          aria-label="主功能视图切换"
          className="hidden md:inline-flex"
          style={{
            alignItems: 'center',
            gap: '2px',
            padding: '3px',
            borderRadius: '10px',
            backgroundColor: 'var(--seg-track-bg)',
            border: '1px solid var(--border-hairline)',
            flexShrink: 0,
          }}
        >
          {navItems.map((it) => {
            const active = activeView === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => onChangeView(it.id)}
                className="ui-interactive type-meta"
                style={{
                  height: '29px',
                  padding: '0 11px',
                  borderRadius: '7px',
                  border: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  backgroundColor: active ? 'var(--seg-active-bg)' : 'transparent',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  fontWeight: active ? 650 : 500,
                }}
              >
                {it.icon}
                <span>{it.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: ONLY 2 Calm Controls — Six-Realm Badge & Unified Settings/Tools */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onOpenMastery}
            title="六境修炼与 39 核心图谱"
            className="ui-interactive type-meta"
            style={{
              height: '30px',
              padding: '0 10px',
              borderRadius: '8px',
              border: '1px solid var(--accent)',
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
              fontWeight: 650,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {progress.preferences.sandboxMode ? '沙盒全开' : realmDef.badge}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="设置与更多工具"
            title="主题皮肤、静心雅乐、全站搜索与画布偏好"
            className="ui-interactive"
            style={{
              height: '30px',
              width: '32px',
              borderRadius: '8px',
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

      {/* Clean Row 2 Nav Bar on Mobile (< 768px) */}
      <nav
        aria-label="移动端主功能导航"
        className="flex md:hidden"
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
