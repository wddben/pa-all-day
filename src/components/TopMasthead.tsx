import { BookOpen, Compass, Film, Layers, Lock, Newspaper, Search, SlidersHorizontal, SunMoon, Zap } from 'lucide-react';
import {
  MARKET_CATALOG,
  type MarketBundleId,
  type PARealm,
  type ThemeId,
  type UserProgressState,
} from '../types/schema';
import { getRealmDef, isIctLensUnlocked, isMarketUnlocked } from '../engine/progressionEngine';
import { BgmPopoverButton } from './BgmPopoverButton';

export type StudioView = 'CINEMA' | 'LABS' | 'THEATER' | 'DOJO' | 'VAULT';

interface TopMastheadProps {
  activeView: StudioView;
  onChangeView: (view: StudioView) => void;
  bundleId: MarketBundleId;
  onSelectBundle: (id: MarketBundleId) => void;
  onLockedHint: (msg: string) => void;
  progress: UserProgressState;
  effectiveRealm: PARealm;
  onToggleIctLens: () => void;
  onOpenNewsArchive: () => void;
  hasNewsMilestones?: boolean;
  onOpenCommandPalette: () => void;
  onOpenMastery: () => void;
  onOpenProfile: () => void;
  onCycleTheme: () => void;
}

const THEME_SHORT: Record<ThemeId, string> = {
  obsidian: '墨',
  gallery: '白',
  paper: '纸',
  sovereign: '金',
};

export function TopMasthead({
  activeView,
  onChangeView,
  bundleId,
  onSelectBundle,
  onLockedHint,
  progress,
  effectiveRealm,
  onToggleIctLens,
  onOpenNewsArchive,
  hasNewsMilestones = false,
  onOpenCommandPalette,
  onOpenMastery,
  onOpenProfile,
  onCycleTheme,
}: TopMastheadProps) {
  const realmDef = getRealmDef(effectiveRealm);
  const ictUnlocked = isIctLensUnlocked(progress);
  const ictOn = progress.preferences.ictLensEnabled && ictUnlocked;

  const navItems: { id: StudioView; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { id: 'LABS', label: '成长工坊', mobileLabel: '工坊', icon: <Zap size={14} /> },
    { id: 'VAULT', label: '原创六卷', mobileLabel: '六卷', icon: <BookOpen size={14} /> },
    { id: 'THEATER', label: '实盘剧场', mobileLabel: '剧场', icon: <Layers size={14} /> },
    { id: 'CINEMA', label: '实盘影院', mobileLabel: '影院', icon: <Film size={14} /> },
    { id: 'DOJO', label: '实战道场', mobileLabel: '道场', icon: <Compass size={14} /> },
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
      {/* Primary Row: Desktop single-line; Mobile row 1 (brand + market + tools) */}
      <div
        style={{
          height: '46px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '0 12px',
        }}
      >
        {/* Left: Brand Wordmark + Market Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexShrink: 1 }}>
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
            <span className="hidden lg:inline type-meta" style={{ color: 'var(--ink-muted)' }}>
              价格行为影院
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
                minWidth: '92px',
                maxWidth: '142px',
                padding: '0 7px',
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
                  height: '30px',
                  padding: '0 10px',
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

        {/* Right: ICT Lens Toggle + Six-Realm Progression + Theme + Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {activeView === 'CINEMA' && (
            <button
              type="button"
              onClick={() => {
                if (!ictUnlocked) {
                  onLockedHint('「ICT 同图双语滤镜」在五境「透视」开放，也可在六境面板一键开启自由沙盒体验');
                  return;
                }
                onToggleIctLens();
              }}
              title="切换 ICT ↔ Brooks 同图双语对照滤镜"
              className="hidden sm:inline-flex ui-interactive type-meta"
              style={{
                height: '30px',
                padding: '0 9px',
                borderRadius: '8px',
                border: ictOn ? '1px solid var(--ict)' : '1px solid var(--border-hairline)',
                backgroundColor: ictOn ? 'var(--ict-soft)' : 'var(--bg-canvas)',
                color: ictOn ? 'var(--ict)' : 'var(--ink-muted)',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {!ictUnlocked && <Lock size={12} />}
              <span>ICT滤镜</span>
            </button>
          )}

          {activeView === 'CINEMA' && hasNewsMilestones && (
            <button
              type="button"
              onClick={onOpenNewsArchive}
              title="历史财经电报"
              className="hidden sm:inline-flex ui-interactive type-meta"
              style={{
                height: '30px',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-secondary)',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Newspaper size={13} />
              <span className="hidden sm:inline">电报</span>
            </button>
          )}

          <BgmPopoverButton />

          <button
            type="button"
            onClick={onOpenMastery}
            className="ui-interactive type-meta"
            style={{
              height: '30px',
              padding: '0 9px',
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
            onClick={onOpenCommandPalette}
            aria-label="全站瞬移搜索 (Ctrl+K)"
            title="全站瞬移搜索 · 支持同义词展开 (Ctrl+K / ⌘K)"
            className="ui-interactive type-meta"
            style={{
              height: '30px',
              padding: '0 8px',
              borderRadius: '8px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
            }}
          >
            <Search size={14} />
            <span className="hidden xl:inline" style={{ fontSize: '11.5px', opacity: 0.75 }}>⌘K</span>
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            title="切换外观皮肤（深墨 / 画廊白 / 暖纸 / 黑金）"
            className="hidden sm:inline-flex ui-interactive type-meta"
            style={{
              height: '30px',
              padding: '0 8px',
              borderRadius: '8px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-secondary)',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
            }}
          >
            <SunMoon size={14} />
            <span>{THEME_SHORT[progress.theme]}</span>
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="盘感档案与偏好设置"
            className="ui-interactive"
            style={{
              height: '30px',
              width: '30px',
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

      {/* Clean Row 2 Nav Bar on Mobile (< 768px): 4 equal-width tabs, ZERO overlap/clipping */}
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
