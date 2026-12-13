import {
  ArrowRight,
  BookOpen,
  Compass,
  Film,
  Layers,
  Search,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MARKET_CATALOG,
  type MarketBundleId,
  type OriginalCurriculumIndex,
  type V4TheaterEpisode,
  type VaultCatalog,
} from '../types/schema';
import type { DojoSubTab } from './DojoHubView';

interface CommandPaletteProps {
  open: boolean;
  curriculum: OriginalCurriculumIndex | null;
  catalog: VaultCatalog | null;
  theaters: V4TheaterEpisode[];
  onClose: () => void;
  onSelectMarket: (id: MarketBundleId) => void;
  onTargetCore: (coreId: string) => void;
  onOpenUnit: (chapterId: string) => void;
  onOpenGlossary: (term: string) => void;
  onLaunchTheater: (episodeId: string) => void;
  onOpenDojoTab: (tab: DojoSubTab) => void;
}

const PA_SYNONYMS: string[][] = [
  ['跟进', '跟随', 'ft', 'follow-through'],
  ['震荡区间', '交易区间', '区间', 'tr', 'range'],
  ['等距运动', '等距目标', '测量移动', 'mm', 'measured move'],
  ['主要趋势反转', 'mtr', '反转'],
  ['公允价值缺口', 'fvg', '失衡', '缺口', 'measuring gap'],
  ['扫流动性', '流动性扫荡', '失败突破', 'bsl', 'ssl', 'sweep'],
  ['结构转变', 'mss', '位移', 'always in'],
  ['铁丝网', '紧密区间', 'barbwire', 'tight tr'],
  ['楔形', '三推', 'wedge', 'three pushes'],
  ['均线缺口', '20gb', 'mag', 'ema'],
];

function expandQueryTokens(raw: string): string[][] {
  const toks = raw.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return toks.map((t) => {
    const set = new Set<string>([t]);
    for (const grp of PA_SYNONYMS) {
      if (grp.some((w) => t.includes(w) || w.includes(t))) {
        for (const w of grp) set.add(w);
      }
    }
    return [...set];
  });
}

function matchesGroups(haystack: string, groups: string[][]): boolean {
  if (groups.length === 0) return true;
  const low = haystack.toLowerCase();
  return groups.every((alts) => alts.some((a) => low.includes(a)));
}

interface PaletteHit {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  icon: 'dojo' | 'market' | 'core' | 'unit' | 'kchart' | 'glossary';
  run: () => void;
}

export function CommandPalette({
  open,
  curriculum,
  catalog,
  theaters,
  onClose,
  onSelectMarket,
  onTargetCore,
  onOpenUnit,
  onOpenGlossary,
  onLaunchTheater,
  onOpenDojoTab,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const hits = useMemo<PaletteHit[]>(() => {
    const groups = expandQueryTokens(query);
    const out: PaletteHit[] = [];

    // 1. Quick Growth Workshop Labs
    const labs: { id: string; tab: DojoSubTab; title: string; sub: string; kw: string }[] = [
      { id: 'lab_rx', tab: 'PRESCRIPTION', title: '六境阶梯成长主线', sub: '清晰规划每境的「读六卷 → 看实盘剧场 → 练盲图/点图」三步曲', kw: '六境 成长 路线 今日功课 主线' },
      { id: 'lab_sandbox', tab: 'SANDBOX', title: 'K 线解剖互动沙盘（动手塑形）', sub: '拖动开盘/收盘/振幅与背景，亲手感受语义翻转', kw: 'k线 解剖 沙盘 反转k 形态 互动' },
      { id: 'lab_eq', tab: 'EQUATION', title: 'Al Brooks 交易者方程热力曲面', sub: 'P × R − (1−P) × L · √T 陷阱 · 马丁格尔', kw: '交易者方程 equation 概率 胜率 马丁格尔 1分钟' },
      { id: 'lab_cycle', tab: 'CYCLE', title: '市场周期星环与 5 维强势体检', sub: '脉冲 → 紧通道 → 宽通道 → 区间 → 铁丝网', kw: '市场周期 强势清单 体检 铁丝网 cycle' },
    ];
    for (const l of labs) {
      if (matchesGroups(`${l.title} ${l.sub} ${l.kw}`, groups)) {
        out.push({
          id: l.id,
          group: '交互实验室',
          title: l.title,
          subtitle: l.sub,
          icon: 'dojo',
          run: () => {
            onOpenDojoTab(l.tab);
            onClose();
          },
        });
      }
    }

    // 2. 39 Core Capabilities (1-click Targeted Weakness Replay!)
    const allCores = catalog?.coreGroups.flatMap((g) => g.cores) ?? [];
    let coreCnt = 0;
    for (const c of allCores) {
      if (coreCnt >= (query.trim() ? 6 : 3)) break;
      if (matchesGroups(`${c.name} ${c.desc} ${c.id} ${c.group}`, groups)) {
        coreCnt++;
        out.push({
          id: `core_${c.id}`,
          group: '靶向刷盘能力',
          title: `靶向演练：${c.name}`,
          subtitle: `${c.group} · 跳入真实行情连续刷此能力`,
          icon: 'core',
          run: () => {
            onTargetCore(c.id);
            onClose();
          },
        });
      }
    }

    // 3. 10 Curated Classic Markets
    let mktCnt = 0;
    for (const m of MARKET_CATALOG) {
      if (mktCnt >= (query.trim() ? 6 : 3)) break;
      if (matchesGroups(`${m.displayName} ${m.shortLabel} ${m.symbol} ${m.assetClass} ${m.characterNote}`, groups)) {
        mktCnt++;
        out.push({
          id: `mkt_${m.id}`,
          group: '10 大经典实盘战场（日内 + 20 年日线）',
          title: m.displayName,
          subtitle: `${m.assetClass} · ${m.characterNote}`,
          icon: 'market',
          run: () => {
            onSelectMarket(m.id);
            onClose();
          },
        });
      }
    }

    // 4. 60 Self-Contained Original Six-Volume Chapters (rank exact title hits above synonym/body hits!)
    if (curriculum) {
      const rawToks = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const scoredChapters = curriculum.chapters
        .map((ch) => {
          const hay = `${ch.title} ${ch.subtitle} ${ch.coreAnchor} ${ch.id} ${ch.coreIds.join(' ')}`;
          if (!matchesGroups(hay, groups)) return null;
          const lowTitle = ch.title.toLowerCase();
          const lowSub = `${ch.subtitle} ${ch.coreAnchor}`.toLowerCase();
          let score = 0;
          for (const rt of rawToks) {
            if (lowTitle.includes(rt)) score += 100;
            else if (lowSub.includes(rt)) score += 30;
          }
          for (const alts of groups) {
            if (alts.some((a) => lowTitle.includes(a))) score += 20;
          }
          return { ch, score };
        })
        .filter((x): x is { ch: OriginalCurriculumIndex['chapters'][number]; score: number } => x !== null)
        .sort((a, b) => b.score - a.score || a.ch.order - b.ch.order)
        .slice(0, query.trim() ? 7 : 4);

      for (const { ch } of scoredChapters) {
        out.push({
          id: `ch_${ch.id}`,
          group: '原创六卷教材',
          title: `第 ${String(ch.order).padStart(2, '0')} 篇 · ${ch.title}`,
          subtitle: ch.coreAnchor.slice(0, 52),
          icon: 'unit',
          run: () => {
            onOpenUnit(ch.id);
            onClose();
          },
        });
      }
    }

    // 5. 24 Original Real-Market Interactive Theaters
    let thCnt = 0;
    for (const th of theaters) {
      if (thCnt >= (query.trim() ? 6 : 3)) break;
      if (matchesGroups(`${th.title} ${th.subtitle} ${th.tags.join(' ')} ${th.symbolLabel}`, groups)) {
        thCnt++;
        out.push({
          id: `th_${th.id}`,
          group: '24 场实盘交互剧场',
          title: `第 ${String(th.episodeNo).padStart(2, '0')} 场 · ${th.title}`,
          subtitle: `${th.symbolLabel} · ${th.acts.length} 幕真实行情与定格抉择`,
          icon: 'kchart',
          run: () => {
            onLaunchTheater(th.id);
            onClose();
          },
        });
      }
    }

    // 6. 165 Glossary entries (when typing)
    if (query.trim() && catalog) {
      let glCnt = 0;
      for (const g of catalog.glossary) {
        if (glCnt >= 5) break;
        if (matchesGroups(`${g.a} ${g.en} ${g.zh} ${g.d}`, groups)) {
          glCnt++;
          out.push({
            id: `gl_${g.a}_${g.zh}`,
            group: 'PA/ICT 词典速查',
            title: `${g.a} · ${g.zh} (${g.en})`,
            subtitle: g.d,
            icon: 'glossary',
            run: () => {
              onOpenGlossary(g.a || g.zh);
              onClose();
            },
          });
        }
      }
    }

    return out;
  }, [query, curriculum, catalog, theaters, onSelectMarket, onTargetCore, onOpenUnit, onOpenGlossary, onLaunchTheater, onOpenDojoTab, onClose]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(Math.max(0, hits.length - 1), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && hits[activeIdx]) {
        e.preventDefault();
        hits[activeIdx].run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, hits, activeIdx, onClose]);

  if (!open) return null;

  const renderIcon = (kind: PaletteHit['icon']) => {
    if (kind === 'dojo') return <Zap size={15} color="var(--accent)" />;
    if (kind === 'market') return <Film size={15} color="var(--bull)" />;
    if (kind === 'core') return <Target size={15} color="var(--ict)" />;
    if (kind === 'kchart') return <Layers size={15} color="var(--accent)" />;
    if (kind === 'glossary') return <Compass size={15} color="var(--ink-secondary)" />;
    return <BookOpen size={15} color="var(--ink-secondary)" />;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PA 全站瞬移搜索指令台"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 75,
        backgroundColor: 'var(--bg-overlay)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: 'min(10vh, 72px) 16px 24px',
      }}
    >
      <div
        className="cinema-fade"
        style={{
          width: 'min(640px, 100%)',
          maxHeight: '78vh',
          borderRadius: '16px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-dock)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <Search size={17} color="var(--accent)" style={{ flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="瞬移搜索：MTR、FVG、20GB、铁丝网、黄金 15m、交易者方程…"
            className="type-body"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              color: 'var(--ink-primary)',
            }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭指令台"
            style={{ border: 'none', background: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px' }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Hot PA/ICT Synonym Quick Chips */}
        {!query.trim() && (
          <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--border-hairline)', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {['MTR', '楔形', 'FVG', '20GB', '铁丝网', '交易者方程', '黄金 15m', 'ES 日线'].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setQuery(w)}
                className="ui-interactive type-meta"
                style={{
                  padding: '3px 9px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer',
                  fontSize: '12px',
                }}
              >
                {w}
              </button>
            ))}
          </div>
        )}

        <div className="editorial-scroll" style={{ flex: 1, padding: '8px' }}>
          {hits.length === 0 ? (
            <div className="type-meta" style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ink-muted)' }}>
              未找到匹配「{query}」的 PA/ICT 条目，可尝试输入缩写如 MTR / H2 / FVG / BSL / MM。
            </div>
          ) : (
            hits.map((h, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={h.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={h.run}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: active ? 'var(--bg-canvas)' : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <span style={{ flexShrink: 0 }}>{renderIcon(h.icon)}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {h.title}
                      </div>
                      <div className="type-meta" style={{ color: 'var(--ink-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {h.subtitle}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <span className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '11.5px' }}>
                      {h.group}
                    </span>
                    <ArrowRight size={13} color={active ? 'var(--accent)' : 'var(--ink-muted)'} />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
