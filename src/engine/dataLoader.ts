import type {
  MarketBundleId,
  OriginalChapter,
  OriginalCurriculumIndex,
  OriginalVolumeId,
  PAMarketBundle,
  V4BlindDrill,
  V4ClickHunterDrill,
  V4ConceptCard,
  V4TheaterEpisode,
  VaultCatalog,
} from '../types/schema';

const marketCache = new Map<MarketBundleId, PAMarketBundle>();
let catalogPromise: Promise<VaultCatalog> | null = null;
let curriculumIndexPromise: Promise<OriginalCurriculumIndex> | null = null;
const curriculumVolCache = new Map<OriginalVolumeId, Promise<OriginalChapter[]>>();

let v4TheatersPromise: Promise<V4TheaterEpisode[]> | null = null;
let v4DrillsPromise: Promise<{ blindDrills: V4BlindDrill[]; hunterDrills: V4ClickHunterDrill[] }> | null = null;
let v4CardsPromise: Promise<V4ConceptCard[]> | null = null;

async function fetchJson<T>(url: string, label: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载${label}失败 (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

export async function loadMarketBundle(id: MarketBundleId): Promise<PAMarketBundle> {
  const cached = marketCache.get(id);
  if (cached) return cached;
  const data = await fetchJson<PAMarketBundle>(`./data/markets/${id}.json`, `行情数据包 ${id}`);
  marketCache.set(id, data);
  return data;
}

export function loadVaultCatalog(): Promise<VaultCatalog> {
  if (!catalogPromise) {
    catalogPromise = fetchJson<VaultCatalog>('./data/vault/catalog.json', 'PA 核心能力目录');
  }
  return catalogPromise;
}

export function loadCurriculumIndex(): Promise<OriginalCurriculumIndex> {
  if (!curriculumIndexPromise) {
    curriculumIndexPromise = fetchJson<OriginalCurriculumIndex>(
      './data/curriculum/index.json',
      '原创独立六卷总目录',
    );
  }
  return curriculumIndexPromise;
}

export function loadCurriculumVolume(vol: OriginalVolumeId): Promise<OriginalChapter[]> {
  let p = curriculumVolCache.get(vol);
  if (!p) {
    p = fetchJson<OriginalChapter[]>(`./data/curriculum/${vol}.json`, `原创教材 ${vol}`);
    curriculumVolCache.set(vol, p);
  }
  return p;
}

export function loadV4Theaters(): Promise<V4TheaterEpisode[]> {
  if (!v4TheatersPromise) {
    v4TheatersPromise = fetchJson<V4TheaterEpisode[]>('./data/v4/theaters.json', '24 场实盘交互剧场');
  }
  return v4TheatersPromise;
}

export function loadV4Drills(): Promise<{ blindDrills: V4BlindDrill[]; hunterDrills: V4ClickHunterDrill[] }> {
  if (!v4DrillsPromise) {
    v4DrillsPromise = fetchJson<{ blindDrills: V4BlindDrill[]; hunterDrills: V4ClickHunterDrill[] }>(
      './data/v4/drills.json',
      '纯中文实盘盲测与点图猎手库',
    );
  }
  return v4DrillsPromise;
}

export function loadV4Cards(): Promise<V4ConceptCard[]> {
  if (!v4CardsPromise) {
    v4CardsPromise = fetchJson<V4ConceptCard[]>('./data/v4/cards.json', '120 张原创中文思辨卡');
  }
  return v4CardsPromise;
}
