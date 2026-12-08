import { AlertTriangle, CheckCircle2, Info, Sliders, Sparkles } from 'lucide-react';
import { useState } from 'react';

type SandboxContext = 'PB_UP' | 'TIGHT_BEAR' | 'TR_BOTTOM' | 'BARBWIRE';

const CONTEXT_DEFS: {
  id: SandboxContext;
  label: string;
  badge: string;
  desc: string;
  // 5 prior bars as [o, h, l, c] in 0..100 normalized viewport
  priorBars: [number, number, number, number][];
  emaY: number; // 0..100
}[] = [
  {
    id: 'PB_UP',
    label: '顺多头回踩 20 EMA',
    badge: '顺势好背景',
    desc: '大方向 Always In 多，价格刚经历 2–3 根温和回调触及 20 EMA 均线，等待多头恢复。',
    priorBars: [
      [58, 76, 56, 74],
      [74, 88, 72, 85],
      [85, 86, 68, 70],
      [70, 72, 54, 56],
      [56, 59, 44, 48],
    ],
    emaY: 46,
  },
  {
    id: 'TIGHT_BEAR',
    label: '逆紧空通道猜底',
    badge: '逆势高危背景',
    desc: '连续五根大阴线急跌、几乎无重叠且远离 20 EMA 下方，市场处于极强空头脉冲/紧通道中。',
    priorBars: [
      [94, 96, 80, 82],
      [82, 84, 68, 70],
      [70, 72, 55, 57],
      [57, 59, 41, 43],
      [43, 45, 28, 30],
    ],
    emaY: 74,
  },
  {
    id: 'TR_BOTTOM',
    label: '宽幅区间下沿假破',
    badge: '边界博弈背景',
    desc: '多空反复拉锯的宽幅震荡箱体，价格刚刚刺破区间下沿（35 线）触发止损盘。',
    priorBars: [
      [62, 74, 58, 70],
      [70, 72, 46, 48],
      [48, 56, 38, 42],
      [42, 54, 40, 50],
      [50, 51, 34, 37],
    ],
    emaY: 56,
  },
  {
    id: 'BARBWIRE',
    label: '铁丝网高重叠中轴',
    badge: '停手禁区背景',
    desc: '四五根十字星和小实体高度重叠挤在 20 EMA 正中央，上下影线杂乱交织。',
    priorBars: [
      [48, 62, 40, 52],
      [52, 60, 42, 47],
      [47, 59, 41, 54],
      [54, 61, 43, 49],
      [49, 58, 42, 51],
    ],
    emaY: 50,
  },
];

export function CandleAnatomySandbox() {
  const [openPct, setOpenPct] = useState<number>(36);
  const [closePct, setClosePct] = useState<number>(86);
  const [sizeAtr, setSizeAtr] = useState<number>(1.2);
  const [ctxId, setCtxId] = useState<SandboxContext>('PB_UP');

  const ctxDef = CONTEXT_DEFS.find((c) => c.id === ctxId) ?? CONTEXT_DEFS[0];

  const isBull = closePct >= openPct;
  const bodyPct = Math.abs(closePct - openPct);
  const upperTailPct = 100 - Math.max(openPct, closePct);
  const lowerTailPct = Math.min(openPct, closePct);
  const isDoji = bodyPct <= 25;
  const isStrongBull = isBull && bodyPct >= 55 && closePct >= 75 && upperTailPct <= 22;
  const isStrongBear = !isBull && bodyPct >= 55 && closePct <= 25 && lowerTailPct <= 22;
  const isBullRev = isBull && !isDoji && closePct >= 62 && lowerTailPct >= 28 && upperTailPct <= 22;
  const isBearRev = !isBull && !isDoji && closePct <= 38 && upperTailPct >= 28 && lowerTailPct <= 22;
  const isClimaxSize = sizeAtr >= 1.85;

  // Determine candle archetype label
  let morphTitle = '普通双向过渡 K 线';
  let morphTone: 'bull' | 'bear' | 'accent' = 'accent';
  if (isDoji) {
    morphTitle = '十字星（单 K 震荡区间）';
    morphTone = 'accent';
  } else if (isStrongBull) {
    morphTitle = isClimaxSize ? '超大实体多头高潮/意外棒' : '强多头趋势 K 线';
    morphTone = 'bull';
  } else if (isStrongBear) {
    morphTitle = isClimaxSize ? '超大实体空头高潮/意外棒' : '强空头趋势 K 线';
    morphTone = 'bear';
  } else if (isBullRev) {
    morphTitle = '长下影多头反转信号 K';
    morphTone = 'bull';
  } else if (isBearRev) {
    morphTitle = '长上影空头反转信号 K';
    morphTone = 'bear';
  } else if (isBull) {
    morphTitle = '温和阳线（带一定双向影线）';
    morphTone = 'bull';
  } else {
    morphTitle = '温和阴线（带一定双向影线）';
    morphTone = 'bear';
  }

  // Context × Candle Interaction Verdict (the true PA lesson!)
  let verdictTone: 'good' | 'caution' | 'danger' = 'caution';
  let verdictTitle = '';
  let verdictStory = '';

  if (ctxId === 'BARBWIRE') {
    verdictTone = 'danger';
    verdictTitle = '背景否决：铁丝网中轴里，再漂亮的蜡烛也别用止损单追！';
    verdictStory =
      '这是新手最容易交学费的组合：单看这根蜡烛似乎有方向，但左侧高度重叠且 20 EMA 横穿其中，80% 的小突破都会立刻被拉回区间内部，强行出手只会左右挨打。';
  } else if (ctxId === 'TIGHT_BEAR') {
    if (isStrongBull || isBullRev) {
      verdictTone = 'danger';
      verdictTitle = '高危逆势摸底警报：紧空通道里的第一次看涨信号 80% 演变成空头旗形！';
      verdictStory =
        '把同一根漂亮的阳线/长下影放进紧空通道底端，含义瞬间逆转——空头紧迫感极强，这根 K 线多半只是短线空头获利回补，很快会引来新空头在上方挂限价单再度砸出新低。至少要等破趋势线后的二次测试底（MTR）。';
    } else if (isStrongBear) {
      verdictTone = 'caution';
      verdictTitle = isClimaxSize
        ? '连续卖出高潮预警：空头极强但已大幅远离均线，谨防空头回补反抽'
        : '顺空头主势加速延续，多头毫无还手之力';
      verdictStory = isClimaxSize
        ? '在连续五根阴线后再爆出超 1.8 倍均幅的巨阴，虽仍属 Always In 空，但风险分母极宽，不宜情绪化追空，反而要警惕随时出现两段式空头回补修正。'
        : '顺着强空头通道继续收低，证明卖方主导权稳固，任何逆势抄底者都被牢牢套在亏损中。';
    } else {
      verdictTone = 'caution';
      verdictTitle = '紧空通道里的短暂停顿：等待空头恢复或真正破线反转';
      verdictStory = '一根十字星或弱反弹不足以推翻五连阴构成的空头动量，大概率只是 1–2 根歇脚。';
    }
  } else if (ctxId === 'PB_UP') {
    if (isStrongBull || isBullRev) {
      verdictTone = 'good';
      verdictTitle = 'A+ 顺势共振：20 EMA 回踩处收出清晰多头表态！';
      verdictStory =
        '完美示范“好背景 + 好位置 + 好信号”：多头大势下温和回调至均线，这根 K 线用清晰实体或下影拒斥宣告回调结束，顺势多头胜算与盈亏比同时站在有利一侧。';
    } else if (isStrongBear) {
      verdictTone = 'caution';
      verdictTitle = '顺势回调过深预警：空头反击超预期，暂缓立刻接多';
      verdictStory = '原本期待均线撑住，结果砸出一根强阴线收在最低端——不要机械接飞刀，等下一根出现明确多头收复或双底二次确认再评估。';
    } else {
      verdictTone = 'caution';
      verdictTitle = '均线处的试探停顿：耐心等次根给出清晰多头实体确认';
      verdictStory = '十字星代表空头下攻暂时止步，但多头尚未果断接管，把触发止损单或观察点放在高点上方等待市场自己证明。';
    }
  } else {
    // TR_BOTTOM
    if (isStrongBull || isBullRev) {
      verdictTone = 'good';
      verdictTitle = '高赔率边界反转：区间下沿假突破（扫止损）后强势收回！';
      verdictStory =
        '刚跌破区间下沿的追空盘瞬间陷入浮亏，买方限价单成功守住边界。只要次根继续向上站稳，追空止损叠加低买盘常把价格一路推回区间中轴甚至上沿。';
    } else if (isStrongBear) {
      verdictTone = 'caution';
      verdictTitle = '区间下沿强力下破候选：紧盯下一根“跟进 K 线”验真伪！';
      verdictStory =
        '80% 的区间突破会失败，因此这根阴线本身还只是“突破尝试”；只有下一根继续收阴远离下沿，它才真正升级为有效向下突破。';
    } else {
      verdictTone = 'caution';
      verdictTitle = '区间下沿拉锯犹疑：方向未决，切忌抢跑猜突破';
      verdictStory = '实体偏小且收盘居中，说明下沿附近仍在换手，静候强实体表态。';
    }
  }

  // Build SVG coordinates for the 5 context bars + sculpted Bar 6
  const svgW = 340;
  const svgH = 228;
  const yOf = (v01: number) => 18 + (1 - Math.max(0, Math.min(100, v01)) / 100) * (svgH - 36);

  const lastPriorC = ctxDef.priorBars[4][3];
  const bar6Span = Math.min(44, Math.max(12, sizeAtr * 20));
  const bar6Lo = Math.max(4, Math.min(96 - bar6Span, lastPriorC - (openPct / 100) * bar6Span));
  const bar6Hi = bar6Lo + bar6Span;
  const bar6O = bar6Lo + (openPct / 100) * bar6Span;
  const bar6C = bar6Lo + (closePct / 100) * bar6Span;

  const allBars: [number, number, number, number][] = [...ctxDef.priorBars, [bar6O, bar6Hi, bar6Lo, bar6C]];

  const checks: { label: string; detail: string; status: 'pass' | 'warn' | 'danger' }[] = [
    {
      label: '① 实体紧迫感',
      detail: isDoji ? `实体仅 ${bodyPct}%（十字星双向犹豫）` : `实体占全幅 ${bodyPct}%（${isBull ? '多方主导' : '空方主导'}）`,
      status: bodyPct >= 48 ? 'pass' : 'warn',
    },
    {
      label: '② 收盘站位',
      detail: `收盘落于全幅 ${closePct}%（${closePct >= 70 ? '贴近顶部强势' : closePct <= 30 ? '贴近底部强势' : '偏向中段拉锯'}）`,
      status: closePct >= 70 || closePct <= 30 ? 'pass' : 'warn',
    },
    {
      label: '③ 影线拒斥比',
      detail: `上影 ${upperTailPct}% · 下影 ${lowerTailPct}%`,
      status: (isBull && upperTailPct <= 24) || (!isBull && lowerTailPct <= 24) ? 'pass' : 'warn',
    },
    {
      label: '④ 相对体量',
      detail:
        sizeAtr >= 1.85
          ? `约 ${sizeAtr.toFixed(1)} 倍均幅（异常巨棒，警惕高潮或意外翻转）`
          : sizeAtr < 0.65
          ? `约 ${sizeAtr.toFixed(1)} 倍均幅（缩幅小 K，力量偏轻）`
          : `约 ${sizeAtr.toFixed(1)} 倍均幅（健康饱满体量）`,
      status: sizeAtr >= 0.7 && sizeAtr < 1.8 ? 'pass' : 'warn',
    },
    {
      label: '⑤ 语境契合度',
      detail:
        verdictTone === 'good'
          ? `与「${ctxDef.label}」高度共振`
          : verdictTone === 'danger'
          ? `与「${ctxDef.label}」严重逆向冲突！`
          : `在「${ctxDef.label}」下需等次根确认`,
      status: verdictTone === 'good' ? 'pass' : verdictTone === 'danger' ? 'danger' : 'warn',
    },
  ];

  const applyPreset = (o: number, c: number, s: number) => {
    setOpenPct(o);
    setClosePct(c);
    setSizeAtr(s);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header */}
      <div
        style={{
          padding: '18px 20px',
          borderRadius: '15px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div className="type-meta" style={{ color: 'var(--accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
            <Sliders size={14} />
            K 线解剖沙盘
          </div>
          <h2 className="type-serif-heading" style={{ margin: 0, fontSize: '20px', color: 'var(--ink-primary)' }}>
            同一根蜡烛，不同背景语义完全不同
          </h2>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { label: '强多趋势K', o: 12, c: 92, s: 1.35 },
            { label: '经典多头反转K', o: 44, c: 88, s: 1.2 },
            { label: '犹豫十字星', o: 52, c: 49, s: 0.75 },
            { label: '长上影避雷针', o: 24, c: 16, s: 1.45 },
          ].map((pr) => (
            <button
              key={pr.label}
              type="button"
              onClick={() => applyPreset(pr.o, pr.c, pr.s)}
              className="ui-interactive type-meta"
              style={{
                padding: '5px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-strong)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--ink-primary)',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              {pr.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Sculptor + Context vs Live Diagnosis */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '16px', alignItems: 'start' }}>
        {/* Left: Live Morphing SVG Stage + Sliders */}
        <div
          style={{
            padding: '18px',
            borderRadius: '15px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {/* Context Switcher */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-secondary)', fontSize: '12px' }}>
              左侧盘面背景
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              {CONTEXT_DEFS.map((cd) => {
                const on = cd.id === ctxId;
                return (
                  <button
                    key={cd.id}
                    type="button"
                    onClick={() => setCtxId(cd.id)}
                    className="ui-interactive type-meta"
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: '9px',
                      border: on ? '1px solid var(--accent)' : '1px solid var(--border-hairline)',
                      backgroundColor: on ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      color: on ? 'var(--accent)' : 'var(--ink-primary)',
                      fontWeight: on ? 700 : 500,
                      cursor: 'pointer',
                      fontSize: '12.5px',
                    }}
                  >
                    <div>{cd.label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--ink-muted)', fontWeight: 400, marginTop: '1px' }}>
                      {cd.badge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live SVG Viewport */}
          <div
            style={{
              borderRadius: '12px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
              padding: '10px',
            }}
          >
            <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
              {/* Subtle grid */}
              {[25, 50, 75].map((g) => (
                <line key={g} x1="12" y1={yOf(g)} x2={svgW - 12} y2={yOf(g)} stroke="var(--border-hairline)" strokeDasharray="3 4" />
              ))}

              {/* 20 EMA reference line */}
              <line
                x1="12"
                y1={yOf(ctxDef.emaY)}
                x2={svgW - 12}
                y2={yOf(ctxDef.emaY)}
                stroke="var(--accent)"
                strokeWidth="1.8"
                strokeDasharray="6 4"
                opacity="0.85"
              />
              <text x={svgW - 14} y={yOf(ctxDef.emaY) - 6} textAnchor="end" fontSize="10.5" fill="var(--accent)" fontWeight="650">
                20 EMA
              </text>

              {/* Highlight zone behind sculpted Bar 6 */}
              <rect
                x={268 - 22}
                y={10}
                width={44}
                height={svgH - 20}
                rx="8"
                fill="var(--accent-soft)"
                opacity="0.65"
              />

              {/* 5 Context Bars + Sculpted Bar 6 */}
              {allBars.map(([o, h, l, c], i) => {
                const cx = 42 + i * 45;
                const up = c >= o;
                const col = up ? 'var(--bull)' : 'var(--bear)';
                const yTop = yOf(Math.max(o, c));
                const yBot = yOf(Math.min(o, c));
                const bh = Math.max(3, yBot - yTop);
                const isLast = i === 5;
                return (
                  <g key={i} opacity={isLast ? 1 : 0.72}>
                    <line x1={cx} y1={yOf(h)} x2={cx} y2={yOf(l)} stroke={col} strokeWidth={isLast ? 2.4 : 1.6} strokeLinecap="round" />
                    <rect
                      x={cx - (isLast ? 12 : 9)}
                      y={yTop}
                      width={isLast ? 24 : 18}
                      height={bh}
                      rx="2.5"
                      fill={col}
                    />
                    {isLast && (
                      <text x={cx} y={svgH - 4} textAnchor="middle" fontSize="10.5" fill="var(--accent)" fontWeight="700">
                        当前 K 线
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 3 Interactive Sliders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-secondary)', fontSize: '12px' }}>
              调整 K 线形态
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }} className="type-meta num-tabular">
                <span style={{ color: 'var(--ink-secondary)' }}>开盘位置（低 → 高）</span>
                <strong style={{ color: 'var(--ink-primary)' }}>{openPct}%</strong>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                value={openPct}
                onChange={(e) => setOpenPct(Number(e.target.value))}
                style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }} className="type-meta num-tabular">
                <span style={{ color: 'var(--ink-secondary)' }}>收盘位置（收底 → 收顶）</span>
                <strong style={{ color: isBull ? 'var(--bull)' : 'var(--bear)' }}>{closePct}%</strong>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                value={closePct}
                onChange={(e) => setClosePct(Number(e.target.value))}
                style={{ accentColor: isBull ? 'var(--bull)' : 'var(--bear)', cursor: 'pointer' }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }} className="type-meta num-tabular">
                <span style={{ color: 'var(--ink-secondary)' }}>相对振幅（体量倍数）</span>
                <strong style={{ color: 'var(--ink-primary)' }}>{sizeAtr.toFixed(1)} 倍均幅</strong>
              </div>
              <input
                type="range"
                min={45}
                max={220}
                value={Math.round(sizeAtr * 100)}
                onChange={(e) => setSizeAtr(Number(e.target.value) / 100)}
                style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
              />
            </label>
          </div>
        </div>

        {/* Right: Instant Real-Time PA Diagnosis Panel */}
        <div
          style={{
            padding: '18px',
            borderRadius: '15px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
            display: 'flex',
            flexDirection: 'column',
            gap: '13px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <span className="type-meta" style={{ color: 'var(--ink-muted)', fontWeight: 650 }}>
              实时形态定性
            </span>
            <span
              className="type-meta"
              style={{
                padding: '3px 10px',
                borderRadius: '999px',
                fontWeight: 700,
                backgroundColor:
                  morphTone === 'bull' ? 'var(--bull-soft)' : morphTone === 'bear' ? 'var(--bear-soft)' : 'var(--accent-soft)',
                color: morphTone === 'bull' ? 'var(--bull)' : morphTone === 'bear' ? 'var(--bear)' : 'var(--accent)',
              }}
            >
              {morphTitle}
            </span>
          </div>

          {/* Context × Shape Verdict Card */}
          <div
            style={{
              padding: '13px 14px',
              borderRadius: '11px',
              backgroundColor:
                verdictTone === 'good' ? 'var(--bull-soft)' : verdictTone === 'danger' ? 'var(--bear-soft)' : 'var(--accent-soft)',
              borderLeft: `3.5px solid ${
                verdictTone === 'good' ? 'var(--bull)' : verdictTone === 'danger' ? 'var(--bear)' : 'var(--accent)'
              }`,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div className="type-body" style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '15px', lineHeight: 1.45 }}>
              {verdictTitle}
            </div>
            <p className="type-meta" style={{ margin: 0, color: 'var(--ink-primary)', lineHeight: 1.66, fontSize: '13px' }}>
              {verdictStory}
            </p>
          </div>

          {/* Live Transparent 5-Dimension Anatomy Checklist */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '11px',
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div className="type-meta" style={{ fontWeight: 700, color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Sparkles size={13} color="var(--accent)" />
              <span>五维实时解剖明细</span>
            </div>
            {checks.map((ck) => {
              const col = ck.status === 'pass' ? 'var(--bull)' : ck.status === 'danger' ? 'var(--bear)' : 'var(--accent)';
              return (
                <div key={ck.label} style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', fontSize: '12.5px', lineHeight: 1.5 }}>
                  <span style={{ color: col, marginTop: '2px', flexShrink: 0 }}>
                    {ck.status === 'pass' ? (
                      <CheckCircle2 size={14} />
                    ) : ck.status === 'danger' ? (
                      <AlertTriangle size={14} />
                    ) : (
                      <Info size={14} />
                    )}
                  </span>
                  <span style={{ color: 'var(--ink-secondary)' }}>
                    <strong style={{ color: 'var(--ink-primary)' }}>{ck.label}：</strong>
                    {ck.detail}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
