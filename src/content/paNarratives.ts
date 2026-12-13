import type { MarketCycleCode, PAEvent, PAEventKind } from '../types/schema';

export interface PAEventScript {
  kind: PAEventKind;
  title: string;
  coreId: string;
  bookRef: string;
  chapterId: string;
  keyRule: string;
  ictBridge?: string;
  commonPitfall: string;
  /** Multiple non-repetitive editorial narrative variants (selected causally by event id) */
  variants: {
    headline: (ev: PAEvent, dir: string) => string;
    lead: (ev: PAEvent, dir: string) => string;
    deep: (ev: PAEvent, dir: string) => string[];
  }[];
}

export const REGIME_META: Record<
  MarketCycleCode,
  {
    name: string;
    short: string;
    tone: 'bull' | 'bear' | 'accent' | 'neutral';
    keyRule: string;
    lead: string;
    deep: string;
    coreId: string;
  }
> = {
  3: {
    name: '多头突破脉冲 (Bull Spike)',
    short: '多头脉冲',
    tone: 'bull',
    keyRule: '脉冲阶段只顺势不逆势：连续强阳线意味着多头完全控盘，第一次小回调大概率被买回。',
    lead: '近 5 根中接连出现强多头实体且几乎没有空头抵抗，价格远离 EMA20。这是 Al Brooks 市场周期的第一阶段「突破 / 脉冲」。',
    deep: '脉冲之后市场通常会过渡到「通道」阶段（脉冲-通道周期）。此时即便信号 K 线看起来很丑，顺势买盘依然急于在任何微小暂停处介入；逆势空头在这里猜顶是最昂贵的习惯。',
    coreId: 'spike-channel',
  },
  2: {
    name: '紧密多头通道 (Tight Bull Channel)',
    short: '紧多通道',
    tone: 'bull',
    keyRule: '紧通道是高周期上的突破：只做顺势买点（H1/H2、均线回调），严禁逆势空。',
    lead: '价格稳定维持在上升 EMA20 上方且极少触破，回调浅而短暂。多头正以极高纪律掌控节奏。',
    deep: 'Al Brooks 反复强调：紧密多头通道在更高周期上就是一根连续大阳线。在没有出现有力跌破趋势线和强空头反转 K 之前，先把下跌当成回调假设，再找足以否定该假设的证据。',
    coreId: 'channels',
  },
  1: {
    name: '宽幅多头通道 (Broad Bull Channel)',
    short: '宽多通道',
    tone: 'bull',
    keyRule: '宽通道里重心上移但回调深、重叠多：顺势低吸为主，切忌在通道上沿追高。',
    lead: '高点与低点仍在缓慢抬高，但深度回调和双边影线开始增多，本质上是一个“向上倾斜的震荡区间”。',
    deep: '宽多通道里空头已经能靠高空剥头皮赚钱，但整体顺势结构尚未破坏。此刻最容易犯的错是在创出微弱新高时追涨——好位置只在通道下沿或 EMA20 附近的二次确认。',
    coreId: 'channels',
  },
  0: {
    name: '震荡区间 (Trading Range)',
    short: '震荡区间',
    tone: 'neutral',
    keyRule: '区间多空势均力敌，多数边缘突破尝试最终回归或演化为更宽区间：观察边界外能否连续强收，先算到中点与对侧的空间，切忌在边缘追单。',
    lead: '价格反复穿越平缓的 EMA20，上下影线拉锯重叠。多空双方在当前公允价值带附近势均力敌。',
    deep: '在震荡区间里，越是看起来像“要起飞”的大阳线（贴近区间顶部），越容易成为多头陷阱；越像“要崩盘”的大阴线（贴近区间底部），越容易迅速被拉回。先估到下一道边界的距离再决定是否参与，就能避开大量无谓磨损。',
    coreId: 'ranges',
  },
  9: {
    name: '紧密区间 / 铁丝网 (Tight TR · Barbwire)',
    short: '铁丝网停手',
    tone: 'accent',
    keyRule: '铁丝网是 Brooks 最高警示停手信号：窄幅嵌套、可用空间狭窄，扣掉成本后顺逆皆易失分。默认空仓观望，直到强实体彻底脱离边界并获得同向跟进。',
    lead: 'K 线振幅极窄、实体萎缩、十字星与影线彼此嵌套，盘面进入 Brooks 最警示的「铁丝网 / 紧密震荡区间」。',
    deep: '反复越过相邻高低点会让机械追单两次扫损。与其在窄区里赌第一下方向，不如等一根显著强实体收在边界外，再以跟进验证真伪。',
    coreId: 'triangles',
  },
  [-1]: {
    name: '宽幅空头通道 (Broad Bear Channel)',
    short: '宽空通道',
    tone: 'bear',
    keyRule: '宽空通道是向下倾斜的震荡区间：反弹到通道上沿或均线找空点，不在急跌底部盲目追空。',
    lead: '波段重心稳步下移，但反抽幅度较大、重叠增加。空头仍占结构优势，但下探新低后常有急促空头回补。',
    deep: '在宽空通道里，最舒服的顺势位置永远在反弹测试 EMA20 或前高压力受阻时，而非创出新低后的最后一根阴线。耐心等两段反弹（L2），就能避开反抽扫损。',
    coreId: 'channels',
  },
  [-2]: {
    name: '紧密空头通道 (Tight Bear Channel)',
    short: '紧空通道',
    tone: 'bear',
    keyRule: '紧空通道是高周期上的单边破位：只做顺势空点（L1/L2、均线受阻），在见到有力破趋势线与二次测试前绝不轻易抄底。',
    lead: '价格持续压制在向下倾斜的 EMA20 下方，反弹无力且迅速被压回。空头掌握绝对主动权。',
    deep: '紧密空头通道在高周期上就是单边大阴线。在出现有力向上破趋势线、强多头实体夺回控制权以及二次底部测试前，始终先按空头旗形（反弹假设受阻）推演，再对照反例校准。',
    coreId: 'channels',
  },
  [-3]: {
    name: '空头突破脉冲 (Bear Spike)',
    short: '空头脉冲',
    tone: 'bear',
    keyRule: '空头脉冲阶段只顺势不抄底：连续强阴线意味着多头放弃，第一次弱反弹大概率继续下行。',
    lead: '连续大实体阴线向下撕开空间且几乎没有阳线抵抗，市场进入「空头突破 / 脉冲阶段」。',
    deep: '此类急跌往往由多头集体止损与空头追击共同驱动。记住 Brooks 铁律：脉冲大概率至少走完两段，第一波急停之后更常见的是弱反弹旗形与二次下探，而非立刻 V 型反转。',
    coreId: 'spike-channel',
  },
};

export const PA_EVENT_SCRIPTS: Record<PAEventKind, PAEventScript> = {
  STRONG_TREND_BAR: {
    kind: 'STRONG_TREND_BAR',
    chapterId: 'v1-02',
    title: '强趋势 K 线 (Strong Trend Bar)',
    coreId: 'strength',
    bookRef: '卷一·识K 第 02 篇 · 趋势 K 线、十字星与收盘权',
    keyRule: '实体饱满、贴边收盘 = 单方控盘的直接证据，但永远要问：它是起点突破还是末端高潮？',
    commonPitfall: '脱离位置看单根大 K 线：区间顶部的大阳线往往是陷阱，强趋势中段的大阳线才是推进器。',
    variants: [
      {
        headline: (ev, dir) => `强${dir}趋势 K 线定型（实体约 ${ev.bodyAtr ?? 1.2} 倍均幅）`,
        lead: (ev, dir) =>
          `本根收出饱满${dir}实体，收盘紧贴全幅 ${Math.round((ev.closePos ?? 0.85) * 100)}% 极值端，影线极短，证明${dir}方几乎全程压制对手盘。`,
        deep: (_ev, dir) => [
          `Al Brooks 把所有 K 线简化为两类：趋势 K 线与十字星。每一根强${dir}趋势 K 本身都是一次微型突破——关键在于立刻检查它左侧的背景：如果是突破区间或顺势启动，后续常有跟进；如果已经连续走了十几根且远离 EMA20，就要警惕衰竭高潮。`,
          '把眼睛练成条件反射：收盘那一刻先扫收盘位置（上 1/4 还是下 1/4），再扫实体是否显著大于近 10 根中位数。',
        ],
      },
      {
        headline: (_ev, dir) => `${dir}方压倒性单 K 控盘`,
        lead: (ev, dir) =>
          `实体放大至约 ${ev.bodyAtr ?? 1.2} 倍平均 K 线且几乎无回吐，这是市场用真金白银投出的一张强力${dir}方选票。`,
        deep: () => [
          '单根强趋势 K 线说明此刻订单簿明显失衡，但专业交易者绝不会因为一根 K 线就情绪上头：下一根的「跟进 K 线」是否顺势收出，将直接把真突破与单 K 陷阱区分开。',
        ],
      },
    ],
  },

  REVERSAL_BAR: {
    kind: 'REVERSAL_BAR',
    chapterId: 'v1-04',
    title: '反转 K 线解剖 (Reversal Bar)',
    coreId: 'signal-bars',
    bookRef: '卷一·识K 第 04 篇 · 反转 K 线五维解剖',
    keyRule: '顺势回调容错高，看收盘与次根触发即可；逆势摸顶抄底必须满足“有势可反 + 关键极值/均线 + 清晰拒斥影线 + 破趋势线二次确认”。',
    commonPitfall: '看见一根漂亮长影线就逆着紧通道直接重仓反转——在通道中，单根影线并不能确认反转。',
    variants: [
      {
        headline: (_ev, dir) => `关键位置出现${dir}头反转信号 K 线`,
        lead: (_ev, dir) =>
          `在经历一段反向推进后，本根在关键极值或均线带拉出清晰拒斥影线并转收${dir}方有利端——点开图表标签可查看实时五维解剖体检。`,
        deep: (_ev, dir) => [
          'Brooks 反转 K 的本质不是记蜡烛图日文名字，而是看透明的五个盘面证据：前面有没有趋势可反转？是否触及关键极值或均线？影线是否体现明显拒斥？收盘是否站稳有利端？与前 K 重叠高不高？',
          `如果是顺着 Always In ${dir}方向的回调末端出现它，先检查顺势跟进；如果是逆着强趋势出现的第一次反转 K，把它当成“逆势方第一次露面”，耐心等破趋势线后的二次确认。`,
        ],
      },
      {
        headline: (_ev, dir) => `关键位出现${dir}头反转 K 线，拒斥前一波试探`,
        lead: (_ev, dir) =>
          `盘中探破极值后被迅速拉回，${dir}方在本根收盘前夺回主导权，构成标准候选信号 K 线。`,
        deep: () => [
          '牢记止损单思维：反转 K 只是“候选做单形态”，只有下一根真正越过其极值触发、且收出有力跟进，它才真正升级为合格信号 K。',
        ],
      },
    ],
  },

  TWO_BAR_REVERSAL: {
    kind: 'TWO_BAR_REVERSAL',
    chapterId: 'v1-05',
    title: '两根 K 线反转 (2-Bar Reversal)',
    coreId: 'signal-bars',
    bookRef: '卷一·识K 第 05 篇 · 两根 K 线反转与分形视角',
    keyRule: '一根强趋势 K 紧跟一根等大反向强趋势 K = 更高 2 倍周期上的一根完美反转 K 线。',
    commonPitfall: '忘记两 K 反转代表双边力量刚发生剧烈碰撞，若出现在趋势中段可能只是震荡区间的开端。',
    variants: [
      {
        headline: (_ev, dir) => `两根 K 线强势${dir}头反转吞没`,
        lead: (_ev, dir) =>
          `前一根看似强势延续，本根立刻用等量级${dir}头强实体完整收回前 K 开盘价，瞬间扭转短期订单流。`,
        deep: () => [
          '从分形周期视角看，连续两根相反方向的大实体 K 线拼在一起，在 2 倍时间周期上正好就是一根拖着超长影线的经典反转 K。',
          '它意味着上一根追进去的激进交易者立刻被套在糟糕价位；如果位置恰在支撑/阻力或均线处，被套者的止损回补将提供绝佳推动力。',
        ],
      },
    ],
  },

  II_IOI_MODE: {
    kind: 'II_IOI_MODE',
    chapterId: 'v1-06',
    title: 'ii / ioi 突破模式 (Breakout Mode)',
    coreId: 'signal-bars',
    bookRef: '卷一·识K 第 06 篇 · 内包 K 线、ii 与 ioi',
    keyRule: 'ii / ioi 是极小周期的三角形平衡态：本身无方向偏向，等突破方向确认，顺大势优先。',
    commonPitfall: '在趋势已经运行很久的末端把 ii 当成无脑顺势旗形——它极常演变为「最后旗形」，突破后很快反杀。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：多空进入微型蓄势平衡`,
        lead: () =>
          '连续内包 K 线把波动压缩到极窄区间，市场正在多空分界线上屏住呼吸，随时向某一侧释放能量。',
        deep: () => [
          'ii（连续两根内包）与 ioi（内-外-内）之所以受 Brooks 推崇，是因为它的信号 K 振幅很小、按信号 K 线设置的止损距离较短。',
          '但止损紧的代价是假突破多：在强趋势中段，顺势突破 ii 往往开启下一段；在趋势运行至中后段、远离均线的末端，ii 常常成为最后旗形（Final Flag），突破后反而把追单者套在极值。',
        ],
      },
    ],
  },

  OUTSIDE_BAR: {
    kind: 'OUTSIDE_BAR',
    chapterId: 'v1-07',
    title: '外包 K 线 (Outside Bar)',
    coreId: 'strength',
    bookRef: '卷一·识K 第 07 篇 · 外包 K 线与风险失控警报',
    keyRule: '外包 K 说明单根内上下各突破一次：区间中间的外包多是噪音，关键位置看收盘与下一根。',
    commonPitfall: '在盘中看到外包吞没就冲动追单，结果因为振幅过大导致止损极远、交易者方程恶化。',
    variants: [
      {
        headline: (ev) => `宽幅${ev.shortLabel}：单根内双边扫荡`,
        lead: (_ev, dir) =>
          `本根高低点同时包住前一根，意味着多空在一根 K 线内完成了两轮突袭，最终由${dir}方收下收盘权。`,
        deep: () => [
          '外包 K 线本质上是一个单根 K 线的微型扩张三角形。如果它出现在区间中部，通常毫无优势可言；只有出现在支撑阻力边界或强趋势回调结束处，并收在极值端时，才值得纳入信号考量。',
        ],
      },
    ],
  },

  ALWAYS_IN_FLIP: {
    kind: 'ALWAYS_IN_FLIP',
    chapterId: 'v2-03',
    title: 'Always In 方向翻转',
    coreId: 'always-in',
    bookRef: '卷二·辨势 第 12、13 篇 · Always In 方向与翻转门槛',
    keyRule: 'Always In 翻转不是猜出来的，而是靠「连续强趋势 K 或强力突破近期极值」硬打出来的。',
    ictBridge: 'ICT 视角对应「强位移打破近期结构点（MSS / CHoCH）」，本质同样是要求力量而非影线轻触。',
    commonPitfall: '一看到单根反向 K 线就以为 Always In 已经翻转，导致频繁在紧通道里逆势被碾压。',
    variants: [
      {
        headline: (_ev, dir) => `Always In 确立翻${dir}：主导权易手`,
        lead: (_ev, dir) =>
          `市场以连续强${dir}实体或强势收盘突破近 20 根极值的方式宣告：如果此刻必须持仓，${dir}方已成高概率一侧。`,
        deep: (_ev, dir) => [
          'Always In 是 Al Brooks 体系的罗盘。一旦盘面翻向明确一侧，你的大脑应当立刻切换模式：从“到处找反转”切换到“只找顺势回调接力”。',
          `翻${dir}后的第一次回调往往很浅，很多交易者等“完美深回调”反而踏空；记住在明确 Always In 方向上，连普通的回调 K 线都可能是有效顺势买/卖点。`,
        ],
      },
      {
        headline: (_ev, dir) => `控盘天平倒向${dir}方（Always In 确认）`,
        lead: (_ev, dir) =>
          `规则判断当前方向偏${dir}。有方向偏好时，仍要评估入场位置、失败代价与剩余空间。`,
        deep: () => [
          '注意区分“单根意外大 K”与“持续跟进”：Always In 刚翻转时，第一波止损可能较宽，耐心观察紧接着的 1–3 根是否守住突破点不深回，就能判断这波主推能走多远。',
        ],
      },
    ],
  },

  SPIKE_LAUNCH: {
    kind: 'SPIKE_LAUNCH',
    chapterId: 'v2-05',
    title: '趋势脉冲启动 (Spike Launch)',
    coreId: 'spike-channel',
    bookRef: '卷二·辨势 第 15 篇 · 脉冲与通道（Spike & Channel）',
    keyRule: '三连强趋势 K = 典型脉冲启动：脉冲之后常转入通道，且脉冲本身是等距运动的第一段。',
    commonPitfall: '在三连大阳/大阴刚结束时因为“涨太多/跌太多”而逆势摸顶抄底。',
    variants: [
      {
        headline: (_ev, dir) => `${dir}头三连强 K 脉冲启动`,
        lead: (_ev, dir) =>
          `连续 3 根毫无犹豫的强${dir}趋势 K 线构成教科书级「脉冲（Spike）」，动能已进入失衡状态。`,
        deep: () => [
          'Al Brooks 最经典的走势模板叫「脉冲-通道（Spike & Channel）」：急速脉冲拉出空间 → 第一次微小回调（H1/L1）被顺势资金立刻承接 → 市场转入斜率略缓但持续很久的通道。',
          '同时把这波脉冲的高度记在脑海里：它往往就是后面等距运动（Measured Move）的标尺。',
        ],
      },
    ],
  },

  MICRO_CHANNEL_BREAK: {
    kind: 'MICRO_CHANNEL_BREAK',
    chapterId: 'v2-06',
    title: '微型通道首次被破 (Micro Channel First Break)',
    coreId: 'channels',
    bookRef: '卷二·辨势 第 16 篇 · 紧密通道与微型通道',
    keyRule: '连续 5 根以上不破前低/高的微通道极强：第一次反向突破多半只持续 1–2 根并失败，反成顺势好买/卖点。',
    commonPitfall: '看到持续上涨的微通道第一次跌破前一根低点，误以为大顶来了立刻追空，结果正好卖在回调地板上。',
    variants: [
      {
        headline: (ev, dir) => `${ev.count ?? 5}K ${dir}头微型通道首次被破`,
        lead: (ev) =>
          `此前连续 ${ev.count ?? 5} 根 K 线极值未曾回退一步，本根首次短暂越过前 K 反向极值——这是止盈盘试探，而非趋势终结。`,
        deep: (_ev, dir) => [
          `一条连续 ${5} 根以上的微型通道在更高时间周期上就是一根巨型光头趋势 K，说明${dir}方极其急迫。`,
          'Brooks 经验法则：微型通道的第一次反向突破大概率以失败告终，很多耐心等待回调的顺势资金恰恰就在这里挂限价单或等下一根阳/阴线入场，推动趋势走出第二段。',
        ],
      },
    ],
  },

  TIGHT_TR_BARBWIRE: {
    kind: 'TIGHT_TR_BARBWIRE',
    chapterId: 'v2-09',
    title: '紧密震荡区间 / 铁丝网 (Tight TR · Barbwire)',
    coreId: 'triangles',
    bookRef: '卷二·辨势 第 19 篇 · 紧密区间与铁丝网停手红牌',
    keyRule: '铁丝网停手令：绝不挂止损单追突破，等待强实体真正脱离区间并出现跟进。',
    commonPitfall: '在横盘窄幅震荡里越亏越急、反复双向追突破被左右打脸。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}警报：波动坍缩，暂停出手`,
        lead: () =>
          '连续多根 K 线高度重叠且十字星扎堆，价格黏在均线附近寸步难行——在这样的区域反复交易，磨损极高。',
        deep: () => [
          'Brooks 在三部曲里把铁丝网（Barbwire）和紧密区间列为最高优先级过滤规则：“紧密震荡区间压倒图上的一切做单理由”。',
          '在此处练肌肉记忆的最高境界，不是找出某个神奇买点，而是能心平气和地点击「观望」，看着别人反复被扫止损，自己纹丝不动。',
        ],
      },
    ],
  },

  H1_L1_PB: {
    kind: 'H1_L1_PB',
    chapterId: 'v3-02',
    title: 'H1 / L1 首次顺势回调计数',
    coreId: 'bar-count',
    bookRef: '卷三·数浪 第 22 篇 · K 线计数语言 H1/H2 与 L1/L2',
    keyRule: 'H1 / L1 只在强脉冲与紧密通道中值得直接顺势接力；走势成熟或进入宽通道后，优先等两段（H2/L2）。',
    commonPitfall: '在趋势已运行很久的宽通道或震荡区间里逢 H1/L1 就买/卖，吃进一连串第一段回调假信号。',
    variants: [
      {
        headline: (ev) => `${ev.side > 0 ? 'H1' : 'L1'} 顺势首次回调触发`,
        lead: (_ev, dir) =>
          `强${dir}趋势中的第一次暂停后，本根重新越过前一根极值，标志着${dir}方首次尝试恢复主趋势。`,
        deep: () => [
          'K 线计数不是机械数数，而是给“市场尝试恢复趋势的次数”做记录。当均线陡峭、前一波脉冲极强且尚未出现高潮时，H1/L1 往往一去不回头；一旦趋势变平缓，市场更喜欢走完两段回调（H2/L2）再启动。',
        ],
      },
    ],
  },

  H2_L2_PB: {
    kind: 'H2_L2_PB',
    chapterId: 'v3-03',
    title: 'H2 / L2 两段式黄金回调',
    coreId: 'pullbacks',
    bookRef: '卷三·数浪 第 23 篇 · 顺势均线 H2/L2 与区间边缘陷阱',
    keyRule: '顺主势且贴近倾斜 EMA20 的 H2/L2 是经典两段波段引擎：同时检查均线位置、回调深度与到前极值的剩余空间。',
    commonPitfall: '忽视所处位置：若在震荡区间顶部出现 H2（或在区间底部出现 L2），往往反成第二段陷阱！',
    variants: [
      {
        headline: (ev, dir) => `${ev.side > 0 ? 'H2' : 'L2'} 两段式回调成形（${dir}方二次发力）`,
        lead: (_ev, dir) =>
          `经历 ABC 两段节奏修正后，本根越过前 K 极值完成第二次顺势尝试——逆势方连续两次反攻未果，${dir}方顺势接力窗口打开。`,
        deep: () => [
          '为什么 Brooks 如此偏爱两段式回调（H2 / L2）？因为“市场喜欢两次尝试任何事情”：当逆势方第二次试图把趋势拉翻都失败时，他们被迫止损平仓，正好把价格推回原趋势方向。',
          '检查三个加分项：是否贴近 EMA20？左侧 Always In 是否一致？前一根信号 K 是否收在顺势一侧？三项全中就是教科书级 H2/L2。',
        ],
      },
      {
        headline: (ev) => `黄金节拍：${ev.side > 0 ? 'H2 回调买点' : 'L2 反弹卖点'}结构确认`,
        lead: (_ev, dir) =>
          `两段式调整在均线附近消化了短期获利盘，${dir}方重新掌握逐 K 极值推进。`,
        deep: () => [
          '养成看图先数段的习惯：看到第一段逆向波动不要急，心里默念“等第二段”，当第二段低点抬高或触及均线收回，盘感就会从焦虑变成从容。',
        ],
      },
    ],
  },

  TWENTY_GAP_BARS: {
    kind: 'TWENTY_GAP_BARS',
    chapterId: 'v3-06',
    title: '20 根均线缺口首次触碰 (20GB)',
    coreId: 'ema',
    bookRef: '卷三·数浪 第 26 篇 · 20 根均线缺口（20GB）',
    keyRule: '连续 ~20 根不碰 EMA20 的极强趋势，首次回到均线时大概率至少走出一次对原极值的顺势测试。',
    commonPitfall: '忘了例外条件：如果这 20 根是以巨型抛物线高潮结束的，首碰均线后可能走复杂两段修正甚至深度反转。',
    variants: [
      {
        headline: (ev) => `20GB 里程碑：连续 ${ev.count ?? 20}K 离均线后首次回踩 EMA20`,
        lead: (ev, dir) =>
          `价格已连续 ${ev.count ?? 20} 根未触及 20 均线，这是极强单边趋势的明证。此刻首次回到 EMA20，观察${dir}方能否再次取得跟进。`,
        deep: () => [
          '连续约 20 根不碰 EMA20 是极强控盘的表现。首次回靠均线时，踏空顺势盘与获利回吐常在此交会，需要观察均线斜率与高潮背景。',
          '首次碰均线后，等一根顺势收盘的信号 K 线，至少预期价格回测原趋势极值；若测试极值时无力再创新高/低，再切换至 MTR 反转剧本。',
        ],
      },
    ],
  },

  EMA_GAP_BAR: {
    kind: 'EMA_GAP_BAR',
    chapterId: 'v3-07',
    title: '第一根均线缺口 K 线 (MAG · Moving Average Gap Bar)',
    coreId: 'ema',
    bookRef: '卷三·数浪 第 27 篇 · 第一根均线缺口 K（MAG）',
    keyRule: '第一根完全收在 EMA20 另一侧的 K 线：先顺势看一次原极值测试，同时拉响“趋势成熟、防 MTR 反转”警报。',
    commonPitfall: '把均线缺口 K 当成立刻反转信号而追逆势——其实它往往先被原趋势拉回测试旧极值，测试失败后才是真正反转！',
    variants: [
      {
        headline: (_ev, dir) => `第一根均线缺口 K（MAG）：${dir}趋势成熟预警`,
        lead: (_ev, dir) =>
          `在长期运行于 EMA20 ${dir}侧后，本根整根 K 线首次完全脱离并落在均线对侧，标志着逆势方终于打出了第一拳实质突破。`,
        deep: () => [
          'Brooks 把均线缺口 K 视作整个主要趋势反转（MTR）链条的关键前奏：它相当于给旧趋势投下了“第一张反对票”。',
          '神奇的是，第一根均线缺口 K 之后，旧趋势通常会再做最后一次反扑（回测旧高/旧低）；如果这次回测形成双顶/双底或更低高/更高低并失败，真正的大反转就此拉开序幕。',
        ],
      },
    ],
  },

  BREAKOUT_FT_OK: {
    kind: 'BREAKOUT_FT_OK',
    chapterId: 'v3-08',
    title: '有效突破 + 强势跟进 (Breakout & Follow-Through)',
    coreId: 'breakouts',
    bookRef: '卷三·数浪 第 28 篇 · 真突破、跟进 K 与突破回调',
    keyRule: '突破 K 线本身只给一半答案，紧接着的强势跟进 K 线才把有效突破的概率显著抬升。',
    commonPitfall: '脱离位置只看两根大实体：若已处于多推高潮末端，看似极强的跟进也可能转化为衰竭终点。',
    variants: [
      {
        headline: (_ev, dir) => `${dir}方突破获得强力跟进确认 ✓`,
        lead: (_ev, dir) =>
          `突破近 20 根极值后，本根继续以${dir}方实体顺势推进并收在更优位置，给出清晰跟进证据，下一步看首次回测能否守住边界。`,
        deep: () => [
          '连续两根顺势强势收盘意味着追单资金与被套盘开始共振，但仍需比较止损距离与到下一道阻力的盈利空间。',
          '若后续回调守住突破点未关闭缺口，通常可顺势寻找测量缺口与等距运动目标。',
        ],
      },
    ],
  },

  BREAKOUT_FT_WEAK: {
    kind: 'BREAKOUT_FT_WEAK',
    chapterId: 'v3-08',
    title: '突破跟进差警告 (Weak Follow-Through)',
    coreId: 'breakouts',
    bookRef: '卷三·数浪 第 28 篇 · 跟进乏力与假突破预警',
    keyRule: '强突破之后紧跟反向实体或回落过中点 = 重大预警：追突破者正在被套，谨防演变回震荡区间或失败突破。',
    commonPitfall: '看到刚突破时满怀期待，下一根明明收出糟糕跟进却仍幻想“洗一下还会涨”。',
    variants: [
      {
        headline: () => '突破跟进乏力 ✗：警惕假突破陷阱',
        lead: () =>
          '上一根刚刚奋力破位，本根立刻收出反向实体或跌回突破 K 中点以内——场外大资金拒绝在这个价位继续追单。',
        deep: () => [
          '记住 Brooks 的名言：“大多数突破会失败”。跟进 K 线是市场对突破的即时公投：如果下一根软弱无力，刚追进去的突破交易者立刻感到失望，他们的保本离场盘会把价格拉回突破点甚至区间内部。',
        ],
      },
    ],
  },

  MEASURING_GAP: {
    kind: 'MEASURING_GAP',
    chapterId: 'v3-09',
    title: '微型测量缺口 (Micro Measuring Gap)',
    coreId: 'gaps',
    bookRef: '卷三·数浪 第 29 篇 · 缺口的深层含义 / 卷五第 44 篇',
    keyRule: '第 1 根极值与第 3 根极值之间留出干净空白 = 极强动能：缺口常处于整波趋势的中点附近（等距运动标尺）。',
    ictBridge: 'ICT 称之为「公允价值缺口（FVG）」——两家画出的是同一块三 K 空白区域！区别在于 Brooks 用来衡量趋势力度与中点目标，ICT 用来等回踩挂限价单。',
    commonPitfall: '把走势末段远离均线的巨大衰竭缺口错当成中继测量缺口去追单。',
    variants: [
      {
        headline: (_ev, dir) => `${dir}头微型测量缺口显现（动能失衡带）`,
        lead: (_ev, dir) =>
          `强${dir}位移 K 线前后两根影线完全不重叠，留出清晰的未回补缺口——再看后续回调是否进入这段区间。`,
        deep: () => [
          '缺口是 Brooks 体系中连接趋势强度与目标测算的桥梁：只要后续回调没有完全关闭这个缺口，它就持续证明强趋势在控盘，且常充当等距运动（Measured Move）的中点锚。',
          'ICT 的 FVG 也检查三根 K 线是否重叠。测量缺口还要求结合它在整段走势中的位置。',
        ],
      },
    ],
  },

  FAILED_BREAKOUT_TRAP: {
    kind: 'FAILED_BREAKOUT_TRAP',
    chapterId: 'v4-05',
    title: '失败突破 / 被套陷阱 (Failed Breakout Trap)',
    coreId: 'traps',
    bookRef: '卷四·猎反 第 35 篇 · 失败突破与被套交易者',
    keyRule: '认出谁被套了，站到被套者的对面：假破极值后迅速反吞，追单者的止损单往往成为反向走势燃料。',
    ictBridge: 'ICT 的扫流动性收回（BSL/SSL Sweep）与 Brooks 失败突破共享同一结构窗口——关键都在「刺破后强势收回到边界内侧」，而非主观猜测挂单。',
    commonPitfall: '仅凭一根上影线刺破就立刻反手——务必看清是否出现有力反收与吞没，否则可能演变成突破回调继续顺势。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：追单方被套牢`,
        lead: (_ev, dir) =>
          `刚刺破近 20 根极值诱入一批追突破资金，本根立刻强势收回破位线内并反向吞没前 K，推动市场转向${dir}方。`,
        deep: () => [
          '市场里最常见的动量来源之一，是一群刚追破位的人发现自己错了、在相反方向被迫集中平仓。',
          '在震荡区间与宽通道边缘，刺破后迅速收回极值内的结构，常推着价格回归区间中点甚至测试另一侧边界。',
        ],
      },
    ],
  },

  DOUBLE_TOP_BOTTOM: {
    kind: 'DOUBLE_TOP_BOTTOM',
    chapterId: 'v4-07',
    title: '双顶 / 双底结构 (Double Top / Bottom)',
    coreId: 'flags',
    bookRef: '卷四·猎反 第 37 篇 · 双顶与双底的左侧语境',
    keyRule: '市场两次尝试失败常会转向另一边：顺大势时叫双底/双顶旗形，趋势末端破线后叫反转底座。',
    ictBridge: 'ICT 用相对等高或等低描述水平接近的极值，是否发生有效突破仍要看收盘与跟进。',
    commonPitfall: '死板要求两个高点/低点精确到同一分钱——Brooks 强调现实中绝大多数双顶底都是高低微差的“广义双顶底”。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：二次测试极值遇阻`,
        lead: (_ev, dir) =>
          `价格再次回到前一个重要波段极值附近却无力延续，形成清晰双顶/双底结构，${dir}方力量正在蓄积反击。`,
        deep: () => [
          '不要孤立背形态名：先看左侧是大趋势还是区间。如果是上升趋势里的高位回调走出双底，那是极佳的「双底多头旗形」；如果是多头已步入末端、破过趋势线后的双顶，就是标准反转信号。',
        ],
      },
    ],
  },

  WEDGE_THREE_PUSH: {
    kind: 'WEDGE_THREE_PUSH',
    chapterId: 'v4-08',
    title: '楔形 / 三推反转形态 (Wedge · Three Pushes)',
    coreId: 'wedges',
    bookRef: '卷四·猎反 第 38 篇 · 楔形与三推衰竭',
    keyRule: '三次推进后比较每段振幅与斜率：若动能收敛并在第三推收出清晰反转信号，常指向楔形起点与两段修正；顺势旗形与趋势末端背景不同。',
    ictBridge: 'ICT 的三推（Three Drives）与 Brooks 楔形常标到相同极值；两套体系对触发和目标的定义仍需分开检验。',
    commonPitfall: '忽视「楔形失败」：如果第三推不仅没反转，反而以强趋势 K 线向上/下加速突破，往往会走出等于楔形高度的等距加速。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}确认：三推衰竭临界点`,
        lead: () =>
          '连续三次向同一方向推进，但第三推超出幅度明显收敛——追势动能正在枯竭，获利盘准备集中兑现。',
        deep: () => [
          '楔形（三推）是 Al Brooks 全书出场率最高的形态之一，因为市场几乎所有反转与复杂回调都可以拆解为三推。',
          '记住经典管理预期：一旦第三推后出现合格反向信号 K，第一磁力目标是测试楔形底部（或顶部），随后常演变出至少 10 根两段修正（TBTL：Ten Bars, Two Legs）。',
        ],
      },
    ],
  },

  CLIMAX_EXHAUSTION: {
    kind: 'CLIMAX_EXHAUSTION',
    chapterId: 'v4-09',
    title: '高潮与衰竭警告 (Climax & Exhaustion)',
    coreId: 'climax',
    bookRef: '卷四·猎反 第 39 篇 · 高潮反转与连续抛物线高潮',
    keyRule: '高潮不等于立刻 V 顶/V 底，但意味着“禁止再追单，大概率迎来至少 10 根两段修正或进入震荡区间”。',
    commonPitfall: '在趋势已经运行数十根后看到全天最大的一根 K 线，误以为行情“刚启动”而冲进去接最后一棒。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：远离均线的异常加速`,
        lead: (ev, dir) =>
          `价格已远离 EMA20（${Math.abs(ev.emaDistAtr ?? 2).toFixed(1)}×均幅），此时突然拉出异常庞大的${dir}头 K 线——高度警惕情绪宣泄型高潮！`,
        deep: () => [
          '连续第 2 次、第 3 次高潮（抛物线楔形）往往意味着最后一批踏空者已经孤注一掷冲入场内，而早期盈利的机构正借着这波充沛流动性大举获利了结。',
          '专业盘感在此时做两件事：绝不新开顺势追单；盯紧接下来是否出现衰竭缺口回补或双顶/双底二次反转。',
        ],
      },
    ],
  },

  TRENDLINE_BREAK: {
    kind: 'TRENDLINE_BREAK',
    chapterId: 'v4-01',
    title: '趋势线有效突破 (Trendline Break)',
    coreId: 'lines',
    bookRef: '卷四·猎反 第 31 篇 · 趋势线、通道线与过冲警告',
    keyRule: '破趋势线本身不等于立刻反转，它是逆势交易的「第一张前提门票」——破线之后等二次极值测试！',
    commonPitfall: '趋势线刚一跌破就全仓博反转，结果被原趋势最后的反扑回测扫掉止损。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：逆势方投出第一张选票`,
        lead: () =>
          '收盘实质穿越近期主导趋势线，证明原趋势的斜率已经无法维持，盘面正式从单边进入「破线 → 待测试」阶段。',
        deep: () => [
          'Al Brooks 教给新手防摸顶抄底的黄金刹车片就是这条铁律：逆势反转前，必须先看到强力的趋势线突破。',
          '现在第一票已经落地，接下来把目光放在原趋势的下一次反扑：如果它回来测试旧极值却无力创新高/低（或刺破后迅速收回），这就构成了更稳妥的 MTR 第二票。',
        ],
      },
    ],
  },

  MTR_SETUP: {
    kind: 'MTR_SETUP',
    chapterId: 'v4-10',
    title: '主要趋势反转 (MTR · Major Trend Reversal)',
    coreId: 'reversals',
    bookRef: '卷四·猎反 第 40 篇 · 主要趋势反转（MTR）双重投票',
    keyRule: '先有趋势线有效破位，再有回测旧极值遇阻失败——双重投票构成「主要趋势反转（MTR）」候选；若原趋势重获强势跟进则作废。',
    commonPitfall: '拿 0.5R 剥头皮的心态去做 MTR：若平均赚 0.5R、亏 1R，扣除成本需要极高胜率才打平，而 MTR 靠 ≥2R 波段空间才合算。',
    variants: [
      {
        headline: (ev, dir) => `${ev.shortLabel}：两次投票集齐，${dir}方反转窗口`,
        lead: () =>
          '先有趋势线突破证明逆势实力，随后原趋势再次测试旧极值遇阻（形成更低高/更高低或双顶底）——这就是 Al Brooks 体系最经典的「主要趋势反转（MTR）」。',
        deep: () => [
          'Brooks 经典三条路径预期：反转形成至少两段波段、转入更宽震荡区间，或者原趋势重新接力——三者概率结构决定了必须以结构转折跟踪，而非死猜一步到位。',
          '若按平均赚 2R、亏 1R 管理波段，一赢两亏在无成本下即可打平；正期望的关键在于目标前留足空间，不把反转结构提前做碎。',
        ],
      },
    ],
  },

  ICT_LIQUIDITY_SWEEP: {
    kind: 'ICT_LIQUIDITY_SWEEP',
    chapterId: 'v5-02',
    title: 'ICT 扫流动性 ↔ Brooks 失败突破',
    coreId: 'traps',
    bookRef: '卷五·透视 第 42、43 篇 · 流动性扫荡实证对照',
    keyRule: '价格越过前高或前低后收回，观察能否继续收在原区间内。仅凭影线无法识别止损单。',
    ictBridge: '扫过极值后收回可以和失败突破对照。未观察到的挂单分布只能是假设。',
    commonPitfall: '迷信“扫流动性必然反转”而直接挂限价接飞刀。扫流动性只是「背景」，还需强位移/反转 K/二次测试确认！',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}（双语对照）`,
        lead: () =>
          '盘中价格越过已经确认的波段极值，收盘回到内侧。把它当作一次突破失败的候选。',
        deep: () => [
          '记录越界后的第一根收盘，再看下一根是否守住这个方向。比较收回与未收回的案例。',
          '继续观察有没有反向位移、强反转 K 线或二次测试。先算到最近边界的空间。',
        ],
      },
    ],
  },

  ICT_FVG_RETEST: {
    kind: 'ICT_FVG_RETEST',
    chapterId: 'v5-04',
    title: 'ICT FVG 回踩 ↔ Brooks 缺口首次回调测试',
    coreId: 'gaps',
    bookRef: '卷五·透视 第 44 篇 · FVG 与 Brooks 测量缺口祛魅',
    keyRule: '先检查三根 K 线的几何缺口，再检查位移力度、回测收盘和后续跟进。',
    ictBridge: 'ICT 的 FVG 回踩入场 ≈ Brooks 强突破后的第一次回调测试微型测量缺口。',
    commonPitfall: '把图表上随便一个微弱震荡里的小 FVG 都画出来当支撑阻力——没有强位移的 FVG 只是随机噪音。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：回探失衡带且收盘守住外沿`,
        lead: (_ev, dir) =>
          `价格回踩此前强位移留下的未回补 FVG 失衡区并收出${dir}方拒绝表现，验证缺口支撑/阻力依然有效。`,
        deep: () => [
          '检验缺口回测是否特殊时，要和同一时段、相近波动和距离下的普通价位比较。',
          '单看回碰次数容易混淆波动大小和形态效应。分开记录触及、守住及后续走出的距离。',
        ],
      },
    ],
  },

  ICT_MSS_DISPLACEMENT: {
    kind: 'ICT_MSS_DISPLACEMENT',
    chapterId: 'v5-05',
    title: 'ICT 位移 + MSS ↔ Brooks 强反转破波段点',
    coreId: 'reversals',
    bookRef: '卷五·透视 第 45 篇 · 位移、MSS 与 Always In 翻转',
    keyRule: '“大象掉进儿童泳池”才叫有效位移：疲软的小 K 线刺破不算结构转变，必须看实体的决定性收盘突破。',
    ictBridge: '位移突破和 Always In 翻转可能同根出现，前者描述局部破位，后者还要结合背景。',
    commonPitfall: '在小周期把每一次微弱结构破位都当成大级别反转，忘了 ICT 自己也强调日内 MSS 多半只代表次要一段。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：强实体撕破近期结构点`,
        lead: (_ev, dir) =>
          `一根极具压迫感的强${dir}趋势 K 线收盘直接击穿近期波段极值——ICT 视作「位移 + 市场结构转变」，Brooks 视作「强反转冲击波段点」。`,
        deep: () => [
          '两套体系在这一刻高度合流：ICT 要求“大象跳进泳池般的位移 + 收盘破位”，Brooks 要求“强趋势实体收盘越过前波段点并打开测量缺口”。',
          '接下来的核心观察点也如出一辙：看第一次回踩（ICT 等回 FVG，Brooks 等 H1/L1 或 H2/L2）能否把这次位移延续成第二段！',
        ],
      },
    ],
  },

  OPENING_MAGNET_TEST: {
    kind: 'OPENING_MAGNET_TEST',
    chapterId: 'v6-07',
    title: '前日高低点磁力位测试 (PDH / PDL Magnet)',
    coreId: 'opening',
    bookRef: '卷六·方程 第 57 篇 · 开盘第一小时与昨日高低点磁力位',
    keyRule: '昨日高低点（PDH/PDL）是全市场共识度最高的磁力位：碰线之后只看两件事——收盘突破有跟进，还是收回酿陷阱。',
    ictBridge: 'ICT 把 PDH/PDL 列为最高级别的外部流动性池（External Range Liquidity）。',
    commonPitfall: '预先猜想“到昨高一定会跌”而盲目空，忽视强趋势日直接踩穿昨高一路加速的可能。',
    variants: [
      {
        headline: (ev) => `${ev.shortLabel}：触碰前日关键磁力线`,
        lead: () =>
          '价格抵达昨日极值（PDH / PDL）磁力位——这里是隔夜止损单、突破买盘与逆势限价盘激烈交火的舞台。',
        deep: () => [
          '昨日高低点是每天最值得画在图上的参考线。但磁力位只回答“价格喜欢去那里”，不回答“到了之后往哪走”。',
          '保持开放双眼：如果强势收盘突破且有跟进，顺势看延续；如果留长影线收回并出现二次失败，往往就是全天最佳的开盘/日内反转机会。',
        ],
      },
    ],
  },
};
