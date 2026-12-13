import type {
  ContrastPlan,
  ContrastRegimeKey,
  ContrastRound,
  ContrastSide,
} from '../types/schema';

export const CUT = 32;
export const STEPS = 8;
export const WEEK = 7 * 86400_000;

export const patterns = {
  H2_L2_PB: ['H2 二次上破', 'L2 二次下破'],
  WEDGE_THREE_PUSH: ['三推底', '三推顶'],
  BREAKOUT_FT_OK: ['向上突破跟进', '向下突破跟进'],
  FAILED_BREAKOUT_TRAP: ['向下假突破', '向上假突破'],
};
export const instruments = { CL_F: '原油 CL', GER40: '德国 40', AUDUSD: '澳元 / 美元', NKD_F: '日经 NKD' };
export const regimes: Record<ContrastRegimeKey, string> = { U: '多头趋势', D: '空头趋势', R: '区间', V: '反转尝试', X: '不清晰' };
export const lenses = {
  H2_L2_PB: '把前一次尝试圈出来。两次之间反向通道被打断了吗？若还在逆势加速，第二次顺势尝试也可能只是回调途中的短暂停顿。',
  WEDGE_THREE_PUSH: '三次推进后，反方向有没有几根连续强收盘？若只留下长影线，先考虑横盘或原趋势中的小回调。',
  BREAKOUT_FT_OK: '找到被越过的边界。后面的收盘能留在外侧吗？若已经冲到更大区间的另一端，即使跟进强，盈利空间也可能有限。',
  FAILED_BREAKOUT_TRAP: '回到区间只说明第一次突破失败。原方向再次启动，会把这次反转变成突破后的回调吗？',
};
export const reasons = ['顺势回调', '突破延续', '边缘反转', '逆势太强', '空间受限', '区间混战'] as const;
export const invalidations = ['收破锚点', '两收逆向', '两根无跟进'] as const;
export const decisions = ['按计划做', '等确认', '放弃'] as const;
export const forecasts = [30, 50, 70] as const;
export type Side = ContrastSide;
type Bar = [number, number, number, number]; // Integer price units, never floats for comparisons.
export interface Clip {
  id: string; symbol: keyof typeof instruments; t: number; dp: number;
  bars: Bar[]; ema: number[]; lag?: number;
  points?: number[]; boundary?: number;
  lead?: {bars:Bar[];ema:number[];times:number[];requires:string[]};
}
export interface Pair { kind: keyof typeof patterns; side: Side; cases: [Clip, Clip] }
export interface Deck { pairs: Pair[]; transfer: [Clip[], Clip[]] }
export type Plan = ContrastPlan;
export type Round = ContrastRound;
export type Exercise = { id: string; clips: Clip[]; pair?: Pair; batch?: number };

export function exercises(deck: Deck): Exercise[] {
  return [
    ...deck.pairs.map(pair => ({ id: pair.cases.map(x => x.id).join('-'), clips: pair.cases, pair })),
    ...deck.transfer.flatMap((pool, batch) => pool.map(c => ({ id: c.id, clips: [c], batch }))),
  ];
}

export function canExpand(x:Clip, completed:Set<string>) {
  return !x.lead || x.lead.requires.every(id=>completed.has(id));
}

export function px(x: Clip, price: number) { return (price / 10**x.dp).toFixed(x.dp); }
export function level(x: Clip, index: number, side: Side) {
  return index >= 1 && index <= CUT && Number.isInteger(index) ? x.bars[index-1][side === 1 ? 1 : 2] : NaN;
}
export function eligible(x: Clip, side: Side, index: number) {
  return (level(x, index, side) - x.bars[CUT-1][3])*side > 0;
}

// A mechanical second opinion. Only unbroken 2-left/2-right swing levels within the visible chart.
export function pivot(x: Clip, side: Side) {
  const visible = x.bars.slice(0, CUT).map(row => side === 1 ? row[1] : -row[2]);
  let best = Infinity, idx = 0;
  for (let i = 2; i < CUT-2; i++) {
    const p = visible[i];
    if (p >= best || !eligible(x, side, i+1)) continue;
    if (p <= Math.max(visible[i-1], visible[i-2]) || visible.slice(i+1).some(v => v > p)) continue;
    if (visible[i+1] === p && visible[i+2] === p) continue;
    best = p;
    idx = i+1;
  }
  return idx;
}

export function facts(x: Clip) {
  const b = x.bars.slice(0, CUT);
  const [, high, low, entry] = b[CUT-1];
  const top = Math.max(...b.map(r => r[1])), bottom = Math.min(...b.map(r => r[2]));
  const tr = b.map((r,i) => Math.max(r[1], b[i-1]?.[3] ?? r[3]) - Math.min(r[2], b[i-1]?.[3] ?? r[3]));
  return {
    gaps: b.filter((v,i) => i>0 && (v[1]<b[i-1][2] || v[2]>b[i-1][1])).length,
    entry, high, low, top, bottom, atr: tr.slice(-14).reduce((a,v) => a+v, 0)/14,
    above: b.filter((r,i) => i >= CUT-24 && r[3] > x.ema[i]).length,
    location: Math.round((entry-bottom)*100/(top-bottom)),
  };
}

export function validPlan(x: Clip, p: Partial<Plan>, forced?: Side): p is Plan {
  return !!p && (p.side === 1 || p.side === -1) && (!forced || forced === p.side)
    && !!p.stop && eligible(x, p.side === 1 ? -1 : 1, p.stop)
    && (p.barrier === 0 || (!!p.barrier && eligible(x, p.side, p.barrier)))
    && (p.goal === 1 || p.goal === 2) && Object.hasOwn(regimes, p.regime ?? '')
    && reasons.includes(p.reason!) && invalidations.includes(p.thesis!)
    && decisions.includes(p.decision!) && forecasts.includes(p.probability!);
}

export function geometry(x: Clip, p: Pick<Plan, 'side'|'stop'|'barrier'|'goal'>) {
  const entry = x.bars[CUT-1][3];
  const stop = level(x, p.stop, p.side === 1 ? -1 : 1);
  const risk = (entry-stop)*p.side;
  const target = entry + p.side*p.goal*risk;
  const obstacle = p.barrier ? level(x, p.barrier, p.side) : null;
  const room = obstacle === null ? null : (obstacle-entry)*p.side/risk;
  const near = pivot(x, p.side);
  const nearRoom = near ? (level(x, near, p.side)-entry)*p.side/risk : null;
  return { entry, stop, risk, target, obstacle, room, near, nearRoom };
}

export type Touch = '目标' | '保护' | '次序不明' | '前提失效' | '到期' | '观察中';
type Result = { state: Touch; step: number };
// These are level touches, not fills. At an opening gap, the open is known to occur first.
// Compare with the close-based thesis only if the hard levels have not been hit.
function race(rows: Bar[], side: Side, stop: number, goal: number, invalidAt = 0): Result {
  for (const [j, [o,h,l]] of rows.entries()) {
    const step = j+1;
    if ((o-stop)*side <= 0) return { state: '保护', step };
    if ((o-goal)*side >= 0) return { state: '目标', step };
    const bad = side === 1 ? l <= stop : h >= stop;
    const good = side === 1 ? h >= goal : l <= goal;
    if (bad || good) return { state: bad && good ? '次序不明' : bad ? '保护' : '目标', step };
    if (step === invalidAt) return { state: '前提失效', step };
  }
  return { state: rows.length === STEPS ? '到期' : '观察中', step: rows.length };
}

export function evaluate(x: Clip, p: Plan, steps = STEPS) {
  if (!validPlan(x,p) || !Number.isInteger(steps) || steps < 0 || steps > STEPS) throw Error('Invalid plan or path');
  const rows = x.bars.slice(CUT, CUT+steps);
  const { entry, high, low, atr } = facts(x);
  const g = geometry(x,p);
  const side = p.side;
  const opposed = (c: number) => (c-entry)*side < 0;
  const outside = side === 1 ? high : low;
  const against = side === 1 ? low : high;
  const invalidAt = rows.findIndex((row,i) => {
    if (p.thesis === '收破锚点') return (row[3]-against)*side < 0;
    if (p.thesis === '两收逆向') return i >= 1 && opposed(rows[i-1][3]) && opposed(row[3]);
    return i === 1 && [rows[0], row].every(r => (r[3]-outside)*side <= 0);
  }) + 1;
  const path = race(rows, side, g.stop, g.target, invalidAt);
  const hard = race(rows, side, g.stop, g.target);
  const distance = Math.ceil(atr);
  const standard = race(rows, side, entry-side*distance, entry+side*distance);
  const scoreable = steps === STEPS && standard.state !== '次序不明';
  const outcome = standard.state === '目标' ? 1 : 0;
  const brier = scoreable ? (p.probability/100 - outcome)**2 : null;
  const hit = (price: number) => rows.findIndex(r => side === 1 ? r[1] >= price : r[2] <= price)+1;
  const firstObstacle = g.obstacle === null ? 0 : hit(g.obstacle);
  const touchedGoal = hit(g.target);
  const failed = path.state === '保护' || path.state === '前提失效';
  // Waiting means either of the first two closes. Hard touches occur before
  // the close, even if that same close otherwise confirms the hypothesis.
  const closeStep = rows.slice(0,2).findIndex(r => (r[3]-outside)*side > 0)+1;
  const ended = path.state !== '观察中' && path.state !== '到期';
  const cancelled = ended && path.step <= (closeStep || 2);
  const confirmation = !closeStep || cancelled ? null : rows[closeStep-1][3];
  const wait = confirmation === null ? null : {
    step:closeStep, price:confirmation, remaining:(g.target-confirmation)/(confirmation-g.stop),
    room:g.obstacle === null ? null : (g.obstacle-confirmation)/(confirmation-g.stop),
  };
  return { ...g, wait, cancelled, path, hard, standard, distance, brier, firstObstacle, touchedGoal, failed,
    recovered: failed && touchedGoal > path.step, invalidAt,
    overconfident: scoreable && p.probability === 70 && !outcome };
}

export function validRound(e: Exercise, r: Round) {
  return r?.id === e.id && Number.isFinite(r.at) && Array.isArray(r.plans) && r.plans.length === e.clips.length
    && e.clips.every((x,i) => validPlan(x,r.plans[i],e.pair?.side));
}

export function appendRound(history: Round[], r: Round) {
  const prior = history.filter(a => a.id === r.id);
  if (r.retry ? prior.length !== 1 || r.at - prior[0].at < WEEK : prior.length > 0) return history;
  return [...history, r];
}

export function summarize(items: Exercise[], rows: Round[]) {
  const scores = items.flatMap(e => {
    const r = rows.find(row => !row.retry && validRound(e, row));
    if (!r) return [];
    return e.clips.map((x,i) => {
      const p = r.plans[i];
      return { ...evaluate(x,p), ...p };
    });
  });
  const measured = scores.filter(x => x.brier !== null);
  const waited = scores.filter(x => x.decision === decisions[1]);
  const acted = scores.filter(x => x.decision === decisions[0]);
  return {
    waited: waited.length, confirmed: waited.filter(x => x.wait !== null).length,
    count: scores.length, measured: measured.length,
    brier: measured.length ? measured.reduce((v,x) => v+x.brier!,0)/measured.length : null,
    high: measured.filter(x => x.probability === 70).length,
    missed: measured.filter(x => x.overconfident).length,
    acted: acted.length, crowded: acted.filter(x => x.room !== null && x.room < x.goal).length,
    failed: acted.filter(x => x.failed).length,
    byProbability: forecasts.map(q => {
      const bucket = measured.filter(x => x.probability === q);
      return { q, n: bucket.length, hits: bucket.filter(x => x.standard.state === '目标').length };
    }),
  };
}

export function failureIndex(e:Exercise, r:Round) {
  return e.clips.findIndex((x,i) => {
    const v = evaluate(x,r.plans[i]);
    return v.failed || v.overconfident;
  });
}

/** Compare only completed, unequal forecasts with opposite binary outcomes.
 * A tied forecast, unresolved candle or tied result supplies no ranking evidence. */
export function discrimination(items: Exercise[], rows: Round[]) {
  let better = 0, tested = 0, tied = 0, mixed = 0;
  const examples: Exercise[] = [];
  for (const e of items) {
    if (!e.pair) continue;
    const r = rows.find(a => !a.retry && validRound(e,a));
    if (!r) continue;
    const [a,b] = r.plans;
    const first = evaluate(e.clips[0],a), second = evaluate(e.clips[1],b);
    if (first.brier === null || second.brier === null) continue;
    const hit = first.standard.state === '目标';
    if (hit === (second.standard.state === '目标')) continue;
    mixed++;
    if (a.probability === b.probability) { tied++; continue; }
    tested++;
    if (hit === (a.probability > b.probability)) better++;
    else examples.push(e);
  }
  return { better, tested, tied, mixed, examples };
}
