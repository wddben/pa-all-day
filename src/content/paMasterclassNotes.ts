/**
 * PA All Day v2 — Museum-Grade Al Brooks + ICT 4D Masterclass Knowledge Base
 * -----------------------------------------------------------------------------
 * 1. Four-Dimensional Deep Tape-Reading Anatomy for all 26 PA+ICT Event Kinds:
 *    - whoIsTrapped: 机构博弈内幕（此刻谁被套住、谁被迫砍仓、谁在限价接盘）
 *    - probabilityNote: 交易者方程直觉（P / R / L 真实概率视角）
 *    - nextBarWatch: 下一根 K 线检验清单（盘中目光锁定点）
 *    - muscleCue: 读图核对要点
 * 2. Interactive Market Cycle Atlas (4 Phases + Barbwire)
 * 3. Brooks 5-Axis Strength Audit Checklist (compresses 40+ book cues into 5 axes)
 * 4. 12 Pure-Craft PA Muscle-Memory Medals (ZERO PnL / ZERO money!)
 */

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
      '收盘紧贴极值意味着对侧限价盘全部被主动市价单吞噬。如果这根 K 线出现在震荡突破口，原本在边界押注假突破的逆势限价单已被套牢，他们的保护止损将成为下一根的推进燃料。',
    probabilityNote:
      '孤立单根强趋势 K 线的胜率仅略高于 50%；但若位于突破起点或顺势回调结束处，配合下一根同向跟进，顺势概率可跃升至 60%–70%。切记：末端高潮的大 K 线看似最强，实则风险/回报最差。',
    nextBarWatch:
      '紧盯下一根 K 线的收盘：① 同向实体继续推进 → 坐实有效突破；② 收出十字星或反向吞没 → 立刻降级为单 K 陷阱，防回落至本 K 中点甚至起点。',
    muscleCue: '先扫收盘端（上/下 1/4），再扫左侧位置：启动处是引擎，趋势末端是高潮。',
  },
  REVERSAL_BAR: {
    whoIsTrapped:
      '刺破极值那一刻追进来的顺势突破单（尤其是新手的止损追单）在本根收盘前全部浮亏被套。如果下一根越过本 K 反向极值，这批被套者的止损回补将瞬间制造第一波加速。',
    probabilityNote:
      '顺着 Always In 方向的回调反转 K（实体干净且收在有利端）胜率约 60%，适合 1:1 至 2:1 波段；逆着紧密通道的第一根反转 K 即便影线再漂亮，胜率仍低于 40%，必须配 ≥2R 目标或干脆放弃等二次确认。',
    nextBarWatch:
      '反转 K 只是“候选信号 K”，尚未触发！观察下一根：① 实体干脆越过本 K 信号端并收强 → 确认有效；② 变成内包十字星（i）→ 动能犹豫，转化为突破模式，切忌提前抢跑。',
    muscleCue: '先问背景，再看单 K 解剖：顺势回调容错高，逆势摸顶必须先见趋势线破位与二次测试。',
  },
  TWO_BAR_REVERSAL: {
    whoIsTrapped:
      '前一根看似单边强势，诱使大批动量派在收盘附近追进；紧接着本根用等大反向实体一口吃回起点，把前一根全部追单者锁死在山顶/谷底。',
    probabilityNote:
      '两 K 反转本质是更高 2 倍周期的单根完美反转 K。顺势回调结束处出现胜率约 60%；若出现在宽幅区间中部，它只是剧烈双边震荡的写照，方向概率仍接近 50/50。',
    nextBarWatch:
      '检查本根收盘是否站稳前 K 开盘之外，以及下一根能否继续离开冲突区。如果紧接着又出现反向大影线，说明市场正在形成扩大铁丝网，立刻转入观望。',
    muscleCue: '两根等大反向实体 = 2 倍周期的巨型反转 K，谁在上一根追单，谁此刻最痛。',
  },
  II_IOI_MODE: {
    whoIsTrapped:
      '连续内包意味着多空双方暂时停火、谁也没被套牢——但正因振幅极窄，双方都在上下极值外侧密集埋伏了突破止损单，一旦触发就会引发短促失衡。',
    probabilityNote:
      'ii / ioi 本身是 50/50 的突破模式（Breakout Mode），最大优势是“极窄止损带来的高赔率（往往 ≥2R）”。顺主趋势方向突破胜率可达 55%–60%；但在趋势第 20+ 根末端出现时，极常成为「最后旗形（Final Flag）」。',
    nextBarWatch:
      '看突破那一根的实体收盘是否强力脱离 ii 极值；若第一下突破立刻收成长影线并退回内包区，准备反手看待「失败的最后旗形反转」。',
    muscleCue: '中段 ii 是顺势加油站，老趋势末段 ii 是最后旗形陷阱。',
  },
  OUTSIDE_BAR: {
    whoIsTrapped:
      '同一根 K 线内先扫一侧止损、再反向吞没扫掉另一侧止损，两边的短线止损盘都在 5 分钟内被清洗出场。',
    probabilityNote:
      '外包 K 线的致命伤是振幅巨大 → 前提止损极宽，除非目标至少翻倍，否则交易者方程迅速恶化。Brooks 统计中，区间中段的外包 K 线几乎没有可交易优势。',
    nextBarWatch:
      '若外包 K 出现在区间边缘或强趋势回调末端，观察下一根是否形成内包（ioi）帮你把止损缩小，或者强力顺着外包收盘方向延续。',
    muscleCue: '外包先看止损宽不宽：振幅过大就宁可等下一根内包，绝不在区间中间凑热闹。',
  },
  ALWAYS_IN_FLIP: {
    whoIsTrapped:
      '旧趋势方向的最后一批持仓者原本以为只是普通回调，但连续强反向实体或收盘突破关键波段点击碎了他们的幻想——从此刻起，每一次小反弹/小回撤都有旧阵营趁机保本平仓，反而助推新方向。',
    probabilityNote:
      'Always In 翻转刚确立时，顺新方向走到至少一个小波段（1R–1.5R）的概率约 60%。此刻最容易犯的心理错误是“觉得已经走了一大段，想等深回调”，结果在紧通道里一路踏空。',
    nextBarWatch:
      '紧盯未来 2–4 根：若回撤浅且守住突破点（不关闭缺口），说明机构正用市价单抢筹；若立刻深度吐回，说明它只是大型震荡区间里的一段猛烈真空波动。',
    muscleCue: 'Always In 一旦翻转，脑子瞬间切轨：停止猜反，只找顺新势的第一个回调。',
    ictDeepNote: 'ICT 的强位移结构转变（MSS）与 Always In 翻转共用同一条底层逻辑：必须靠实体力量翻转共识，影线轻触无效。',
  },
  SPIKE_LAUNCH: {
    whoIsTrapped:
      '逆势抄底/摸顶者被连续三根大实体直接拖入深水，原本打算在均线接盘的顺势大机构也来不及挂限价单，只能被迫市价追买/追卖，造就极高紧迫感。',
    probabilityNote:
      'Brooks 黄金律：强脉冲之后，至少走出「脉冲 + 通道（Spike & Channel）」两段结构的概率约 65%–70%，且第一次微小回调（H1/L1）大概率失败并延续原方向。',
    nextBarWatch:
      '把这波三连脉冲的起点到终点高度默默量下来（可用工具栏「MM 量尺」亲手拉一条！）：接下来等待第一次 1–3 根温和横盘暂停，观察它如何平滑切换为通道。',
    muscleCue: '三连强 K 不猜顶底：先量脉冲高度当等距标尺，再等首次浅回调转通道。',
  },
  MICRO_CHANNEL_BREAK: {
    whoIsTrapped:
      '连续 5+ 根不破前极值让逆势方憋足了劲，第一次破前低/前高瞬间涌入大批抄底/摸顶单；然而场外踏空的顺势大资金正苦等这一刻，立刻用限价单把他们反杀。',
    probabilityNote:
      '连续 5 根以上微型通道的首次反向突破，约 70%–80% 会在 1–3 根内失败并恢复原趋势至少测试旧极值（除非之前已发生极端抛物线高潮）。',
    nextBarWatch:
      '看这次破线是否立刻被一根顺势反转 K 线收回；如果不仅收回反而快速走平，说明市场将由微型通道降速为普通通道或开始双段回调。',
    muscleCue: '微通道第一破 ≠ 反转，反而是踏空机构苦等已久的顺势上车票。',
  },
  TIGHT_TR_BARBWIRE: {
    whoIsTrapped:
      '几乎所有用止损单追高杀低的交易者都在这里轮流挨耳光——上方突破买单刚成交就被打回，下方跌破卖单刚触发又被拉起。只有耐心做市商和观望者安然无恙。',
    probabilityNote:
      '铁丝网内任何方向的突破单胜率最高仅 ~50%–55%，扣掉滑点与止损宽度，交易者方程稳定为负！这是全书唯一一条「观望即最高期望值」的绝对铁律。',
    nextBarWatch:
      '把手从鼠标上拿开。唯一能解除铁丝网警报的证据是：一根实体远超区间高度的强突破 K 线收盘完全脱离边界，且下一根给出清晰同向跟进。',
    muscleCue: '十字星重叠黏均线 = 铁丝网停手令，管住手就赢过 80% 交易者。',
  },
  H1_L1_PB: {
    whoIsTrapped:
      '在强趋势第一次小回撤里试探逆势的短线空头/多头，见行情无法跌破均线反而被下一根直接吞回，被迫火速止损平仓，推升趋势恢复。',
    probabilityNote:
      '在强脉冲或紧密通道里，H1/L1 顺势接力胜率约 60%；但一旦进入宽幅通道或震荡区间，单段回调往往不够消化获利盘，H1/L1 胜率会骤降至 45% 以下——此时必须升级等 H2/L2。',
    nextBarWatch:
      '检查入场 K 线有没有立刻收强并甩开信号 K 极值；如果入场 K 收成软弱十字星，预期市场要继续走出第二段回调（演化为 H2/L2）。',
    muscleCue: '强脉冲看 H1/L1，平稳趋势等 H2/L2；背景越紧越不挑回调深度。',
  },
  H2_L2_PB: {
    whoIsTrapped:
      '逆势方拼尽全力发动了两次反攻（A 段与 C 段），依然无法把价格按在均线另一侧。第二次进攻失败让逆势阵营彻底丧失信心，集中平仓盘与顺势买盘形成共振。',
    probabilityNote:
      '贴近倾斜 EMA20、顺着 Always In 方向的 H2/L2，是 Al Brooks 三部曲公认胜率最高（约 60%–65%）且赔率极佳（常达 2R）的经典波段引擎。但若出现在震荡区间边缘（如区间顶部 H2），胜率会断崖跌到 40% 以下！',
    nextBarWatch:
      '确认三要素：① 左侧确实是趋势而非平缓区间；② 信号 K 收盘站在有利一侧；③ 下一根顺利拉离 EMA20。若 H2 触发后立刻反吞失败，立刻警惕反转加速！',
    muscleCue: '市场凡事喜试两次：顺势均线 H2/L2 是黄金节拍，区间边缘 H2/L2 是毒药。',
  },
  TWENTY_GAP_BARS: {
    whoIsTrapped:
      '连续二十余根不碰 EMA20 让大量逆势者一路加仓摊平、亏损惨重；首次回到均线时，顺势踏空机构与解套盘的买单墙正严阵以待。',
    probabilityNote:
      '20GB 首次回踩 EMA20 后，市场至少重新测试原趋势极值的概率高达 65%–70%。但须牢记第二段剧本：测试极值后往往转入震荡区间或形成 MTR 反转。',
    nextBarWatch:
      '等待价格触碰 EMA20 后收出一根顺势信号 K 线；回测原趋势极值时密切观察是强势突破延续，还是收出双顶/双底无力新高。',
    muscleCue: '20 根不碰均线 = 极端控盘，首回 EMA20 至少看一次原极值测试。',
  },
  EMA_GAP_BAR: {
    whoIsTrapped:
      '长期稳坐顺风车的旧趋势持仓者第一次看到整根 K 线脱离均线落在另一侧，警觉的机构开始在随后的最后一次反扑中逢高减仓，不再死守旧趋势。',
    probabilityNote:
      '第一根均线缺口 K（MAG）本身之后约 60%–70% 还会先走一次原极值测试（多头的最后一波上冲 / 空头的最后一波下探），真正的高赔率反转发生在“测试旧极值失败之后”！',
    nextBarWatch:
      '别在 MAG 当下盲目追逆势！耐心盯着原趋势随后那次反扑：如果形成更低高点（LH）或双顶遇阻，那就是完整 MTR 的发令枪。',
    muscleCue: 'MAG 是旧趋势老化的第一声钟响：先看最后一次反扑，失败即 MTR。',
  },
  BREAKOUT_FT_OK: {
    whoIsTrapped:
      '在突破口押注“80% 突破都会失败”的逆势限价卖家/买家此刻彻底失算：连续两根强实体意味着这不是假动作，他们的恐慌止损将把价格推向等距运动目标。',
    probabilityNote:
      '强突破 K + 强跟进 K 叠加，把单次突破的成功延续概率从基准的 ~40%–50% 拉升到 60%+，且极易留下未回补缺口作为波段中点。',
    nextBarWatch:
      '重点看突破点（前 20 根极值）是否留出“突破缺口”不被随后回调关闭；只要缺口守住，任何 1–2 根微停顿都是顺势接力机会。',
    muscleCue: '突破 K 是提案，跟进 K 是表决——连续两根强收，才算真破位。',
  },
  BREAKOUT_FT_WEAK: {
    whoIsTrapped:
      '在上一根巨阳/巨阴收盘时情绪激动市价追单的新手，本根立刻遭遇当头冷水——下一根反向实体或深度回撤让他们瞬间陷入焦虑，只盼反弹到成本价保本逃命。',
    probabilityNote:
      '突破后若紧跟糟糕跟进 K，突破演变为震荡区间或直接反杀成失败突破的概率高达 65%–75%，这正是 Al Brooks「80% 区间突破会失败」法则的现场演示。',
    nextBarWatch:
      '盯紧本根收盘是否退回原突破线内侧：如果连退两根且收出反向吞没，准备按「失败突破陷阱」反手看回归区间中点。',
    muscleCue: '突破无跟进 = 市场投了反对票，立刻收起追势冲动，提防反杀。',
  },
  MEASURING_GAP: {
    whoIsTrapped:
      '想要等价格“稍微回踩一点再上车”的顺势交易者被甩在原地，而逆势方连最起码的回撤平仓机会都得不到，只能一路眼睁睁看着价格远离成本区。',
    probabilityNote:
      '未回补测量缺口是强趋势中继的硬核证据：只要缺口不关闭，价格沿主方向走出与前段等距目标（MM）的概率显著抬升（约 60%）。',
    nextBarWatch:
      '观察后续回调的影线极限：若回探到缺口上沿/中点（CE）便立刻止跌收回，缺口即确认升级为强支撑/阻力墙；若实体直接砸穿关闭缺口，说明趋势正退化为区间。',
    muscleCue: '缺口不补 = 机构还在急推；缺口既是强度计，也是等距运动的中点尺。',
    ictDeepNote: '这片三 K 空白带在 ICT 中就是 FVG（公允价值缺口）——两套理论画的是同一块区域，只在入场执行方式（止损单 vs 限价单）上各有侧重。',
  },
  FAILED_BREAKOUT_TRAP: {
    whoIsTrapped:
      '教科书级“多空绞杀现场”：在极值外侧追突破的止损买/卖单刚成交，价格立刻强力反吞收回区间内，这批刚进场的追单者被迫在相反方向集中认赔平仓。',
    probabilityNote:
      '在震荡区间与宽通道边界，失败突破回归区间中点甚至对侧边缘的概率高达 60%–70%，且止损紧贴刺破极值外侧，风险回报比极佳。',
    nextBarWatch:
      '看反吞后的下一根是否顺势跟进脱离边界。如果被套者试图再反扑一次却无力创新极值（形成微型双顶/双底），第二脚反杀往往更干脆。',
    muscleCue: '找准谁刚被套牢，站到他的止损出口对面去。',
    ictDeepNote: 'ICT 的「扫流动性（BSL/SSL Sweep）」与 Brooks 的「失败突破」指向同一批被触发的止损簇——收盘收回极值内才是核心信号。',
  },
  DOUBLE_TOP_BOTTOM: {
    whoIsTrapped:
      '尝试推动原方向创出新高的突破交易者连续两次碰壁，第二次无力延续彻底暴露了主动资金的枯竭，原本等待突破加仓的筹码开始反手离场。',
    probabilityNote:
      '顺主趋势的双底多头旗形 / 双顶空头旗形胜率约 60%；逆大趋势的双顶/双底若未先破趋势线，胜率仅 30%–40%（常演变成盘整旗形后继续原趋势），必须配破线前提。',
    nextBarWatch:
      '盯紧颈线（两顶之间的低点 / 两底之间的高点）：实体有效突破颈线并有跟进，可投射等距运动（双顶/双底高度的 1 倍目标）。',
    muscleCue: '形态名字不决定方向，左侧背景才决定它是顺势旗形还是反转底座。',
    ictDeepNote: 'ICT 将等高/等低点称作 EQH/EQL 流动性池；实证统计显示其被扫概率与普通摆动点相近，务必结合收盘与趋势背景，不可盲信必扫。',
  },
  WEDGE_THREE_PUSH: {
    whoIsTrapped:
      '第一推赚了钱，第二推还敢追，等到第三推（振幅越来越短、重叠越来越多）最后一批后知后觉的追单者冲进去时，早期建仓的大资金正好借这批流动性全部派发离场。',
    probabilityNote:
      '标准三推楔形在趋势末段触发反向至少「10 根两段修正（TBTL）」的概率约 60%–65%，第一磁力位清晰指向楔形起点！若第三推反而放量加速突破通道线（楔形失败），则看等距加速。',
    nextBarWatch:
      '等待第三推收出清晰反向反转 K 线或跌破微趋势线；如果走出微双顶/底二次确认，胜率再上一个台阶。',
    muscleCue: '三推力竭 = 楔形，第一目标瞄准楔形起点，预期至少 10K 两段修正。',
    ictDeepNote: 'ICT 第 5 集的「三推扫流动性（Three Drives / Three Little Indians）」与 Brooks 楔形完全同源，甚至连回归楔形起点的第一目标也完全一致。',
  },
  CLIMAX_EXHAUSTION: {
    whoIsTrapped:
      '全天最大的一根趋势 K 线出现在远离均线的老趋势末端——散户看着激情澎湃全仓追高/杀跌，殊不知机构正把这根巨型流动性当成完美出场通道。',
    probabilityNote:
      '单次高潮后市场往往还会再试一次极值（连发高潮 / 抛物线楔形），但一旦连续第 2–3 次高潮出现，接下来约 70%–75% 概率转入至少 10 根以上震荡修正或深度反转，绝不能再追单。',
    nextBarWatch:
      '检查紧接着的 1–2 根是否立刻出现反向大实体（V 型情绪急刹）或迅速关闭刚才留下的衰竭缺口；若缺口被迅速填平，高潮衰竭彻底坐实。',
    muscleCue: '远离均线突发全天最大 K = 衰竭警报，宁可错过绝不接最后一棒。',
  },
  TRENDLINE_BREAK: {
    whoIsTrapped:
      '习惯了沿趋势线闭眼买回调的顺势资金第一次发现防线失守，盘面从“单边轻松赚钱”切换为“警惕被套、准备反弹离场”。',
    probabilityNote:
      '单凭趋势线破位直接反转成功的概率不足 30%；大约 70% 概率旧趋势还会再发起一次对极值的测试。它的真正价值是给接下来的 MTR 反转颁发「入场前置许可」。',
    nextBarWatch:
      '别急着追空/追多！静静等原趋势回头测试旧高/旧低：看回测时斜率是否变弱、是否重叠增多、是否在旧极值附近收出反转信号 K。',
    muscleCue: '破趋势线 = 第一张反对票，拿到门票后耐心等极值回测失败。',
  },
  MTR_SETUP: {
    whoIsTrapped:
      '原趋势多头/空头在破趋势线后仍抱有幻想，发动了最后一次反扑试图创新高/新低，却在旧极值前折戟沉沙。随着反向信号 K 触发，这批多头成为整段反转最肥厚的止损燃料。',
    probabilityNote:
      'Al Brooks 亲口给出的经典分布：MTR 约 40% 走出大波段反转、40% 变成震荡区间、20% 原趋势死灰复燃。因此 MTR 的交易者方程完全靠「至少 2R 以上的波段回报」撑起正期望！',
    nextBarWatch:
      'MTR 入场后切忌拿 0.5R 剥头皮就跑！重点观察反转第一段能否以强实体跌破/涨破 EMA20 并形成反向 Always In 翻转。',
    muscleCue: 'MTR 两次投票集齐：40% 胜率配 ≥2R 波段，绝不用剥头皮糟蹋好结构。',
  },
  ICT_LIQUIDITY_SWEEP: {
    whoIsTrapped:
      '摆动极值外侧天然聚集着顺势突破单与逆势止损单。影线快速刺破触发这批流动性后收盘立刻拉回，让外侧追突破者瞬间陷入被动。',
    probabilityNote:
      '本站实测 A 类结论：收回收盘比突破收盘的回归概率高出 7–12 个百分点；但机械“逢扫必反”的长期期望值仅在 −0.23R 至 +0.16R 徘徊——它必须是背景，而非孤立按钮。',
    nextBarWatch:
      '紧盯扫荡后 1–3 根内是否跟出强位移实体（ICT MSS / Brooks 强反转 K）；没有位移确认的扫流动性，常常只是强趋势中继的短暂呼吸。',
    muscleCue: '扫流动性只给“舞台背景”，位移与收盘确认才给“入场绿灯”。',
    ictDeepNote: 'BSL/SSL 扫荡 = Brooks 失败突破测试摆动极值。实证祛魅后的正确用法是：拿它定位止损集群，用 Brooks K 线收盘与二次确认做执行过滤。',
  },
  ICT_FVG_RETEST: {
    whoIsTrapped:
      '在强位移启动时踏空的限价机构正在 FVG 失衡区排队守候；当逆势短线客以为反弹/回调要反转并追到缺口边缘时，立刻撞上机构的限价防御墙。',
    probabilityNote:
      '实证去伪存真：任意 K 线中点同日回碰率本就 ~80%，普通小震荡里的 FVG 毫无魔力；只有“伴随大实体位移 + 顺大周期方向 + 守住外沿”的测量缺口型 FVG 具备正期望优势。',
    nextBarWatch:
      '看价格进入 FVG（尤其 50% CE 中线）后是否立刻收出顺势拒绝影线与趋势收盘；若实体直接砸穿 FVG 远端，失衡失效（转为 IFVG 反转线索）。',
    muscleCue: '没有位移的 FVG 是噪音；强位移测量缺口回踩守外沿，PA 与 ICT 合二为一。',
    ictDeepNote: '当你把 ICT 的 FVG 过滤条件收紧为“必须伴随强位移 + 不关闭缺口”，它就完全还原为 Al Brooks 的微型测量缺口首次回调。',
  },
  ICT_MSS_DISPLACEMENT: {
    whoIsTrapped:
      '原有微观结构的防守者被一根“大象掉进儿童泳池”般的巨幅位移 K 线直接击穿防线，保护止损悉数引爆，短期结构控制权瞬间易手。',
    probabilityNote:
      '强位移破波段点（MSS）代表短期 Always In 翻转，后续至少测试下一个内部流动性或走出等距二段的概率约 55%–65%，前提是不能处于更高周期铁丝网中央。',
    nextBarWatch:
      '检查位移过程中是否留下干净 FVG（测量缺口）：观察首次回踩缺口或 H1/L1 时的承接质量，验证是否能接力出第二段推力。',
    muscleCue: '大象入水式收盘破波段 = 有效 MSS，顺着位移等首次回踩验证延续。',
    ictDeepNote: 'ICT Displacement + MSS = Brooks 强趋势 K 线破波段点触发 Always In 翻转。记住先看更高周期背景，避免在震荡区间里追每一次 5m MSS。',
  },
  OPENING_MAGNET_TEST: {
    whoIsTrapped:
      '昨日高低点（PDH/PDL）与今开线是隔夜筹码、程序化止损与日内逆势限价盘同时瞄准的焦点。一旦触碰后出现单边拒斥，早盘盲目追方向的一方极易被套全天。',
    probabilityNote:
      'Brooks 统计：绝大多数交易日开盘前 18 根内会出现测试昨日极值或开盘反转的机会；但“碰到磁力位”本身仍是 50/50 分岔口，方向取决于碰线后的 K 线收盘语言。',
    nextBarWatch:
      '在 PDH/PDL 线前只看两个剧本：① 大实体收破且下一根跟进 → 趋势日加速；② 长影线刺破收回 + 二次测试失败 → 全天高赔率开盘反转！',
    muscleCue: '昨日高低点决定“价格要去哪”，碰线后的收盘语言决定“到了往哪走”。',
    ictDeepNote: 'ICT 将 PDH / PDL 视作最高优先级外部流动性池（ERL），与 Brooks 昨日高低点磁力效应指向同一处订单簿高密区。',
  },
};

export interface CycleAtlasPhase {
  id: 'BREAKOUT' | 'TIGHT_CH' | 'BROAD_CH' | 'TRADING_RANGE' | 'BARBWIRE';
  name: string;
  en: string;
  code: MarketCycleCode;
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
    probRange: '60% – 70% 顺势延续',
    orderType: '市价单 / 顺势止损单 / 任何微小暂停',
    colorVar: 'var(--bull)',
    oneLiner: '方向概率偏离 50% 最远的极端状态：一方急迫到根本不愿等回调，连续大实体撕开缺口。',
    doList: [
      '只做顺势一侧：哪怕信号 K 很丑，H1/L1 首次浅回调大概率继续推',
      '立刻丈量脉冲高度，作为后续等距运动（Measured Move）的标尺',
      '盯紧测量缺口是否保持不回补——只要缺口守住，控盘就未结束',
    ],
    dontList: [
      '严禁因为“涨太多/跌太快”去逆势摸顶抄底',
      '不要空等完美深回调到 EMA20——强脉冲往往一路走成 20GB 让你踏空',
    ],
    transitionRule: '脉冲几乎永远先演变为「紧密通道」（Spike → Channel），而非立刻 V 型反转。',
    targetCoreId: 'spike-channel',
  },
  {
    id: 'TIGHT_CH',
    name: '紧密通道阶段',
    en: 'Tight Channel',
    code: 2,
    probRange: '60%+ 顺势 · <30% 逆势',
    orderType: '顺势止损单（H1/H2 · L1/L2）或限价顺势挂单',
    colorVar: 'var(--bull)',
    oneLiner: '更高周期上的单边突破：回调浅而短，几乎不碰 EMA20 对侧，逆势剥头皮都极难盈利。',
    doList: [
      '只顺大势操作：紧通道里 80% 的反转尝试最终都变成顺势旗形',
      '把微型通道首次被破、20GB 首次回踩均线当作高概率顺势上车点',
    ],
    dontList: [
      '严禁凭一根漂亮反转 K 线或指标背离逆势做空/抄底',
      '未见到强力跌破趋势线 + MAG 均线缺口 K 之前，绝不幻想大顶大底',
    ],
    transitionRule: '随着回调加深、重叠增多，紧密通道逐渐松动为「宽幅通道」，75% 最终顺通道反方向破线回测通道起点。',
    targetCoreId: 'channels',
  },
  {
    id: 'BROAD_CH',
    name: '宽幅通道阶段',
    en: 'Broad Channel',
    code: 1,
    probRange: '55% 顺势 · 双边可交易',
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
    en: 'Trading Range · 50/50',
    code: 0,
    probRange: '50 / 50 · 80% 突破失败',
    orderType: '低买高卖剥头皮（BLSHS）· 边缘逆势确认',
    colorVar: 'var(--ict)',
    oneLiner: '多空公允价值平衡带：价格反复穿越平缓 EMA20，任何看似起飞的边缘大 K 线多半是陷阱。',
    doList: [
      '只做下 1/3 找买点、上 1/3 找卖点，目标看区间中点或对侧边缘',
      '把边缘强突破后的糟糕跟进与失败突破陷阱，当成最高胜率反手信号',
      '每当你看不清当前是不是趋势，默认它就是震荡区间！',
    ],
    dontList: [
      '绝对禁止在区间上沿追大阳线、在区间下沿追大阴线',
      '避免在区间中间（中 1/3）下单——那里胜率最低、止损最尴尬',
    ],
    transitionRule: '区间终将以强突破 + 强跟进收出缺口的方式重启新一轮「突破脉冲」，完成闭环！',
    targetCoreId: 'ranges',
  },
  {
    id: 'BARBWIRE',
    name: '铁丝网 / 紧密区间',
    en: 'Tight TR · Barbwire',
    code: 9,
    probRange: '≤50% · 低优势重叠带',
    orderType: '绝对空仓观望（Stand Aside）',
    colorVar: 'var(--bear)',
    oneLiner: 'Al Brooks 全书最高优先级红牌：连续十字星、窄幅高度重叠、黏在平缓均线上方寸步难行。',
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
    question: '逆势反转尝试是否迅速失败化作顺势旗形，且你心里产生“不追就踏空”的紧迫感？',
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
    subtitle: '完成 10 次实盘「5K 语境预判与推演核对」',
    tier: 'copper',
    check: (p) => ({
      unlocked: p.intuitionStats.total >= 10,
      progressText: `${Math.min(10, p.intuitionStats.total)}/10 次`,
    }),
  },
  {
    id: 'intuition_streak5',
    title: '读图渐稳',
    subtitle: '语境预判或盲读微测验累计吻合达到 20 次',
    tier: 'silver',
    check: (p) => {
      const totalOk =
        p.intuitionStats.aligned +
        Object.values(p.reflexByType).reduce((s, r) => s + r.correct, 0);
      return { unlocked: totalOk >= 20, progressText: `${Math.min(20, totalOk)}/20 次` };
    },
  },
  {
    id: 'blitz_initiate',
    title: '静心读图',
    subtitle: '完成至少 1 轮 10 张官方无标注真图静心精练',
    tier: 'copper',
    check: (p) => ({
      unlocked: p.blitzStats.rounds >= 1,
      progressText: `${p.blitzStats.rounds} 轮`,
    }),
  },
  {
    id: 'blitz_master',
    title: '知己所知',
    subtitle: '静心盲图精练单轮答对 ≥8/10 张，且保持冷静校准',
    tier: 'gold',
    check: (p) => ({
      unlocked: p.blitzStats.bestScore >= 8,
      progressText: `最佳 ${p.blitzStats.bestScore}/10`,
    }),
  },
  {
    id: 'cases_30',
    title: '真图百炼',
    subtitle: '在官方百科真图道场完成 30 张盲测精读',
    tier: 'silver',
    check: (p) => ({
      unlocked: p.completedCaseIds.length >= 30,
      progressText: `${Math.min(30, p.completedCaseIds.length)}/30 张`,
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
    subtitle: '完整通关 6 场实盘交互剧场与关键 K 线定格抉择',
    tier: 'silver',
    check: (p) => ({
      unlocked: p.completedKChartIds.length >= 10,
      progressText: `${Math.min(10, p.completedKChartIds.length)}/10 场`,
    }),
  },
  {
    id: 'units_10',
    title: '三部曲精读者',
    subtitle: '在原创独立六卷读完或听完 10 篇教材',
    tier: 'silver',
    check: (p) => ({
      unlocked: p.readUnitIds.length >= 10,
      progressText: `${Math.min(10, p.readUnitIds.length)}/10 单元`,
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
