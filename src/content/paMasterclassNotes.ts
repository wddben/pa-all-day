/** 读图提醒是可供反驳的假设。实测数字由行情快照计算。 */
import type { MarketCycleCode, PAEventKind, UserProgressState } from '../types/schema';

export interface PAEventDeepAnatomy {
  whoIsTrapped: string;
  probabilityNote: string;
  nextBarWatch: string;
  muscleCue: string;
  ictDeepNote?: string;
}

export const PA_EVENT_DEEP_ANATOMY: Record<PAEventKind, PAEventDeepAnatomy> = {
  STRONG_TREND_BAR: {
    whoIsTrapped:
      '收盘紧贴极值意味着对侧限价盘已被主动市价单吞噬。若出现在震荡突破口，原本押注假突破的逆势方会被迅速套牢，成为后续延续的潜在推动燃料。',
    probabilityNote:
      'Brooks 框架下，孤立单根强趋势 K 线本身延续优势有限；但若位于突破起点或顺势回调结束处且下一根同向跟进，顺势成功率明显抬升（教材经验约 60%–70%）。末端高潮大 K 看似最强，赔率往往最差。',
    nextBarWatch: '看后续收盘是否留在实体外，又有多少重叠。若迅速收回实体中部，重新评估追价的理由。',
    muscleCue: '同样的大实体出现在整理后的第一波和连续加速末端，前方空间会不同。',
  },
  REVERSAL_BAR: {
    whoIsTrapped:
      '刺破极值那一刻追进来的顺势突破单在收盘前陷入浮亏。若下一根越过本 K 反向极值，被套者的止损回补常触发第一段加速。',
    probabilityNote:
      'Brooks 体系内，顺 Always In 方向的回调反转 K（实体干净且收在有利端）胜率通常占优；逆着紧密通道的第一根反转 K 即便影线漂亮，胜率往往偏低，多需配合 ≥2R 目标或等二次确认。',
    nextBarWatch: '看能否越过反转棒的信号端并保持。下一根若内包，先等方向明确。',
    muscleCue: '先区分顺势回调与逆势摸顶，再衡量影线。',
  },
  TWO_BAR_REVERSAL: {
    whoIsTrapped:
      '前一根强势收盘诱使动量单在末端追进；紧接着本根以等大反向实体收回起点，把前一根追单者困在极端位置。',
    probabilityNote:
      '两 K 反转等效于更高 2 倍周期的反转 K。在顺势回调末端较常见高胜率接力；若发生在宽幅震荡区间中部，则更多体现双边拉锯，方向优势并不突出。',
    nextBarWatch: '看接下来是延续第二根的方向，还是再把第二根的实体吞回。',
    muscleCue: '把两根合看，比较合成后的收盘、影线与左侧极值。',
  },
  II_IOI_MODE: {
    whoIsTrapped:
      '连续内包说明多空暂时停火，但双方往往在窄幅上下边界外侧埋伏突破止损单，一旦触发易引起短促失衡。',
    probabilityNote:
      'ii / ioi 自身常视作 50/50 突破模式，核心优势在于极窄止损带来更高赔率空间；顺主势突破通常占优，但在老趋势第 20+ 根末端也常见其演变为「最后旗形（Final Flag）」。',
    nextBarWatch: '哪边先突破？收盘能否留在母棒范围之外？窄幅止损也可能被两侧先后触及。',
    muscleCue: '压缩常见于中继和末端。位置与跟进决定下一步解释。',
  },
  OUTSIDE_BAR: {
    whoIsTrapped:
      '同一根 K 线内先扫一侧再反向吞没另一侧，双边短线止损盘在同一根周期内反复承受剧烈波动。',
    probabilityNote:
      '外包 K 线的痛点是振幅过大导致初始止损很宽；仅凭 OHLC 也无法判断棒内先见高点还是低点。若无明确顺势位置或内包缩损配合，区间中段的外包 K 往往难以满足正交易者方程。',
    nextBarWatch: '观察市场能否离开外包棒范围，还是继续在内部交叠。',
    muscleCue: '仅凭外包 K 线无法判断先见高点还是低点。比较止损距离和到区间边缘的盈利空间。',
  },
  ALWAYS_IN_FLIP: {
    whoIsTrapped:
      '原本把反向推进误判为普通回调的旧势持仓者，在连续强实体或收盘突破关键波段点后陷入被动，小反抽反而可能变成他们保本离场的通道。',
    probabilityNote:
      'Brooks 认为 Always In 翻转刚确立时，顺新方向走到至少一个波段（1R–1.5R）通常具备概念优势；最常见错误是嫌走得太远而死等深回调，反而在紧通道里踏空。',
    nextBarWatch: '新方向能否在回测时守住突破点？收回旧区间会削弱翻转假设。',
    muscleCue: '被迫持仓会选哪边，和此处愿不愿意开仓，是两个问题。',
    ictDeepNote: 'ICT 的结构转变与 Always In 是不同判据，可以在同一段出现，也可以不同步。',
  },
  SPIKE_LAUNCH: {
    whoIsTrapped:
      '逆势摸顶/抄底者在连续强实体中被拖入深水，场外踏空的顺势方也来不及等理想回踩而只能市价追随，形成高紧迫性推力。',
    probabilityNote:
      'Brooks 核心法则：强脉冲之后大概率至少先走出「脉冲 + 通道（Spike & Channel）」两段结构，且第一次浅回调（H1/L1）往往只是暂停而非大反转。',
    nextBarWatch: '记录第一次回调的持续时间和深度。若连续反向大实体收回起点，重新判断这段推进。',
    muscleCue: '按脉冲高度估算等距目标，标出途中可能遇到的支撑位或阻力位。',
  },
  MICRO_CHANNEL_BREAK: {
    whoIsTrapped:
      '连续多根不破前极值让逆势方急切抄底/摸顶；首次破位瞬间容易涌入逆势单，反而为踏空顺势资金提供限价接力对手盘。',
    probabilityNote:
      '连续 5 根以上的微型通道首次被反向打破时，Brooks 经验法则认为多数情形会很快重新恢复原势并至少回测一次旧极值（前提是之前尚未爆发连续极端高潮）。',
    nextBarWatch: '第一次反向突破后，下一根能否继续远离原通道？若没有，观察对旧极值的再测试。',
    muscleCue: '打破连续性只证明节奏变化，反转需要后续证据。',
  },
  TIGHT_TR_BARBWIRE: {
    whoIsTrapped:
      '用止损单在上下边缘追突破的短线交易者最容易在铁丝网里被反复扫损；只有耐心空仓等待清晰突破的交易者得以全身而退。',
    probabilityNote:
      '铁丝网内双边突破成功率常徘徊在 50% 左右，扣去滑点、费用和狭窄盈亏空间后期望值多为负，是 Brooks 体系中优先空仓观望的红牌区域。',
    nextBarWatch: '等实体脱离重叠区，再看能否站稳。若下一根收回，原区间仍值得参考。',
    muscleCue: '逐根比较重叠和可用空间，成本可能占去窄区间的大部分振幅。',
  },
  H1_L1_PB: {
    whoIsTrapped:
      '在强趋势第一次小回撤里试探逆势的短线交易者，若看到价格未能持续远离均线反而被迅速收回，往往被迫迅速平仓助推延续。',
    probabilityNote:
      '在强脉冲或紧密通道里，H1/L1 首次回调顺势延续胜率通常占优；但一旦市场松动为宽幅通道或震荡区间，单段回调往往不够充分，须升级耐心等待二次确认 H2/L2。',
    nextBarWatch: '第一次尝试有触发吗？若触发却无跟进，看是否形成更深回调。',
    muscleCue: '强脉冲与宽幅通道里的第一次回调要分开看。',
  },
  H2_L2_PB: {
    whoIsTrapped:
      '逆势方发动了两次反攻仍无法按住均线对侧，第二次尝试受挫更容易动摇防守信心，与顺势买/卖单形成二次发力共振。',
    probabilityNote:
      '顺着 Always In 且贴近倾斜 EMA20 的 H2/L2，是 Brooks 三部曲公认胜率与赔率兼顾的波段引擎；但若出现在震荡区间边缘（如上沿追 H2、下沿追 L2），空间受限会显著拉低胜率。',
    nextBarWatch: '两次尝试之间有没有打断反向通道？若再收穿回调极值，重审顺势假设。',
    muscleCue: '区间下缘的 H2 与上缘的 H2 处境不同。L2 镜像分析。',
  },
  TWENTY_GAP_BARS: {
    whoIsTrapped:
      '连续二十余根不碰均线容易让逆势加仓盘积累浮亏；首次回靠 EMA20 时，顺势等待已久的回踩盘常率先承接测试。',
    probabilityNote:
      'Brooks 经验认为，20GB 首次回踩 EMA20 后通常至少有较大倾向再测试一次原趋势极值；但仍须谨防高潮背景或测试失败后转入区间 / MTR 剧本。',
    nextBarWatch: '首次碰均线后，观察收盘是否回到原趋势一侧，以及到前高或前低之间还有哪些支撑位或阻力位。',
    muscleCue: '先核对连续未触均线的根数，再判断回调到达时的力度。',
  },
  EMA_GAP_BAR: {
    whoIsTrapped:
      '旧趋势单边持仓者第一次看到整根 K 线脱离并收在 EMA20 另一侧，部分机构会在随后的反扑测试中借势减仓。',
    probabilityNote:
      '第一根均线缺口 K（MAG）出现后，原趋势往往还会再试一次旧极值；高赔率 Major Trend Reversal 通常发生在「测试旧极值无力延续之后」，而非当下立刻抄顶摸底。',
    nextBarWatch: '看下一根是留在均线另一侧，还是回到原趋势。重新测试旧极值时观察力度变化。',
    muscleCue: '均线缺口是位置证据。主要反转还需要更大结构的支持。',
  },
  BREAKOUT_FT_OK: {
    whoIsTrapped:
      '在突破口押注假突破的逆势限价单面临连续两根强实体施压，迫使部分空头/多头止损回补并放大推动。',
    probabilityNote:
      '强突破 K 叠加同向强跟进 K，会把突破成功延续的概率从平庸水平显著抬升，并常留出未回补缺口；仍须检查是否已处于老趋势末端高潮，并用回调守界来复核。',
    nextBarWatch: '看第一次回测能否守住突破点。若连续收回原区间，跟进曾经强也不足以保证延续。',
    muscleCue: '把已发生的跟进与下一段空间分开。',
  },
  BREAKOUT_FT_WEAK: {
    whoIsTrapped:
      '在突破大 K 收盘瞬间情绪追进的新手，很快面对跟进停滞或反向收回带来的焦虑，倾向在回抽成本位时保本离场。',
    probabilityNote:
      '突破后若立即出现疲软或反向的跟进 K，常印证 Brooks「区间中多数突破易失败」的基线规律，后续更容易回撤入区间甚至演变为对侧反杀。',
    nextBarWatch: '无跟进后可能横盘。只有出现明确反向收盘，反向突破的解释才多了一项证据。',
    muscleCue: '停止追价与立即反手需要不同证据。',
  },
  MEASURING_GAP: {
    whoIsTrapped:
      '等待更深回调再入场的顺势观望者被甩开，而逆势方同样难获舒适的回撤解套价位，价格在缺口外维持紧迫感。',
    probabilityNote:
      '未回补且出现在强趋势启动/中继段的空白缺口，在 Brooks 体系下常被假设为后续等距（MM）测算的中点线索；若随后被实体快速穿透关闭，则说明力量减弱或只是普通震荡真空。',
    nextBarWatch: '观察回测能否守住缺口远端，区分影线触及与实体收回。',
    muscleCue: '先固定投影起点与缺口参考位，再看目标前的阻碍。',
    ictDeepNote: '三根不重叠的几何区域常对应 ICT 的 FVG（公允价值缺口）；是否将其视作测量中点属于额外结构假设，需观察回测守边界情况。',
  },
  FAILED_BREAKOUT_TRAP: {
    whoIsTrapped:
      '在极值外侧追突破的止损单刚成交便遇强力反向吞没收回区间内，这批新追单者往往在反方向认赔平仓，助推回归。',
    probabilityNote:
      '在震荡区间和宽通道边界，失败突破结合窄止损（置于刺破极值外）向来具备较有利的回归中点或对侧赔率；仍需警惕强趋势背景下假破迅速二次加速的例外。',
    nextBarWatch: '看刚收回的边界能否守住。若旧方向再次突破，当前反向段可能只是一轮回调。',
    muscleCue: '回到区间与穿越区间是两件事。',
    ictDeepNote: '可对照 ICT 的扫高低点（BSL/SSL Sweep）。仅凭 OHLC 穿越无法直接确认止损单数量，核心判断在收盘能否收回与后续跟进。',
  },
  DOUBLE_TOP_BOTTOM: {
    whoIsTrapped:
      '第二次试图突破旧极值的跟风方再度碰壁，延续枯竭促使原有追多/追空盘主动获利或止损离场。',
    probabilityNote:
      '顺大势的双底多头旗形/双顶空头旗形往往保有较高延续优势；逆大势且未先经过趋势线破位的双顶底，在 Brooks 框架下经常只是大势里的盘整旗形，不可直接等同大反转。',
    nextBarWatch: '第二个极值被拒绝后，观察能否破颈线并守住。若回到两个极值之间，保留区间解释。',
    muscleCue: '先分辨顺势旗形与逆势反转。',
    ictDeepNote: 'ICT 将近似高低点视作 EQH/EQL 流动性参考。等高等低仅表明价位接近，无法直接证明真实订单分布。',
  },
  WEDGE_THREE_PUSH: {
    whoIsTrapped:
      '第三推往往振幅收敛、重叠增加，最后一批追高/杀跌者在结构末段接盘，早期建仓资金得以借势兑现利润。',
    probabilityNote:
      '标准三推楔形一旦在第三推收出清晰反向信号 K，Brooks 通常按「回归楔形起点并酝酿至少 10 根两段修正（TBTL）」来构建预期；若第三推反手放量破通道线，则转按楔形失败处理。',
    nextBarWatch: '检查第三推后的反向收盘是否持续，回测能否守住。若原方向再次加速，重新评估反转。',
    muscleCue: '把三个摆动点和两段回撤都圈出来。三推也可能只是趋势中的旗形。',
    ictDeepNote: '可与 ICT 三推（Three Drives）对照三个极值计数；两套体系对触发与失效规则不同，勿直接混同目标位。',
  },
  CLIMAX_EXHAUSTION: {
    whoIsTrapped:
      '在远离均线的老趋势末段看到最大单根 K 线情绪冲进场的追随者，容易成为早期持仓大资金借流动性集中兑现的对手盘。',
    probabilityNote:
      '单次高潮后市场往往还会再测一次极值；但若连续出现第 2–3 次抛物线式高潮，后续切入至少 10 根两段修正或较深反转的概率显著升高，绝不宜继续顺向追高杀跌。',
    nextBarWatch: '看是否连续加速、突然停顿或反向收回。单次极端波幅之后仍可能再测极值。',
    muscleCue: '比较近期波幅、持续时间和到下一处支撑位或阻力位的距离。',
  },
  TRENDLINE_BREAK: {
    whoIsTrapped:
      '习惯了沿趋势线机械买/卖回调的顺势资金第一次遇到防线被有效击穿，心智从“稳赚延续”转为警戒并在反扑时逢佳价减仓。',
    probabilityNote:
      '仅凭趋势线破位直接走出 V 型反转的概率通常较低，更多时候旧趋势还会再试一次旧极值。它的真正价值是为随后的 MTR 反转提供“前置资格证”。',
    nextBarWatch: '破线后的第一段能走多远？原趋势回测旧极值时，是否仍能强收在外侧？',
    muscleCue: '趋势线破位意味着斜率受挑战，水平结构可能仍然有效。',
  },
  MTR_SETUP: {
    whoIsTrapped:
      '在趋势线破位后仍对旧势抱有幻想、发动最后一次反扑测试旧极值的持仓者，在二次受阻、反向信号触发后沦为主要反转燃料。',
    probabilityNote:
      'Al Brooks 经典教学分布框架：MTR 大约 40% 走出大波段反转、40% 转入震荡区间、20% 原趋势恢复。正因如此，MTR 必须瞄准 ≥2R 波段回报来撑起正交易者方程，切忌做成 0.5R 剥头皮。',
    nextBarWatch: '破线和回测极值之后，再看反向推进是否持续。若两侧收盘反复重叠，保留区间解释。',
    muscleCue: '主要反转只是一种候选。评估目标前有没有足够的可用空间。',
  },
  ICT_LIQUIDITY_SWEEP: {
    whoIsTrapped:
      '摆动极值外侧常聚集突破触发与止损订单假设；影线刺破后迅速收回实体，会让外侧追突破者立刻面临方向被动。',
    probabilityNote:
      '经验观察下，越界后强势收回实体往往比真收在边界外具备更高的短期回归意愿；但仅靠 OHLC 无法得知真实止损单数量，机械“逢扫必反”脱离位移、位置与跟进并无稳定优势。',
    nextBarWatch: '先看价格能否收回旧极值内侧，随后是否出现离开边界的跟进。',
    muscleCue: '谁在交易、何处有多少止损，无法由 OHLC 直接得知。',
    ictDeepNote: '与失败突破共享部分几何现象。扫过极值不一定伴随有效反转，需要位移与收盘确认。',
  },
  ICT_FVG_RETEST: {
    whoIsTrapped:
      '逆势方试图顺着回撤推回缺口内部，却常在伴随强位移留下的未回补三 K 缺口边界遇到原先踏空资金的限价承接。',
    probabilityNote:
      '日常波动里普通 K 线中点本来就会频繁被回碰，无位移的小震荡 FVG 几乎没有特殊含义；在 Brooks 视角下，只有伴随强趋势位移、顺主方向且回测守住远端的失衡区才值得重点跟踪。',
    nextBarWatch: '进入三根形成的缺口后，观察收盘能否留在原方向一侧。若穿透远端，重新检验假设。',
    muscleCue: '缺口可以被回补。先记录宽度和回测方式。',
    ictDeepNote: 'FVG 的几何定义与用作测量中点的假设要分开检验。',
  },
  ICT_MSS_DISPLACEMENT: {
    whoIsTrapped:
      '原本依赖前一个微观波段极值作为最后防线的防守资金，在强实体决定性收破后防线失守，迫使短线结构共识转向。',
    probabilityNote:
      '强位移收破结构点代表局部 Always In 翻转候选，在清晰空间下常至少引出一次回踩再推一段的尝试；但处于更高周期铁丝网或震荡区间中部时仍需警惕拉回。',
    nextBarWatch: '越过波段点之后，收盘能否留在外侧？若是区间中部，先量到真正边界的距离。',
    muscleCue: '大实体破位需要后续回测和跟进来检验。',
    ictDeepNote: '结构转变候选与 Always In 翻转的触发规则不同，建议结合更高周期位置复核。',
  },
  OPENING_MAGNET_TEST: {
    whoIsTrapped:
      '隔夜仓位与日内突破/逆势限价盘高度关注的昨日高低点（PDH/PDL），在早盘首次碰撞后若遭单边拒斥，顺势情绪追单或逆势摸顶的一方常被套在日内极值。',
    probabilityNote:
      '开盘首小时经常出现向 PDH/PDL 或今开价的磁力测试；但“抵达磁力线”本身仍是分岔口，究竟破线走成趋势日还是收回酿成开盘反转，取决于碰线后的收盘力量与二次测试。',
    nextBarWatch: '看开盘后首次试探昨日高低点是收回还是站稳，下一根是否延续。',
    muscleCue: '昨日极值提供参考位置，方向由接近和离开时的证据共同判断。',
    ictDeepNote: '昨日高低点在两种读法中都可标出。实际订单密度需要额外资料，不可机械预设必定反转。',
  },
};

export interface CycleAtlasPhase {
  id: 'BREAKOUT' | 'TIGHT_CH' | 'BROAD_CH' | 'TRADING_RANGE' | 'BARBWIRE';
  name: string;
  en: string;
  code: MarketCycleCode;
  focus: string;
  probRange: string;
  orderType: string;
  colorVar: string;
  oneLiner: string;
  doList: string[];
  dontList: string[];
  transitionRule: string;
  targetCoreId: string;
}

export const MARKET_CYCLE_ATLAS: CycleAtlasPhase[] = [
  {
    id: 'BREAKOUT',
    name: '突破 / 脉冲阶段',
    en: 'Breakout · Spike',
    code: 3,
    focus: '观察跟进',
    probRange: '教材框架 · 高顺势倾向',
    orderType: '市价单 / 顺势止损单 / 任何微小暂停',
    colorVar: 'var(--bull)',
    oneLiner: '连续大实体越过边界，重叠减少。检查是否有后续收盘支持。',
    doList: [
      '检查首次浅回调后的 H1/L1 是否有同向跟进',
      '立刻丈量脉冲高度，作为后续等距运动（Measured Move）的标尺',
      '记录缺口回补和第一次回测的收盘位置',
    ],
    dontList: [
      '严禁因为“涨太多/跌太快”去逆势摸顶抄底',
      '不要空等完美深回调到 EMA20——强脉冲往往一路走成 20GB 让你踏空',
    ],
    transitionRule: '回调浅且能继续推进时，观察是否转为紧密通道。若立刻反向强收，检查失败突破。',
    targetCoreId: 'spike-channel',
  },
  {
    id: 'TIGHT_CH',
    name: '紧密通道阶段',
    en: 'Tight Channel',
    code: 2,
    focus: '比较回调深度',
    probRange: '教材框架 · 顺势主导 (<30% 逆势)',
    orderType: '顺势止损单（H1/H2 · L1/L2）或限价顺势挂单',
    colorVar: 'var(--bull)',
    oneLiner: '更高周期上的单边突破：回调浅而短，几乎不碰 EMA20 对侧，逆势剥头皮都极难盈利。',
    doList: [
      '首次逆势尝试后，关注价格能否继续推进或转入区间',
      '在微型通道首次被破、20GB 回踩均线时，比较原趋势和回调力度',
    ],
    dontList: [
      '严禁凭一根漂亮反转 K 线或指标背离逆势做空/抄底',
      '未见到强力跌破趋势线 + MAG 均线缺口 K 之前，绝不幻想大顶大底',
    ],
    transitionRule: '随着回调加深、重叠增多，紧密通道逐渐松动为「宽幅通道」。破线后留意回测力度。',
    targetCoreId: 'channels',
  },
  {
    id: 'BROAD_CH',
    name: '宽幅通道阶段',
    en: 'Broad Channel',
    code: 1,
    focus: '留意边界',
    probRange: '教材框架 · 偏顺势但双边可行',
    orderType: '通道回踩止损单 / 极值逆势限价剥头皮',
    colorVar: 'var(--accent)',
    oneLiner: '本质是一条“倾斜的震荡区间”：高低点仍在缓慢推进，但每次创极值后都会深回踩。',
    doList: [
      '顺势买/卖点只放在通道另一侧与 EMA20 附近的 H2/L2 二次确认处',
      '到达前极值略有突破时主动止盈或减仓，提防深度回撤吐回利润',
    ],
    dontList: [
      '严禁在宽多通道上沿创微弱新高时追涨（或宽空通道下沿追空）',
      '不要把宽通道里的深回调误判成立刻单边崩盘，它经常只是通道下沿回测',
    ],
    transitionRule: '宽通道常演变为水平「震荡区间」，或走出三推楔形 / MTR 后正式反转。',
    targetCoreId: 'pullbacks',
  },
  {
    id: 'TRADING_RANGE',
    name: '震荡区间阶段',
    en: 'Trading Range',
    code: 0,
    focus: '区分边缘与中部',
    probRange: '教材框架 · 50/50 边界拉锯',
    orderType: '低买高卖剥头皮（BLSHS）· 边缘逆势确认',
    colorVar: 'var(--ict)',
    oneLiner: '多空公允价值平衡带：价格反复穿越平缓 EMA20，任何看似起飞的边缘大 K 线多半是陷阱。',
    doList: [
      '只做下 1/3 找买点、上 1/3 找卖点，目标看区间中点或对侧边缘',
      '把糟糕跟进和收回区间分开，比较两者对反转假设的支持',
      '看不清时保留未定，等方向和边界清晰',
    ],
    dontList: [
      '绝对禁止在区间上沿追大阳线、在区间下沿追大阴线',
      '避免在区间中间（中 1/3）下单——那里到两边的空间都可能有限',
    ],
    transitionRule: '当价格持续收在区间外侧，再检验新突破是否成立。',
    targetCoreId: 'ranges',
  },
  {
    id: 'BARBWIRE',
    name: '铁丝网 / 紧密区间',
    en: 'Tight TR · Barbwire',
    code: 9,
    focus: '检查重叠与成本',
    probRange: '低优势重叠带 · 默认观望',
    orderType: '绝对空仓观望（Stand Aside）',
    colorVar: 'var(--bear)',
    oneLiner: '连续十字星、窄幅高度重叠、黏在平缓均线上方寸步难行。',
    doList: [
      '第一时间大声说出“铁丝网”，心平气和地把手拿离鼠标',
      '耐心等待一根巨型实体真正脱离边界且下一根跟进确认，再重新介入',
    ],
    dontList: [
      '禁止任何止损单追突破（上下假动作会连续两次扫掉你的止损）',
      '禁止因为无聊或想扳平上一笔亏损而在铁丝网里强行找形态',
    ],
    transitionRule: '压缩越久能量越集中，但只等能量真正爆破并给出跟进后再站队，绝不提前赌方向。',
    targetCoreId: 'triangles',
  },
];

export interface StrengthAxisItem {
  id: string;
  axis: string;
  question: string;
  strongCue: string;
  weakCue: string;
  weight: number;
}

export const BROOKS_STRENGTH_AXES: StrengthAxisItem[] = [
  {
    id: 'bar_quality',
    axis: '① K 线质量',
    question: '主导方向是否连续出现饱满实体、影线极短且收盘紧贴极值端？',
    strongCue: '连续 3+ 根顺势大实体，收在全幅顶/底 1/4',
    weakCue: '十字星扎堆、长上下影线反复拒绝',
    weight: 1,
  },
  {
    id: 'overlap_gaps',
    axis: '② 重叠与缺口',
    question: '相邻 K 线是否几乎不重叠，甚至留出未回补的微型测量缺口（FVG）？',
    strongCue: '低点贴近前收盘、开盘跳空、留下干净缺口',
    weakCue: '相邻 K 线重叠超过 50%，反复回填缺口',
    weight: 1,
  },
  {
    id: 'pullback_depth',
    axis: '③ 回调深浅',
    question: '逆向暂停是否短暂、浅幅、以横盘为主（1–3 根即被买/卖回）？',
    strongCue: '回调不到脉冲一半且远离 EMA20 即重启',
    weakCue: '回调深达 75%+，甚至连续两根收在 EMA20 对侧',
    weight: 1,
  },
  {
    id: 'key_levels',
    axis: '④ 关键位穿透',
    question: '价格是否一口气实体收盘穿破均线、趋势线、前波段极值或多个阻力/支撑？',
    strongCue: '实体干净收在多个磁力位之外并伴随跟进',
    weakCue: '仅用影线轻触即缩回，突破后次 K 跟进差',
    weight: 1,
  },
  {
    id: 'opponent_fail',
    axis: '⑤ 对手失败与紧迫感',
    question: '逆势反转尝试是否迅速失败化作顺势旗形？',
    strongCue: '逆势信号 K 无触发或立刻被反吞，回调总不来',
    weakCue: '逆势方轻松打出两段推进且剥头皮处处盈利',
    weight: 1,
  },
];

export interface PAMedalDef {
  id: string;
  title: string;
  subtitle: string;
  tier: 'copper' | 'silver' | 'gold' | 'obsidian';
  check: (p: UserProgressState) => { unlocked: boolean; progressText: string };
}

export const PA_MEDALS: PAMedalDef[] = [
  {
    id: 'first_100_bars',
    title: '裸 K 守望者',
    subtitle: '在真实实盘影院沉浸读完 100 根 K 线',
    tier: 'copper',
    check: (p) => ({
      unlocked: p.totalBarsWatched >= 100,
      progressText: `${Math.min(100, p.totalBarsWatched)}/100 根`,
    }),
  },
  {
    id: 'thousand_bars',
    title: '千 K 铸盘感',
    subtitle: '累计实盘沉浸观察 1,000 根真实 K 线',
    tier: 'gold',
    check: (p) => ({
      unlocked: p.totalBarsWatched >= 1000,
      progressText: `${Math.min(1000, p.totalBarsWatched)}/1,000 根`,
    }),
  },
  {
    id: 'intuition_spark',
    title: '语境校准',
    subtitle: '完成 10 次随机盲测或同形异景对照训练',
    tier: 'copper',
    check: (p) => {
      const doneCount =
        (p.forwardReadings?.length ?? 0) +
        (p.contrastRounds?.length ?? 0) +
        p.intuitionStats.total;
      return {
        unlocked: doneCount >= 10,
        progressText: `${Math.min(10, doneCount)}/10 次`,
      };
    },
  },
  {
    id: 'intuition_streak5',
    title: '读图渐稳',
    subtitle: '盲测命中、对照记录或微测验吻合累计达到 20 次',
    tier: 'silver',
    check: (p) => {
      const forwardHits = (p.forwardReadings ?? []).filter(
        (r) => r.prediction === r.actual,
      ).length;
      const contrastDone = (p.contrastRounds ?? []).filter((r) => !r.retry).length;
      const totalOk =
        forwardHits +
        contrastDone +
        p.intuitionStats.aligned +
        Object.values(p.reflexByType).reduce((s, r) => s + r.correct, 0);
      return { unlocked: totalOk >= 20, progressText: `${Math.min(20, totalOk)}/20 次` };
    },
  },
  {
    id: 'blitz_initiate',
    title: '静心读图',
    subtitle: '在实战道场「博弈盲读 · 单图快刷」完成 15 次无提示盘面诊断',
    tier: 'copper',
    check: (p) => {
      const done = p.forwardReadings?.length ?? 0;
      const ok = done >= 15 || p.blitzStats.rounds >= 1;
      return {
        unlocked: ok,
        progressText: ok ? '已达成' : `${Math.min(15, done)}/15 局`,
      };
    },
  },
  {
    id: 'blitz_master',
    title: '知己所知',
    subtitle: '在「博弈盲读 · 双图对照」完成 12 组同形态博弈分化判读',
    tier: 'gold',
    check: (p) => {
      const pairs = (p.contrastRounds ?? []).filter((r) => !r.retry).length;
      const ok = pairs >= 12 || p.blitzStats.bestScore >= 8;
      return {
        unlocked: ok,
        progressText: ok ? '已达成' : `${Math.min(12, pairs)}/12 组`,
      };
    },
  },
  {
    id: 'cases_30',
    title: '真图百炼',
    subtitle: '在实战道场累计完成 30 道精选盲图或点图猎手训练',
    tier: 'silver',
    check: (p) => ({
      unlocked: p.completedCaseIds.length >= 30,
      progressText: `${Math.min(30, p.completedCaseIds.length)}/30 题`,
    }),
  },
  {
    id: 'cards_25',
    title: '术语刻入海马体',
    subtitle: '使用 SRS 间隔重复稳固 25 张核心概念卡',
    tier: 'silver',
    check: (p) => ({
      unlocked: p.masteredCardIds.length >= 25,
      progressText: `${Math.min(25, p.masteredCardIds.length)}/25 张`,
    }),
  },
  {
    id: 'kcharts_10',
    title: '结构解剖师',
    subtitle: '完整通关 10 场五幕实盘交互剧场与关键 K 线定格抉择',
    tier: 'silver',
    check: (p) => ({
      unlocked: p.completedKChartIds.length >= 10,
      progressText: `${Math.min(10, p.completedKChartIds.length)}/10 场`,
    }),
  },
  {
    id: 'units_10',
    title: '三部曲精读者',
    subtitle: '在原创独立六卷精读完成 10 篇教材',
    tier: 'silver',
    check: (p) => ({
      unlocked: p.readUnitIds.length >= 10,
      progressText: `${Math.min(10, p.readUnitIds.length)}/10 篇`,
    }),
  },
  {
    id: 'ict_bilingual',
    title: 'PA·ICT 双语通译',
    subtitle: '解锁第五境或累计掌握 ≥5 道 ICT 对照盲读题',
    tier: 'gold',
    check: (p) => {
      const ok = p.unlockedRealm >= 5 || (p.reflexByType.ICT_TRANSLATE?.correct ?? 0) >= 5;
      return {
        unlocked: ok,
        progressText: ok ? '已达成' : `${p.reflexByType.ICT_TRANSLATE?.correct ?? 0}/5 题`,
      };
    },
  },
  {
    id: 'realm_six',
    title: '交易者方程觉悟者',
    subtitle: '抵达第六境「方程 · 概率直觉与无我盘感」',
    tier: 'obsidian',
    check: (p) => ({
      unlocked: p.unlockedRealm >= 6,
      progressText: `当前第 ${p.unlockedRealm}/6 境`,
    }),
  },
];
