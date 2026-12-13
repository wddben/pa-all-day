import {
  mapMasterSetupToCoreId,
  type ActiveReflexPrompt,
  type PAMarketBundle,
  type ReflexQuizKind,
} from '../types/schema';
import type { CausalPAFrameSnapshot } from './replayController';

export interface ReflexScheduleContext {
  lastQuizBar: number;
  recentKinds: ReflexQuizKind[];
}

export function evaluateMasterApprenticePause(
  bundle: PAMarketBundle,
  snap: CausalPAFrameSnapshot,
  ctx: ReflexScheduleContext,
): ActiveReflexPrompt | null {
  const { cursorIdx, masterState } = snap;
  if (cursorIdx - ctx.lastQuizBar < 16) return null;

  if (!snap.barSettled) return null;
  const order = masterState.pendingPlan;
  const direct = masterState.activeTrade?.trade;
  const skip = masterState.activeSkipped?.note;
  const plan =
    order?.signalIdx === cursorIdx
      ? order
      : direct?.orderStyle === 'DIRECT_CLOSE' && direct.signalIdx === cursorIdx
      ? direct
      : null;
  if (!plan && skip?.signalIdx !== cursorIdx) return null;

  const px = (v: number) => v.toFixed(bundle.meta.digits);
  const action =
    plan && 'plannedEntry' in plan
      ? `拟在 ${px(plan.plannedEntry)} ${plan.orderStyle === 'STOP' ? '等突破触发' : '等回测限价成交'}，有效至 #${plan.validUntil}，若未触发则自动撤销。`
      : '规则按当前收盘价模拟入场。';
  const rationale = plan?.stalkNote ? `${plan.stalkNote} ` : '';
  const reasonsLine = plan?.reasons?.length ? `信号依据：${plan.reasons.join(' · ')}` : '';
  const expectedOptionId = !plan ? 'PASS' : plan.side > 0 ? 'LONG' : 'SHORT';

  return {
    key: `compare_${bundle.meta.id}_${cursorIdx}`,
    kind: 'TRADERS_EQUATION',
    kindLabel: '独立判断 · 不计对错',
    coreId: plan ? mapMasterSetupToCoreId(plan.setup) : 'discipline',
    realm: 1,
    barIdx: cursorIdx,
    promptText: '只看左侧和刚收完的 K 线，你会如何行动？先想好哪个价位会推翻你的判断。',
    options: [
      { id: 'LONG', label: '寻找做多机会' },
      { id: 'PASS', label: '保持空仓，等更多证据' },
      { id: 'SHORT', label: '寻找做空机会' },
    ],
    expectedOptionId,
    explanation: plan
      ? `模拟规则选${plan.side > 0 ? '多' : '空'}（${plan.setupLabel}）。${rationale}${action}止损价 ${px(plan.stopPx)}，目标 ${px(plan.targetPx)}。`
      : `模拟规则选择观望（${skip?.setupLabel ?? '结构待定'}）。${skip?.hesitateNote ?? ''}`,
    probLean: reasonsLine || '对照的是程序规则，用于核对位置与空间，并非唯一正解。',
    counterCase: '即使方向判断成立，也可能因上方阻力/下方支撑太近、或止损过宽而失去交易方程优势。',
    watchNextHint: '继续播下一根：是收在关键位外侧，还是迅速收回原区间？',
    keyTakeaway: '把入场触发条件与判断失效的止损位置分开定死。',
  };
}
