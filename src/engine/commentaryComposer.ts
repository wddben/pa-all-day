import type { OriginalCurriculumIndex, PAEvent, PAMarketBundle } from '../types/schema';
import type { CausalPAFrameSnapshot } from './replayController';
import { PA_EVENT_SCRIPTS, REGIME_META } from '../content/paNarratives';
import { PA_EVENT_DEEP_ANATOMY } from '../content/paMasterclassNotes';

export interface RecommendedOriginalChapter {
  id: string;
  title: string;
  keyLead: string;
}

export interface ComposedPACommentary {
  badge: string;
  tone: 'bull' | 'bear' | 'accent' | 'ict' | 'neutral';
  headline: string;
  keyRule: string;
  leadParagraph: string;
  deepParagraphs: string[];
  /** 4D Masterclass Deep Anatomy (v2) */
  whoIsTrapped?: string;
  probabilityNote?: string;
  nextBarWatch?: string;
  muscleCue?: string;
  bookRef: string;
  ictBridge?: string;
  commonPitfall?: string;
  coreId: string;
  event?: PAEvent;
  recommendedUnit: RecommendedOriginalChapter | null;
  subtitleCues: string[];
  dedupeKey: string;
}

export function formatPrice(px: number, digits: number): string {
  return px.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function buildSubtitleCues(headline: string, lead: string, keyRule: string): string[] {
  const cues: string[] = [];
  if (headline.trim()) cues.push(headline.trim());

  const splitSentence = (text: string) =>
    text
      .split(/(?<=[。！？；])\s*/g)
      .map((s) => s.trim())
      .filter(Boolean);

  for (const s of splitSentence(lead)) {
    if (s.length <= 54) {
      cues.push(s);
    } else {
      const parts = s.split(/(?<=[，——：])\s*/g).filter(Boolean);
      let buf = '';
      for (const p of parts) {
        if (buf && buf.length + p.length > 52) {
          cues.push(buf.trim());
          buf = p;
        } else {
          buf += p;
        }
      }
      if (buf.trim()) cues.push(buf.trim());
    }
  }
  if (keyRule.trim()) {
    cues.push(`核心铁律：${keyRule.trim()}`);
  }
  return cues;
}

export function composeLivePACommentary(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  ictLensEnabled: boolean,
  chaptersIndex: OriginalCurriculumIndex['chapters'],
  readUnitIds: string[],
): ComposedPACommentary {
  const focusEv = snap.currentEvent ?? (snap.latestEvent && snap.cursorIdx - snap.latestEvent.confirmIdx <= 8 ? snap.latestEvent : null);

  const pickChapterForCore = (coreId: string): RecommendedOriginalChapter | null => {
    const matching = chaptersIndex.filter((c) => c.coreIds.includes(coreId));
    if (matching.length === 0) return null;
    const unread = matching.filter((c) => !readUnitIds.includes(c.id));
    const pool = unread.length > 0 ? unread : matching;
    const idx = (focusEv?.id ?? Math.floor(snap.cursorIdx / 20)) % pool.length;
    const chosen = pool[idx] ?? pool[0];
    return chosen ? { id: chosen.id, title: chosen.title, keyLead: chosen.coreAnchor } : null;
  };

  if (focusEv) {
    const script = PA_EVENT_SCRIPTS[focusEv.kind];
    const dirWord = focusEv.side > 0 ? '多' : focusEv.side < 0 ? '空' : '双向';
    const v = script.variants[focusEv.id % script.variants.length] ?? script.variants[0];
    const headline = v.headline(focusEv, dirWord);
    const leadParagraph = v.lead(focusEv, dirWord);
    const deepParagraphs = v.deep(focusEv, dirWord);

    const tone: ComposedPACommentary['tone'] =
      focusEv.realm === 5
        ? 'ict'
        : focusEv.side > 0
        ? 'bull'
        : focusEv.side < 0
        ? 'bear'
        : 'accent';

    const anatomy = PA_EVENT_DEEP_ANATOMY[focusEv.kind];
    const ictCombined =
      ictLensEnabled || focusEv.realm === 5
        ? anatomy?.ictDeepNote ?? script.ictBridge ?? focusEv.ictEquiv
        : undefined;

    return {
      badge: focusEv.realm === 5 ? `五境 ICT 对照 · ${focusEv.shortLabel}` : `${['', '一境·识K', '二境·辨势', '三境·数浪', '四境·猎反', '五境·透视', '六境·方程'][focusEv.realm]} · ${focusEv.shortLabel}`,
      tone,
      headline,
      keyRule: script.keyRule,
      leadParagraph,
      deepParagraphs,
      whoIsTrapped: anatomy?.whoIsTrapped,
      probabilityNote: anatomy?.probabilityNote,
      nextBarWatch: anatomy?.nextBarWatch,
      muscleCue: anatomy?.muscleCue,
      bookRef: script.bookRef,
      ictBridge: ictCombined,
      commonPitfall: script.commonPitfall,
      coreId: focusEv.coreId,
      event: focusEv,
      recommendedUnit: pickChapterForCore(focusEv.coreId),
      subtitleCues: buildSubtitleCues(headline, leadParagraph, script.keyRule),
      dedupeKey: `ev_${bundle.meta.id}_${focusEv.id}`,
    };
  }

  // Ambient Market Cycle Commentary (when no fresh event in the last 8 bars)
  const regMeta = REGIME_META[snap.regime] ?? REGIME_META[0];
  const aiLabel = snap.alwaysIn > 0 ? 'Always In 多头' : snap.alwaysIn < 0 ? 'Always In 空头' : 'Always In 双向未明';
  const countPart =
    snap.hCount > 0 ? ` · 当前多头回调计数 H${snap.hCount}` : snap.lCount > 0 ? ` · 当前空头反弹计数 L${snap.lCount}` : '';
  const headline = `${regMeta.name}（${aiLabel}）`;
  const leadParagraph = `${regMeta.lead}${countPart}`;

  return {
    badge: `市场周期巡航 · ${regMeta.short}`,
    tone: regMeta.tone,
    headline,
    keyRule: regMeta.keyRule,
    leadParagraph,
    deepParagraphs: [regMeta.deep],
    bookRef: '《趋势》第 1、3 章 · 价格行为光谱与市场周期',
    coreId: regMeta.coreId,
    recommendedUnit: pickChapterForCore(regMeta.coreId),
    subtitleCues: buildSubtitleCues(headline, leadParagraph, regMeta.keyRule),
    dedupeKey: `reg_${bundle.meta.id}_${snap.regime}_${Math.floor(snap.cursorIdx / 25)}`,
  };
}
