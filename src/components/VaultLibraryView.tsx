import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  Headphones,
  Menu,
  Play,
  RotateCcw,
  Search,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  OriginalChapter,
  OriginalCurriculumIndex,
  OriginalVolumeId,
  ThemeId,
  UserProgressState,
  V4TheaterEpisode,
  VaultCatalog,
} from '../types/schema';
import { loadCurriculumVolume } from '../engine/dataLoader';
import { RichInlineText } from './RichInlineText';
import { ListenReaderModal } from './ListenReaderModal';
import { InteractivePAChart } from './InteractivePAChart';

interface VaultLibraryViewProps {
  curriculum: OriginalCurriculumIndex | null;
  catalog: VaultCatalog | null;
  theaters: V4TheaterEpisode[];
  theme: ThemeId;
  progress: UserProgressState;
  initialUnitId?: string | null;
  initialCoreId?: string | null;
  onMarkUnitRead: (chapterId: string) => void;
  onRecordQuiz: (quizId: string, coreId: string, isCorrect: boolean) => void;
  onLaunchTheater: (episodeId: string) => void;
  onTargetCoreInCinema: (coreId: string) => void;
}

const CALLOUT_STYLES: Record<string, { border: string; bg: string; tag: string }> = {
  边界与例外: { border: 'var(--bear)', bg: 'var(--bear-soft)', tag: 'var(--bear)' },
  常见误读: { border: 'var(--bear)', bg: 'var(--bear-soft)', tag: 'var(--bear)' },
  实盘观察: { border: 'var(--bull)', bg: 'var(--bull-soft)', tag: 'var(--bull)' },
  概率视角: { border: 'var(--accent)', bg: 'var(--accent-soft)', tag: 'var(--accent)' },
  'ICT 对照': { border: 'var(--ict)', bg: 'var(--ict-soft)', tag: 'var(--ict)' },
};

export function VaultLibraryView({
  curriculum,
  catalog,
  theaters,
  theme,
  progress,
  initialUnitId,
  initialCoreId,
  onMarkUnitRead,
  onRecordQuiz,
  onLaunchTheater,
  onTargetCoreInCinema,
}: VaultLibraryViewProps) {
  const [navTab, setNavTab] = useState<'VOLUMES' | 'TOPICS' | 'GLOSSARY'>('VOLUMES');
  const [selectedVol, setSelectedVol] = useState<OriginalVolumeId>('vol1');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('v1-01');
  const [coreFilter, setCoreFilter] = useState<string>(initialCoreId || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadedChapter, setLoadedChapter] = useState<OriginalChapter | null>(null);
  const [loadingChapter, setLoadingChapter] = useState<boolean>(false);
  const [localPicked, setLocalPicked] = useState<Record<string, number>>({});
  const [mobileIndexOpen, setMobileIndexOpen] = useState<boolean>(false);
  const [listenModeOpen, setListenModeOpen] = useState<boolean>(false);
  const [revealedFigs, setRevealedFigs] = useState<Record<string, boolean>>({});

  const readerScrollRef = useRef<HTMLDivElement | null>(null);

  // Sync deep-link to specific original chapter
  useEffect(() => {
    if (!initialUnitId || !curriculum) return;
    const hit = curriculum.chapters.find((c) => c.id === initialUnitId);
    if (hit) {
      setSelectedVol(hit.volume);
      setSelectedChapterId(hit.id);
      setNavTab('VOLUMES');
    }
  }, [initialUnitId, curriculum]);

  // Sync deep-link to specific core capability
  useEffect(() => {
    if (!initialCoreId || !curriculum) return;
    setCoreFilter(initialCoreId);
    setNavTab('VOLUMES');
    const hit = curriculum.chapters.find((c) => c.coreIds.includes(initialCoreId));
    if (hit) {
      setSelectedVol(hit.volume);
      setSelectedChapterId(hit.id);
    }
  }, [initialCoreId, curriculum]);

  // Load full chapter content from its volume JSON chunk
  useEffect(() => {
    if (!curriculum || !selectedChapterId) return;
    const meta = curriculum.chapters.find((c) => c.id === selectedChapterId) ?? curriculum.chapters[0];
    if (!meta) return;
    let cancelled = false;
    setLoadingChapter(true);
    setLocalPicked({});
    setRevealedFigs({});

    loadCurriculumVolume(meta.volume)
      .then((volChapters) => {
        if (cancelled) return;
        const found = volChapters.find((c) => c.id === meta.id) ?? volChapters[0] ?? null;
        setLoadedChapter(found);
        setLoadingChapter(false);
        readerScrollRef.current?.scrollTo({ top: 0 });
      })
      .catch(() => {
        if (!cancelled) setLoadingChapter(false);
      });

    return () => {
      cancelled = true;
    };
  }, [curriculum, selectedChapterId]);

  const readSet = useMemo(() => new Set(progress.readUnitIds), [progress.readUnitIds]);
  const allCores = useMemo(() => catalog?.coreGroups.flatMap((g) => g.cores) ?? [], [catalog]);
  const coreNameMap = useMemo(() => new Map(allCores.map((c) => [c.id, c.name])), [allCores]);

  const filteredChapters = useMemo(() => {
    if (!curriculum) return [];
    let list = curriculum.chapters;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.subtitle.toLowerCase().includes(q) ||
          c.coreAnchor.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.coreIds.some((cid) => (coreNameMap.get(cid) ?? cid).toLowerCase().includes(q)),
      );
    } else if (coreFilter !== 'ALL') {
      list = list.filter((c) => c.coreIds.includes(coreFilter));
    } else {
      list = list.filter((c) => c.volume === selectedVol);
    }
    return list;
  }, [curriculum, searchQuery, coreFilter, selectedVol, coreNameMap]);

  const filteredGlossary = useMemo(() => {
    if (!catalog) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog.glossary;
    return catalog.glossary.filter(
      (g) =>
        g.a.toLowerCase().includes(q) ||
        g.en.toLowerCase().includes(q) ||
        g.zh.toLowerCase().includes(q) ||
        g.d.toLowerCase().includes(q),
    );
  }, [catalog, searchQuery]);

  const currentVolMeta = useMemo(
    () => curriculum?.volumes.find((v) => v.id === (loadedChapter?.volume ?? selectedVol)) ?? null,
    [curriculum, loadedChapter?.volume, selectedVol],
  );

  const prevNext = useMemo(() => {
    if (!curriculum || !loadedChapter) return { prev: null, next: null };
    const idx = curriculum.chapters.findIndex((c) => c.id === loadedChapter.id);
    return {
      prev: idx > 0 ? curriculum.chapters[idx - 1] : null,
      next: idx >= 0 && idx + 1 < curriculum.chapters.length ? curriculum.chapters[idx + 1] : null,
    };
  }, [curriculum, loadedChapter]);

  if (!curriculum) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-muted)' }}>
        正在载入原创独立六卷 PA 教材…
      </div>
    );
  }

  const readCountInCurriculum = curriculum.chapters.filter((c) => readSet.has(c.id)).length;

  const sidebarContent = (
    <>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: '9px' }}>
        <div style={{ display: 'flex', gap: '4px', padding: '3px', borderRadius: '9px', backgroundColor: 'var(--seg-track-bg)', border: '1px solid var(--border-hairline)' }}>
          {(
            [
              ['VOLUMES', `六卷 (${curriculum.totalChapters})`],
              ['TOPICS', `14 专题`],
              ['GLOSSARY', `词典 (${catalog?.glossary.length ?? 0})`],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setNavTab(id)}
              className="ui-interactive type-meta"
              style={{
                flex: 1,
                padding: '5px 5px',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                backgroundColor: navTab === id ? 'var(--seg-active-bg)' : 'transparent',
                color: navTab === id ? 'var(--ink-primary)' : 'var(--ink-muted)',
                fontWeight: navTab === id ? 650 : 500,
              }}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative' }}>
          <Search size={14} color="var(--ink-muted)" style={{ position: 'absolute', left: '10px', top: '9px' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜篇目、PA 概念或术语 (MTR / FVG)"
            className="type-meta"
            style={{
              width: '100%',
              height: '32px',
              padding: '0 10px 0 30px',
              borderRadius: '8px',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--ink-primary)',
              outline: 'none',
            }}
          />
        </div>

        {navTab === 'VOLUMES' && !searchQuery.trim() && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '5px' }}>
              {curriculum.volumes.map((v) => {
                const active = coreFilter === 'ALL' && selectedVol === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setCoreFilter('ALL');
                      setSelectedVol(v.id);
                    }}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '5px 6px',
                      borderRadius: '7px',
                      border: active ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                      fontWeight: active ? 650 : 500,
                      cursor: 'pointer',
                      fontSize: '12px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {v.short}
                  </button>
                );
              })}
            </div>

            <select
              value={coreFilter}
              onChange={(e) => setCoreFilter(e.target.value)}
              className="type-meta"
              style={{
                width: '100%',
                height: '30px',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1px solid var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-secondary)',
              }}
            >
              <option value="ALL">按六卷顺序阅读（已精读 {readCountInCurriculum}/{curriculum.totalChapters}）</option>
              {allCores.map((c) => (
                <option key={c.id} value={c.id}>
                  按核心能力：{c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Scrollable Directory List */}
      <div className="editorial-scroll" style={{ flex: 1, padding: '8px 10px 24px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {navTab === 'VOLUMES' &&
          filteredChapters.map((ch) => {
            const active = selectedChapterId === ch.id;
            const isRead = readSet.has(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setSelectedChapterId(ch.id);
                  setSelectedVol(ch.volume);
                  setMobileIndexOpen(false);
                }}
                className="ui-interactive"
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '9px 10px',
                  borderRadius: '9px',
                  border: active ? '1px solid var(--accent)' : '1px solid transparent',
                  backgroundColor: active ? 'var(--bg-canvas)' : 'transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <span className="type-meta num-tabular" style={{ color: active ? 'var(--accent)' : 'var(--ink-muted)', fontWeight: 650 }}>
                    第 {String(ch.order).padStart(2, '0')} 篇 · 约 {ch.readingMins} 分钟
                  </span>
                  {isRead && <CheckCircle2 size={14} color="var(--bull)" style={{ flexShrink: 0 }} />}
                </div>
                <div className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: active ? 650 : 500, lineHeight: 1.45 }}>
                  {ch.title}
                </div>
              </button>
            );
          })}

        {navTab === 'TOPICS' &&
          catalog?.topics.map((tp) => (
            <div
              key={tp.id}
              style={{
                padding: '10px 11px',
                borderRadius: '10px',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                marginBottom: '6px',
              }}
            >
              <div className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
                {tp.title}
              </div>
              <div className="type-meta" style={{ color: 'var(--ink-secondary)', marginTop: '4px', lineHeight: 1.55 }}>
                {tp.def}
              </div>
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                {tp.coreId && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoreFilter(tp.coreId!);
                      setNavTab('VOLUMES');
                      const hit = curriculum.chapters.find((c) => c.coreIds.includes(tp.coreId!));
                      if (hit) {
                        setSelectedChapterId(hit.id);
                        setSelectedVol(hit.volume);
                      }
                      setMobileIndexOpen(false);
                    }}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '4px 9px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-strong)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--ink-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    阅读相关原创篇目
                  </button>
                )}
                {tp.coreId && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileIndexOpen(false);
                      onTargetCoreInCinema(tp.coreId!);
                    }}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '4px 9px',
                      borderRadius: '7px',
                      border: '1px solid var(--accent)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      cursor: 'pointer',
                    }}
                  >
                    影院慢看实盘 →
                  </button>
                )}
              </div>
            </div>
          ))}

        {navTab === 'GLOSSARY' &&
          filteredGlossary.map((g) => (
            <div
              key={g.a + g.zh}
              style={{
                padding: '9px 10px',
                borderBottom: '1px solid var(--border-hairline)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
                <span className="type-meta num-tabular" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                  {g.a}
                </span>
                <span className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                  {g.zh}
                </span>
                <span className="type-meta" style={{ color: 'var(--ink-muted)', fontSize: '12px' }}>
                  {g.en}
                </span>
              </div>
              <div className="type-meta" style={{ color: 'var(--ink-secondary)', marginTop: '3px', lineHeight: 1.55 }}>
                {g.d}
              </div>
            </div>
          ))}
      </div>
    </>
  );

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }} className="flex-col lg:flex-row">
      {/* Mobile Compact Directory Bar (< 1024px) */}
      <div
        className="flex lg:hidden"
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={() => setMobileIndexOpen(true)}
          className="ui-interactive type-meta"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            borderRadius: '8px',
            border: '1px solid var(--border-strong)',
            backgroundColor: 'var(--bg-canvas)',
            color: 'var(--ink-primary)',
            fontWeight: 650,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Menu size={14} />
          <span>目录 · 原创六卷 ({curriculum.totalChapters})</span>
        </button>
        <span
          className="type-meta"
          style={{
            color: 'var(--ink-muted)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {loadedChapter?.title ?? '选择精读篇目'}
        </span>
      </div>

      {/* Desktop / iPad Landscape Permanent Sidebar (>= 1024px) */}
      <div
        className="hidden lg:flex"
        style={{
          flex: '0 0 clamp(295px, 29vw, 360px)',
          borderRight: '1px solid var(--border-hairline)',
          backgroundColor: 'var(--bg-surface)',
          flexDirection: 'column',
          minHeight: 0,
        }}
      >
        {sidebarContent}
      </div>

      {/* Mobile Full-Height Directory Slide-Over Sheet */}
      {mobileIndexOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="原创独立六卷目录"
          className="lg:hidden"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 58,
            backgroundColor: 'var(--bg-overlay)',
            display: 'flex',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileIndexOpen(false);
          }}
        >
          <div
            className="cinema-fade"
            style={{
              width: 'min(360px, 90vw)',
              height: '100%',
              backgroundColor: 'var(--bg-surface)',
              borderRight: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              paddingTop: 'var(--safe-top)',
            }}
          >
            <div
              style={{
                padding: '10px 14px',
                borderBottom: '1px solid var(--border-hairline)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span className="type-body" style={{ fontWeight: 650, color: 'var(--ink-primary)' }}>
                原创独立六卷目录
              </span>
              <button
                type="button"
                onClick={() => setMobileIndexOpen(false)}
                aria-label="关闭目录"
                style={{ border: 'none', background: 'none', color: 'var(--ink-muted)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Right Editorial Self-Contained Reader */}
      <div
        ref={readerScrollRef}
        className="editorial-scroll"
        style={{ flex: 1, minWidth: 0, backgroundColor: 'var(--bg-canvas)', padding: '26px clamp(18px, 4.5vw, 52px) 72px' }}
      >
        {loadingChapter ? (
          <div className="type-meta" style={{ color: 'var(--ink-muted)' }}>
            正在载入原创教材正文与配图…
          </div>
        ) : loadedChapter ? (
          <article style={{ maxWidth: '740px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Chapter Header */}
            <header style={{ paddingBottom: '18px', borderBottom: '1px solid var(--border-hairline)' }}>
              <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 650, marginBottom: '6px' }}>
                {currentVolMeta?.short ?? loadedChapter.volume} · 第 {String(loadedChapter.order).padStart(2, '0')} / {curriculum.totalChapters} 篇 · 建议静读约 {loadedChapter.readingMins} 分钟
              </div>
              <h1 className="type-serif-heading" style={{ margin: '0 0 8px', fontSize: '26px', lineHeight: 1.35, color: 'var(--ink-primary)' }}>
                {loadedChapter.title}
              </h1>
              <p className="type-body" style={{ margin: '0 0 14px', color: 'var(--ink-secondary)' }}>
                {loadedChapter.subtitle}
              </p>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setListenModeOpen(true)}
                  className="ui-interactive type-meta"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'var(--accent)',
                    color: 'var(--bg-canvas)',
                    fontWeight: 650,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Headphones size={13} />
                  云端沉浸听读本篇
                </button>

                {(() => {
                  const matchedTheater =
                    theaters.find((t) => t.chapterId === loadedChapter.id) ??
                    theaters.find((t) => loadedChapter.coreIds.includes(t.coreId)) ??
                    theaters.find((t) => t.realm === loadedChapter.realm);
                  if (!matchedTheater) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => onLaunchTheater(matchedTheater.id)}
                      className="ui-interactive type-meta"
                      style={{
                        padding: '4px 9px',
                        borderRadius: '8px',
                        border: '1px solid var(--accent)',
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Film size={13} />
                      实盘交互剧场 · 第 {String(matchedTheater.episodeNo).padStart(2, '0')} 场
                    </button>
                  );
                })()}

                {loadedChapter.coreIds[0] && (
                  <button
                    type="button"
                    onClick={() => onTargetCoreInCinema(loadedChapter.coreIds[0])}
                    className="ui-interactive type-meta"
                    style={{
                      padding: '4px 9px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-strong)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--ink-primary)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Target size={13} />
                    去影院慢看实盘
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onMarkUnitRead(loadedChapter.id)}
                  className="ui-interactive type-meta"
                  style={{
                    padding: '4px 9px',
                    borderRadius: '8px',
                    border: readSet.has(loadedChapter.id) ? '1px solid var(--bull)' : '1px solid var(--border-hairline)',
                    backgroundColor: readSet.has(loadedChapter.id) ? 'var(--bull-soft)' : 'var(--bg-surface)',
                    color: readSet.has(loadedChapter.id) ? 'var(--bull)' : 'var(--ink-secondary)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <CheckCircle2 size={13} />
                  {readSet.has(loadedChapter.id) ? '已精读' : '标为已精读'}
                </button>
              </div>
            </header>

            {/* Core Anchor */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '11px',
                backgroundColor: 'var(--bg-surface)',
                borderLeft: '3px solid var(--accent)',
              }}
            >
              <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '4px' }}>
                本篇核心锚点
              </div>
              <div className="type-body" style={{ color: 'var(--ink-primary)', lineHeight: 1.75 }}>
                <RichInlineText text={loadedChapter.coreAnchor} />
              </div>
            </div>

            {/* Sections with Inline Callouts & 100% Pure-Chinese Real-Market Interactive Figures */}
            {loadedChapter.sections.map((sec, sIdx) => {
              const figKey = `${loadedChapter.id}_fig_${sIdx}`;
              const lc = sec.figure?.liveChart;
              const isPlayed = Boolean(revealedFigs[figKey]);

              return (
                <section key={sIdx} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <h2 className="type-serif-heading" style={{ margin: '4px 0 0', fontSize: '20px', color: 'var(--ink-primary)' }}>
                    {sec.heading}
                  </h2>

                  {sec.paragraphs.map((para, pIdx) => (
                    <p
                      key={pIdx}
                      className="type-body"
                      style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: '15.5px', lineHeight: 1.88 }}
                    >
                      <RichInlineText text={para} />
                    </p>
                  ))}

                  {/* 100% Pure-Chinese Live Interactive Real-Market Figure (ZERO static English images!) */}
                  {sec.figure && lc && (
                    <figure
                      style={{
                        margin: '6px 0',
                        borderRadius: '13px',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          padding: '9px 14px',
                          borderBottom: '1px solid var(--border-hairline)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className="type-meta" style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
                          {sec.figure.caption}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRevealedFigs((prev) => ({ ...prev, [figKey]: !prev[figKey] }))}
                          className="ui-interactive type-meta"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '4px 11px',
                            borderRadius: '7px',
                            border: isPlayed ? '1px solid var(--border-strong)' : 'none',
                            backgroundColor: isPlayed ? 'var(--bg-canvas)' : 'var(--bull)',
                            color: isPlayed ? 'var(--ink-secondary)' : '#FFFFFF',
                            fontWeight: 650,
                            cursor: 'pointer',
                            fontSize: '12px',
                          }}
                        >
                          {isPlayed ? <RotateCcw size={12} /> : <Play size={12} />}
                          <span>{isPlayed ? '切回盲图定格' : '动态播放后续实盘'}</span>
                        </button>
                      </div>

                      <div style={{ height: 'clamp(235px, 34vh, 315px)', backgroundColor: 'var(--bg-canvas)' }}>
                        <InteractivePAChart
                          bars={lc.bars}
                          ema20={lc.ema20}
                          visibleCount={isPlayed ? lc.bars.length : lc.focusIdx}
                          digits={lc.digits}
                          theme={theme}
                          showEma20
                          marks={isPlayed ? [...lc.preMarks, ...lc.postMarks] : lc.preMarks}
                          decisionBar={lc.focusIdx}
                          blindEdgeActive={!isPlayed}
                          msPerBar={82}
                          symbolLabel={lc.symbolLabel}
                          dateLabel={isPlayed ? lc.dateRange : `第 ${lc.focusIdx} 根`}
                        />
                      </div>

                      <figcaption
                        className="type-meta"
                        style={{
                          padding: '11px 14px',
                          borderTop: '1px solid var(--border-hairline)',
                          color: 'var(--ink-secondary)',
                          lineHeight: 1.72,
                        }}
                      >
                        <strong style={{ color: 'var(--ink-primary)' }}>逐段读图：</strong>
                        <RichInlineText text={sec.figure.walkthrough} />
                      </figcaption>
                    </figure>
                  )}

                  {/* Structured Callout */}
                  {sec.callout && (() => {
                    const st = CALLOUT_STYLES[sec.callout.kind] ?? CALLOUT_STYLES['概率视角'];
                    return (
                      <aside
                        style={{
                          padding: '13px 15px',
                          borderRadius: '10px',
                          backgroundColor: st.bg,
                          borderLeft: `3px solid ${st.border}`,
                        }}
                      >
                        <div className="type-meta" style={{ color: st.tag, fontWeight: 700, marginBottom: '4px' }}>
                          {sec.callout.kind} · {sec.callout.title}
                        </div>
                        <div className="type-body" style={{ color: 'var(--ink-primary)', fontSize: '14.5px', lineHeight: 1.75 }}>
                          <RichInlineText text={sec.callout.body} />
                        </div>
                      </aside>
                    );
                  })()}
                </section>
              );
            })}

            {/* Self-Contained Practice Exercise */}
            <div
              style={{
                padding: '16px 18px',
                borderRadius: '12px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div className="type-meta" style={{ color: 'var(--bull)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <BookOpen size={14} />
                本篇练习
              </div>
              <div className="type-body" style={{ color: 'var(--ink-primary)', lineHeight: 1.75 }}>
                <RichInlineText text={loadedChapter.practiceExercise} />
              </div>
            </div>

            {/* Takeaways */}
            <div
              style={{
                padding: '16px 18px',
                borderRadius: '12px',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: '8px' }}>
                本篇带走要点
              </div>
              <ul className="type-body" style={{ margin: 0, paddingLeft: '20px', color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: '6px', lineHeight: 1.7 }}>
                {loadedChapter.takeaways.map((tk, i) => (
                  <li key={i}>
                    <RichInlineText text={tk} />
                  </li>
                ))}
              </ul>
            </div>

            {/* Original Context Reflection Questions */}
            {loadedChapter.questions.length > 0 && (
              <section style={{ paddingTop: '14px', borderTop: '1px solid var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="type-serif-heading" style={{ fontSize: '19px', color: 'var(--ink-primary)' }}>
                  语境自测
                </div>
                {loadedChapter.questions.map((q, qi) => {
                  const chosen = localPicked[q.id];
                  const hasAns = chosen !== undefined;
                  return (
                    <div
                      key={q.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: '11px',
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div className="type-body" style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
                        {qi + 1}. {q.q}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {q.o.map((opt, oi) => {
                          const isPick = chosen === oi;
                          const isRight = oi === q.a;
                          let bg = 'var(--bg-canvas)';
                          let bd = 'var(--border-hairline)';
                          let tx = 'var(--ink-primary)';
                          if (hasAns && isRight) {
                            bg = 'var(--bull-soft)';
                            bd = 'var(--bull)';
                            tx = 'var(--bull)';
                          } else if (hasAns && isPick && !isRight) {
                            bg = 'var(--bear-soft)';
                            bd = 'var(--bear)';
                            tx = 'var(--bear)';
                          }
                          return (
                            <button
                              key={oi}
                              type="button"
                              disabled={hasAns}
                              onClick={() => {
                                setLocalPicked((prev) => ({ ...prev, [q.id]: oi }));
                                onRecordQuiz(q.id, q.coreId, oi === q.a);
                              }}
                              className="ui-interactive type-body"
                              style={{
                                textAlign: 'left',
                                padding: '9px 12px',
                                borderRadius: '8px',
                                border: `1px solid ${bd}`,
                                backgroundColor: bg,
                                color: tx,
                                cursor: hasAns ? 'default' : 'pointer',
                              }}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {hasAns && (
                        <div className="type-meta" style={{ color: 'var(--ink-secondary)', paddingTop: '4px', display: 'flex', gap: '6px', alignItems: 'flex-start', lineHeight: 1.65 }}>
                          {chosen === q.a ? (
                            <CheckCircle2 size={16} color="var(--bull)" style={{ flexShrink: 0, marginTop: '2px' }} />
                          ) : (
                            <XCircle size={16} color="var(--bear)" style={{ flexShrink: 0, marginTop: '2px' }} />
                          )}
                          <span><RichInlineText text={q.f} /></span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {/* Calm Prev / Next Chapter Footer */}
            <footer
              style={{
                paddingTop: '18px',
                borderTop: '1px solid var(--border-hairline)',
                display: 'flex',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              {prevNext.prev ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedChapterId(prevNext.prev!.id);
                    setSelectedVol(prevNext.prev!.volume);
                  }}
                  className="ui-interactive type-meta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 14px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-hairline)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-primary)',
                    cursor: 'pointer',
                  }}
                >
                  <ChevronLeft size={15} />
                  <span>上一篇：{prevNext.prev.title}</span>
                </button>
              ) : (
                <span />
              )}

              {prevNext.next && (
                <button
                  type="button"
                  onClick={() => {
                    onMarkUnitRead(loadedChapter.id);
                    setSelectedChapterId(prevNext.next!.id);
                    setSelectedVol(prevNext.next!.volume);
                  }}
                  className="ui-interactive type-meta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 14px',
                    borderRadius: '9px',
                    border: '1px solid var(--accent)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    fontWeight: 650,
                    cursor: 'pointer',
                  }}
                >
                  <span>下一篇：{prevNext.next.title}</span>
                  <ChevronRight size={15} />
                </button>
              )}
            </footer>
          </article>
        ) : (
          <div className="type-meta" style={{ color: 'var(--ink-muted)' }}>
            请从左侧目录选择一篇原创教材开始静读。
          </div>
        )}
      </div>

      {/* Cloud Spotlight Listen Mode */}
      {listenModeOpen && loadedChapter && (
        <ListenReaderModal
          chapter={loadedChapter}
          volumeLabel={currentVolMeta?.short ?? loadedChapter.volume}
          voiceName={progress.preferences.ttsVoiceName}
          onFinishedChapter={(cid) => onMarkUnitRead(cid)}
          onClose={() => setListenModeOpen(false)}
        />
      )}
    </div>
  );
}
