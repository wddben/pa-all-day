import type { Plan, Side, Touch } from './contrastPractice';

// Keep the values in saved plans stable. Only the wording shown to the trader changes.
export function tradeTerms(side?: Side) {
  if (side === 1) return {
    level: '阻力位', first: '第一阻力位', zone: '上方阻力', verb: '突破阻力位',
    favorable: '上涨', adverse: '下跌', confirmation: '收盘站上 #32 高点',
    breakLabel: '跌破 #32 低点', invalid: '收盘跌破 #32 低点', losing: '收在入场价下方',
  };
  if (side === -1) return {
    level: '支撑位', first: '第一支撑位', zone: '下方支撑', verb: '跌破支撑位',
    favorable: '下跌', adverse: '上涨', confirmation: '收盘跌破 #32 低点',
    breakLabel: '站上 #32 高点', invalid: '收盘站上 #32 高点', losing: '收在入场价上方',
  };
  return {
    level: '支撑或阻力位', first: '支撑或阻力位', zone: '支撑或阻力', verb: '突破关键位',
    favorable: '向预期方向走', adverse: '向相反方向走', confirmation: '收盘沿交易方向突破 #32',
    breakLabel: '反向突破', invalid: '收盘反向突破 #32', losing: '收在入场价的不利一侧',
  };
}

export const actionLabel: Record<Plan['decision'],string> = {
  按计划做: '直接入场', 等确认: '等确认', 放弃: '观望',
};
export const reasonLabel: Record<Plan['reason'],string> = {
  顺势回调: '顺势回调', 突破延续: '突破跟进', 边缘反转: '区间边缘反转',
  逆势太强: '反向动能强', 空间受限: '盈利空间小', 区间混战: '区间震荡',
};
export function exitLabel(thesis: Plan['thesis'], side?: Side) {
  return thesis === '收破锚点' ? tradeTerms(side).breakLabel
    : thesis === '两收逆向' ? '连续两根收盘浮亏' : '两根无跟进';
}
export const pathLabel: Record<Touch,string> = {
  保护: '触及止损', 目标: '触及目标', 次序不明: '先后不明', 前提失效: '提前离场', 到期: '观察期结束', 观察中: '跟踪中',
};
