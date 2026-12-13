import type { ForwardOutcome, OriginalCurriculumIndex, PAEvent, PAMarketBundle } from '../types/schema';
import type { CausalPAFrameSnapshot } from './replayController';
import { earlierOutcomes } from './forwardPractice';
import { PA_EVENT_SCRIPTS, REGIME_META } from '../content/paNarratives';
import { PA_EVENT_DEEP_ANATOMY } from '../content/paMasterclassNotes';

const outcomeCache = new WeakMap<PAMarketBundle, Map<number, { n: number; counts: Record<ForwardOutcome, number> }>>();

function getCachedEarlierOutcomes(bundle: PAMarketBundle, anchor: number, event: PAEvent) {
  let byEvent = outcomeCache.get(bundle);
  if (!byEvent) {
    byEvent = new Map();
    outcomeCache.set(bundle, byEvent);
  }
  const hit = byEvent.get(event.id);
  if (hit) return hit;
  const res = earlierOutcomes(bundle, anchor, event);
  const entry = { n: res.n, counts: res.counts };
  byEvent.set(event.id, entry);
  return entry;
}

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
  evidence?: string;
  probabilityNote?: string;
  empiricalSampleNote?: string;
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

export interface BubbleInsightPair {
  title: string;
  lookAt: string;
  watchNext: string;
}

/**
 * Self-contained 2-second visual callout for every PA+ICT event kind.
 * Written in plain, complete Chinese so a learner grasps BOTH what happened
 * AND what to watch next at a single glance (zero "..." truncation).
 */
export function composeBubbleInsight(ev: PAEvent): BubbleInsightPair {
  const isBull = ev.side > 0;
  const isBear = ev.side < 0;
  const dir = isBull ? '多方' : isBear ? '空方' : '多空';

  switch (ev.kind) {
    case 'STRONG_TREND_BAR':
      return {
        title: `${ev.shortLabel} · ${dir}急迫控盘`,
        lookAt: `饱满实体紧贴${isBull ? '高点' : '低点'}收盘，影线很短，主动资金推着走。`,
        watchNext: `盯紧下一根能否同向续推；若直接反吞中点，就降级为单 K 陷阱。`,
      };
    case 'REVERSAL_BAR':
      return {
        title: `${ev.shortLabel} · 边界拒斥信号`,
        lookAt: `${isBull ? '下探收长下影并转阳' : '冲高收长上影并转阴'}，说明边缘出现强劲反手盘。`,
        watchNext: `顺势回调容错高；若逆强通道，必须等下根越过极值或二次确认。`,
      };
    case 'TWO_BAR_REVERSAL':
      return {
        title: `${ev.shortLabel} · 两根合体大反转`,
        lookAt: `本根用等大反向实体一口吃回前根起点，把前一根追单者锁在极值处。`,
        watchNext: `关注下根能否顺势离开冲突区；若出现在区间中轴则偏向双边震荡。`,
      };
    case 'II_IOI_MODE':
      return {
        title: `${ev.shortLabel} · 波动极窄蓄势`,
        lookAt: `连续内包把振幅挤到最小，多空正在狭小空间里积蓄突破能量。`,
        watchNext: `本身不是方向结论——等下一根实体明确破出上下沿再顺势跟进。`,
      };
    case 'OUTSIDE_BAR':
      if (ev.side === 0) {
        return {
          title: '双边外包K · 单根双向洗盘',
          lookAt: '高低点同时扫掉前根上下沿，但收盘偏居中，多空互不相让。',
          watchNext: '胜负未分且止损距离很宽，切忌盲猜方向，静等下一根实体表态。',
        };
      }
      return {
        title: `${ev.shortLabel} · 洗盘后${dir}接管`,
        lookAt: `单根先扫双边止损，最终收稳在${isBull ? '高端' : '低端'}，${dir}夺回本根主导权。`,
        watchNext: `区间中轴多为噪音；若在边界出现，盯紧下一根是否继续顺势推进。`,
      };
    case 'ALWAYS_IN_FLIP':
      return {
        title: `${ev.shortLabel} · 主导权易手`,
        lookAt: `${dir}用强劲实体与均线站位确立新方向，盘面拔河天平明显倾斜。`,
        watchNext: `接下来优先顺着${dir}找温和回调，减少逆势抄底摸顶动作。`,
      };
    case 'SPIKE_LAUNCH':
      return {
        title: `${ev.shortLabel} · 连续强势脉冲`,
        lookAt: `连续三根饱满${isBull ? '阳' : '阴'}线几乎无重叠，这是顺势动能最强的阶段。`,
        watchNext: `切忌逆势猜顶底；脉冲放缓后，留意第一次浅回调的顺势接力。`,
      };
    case 'MICRO_CHANNEL_BREAK':
      return {
        title: `${ev.shortLabel} · 首次打破微型通道`,
        lookAt: `连续 ${ev.count ?? 6} 根几乎不回头后第一次刺破前根极值，惯性仍极强。`,
        watchNext: `强微通道的首次反向刺破大概率只是止盈喘气，谨防逆势追单被反杀。`,
      };
    case 'TIGHT_TR_BARBWIRE':
      return {
        title: `${ev.shortLabel} · 高重叠低赔率`,
        lookAt: `多根小实体与十字星挤在均线附近反复交错，双向扫止损频发。`,
        watchNext: `规则很简单：管住手不追单，直到出现大实体彻底脱离箱体。`,
      };
    case 'H1_L1_PB':
      return {
        title: `${ev.shortLabel} · 强趋势首次回踩恢复`,
        lookAt: `强单边走势里的第一次短暂休整刚刚结束，${dir}尝试立刻恢复推力。`,
        watchNext: `紧通道中首回调成功率高；若遇深折返，就耐心改等二段回调。`,
      };
    case 'H2_L2_PB':
      return {
        title: `${ev.shortLabel} · 经典二段顺势接力`,
        lookAt: `逆势方连续两次试探反攻未果，价格在均线附近重新拐回主方向。`,
        watchNext: `这是价格行为顺势黄金节拍，盯紧触发后 1–3 根是否稳步离开。`,
      };
    case 'TWENTY_GAP_BARS':
      return {
        title: `${ev.shortLabel} · 久违首碰 20 EMA`,
        lookAt: `已连续 ${ev.count ?? 20} 根悬浮在均线同侧，首次回踩均线吸引踏空盘承接。`,
        watchNext: `首碰常触发至少一次对前极值的测试，观察本处是否收出止跌/遇阻 K。`,
      };
    case 'EMA_GAP_BAR':
      return {
        title: `${ev.shortLabel} · 趋势老化黄灯`,
        lookAt: `长趋势后首次整根完全落到均线${isBull ? '下方' : '上方'}，说明原推力开始松动。`,
        watchNext: `短线常先反抽测一次旧极值，若二次测试无力，就易演化为主要反转。`,
      };
    case 'BREAKOUT_FT_OK':
      return {
        title: `${ev.shortLabel} · 突破获得真接力`,
        lookAt: `突破后紧跟一根同向扎实实体，证明场外资金愿意在边界外继续承接。`,
        watchNext: `真突破概率升至 60%+，后续若温和回踩突破口不破，常延续等距空间。`,
      };
    case 'BREAKOUT_FT_WEAK':
      return {
        title: `${ev.shortLabel} · 突破缺乏接力`,
        lookAt: `前根刚破边界，本根却收弱、变十字星或回吐过半，追单资金遇阻。`,
        watchNext: `假突破风险陡增，避免盲目追高杀跌，观察是否退回旧区间内部。`,
      };
    case 'MEASURING_GAP':
      return {
        title: `${ev.shortLabel} · 强势位移失衡区`,
        lookAt: `第 1 根与第 3 根之间留出真空，大实体反映单边紧迫推进（先核对前两根是否重叠）。`,
        watchNext: `缺口不回补则作为中继路标，回踩守住外沿往往对应顺势支撑/阻力。`,
      };
    case 'FAILED_BREAKOUT_TRAP':
      return {
        title: `${ev.shortLabel} · 追破止损被套`,
        lookAt: `刚刚刺破 20 根边界立刻强势收回，边缘追突破的资金瞬间浮亏被套。`,
        watchNext: `被套者止损平仓常成为反向燃料，第一目标先看区间中轴或对侧边界。`,
      };
    case 'DOUBLE_TOP_BOTTOM':
      return {
        title: `${ev.shortLabel} · 二次测试同一边界`,
        lookAt: `价格两度试探同一极值区未能走远，市场完成了经典的“二次确认”。`,
        watchNext: `顺大势时视为中继旗形，在区间边界或破趋势线后则重点留意反转。`,
      };
    case 'WEDGE_THREE_PUSH':
      return {
        title: `${ev.shortLabel} · 三推力度递减`,
        lookAt: `连续三次推进但第三推延伸幅度收敛，说明追涨/杀跌的动能正在耗尽。`,
        watchNext: `若此处出现反向实体收盘，常见至少两段回调，先看测试楔形起点。`,
      };
    case 'CLIMAX_EXHAUSTION':
      return {
        title: `${ev.shortLabel} · 远离均线异常巨棒`,
        lookAt: `趋势运行至中后段突然爆出超常大实体，常是最后一批急躁资金情绪化冲入。`,
        watchNext: `不代表立刻 V 型反转，但严禁追单——大概率转入 10 根左右整理或回调。`,
      };
    case 'TRENDLINE_BREAK':
      return {
        title: `${ev.shortLabel} · 反转第一票落地`,
        lookAt: `有力度的反向实体首次打破原有趋势线，证明逆势方已具备实质筹码。`,
        watchNext: `趋势线被破还不算立刻反转，接下来盯紧原趋势二次测试旧极值是否失败。`,
      };
    case 'MTR_SETUP':
      return {
        title: `${ev.shortLabel} · 破线 + 二测双投票`,
        lookAt: `先有趋势线破位，随后回测原极值区域显露无力，构成主要反转候选。`,
        watchNext: `MTR 胜率约四成但空间充裕，必须配宽裕波段预期而非贪小波动。`,
      };
    case 'ICT_LIQUIDITY_SWEEP':
      return {
        title: `${ev.shortLabel} · 扫旧极值止损收回`,
        lookAt: `精准刺破未触碰过的摆动极值并留下长拒斥影线，触发了一批止损单。`,
        watchNext: `扫流动性只是背景线索而非独立信号，还需下根位移实体或二次确认。`,
      };
    case 'ICT_FVG_RETEST':
      return {
        title: `${ev.shortLabel} · 位移缺口首回踩`,
        lookAt: `价格回探强势位移留下的失衡区，并稳稳守在缺口中轴（50%）之上。`,
        watchNext: `只要实体不击穿缺口远端，此处就是强动量后的顺势延续测试位。`,
      };
    case 'ICT_MSS_DISPLACEMENT':
      return {
        title: `${ev.shortLabel} · 强位移结构转变`,
        lookAt: `在反方向背景下用饱满实体强势击穿旧波段点，对应 Brooks 方向易手。`,
        watchNext: `不急着追击极值，留意突破后是否留下失衡缺口供温和回踩。`,
      };
    case 'OPENING_MAGNET_TEST':
      return {
        title: `${ev.shortLabel} · 昨日极值磁力位`,
        lookAt: `价格触及昨日高/低点关键磁力线，场内大量挂单与止损单集中在此换手。`,
        watchNext: `看收盘是干脆站稳突破，还是收出长影受阻回落向今日开盘价回归。`,
      };
  }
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
    const direct = focusEv && chaptersIndex.find(c => c.id === PA_EVENT_SCRIPTS[focusEv.kind].chapterId);
    if (direct) return { id: direct.id, title: direct.title, keyLead: direct.coreAnchor };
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
    const { n, counts } = getCachedEarlierOutcomes(bundle, focusEv.confirmIdx, focusEv);
    const j = focusEv.barIdx;
    const { h, l, o, c } = bundle.bars;
    const width = h[j] - l[j];
    const timing =
      focusEv.confirmIdx === j
        ? `#${j} 收盘即确认。`
        : `结构位于 #${j}，到 #${focusEv.confirmIdx} 收盘才确认（滞后 ${focusEv.confirmIdx - j} 根）。`;
    const evidence =
      width > 0
        ? `实体占振幅 ${Math.round((100 * Math.abs(c[j] - o[j])) / width)}%，收盘位于全幅 ${Math.round((100 * (c[j] - l[j])) / width)}%。`
        : '该根 K 线振幅为零。';
    const empiricalSampleNote = n
      ? `本行情此前已有 ${n} 个同类同向且走完 5 根的样本：+0.5 ATR 以上 ${counts.上移} 次、区间内 ${counts.小变动} 次、-0.5 ATR 以下 ${counts.下移} 次（未控时段与位置，仅作对照非胜率）。`
      : '截至此处，本行情尚无已走完 5 根的同类同向先行样本。';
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
      evidence: timing + evidence,
      probabilityNote: anatomy?.probabilityNote,
      empiricalSampleNote,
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
    [snap.hCount ? ' · 多头回调 H' + snap.hCount : '', snap.lCount ? ' · 空头反弹 L' + snap.lCount : '']
      .join('').replace(/4/g, '4+');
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
