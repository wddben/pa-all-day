// Exercise the same TypeScript functions the React views use, without a browser.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const compiled = await build({
  stdin: {
    contents: ['engine/forwardPractice', 'engine/progressStore', 'engine/replayController', 'engine/barReadingEngine', 'engine/shadowReviewEngine', 'types/schema', 'content/paNarratives', 'content/paMasterclassNotes', 'engine/quizEngine', 'engine/contrastPractice', 'engine/orderFlowGame', 'engine/multiTimeframe']
      .map(file => 'export * from "./src/' + file + '.ts";').join('\n'),
    resolveDir: process.cwd(), loader: 'ts',
  },
  write: false, platform: 'node', bundle: true, format: 'esm',
});
const api = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
const json = file => JSON.parse(readFileSync('public/data/' + file + '.json', 'utf8'));
assert.deepEqual([-0.51, -0.5, -0.4999, 0, 0.4999, 0.5, 0.51].map(api.classifyMove),
  ['下移', '下移', '小变动', '小变动', '小变动', '上移', '上移']);
const first = api.createDefaultProgress();
const answered = api.recordCaseFlashcard(first, 'id', 'strength', false);
const rated = api.rateSrsItem(answered, 'case', 'id', 2);
assert.equal(rated.coreMastery.strength.attempts, 1);
assert.equal(rated.coreMastery.strength.correct, 0);
assert.deepEqual(rated.dailyLog, answered.dailyLog);
assert.equal(rated.srsCases.id.reviews, 1);

let n = 0, anchors = 0, plans = 0, delayed = 0, maxConfluence = 0;
const kinds = new Set();
const tally = new Map();
assert.equal(api.MARKET_CATALOG.length, 10);
for (const { id } of api.MARKET_CATALOG) {
  const data = json('markets/' + id);
  const { bars: b, meta, master, events } = data;
  const snap = (i, settled = true) => api.getCausalFrameSnapshot(data, i, settled, 6, true);
  assert.equal(meta.id, id);
  n += b.t.length;
  let ema = b.c[0];
  const tr = [];
  for (let i = 0; i < b.c.length; i++) {
    ema += (b.c[i] - ema) * 2 / 21;
    const prev = i ? b.c[i - 1] : b.c[i];
    tr.push(Math.max(b.h[i], prev) - Math.min(b.l[i], prev));
    const atr = tr.slice(-14).reduce((a, v) => a + v, 0) / Math.min(i + 1, 14);
    assert.ok(Math.abs(b.ema20[i] - ema) <= 0.50001 * 10 ** -meta.digits, id + ' EMA ' + i);
    assert.ok(Math.abs(b.atr[i] - atr) <= 0.05001 * 10 ** -meta.digits, id + ' ATR ' + i);
  }
  const candidates = api.availableAnchors(data, []);
  assert.ok(candidates.length > 0);
  anchors += candidates.length;
  // Selection needs time and anchor volatility only. No price, model or outcome arrays.
  assert.deepEqual(api.availableAnchors({meta, bars:{t:b.t, atr:b.atr}}, []), candidates);
  const i = candidates[Math.floor(candidates.length / 2)];
  const record = {market:id, timestamp:b.t[i], actual:api.readPath(data, i).actual,
    confidence:80, prediction:'上移', context:'趋势延续', action:'先观望', madeAt:1};
  const saved = api.recordReading(first, record);
  assert.equal(api.recordReading(saved, record), saved);
  assert.equal(api.calibration(saved.forwardReadings)[2].count, 1);
  assert.ok(api.availableAnchors(data, [record]).every(j => j < i - api.HISTORY + 1 - api.HORIZON || j >= i + api.HISTORY + api.HORIZON));
  assert.equal(api.hasPriorWindow(data, i, [record]), true);
  const ofAnatomy = api.analyzeMarketOrderFlow(data, i);
  const mutatedForOf = structuredClone(data);
  for (const key of ['o','h','l','c','ema20','ema200','atr','hCount','lCount','regime','alwaysIn']) {
    mutatedForOf.bars[key].fill(-999, i + 1);
  }
  mutatedForOf.bars.t.fill(1e12, i + 1);
  mutatedForOf.events = mutatedForOf.events.filter(e => e.confirmIdx <= i);
  mutatedForOf.swings = mutatedForOf.swings.filter(s => s.confirmIdx <= i);
  mutatedForOf.fvgs = mutatedForOf.fvgs.filter(f => f.confirmIdx <= i).map(f => ({
    ...f, endIdx: i, mitigatedIdx: f.mitigatedIdx !== undefined && f.mitigatedIdx <= i ? f.mitigatedIdx : undefined,
  }));
  mutatedForOf.trendlines = mutatedForOf.trendlines.filter(t => t.confirmIdx <= i).map(t => ({
    ...t, endIdx: i, brokenIdx: t.brokenIdx !== undefined && t.brokenIdx <= i ? t.brokenIdx : undefined,
  }));
  mutatedForOf.measuredMoves = mutatedForOf.measuredMoves.filter(mm => mm.confirmIdx <= i).map(mm => ({ ...mm, endIdx: i }));
  mutatedForOf.magnets = mutatedForOf.magnets.filter(m => m.startIdx <= i).map(m => ({ ...m, endIdx: i }));
  if (mutatedForOf.master) {
    mutatedForOf.master.gaps = mutatedForOf.master.gaps.filter(g => g.createdIdx <= i).map(g => ({
      ...g,
      closedIdx: g.closedIdx !== null && g.closedIdx <= i ? g.closedIdx : null,
      bodyClosedIdx: g.bodyClosedIdx !== null && g.bodyClosedIdx <= i ? g.bodyClosedIdx : null,
    }));
  }
  assert.deepEqual(ofAnatomy, api.analyzeMarketOrderFlow(mutatedForOf, i));
  assert.ok(ofAnatomy.confluenceHeadline.length > 0);
  assert.ok(ofAnatomy.confluenceLines.length <= 2);
  for (const f of ofAnatomy.confluenceFactors) assert.ok(f.badge && f.title && f.detail);
  if (ofAnatomy.trappedZone) {
    assert.ok(ofAnatomy.trappedZone.pBot <= ofAnatomy.trappedZone.pTop);
    assert.ok(ofAnatomy.trappedZone.fromBar >= 1 && ofAnatomy.trappedZone.fromBar <= api.HISTORY);
  }
  const pickedMixed = api.pickSingleGameAnchor(data, [record], 'MIXED', () => 0.1);
  assert.ok(pickedMixed.anchor !== null);
  assert.ok(api.availableAnchors(data, [record]).includes(pickedMixed.anchor));
  const conflictSample = api.analyzeMarketOrderFlow(data, pickedMixed.anchor);
  maxConfluence = Math.max(maxConfluence, conflictSample.confluenceCount);
  for (const k of candidates) {
    if (meta.tfMinutes < 1440) {
      for (let j = k + 1; j <= k + 5; j++) assert.equal(b.t[j] - b.t[j-1], 60 * meta.tfMinutes);
    }
    const path = api.readPath(data, k);
    assert.ok(path.down <= path.net && path.net <= path.up);
  }
  for (const [j, ev] of events.entries()) {
    kinds.add(ev.kind);
    if (j) assert.ok(events[j-1].confirmIdx <= ev.confirmIdx);
    if (ev.barIdx < ev.confirmIdx) {
      delayed++;
      assert.ok(!snap(ev.confirmIdx, false).visibleEvents.includes(ev));
      assert.ok(snap(ev.confirmIdx).visibleEvents.includes(ev));
    }
  }
  const eligible = new Set(candidates);
  for (const e of events) {
    if (!eligible.has(e.confirmIdx) || !e.side) continue;
    const k = e.confirmIdx;
    const row = tally.get(e.kind) ?? { n:0, same:0, inside:0, opposite:0 };
    const signed = api.readPath(data, k).net * e.side;
    row.n++;
    row[{'上移':'same','下移':'opposite','小变动':'inside'}[api.classifyMove(signed)]]++;
    tally.set(e.kind, row);
  }
  const sample = events.find(e => e.confirmIdx >= i);
  if (sample) {
    const cut = sample.confirmIdx;
    const changed = structuredClone(data);
    for (const key of ['o','h','l','c','atr']) changed.bars[key].fill(-100, cut + 1);
    changed.events = changed.events.filter(e => e.confirmIdx <= cut);
    assert.deepEqual(api.earlierOutcomes(data, cut, sample), api.earlierOutcomes(changed, cut, sample));
  }
  for (const p of master.plans) {
    plans++;
    const frame = snap(p.signalIdx);
    const state = frame.masterState;
    const prompt = api.evaluateMasterApprenticePause(data, frame, {lastQuizBar:-99, recentKinds:[]});
    assert.equal(prompt.expectedOptionId, p.side > 0 ? 'LONG' : 'SHORT');
    assert.equal(prompt.promptText, '只看左侧和刚收完的 K 线，你会如何行动？先想好哪个价位会推翻你的判断。');
    assert.equal(state.pendingPlan?.signalIdx, p.signalIdx);
    assert.ok(typeof state.pendingPlan?.stalkNote === 'string' && state.pendingPlan.stalkNote.length > 0);
    assert.ok(Array.isArray(state.pendingPlan?.reasons) && state.pendingPlan.reasons.length === 3);
    assert.ok(!('filled' in state.pendingPlan || 'resolvedIdx' in state.pendingPlan));
    assert.ok(!state.visibleTrades.some(t => t.signalIdx === p.signalIdx));
    if (p.resolvedIdx == null) continue;
    const before = snap(p.resolvedIdx, false);
    assert.equal(before.currentEvent, null);
    assert.equal(before.masterState.pendingPlan?.signalIdx, p.signalIdx);
    const after = snap(p.resolvedIdx).masterState;
    if (p.filled) assert.ok(after.visibleTrades.some(t => t.signalIdx === p.signalIdx));
    else assert.equal(after.cancelledPlan?.signalIdx, p.signalIdx);
  }
  for (const t of master.trades) {
    const before = snap(t.exitIdx, false).masterState;
    const open = before.visibleTrades.find(x => x.id === t.id);
    if (t.entryIdx === t.exitIdx) assert.equal(open, undefined);
    else {
      for (const k of ['outcome','exitIdx','rMult','exitPx','reviewNote','exitBasis','targetReacted','ambiguous']) assert.ok(!(k in open));
      const entry = snap(t.entryIdx).masterState.visibleTrades.find(x => x.id === t.id);
      for (const k of ['addOnEvent','scaleOutEvent','midHoldEvent','trailEvent']) {
        if (entry[k]) assert.ok(entry[k].idx <= t.entryIdx);
      }
    }
    // A protected position and the next trade can exit on the same candle.
    const settledHere = master.trades.filter(other => other.exitIdx === t.exitIdx);
    assert.equal(snap(t.exitIdx).masterState.realizedClosed, before.realizedClosed + settledHere.length);
  }
  for (const tl of data.trendlines) {
    if (tl.brokenIdx) assert.ok(!snap(tl.brokenIdx, false).activeTrendlines.some(t => t.id === tl.id && t.brokenIdx != null));
  }
  assert.equal(snap(b.t.length - 1).masterState.realizedClosed, master.trades.length);
}
assert.equal(n, 41492);
assert.equal(kinds.size, 26);
console.log('Checked', n, 'bars,', delayed, 'delayed events,', plans, 'order plans and', anchors, 'candidate windows.');

if (process.argv.includes('--patterns')) console.table(Object.fromEntries(tally));
const chapters = json('curriculum/index').chapters;
const catalog = new Set(json('vault/catalog').coreGroups.flatMap(g => g.cores.map(c => c.id)));
const {blindDrills, hunterDrills} = json('v4/drills');
const movies = json('v4/theaters'), cards = json('v4/cards');
assert.deepEqual([chapters.length, movies.length, blindDrills.length, hunterDrills.length, cards.length], [60,24,156,72,120]);
const drills = [...blindDrills, ...hunterDrills];
const ids = new Set();
for (const d of [...drills, ...cards, ...movies]) {
  assert.ok(!ids.has(d.id));
  ids.add(d.id);
  assert.ok(catalog.has(d.coreId) && chapters.some(c => c.id === d.chapterId), d.id);
  if (d.bars) assert.equal(d.bars.length, d.ema20.length);
  if (d.eventKind) {
    assert.ok(kinds.has(d.eventKind));
    assert.equal(d.chapterId, api.PA_EVENT_SCRIPTS[d.eventKind].chapterId);
  }
  if (d.options) assert.ok(d.options[d.correctIdx] && d.cutIdx < d.bars.length);
  if (d.targetBars) assert.ok(d.targetBars.every(j => j > 0 && j <= d.huntEndBar));
}
for (const m of movies) {
  assert.ok(blindDrills.some(d => d.coreId === m.coreId && d.chapterId === m.chapterId), m.id);
  const [a,,checkpoint,,end] = m.acts;
  const left = m.bars.slice(0, a.endBar);
  assert.equal(a.marks[0].p, Math.max(...left.map(b => b[1])));
  assert.equal(a.marks[1].p, Math.min(...left.map(b => b[2])));
  assert.ok(checkpoint.checkpoint.options[checkpoint.checkpoint.correctIdx]);
  assert.equal(end.endBar, m.bars.length);
  for (const act of m.acts) for (const mark of act.marks) {
    assert.ok((mark.i ?? mark.to) <= act.endBar, m.id);
  }
}
console.log('Training progress, calibration, chapter links and theater checkpoints passed.');

// Verify deterministic synthetic Order-Flow reveal reactions & all 80 pairs in OrderFlowPractice
{
  const preBars = Array.from({ length: 40 }, () => [100, 102, 98, 100]);
  preBars[39] = [101, 105, 99, 99.5];
  assert.ok(maxConfluence >= 3, 'Expected >= 3-factor confluence examples across classic markets');
  const anatomy = {
    primary: 'BULLS_TRAPPED',
    acceptable: ['BULLS_TRAPPED'],
    trappedZone: { fromBar: 39, pTop: 105, pBot: 101.5, label: '多头被套成本带', tone: 'bear', trappedSide: 1 },
    confluenceHeadline: '',
    confluenceCount: 1,
    defendingSide: -1,
    confluenceFactors: [],
    counterFactors: [],
    confluenceLines: [],
    brooksNote: '',
    liquidityNote: '',
    defaultLongStopBar: 40,
    defaultShortStopBar: 40,
  };
  const futBe = [...preBars, [99.5, 102.5, 99.5, 100.5], [100.5, 100.8, 97.5, 97.8], [97.8, 98.0, 97.0, 97.5], [97.5, 98.0, 97.0, 97.5], [97.5, 98.0, 97.0, 97.5]];
  const resBe = api.analyzeRevealReactions(futBe, 40, 5, 2.0, anatomy, 'SHORT', 105);
  assert.ok(resBe.breakevenTested);
  assert.ok(resBe.reactions.some(r => r.kind === 'BREAKEVEN_TEST'));
  assert.ok(resBe.reactions.some(r => r.kind === 'STOP_FUEL'));

  const futInv = [...preBars, [99.5, 105.5, 99.4, 105.2], [105.2, 106, 105, 105.8], [105.8, 106, 105, 105.8], [105.8, 106, 105, 105.8], [105.8, 106, 105, 105.8]];
  const resInv = api.analyzeRevealReactions(futInv, 40, 5, 2.0, anatomy, 'SHORT', 105);
  assert.ok(resInv.invalidated);
  assert.ok(resInv.reactions.some(r => r.kind === 'INVALIDATED'));
}

const contrastPairs = api.exercises(json('v4/contrast')).filter(e => e.pair);
assert.equal(contrastPairs.length, 80);
for (const ex of contrastPairs) {
  const drafts = ex.clips.map(c => {
    const a = api.analyzeContrastOrderFlow(c, ex.pair);
    assert.ok(a.confluenceHeadline.length > 0 && a.confluenceLines.length <= 2);
    for (const f of a.confluenceFactors) assert.ok(f.badge && f.title && f.detail);
    if (a.trappedZone) {
      assert.ok(a.trappedZone.pBot <= a.trappedZone.pTop);
      assert.ok(a.trappedZone.fromBar >= 1 && a.trappedZone.fromBar <= api.CUT);
    }
    return {
      diagnosis: a.primary,
      stance: a.primary === 'BALANCED_NO_TRAP' ? 'PASS' : 'FOLLOW',
      stopBar: api.findContrastStopBar(c, ex.pair.side),
    };
  });
  const round = api.toContrastRound(ex, drafts);
  assert.ok(round && api.validRound(ex, round), `toContrastRound valid for ${ex.id}`);
}
console.log('Order-flow blind game causality, reveal reactions and 80 contrast pairs passed.');

// Verify Phase 2.2 Causal Multi-Timeframe (forming 15m/1H/4H/1W/1M) & Continuous Trading-Day Invariants
{
  const mutateBundleAfter = (src, cut, wipeAtCutOhlc = false) => {
    const cl = structuredClone(src);
    const startWipe = wipeAtCutOhlc ? cut : cut + 1;
    for (const key of ['o', 'h', 'l', 'c']) {
      cl.bars[key].fill(-999, startWipe);
    }
    for (const key of ['ema20', 'ema200', 'atr', 'hCount', 'lCount', 'regime', 'alwaysIn']) {
      cl.bars[key].fill(-999, cut + 1);
    }
    cl.bars.t.fill(1e12, cut + 1);
    cl.events = cl.events.filter(e => e.confirmIdx <= cut);
    cl.magnets = cl.magnets
      .filter(m => m.startIdx <= cut)
      .map(m => ({ ...m, endIdx: cut }));
    if (cl.master) {
      cl.master.plans = (cl.master.plans ?? [])
        .filter(p => p.signalIdx <= cut)
        .map(p => {
          if (p.resolvedIdx !== undefined && p.resolvedIdx > cut) {
            const { resolvedIdx, filled, ...rest } = p;
            return rest;
          }
          return p;
        });
      cl.master.trades = cl.master.trades
        .filter(t => t.entryIdx <= cut)
        .map(t => {
          if (t.exitIdx > cut) {
            const { exitIdx, outcome, rMult, exitPx, exitBasis, reviewNote, targetReacted, ambiguous, ...rest } = t;
            return rest;
          }
          return t;
        });
      cl.master.skipped = cl.master.skipped.filter(sk => sk.signalIdx <= cut);
    }
    return cl;
  };

  let mtfChecks = 0;
  for (const { id } of api.MARKET_CATALOG) {
    const data = json('markets/' + id);
    const opts = api.getHtfOptionsForBundle(data.meta);
    assert.equal(opts.length, 2);
    assert.equal(api.resolveHtfTarget(data.meta, 'OFF'), null);
    assert.equal(api.resolveHtfTarget(data.meta, 'PRIMARY').code, opts[0].code);
    assert.equal(api.resolveHtfTarget(data.meta, 'SECONDARY').code, opts[1].code);

    const sessions = api.extractTradingSessions(data);
    if (id === 'spx_5m' || id === 'ndx_5m') {
      assert.equal(sessions.length, 45, `${id} expected 45 playable sessions`);
    }

    for (const target of opts) {
      const scanEnd = Math.min(data.meta.totalBars - 15, data.meta.warmupEndIdx + 160);
      const scanSeries = api.buildCausalHtfSeries(data, scanEnd, target, true);
      const midSlice = scanSeries.bars.filter(b => b.startBaseIdx >= data.meta.warmupEndIdx);
      const forming1 = midSlice.find(b => b.constituentCount >= 1 && b.endBaseIdx - b.startBaseIdx === 0 && target.ratioBars >= 2);
      const forming2 = midSlice.find(b => b.constituentCount >= 3 && b.startBaseIdx + 1 <= scanEnd);
      const closedBar = midSlice.find(b => b.constituentCount === target.ratioBars && b.endBaseIdx > data.meta.warmupEndIdx);

      const testIndices = new Set([Math.min(data.meta.totalBars - 10, data.meta.warmupEndIdx + 25)]);
      if (forming1) testIndices.add(forming1.startBaseIdx);
      if (forming2) testIndices.add(forming2.startBaseIdx + 1);
      if (closedBar) testIndices.add(closedBar.endBaseIdx);

      if (data.magnets.length > 0) {
        const firstPlayable = data.magnets.find(m => m.startIdx >= data.meta.warmupEndIdx);
        if (firstPlayable) {
          testIndices.add(firstPlayable.startIdx);
          const dayTrade = data.master?.trades?.find(t => t.signalIdx >= firstPlayable.startIdx && t.exitIdx <= firstPlayable.endIdx);
          if (dayTrade) testIndices.add(Math.min(firstPlayable.endIdx, dayTrade.exitIdx));
        }
      }

      for (const idx of testIndices) {
        const mut = mutateBundleAfter(data, idx, false);
        for (const settled of [false, true]) {
          assert.deepEqual(
            api.buildCausalHtfSeries(data, idx, target, settled),
            api.buildCausalHtfSeries(mut, idx, target, settled),
            `${id} ${target.code} buildCausalHtfSeries mismatch at ${idx} settled=${settled}`,
          );
          assert.deepEqual(
            api.analyzeHtfContext(data, idx, target, settled),
            api.analyzeHtfContext(mut, idx, target, settled),
            `${id} ${target.code} analyzeHtfContext mismatch at ${idx} settled=${settled}`,
          );
          assert.deepEqual(
            api.getCausalSessionContext(data, idx, settled),
            api.getCausalSessionContext(mut, idx, settled),
            `${id} ${target.code} getCausalSessionContext mismatch at ${idx} settled=${settled}`,
          );
          mtfChecks++;
        }

        // Forming bar checks
        if (forming1 && idx === forming1.startBaseIdx) {
          const sForm = api.buildCausalHtfSeries(data, idx, target, true);
          assert.equal(sForm.bars.at(-1).constituentCount, 1);
          assert.equal(sForm.bars.at(-1).isForming, true);
        }
        if (forming2 && idx === forming2.startBaseIdx + 1) {
          const sForm2 = api.buildCausalHtfSeries(data, idx, target, true);
          assert.equal(sForm2.bars.at(-1).constituentCount, 2);
          assert.equal(sForm2.bars.at(-1).isForming, true);
        }
        if (closedBar && idx === closedBar.endBaseIdx && data.meta.tfMinutes < 1440) {
          const sClosed = api.buildCausalHtfSeries(data, idx, target, true);
          assert.equal(sClosed.bars.at(-1).isForming, false);
          assert.equal(sClosed.bars.at(-1).isJustClosed, true);
        }

        // applyLiveTickToHtfSeries causal developing-bar + exact close agreement
        if (idx > data.meta.warmupEndIdx) {
          const mutAtIdx = mutateBundleAfter(data, idx - 1, false);
          const prevSeries = api.buildCausalHtfSeries(mutAtIdx, idx - 1, target, true);
          const openPx = data.bars.o[idx];
          const atrPrev = Math.max(1e-6, data.bars.atr[idx - 1]);
          const devTick = {
            o: openPx,
            h: openPx + atrPrev * 0.35,
            l: openPx - atrPrev * 0.25,
            c: openPx + atrPrev * 0.12,
            isDeveloping: true,
          };
          const liveSeries = api.applyLiveTickToHtfSeries(prevSeries, mutAtIdx, idx, target, devTick);
          const liveTop = liveSeries.bars.at(-1);
          assert.equal(liveTop.isForming, true);
          assert.equal(liveTop.hasLiveTick, true);
          assert.ok(liveTop.l <= liveTop.o && liveTop.o <= liveTop.h);
          assert.ok(liveTop.l <= liveTop.c && liveTop.c <= liveTop.h);

          const fullBefore = api.buildCausalHtfSeries(data, idx - 1, target, true);
          const settledTick = {
            o: data.bars.o[idx],
            h: data.bars.h[idx],
            l: data.bars.l[idx],
            c: data.bars.c[idx],
            isDeveloping: false,
          };
          const tickSettledSeries = api.applyLiveTickToHtfSeries(fullBefore, data, idx, target, settledTick);
          const expectedSettledSeries = api.buildCausalHtfSeries(data, idx, target, true);
          const gotLast = tickSettledSeries.bars.at(-1);
          const expLast = expectedSettledSeries.bars.at(-1);
          assert.equal(gotLast.o, expLast.o);
          assert.equal(gotLast.h, expLast.h);
          assert.equal(gotLast.l, expLast.l);
          assert.equal(gotLast.c, expLast.c);
          assert.equal(gotLast.constituentCount, expLast.constituentCount);
          assert.equal(gotLast.isForming, expLast.isForming);
          assert.ok(Math.abs(gotLast.ema20 - expLast.ema20) <= 1e-9);
          assert.ok(Math.abs(gotLast.atr14 - expLast.atr14) <= 1e-9);
        }
      }

      // Full-history RTH boundary guarantee on 5m bundles (never merge across overnight sessions)
      if (data.meta.tfMinutes === 5) {
        const fullSeries = api.buildCausalHtfSeries(data, data.meta.totalBars - 1, target, true);
        const firstDayStart = data.magnets[0].startIdx;
        for (const hb of fullSeries.bars) {
          assert.ok(
            data.bars.t[hb.endBaseIdx] - data.bars.t[hb.startBaseIdx] < target.bucketSec,
            `${id} ${target.code} HTF bar ${hb.htfIdx} crossed session boundary`,
          );
          if (target.code === '15m' && hb.startBaseIdx >= firstDayStart && !hb.isForming) {
            assert.equal(hb.constituentCount, 3, `${id} 15m bar ${hb.htfIdx} expected 3x5m`);
          }
          if (target.code === '1H') {
            assert.ok(hb.constituentCount >= 1 && hb.constituentCount <= 12);
          }
        }
      }
    }
  }
  console.log(`Causal multi-timeframe (HTF aggregation + live ticks + continuous sessions) passed (${mtfChecks} checks).`);
}

// Verify 39/39 Core Deep-Links across 10/10 bundles, Day-1 opening floor, concurrent runner visibility,
// importProgressJson sanitization, and 12/12 V4 medal unlockability without retired Blitz mode
{
  const allCores = json('vault/catalog').coreGroups.flatMap(g => g.cores.map(c => c.id));
  assert.equal(allCores.length, 39);
  let coreTargetHits = 0;
  let overlapChecked = 0;

  for (const { id } of api.MARKET_CATALOG) {
    const data = json('markets/' + id);
    const openBar = api.pickDefaultOpeningBar(data);
    assert.ok(openBar >= data.meta.warmupEndIdx && openBar < data.meta.totalBars, `${id} opening bar in range`);
    if (data.meta.tfMinutes < 1440 && data.magnets.length > 0) {
      const firstPlayable = data.magnets.find(m => m.endIdx >= data.meta.warmupEndIdx);
      if (firstPlayable) {
        assert.ok(openBar >= firstPlayable.startIdx, `${id} opening bar should not precede Day 1 session`);
      }
    }
    for (const coreId of allCores) {
      const hit = api.pickTargetedCoreBar(data, coreId, data.meta.warmupEndIdx);
      assert.ok(hit && hit.barIdx >= data.meta.warmupEndIdx && hit.barIdx < data.meta.totalBars, `${id} missing target for ${coreId}`);
      assert.ok(hit.event && hit.barIdx <= hit.event.confirmIdx && hit.event.confirmIdx - hit.barIdx <= 7, `${id} ${coreId} jump lead window`);
      if (hit.barIdx < hit.event.confirmIdx) {
        assert.ok(
          !api.getCausalFrameSnapshot(data, hit.barIdx, true, 6, true).visibleEvents.includes(hit.event),
          `${id} ${coreId} premature spoiler before confirmIdx`,
        );
      }
      assert.ok(
        api.getCausalFrameSnapshot(data, hit.event.confirmIdx, true, 6, true).visibleEvents.includes(hit.event),
        `${id} ${coreId} target event missing at confirmIdx`,
      );
      coreTargetHits++;
    }

    const trades = data.master?.trades ?? [];
    for (let a = 0; a < trades.length; a++) {
      for (let b = a + 1; b < trades.length; b++) {
        const ta = trades[a], tb = trades[b];
        if (tb.entryIdx > ta.entryIdx && tb.entryIdx < ta.exitIdx) {
          const snapBoth = api.getCausalFrameSnapshot(data, tb.entryIdx, true, 6, true);
          assert.ok(snapBoth.masterState.concurrentOpenCount >= 2, `${id} concurrentOpenCount at ${tb.entryIdx}`);
          if (tb.exitIdx + 1 < ta.exitIdx) {
            const snapAfterB = api.getCausalFrameSnapshot(data, tb.exitIdx + 1, true, 6, true);
            assert.equal(snapAfterB.masterState.activeTrade?.stage, 'OPEN', `${id} runner should stay OPEN after second trade closes`);
          }
          overlapChecked++;
        }
      }
    }
  }
  assert.equal(coreTargetHits, 390);
  assert.ok(overlapChecked > 0, 'Expected overlapping runner + scale-in trades across bundles');

  const dirtyImported = api.importProgressJson(JSON.stringify({
    version: 1,
    lastBundleId: 'eth_15m',
    theme: 'unknown-theme',
    unlockedRealm: 99,
  }));
  assert.ok(dirtyImported, 'importProgressJson should sanitize legacy backup payloads');
  assert.equal(dirtyImported.lastBundleId, 'btc_15m');
  assert.equal(dirtyImported.theme, api.createDefaultProgress().theme);
  assert.equal(dirtyImported.unlockedRealm, 1);
  assert.ok(Array.isArray(dirtyImported.bookmarks) && typeof dirtyImported.srsCards === 'object');
  const unknownBundleImported = api.importProgressJson(JSON.stringify({ version: 1, lastBundleId: 'removed_xyz' }));
  assert.equal(unknownBundleImported.lastBundleId, 'spx_5m');

  const v4ActiveProgress = {
    ...api.createDefaultProgress(),
    unlockedRealm: 6,
    totalBarsWatched: 2500,
    completedCaseIds: Array.from({ length: 35 }, (_, i) => `case_${i}`),
    masteredCardIds: Array.from({ length: 40 }, (_, i) => `card_${i}`),
    completedKChartIds: Array.from({ length: 12 }, (_, i) => `ep_${i}`),
    readUnitIds: Array.from({ length: 25 }, (_, i) => `v1-${String(i + 1).padStart(2, '0')}`),
    forwardReadings: Array.from({ length: 20 }, (_, i) => ({
      context: '趋势延续',
      prediction: '上移',
      action: '等突破',
      confidence: 60,
      market: 'spx_5m',
      timestamp: 1700000000 + i * 300,
      actual: '上移',
      madeAt: i + 1,
    })),
    contrastRounds: Array.from({ length: 15 }, (_, i) => ({
      id: `pair_${i}`,
      at: i + 1,
      plans: [],
    })),
  };
  assert.equal(v4ActiveProgress.blitzStats.rounds, 0);
  assert.equal(api.PA_MEDALS.length, 12);
  for (const medal of api.PA_MEDALS) {
    assert.equal(medal.check(v4ActiveProgress).unlocked, true, `Medal ${medal.id} (${medal.title}) must be unlockable in V4`);
  }
  console.log(`Deep-link matrix (${coreTargetHits}/390), runner ledger (${overlapChecked} overlaps), backup sanitizer, and 12/12 V4 medals passed.`);
}

// Verify Phase 2 Passive Observation Engines:
// 1) Causal 3-line barReadingEngine prefix invariance
// 2) Dual-path shadowReviewEngine prefix invariance & zero premature leak
// 3) Concise master.barPlans schema integrity across all 10 classic markets
{
  const cloneAndMutateFuture = (src, cut) => {
    const cl = structuredClone(src);
    for (const key of ['o', 'h', 'l', 'c', 'ema20', 'ema200', 'atr', 'hCount', 'lCount', 'regime', 'alwaysIn']) {
      cl.bars[key].fill(-999, cut + 1);
    }
    cl.bars.t.fill(1e12, cut + 1);
    cl.events = cl.events.filter(e => e.confirmIdx <= cut);
    if (cl.master) {
      cl.master.trades = cl.master.trades
        .filter(t => t.entryIdx <= cut)
        .map(t => {
          if (t.exitIdx > cut) {
            const { exitIdx, outcome, rMult, exitPx, exitBasis, reviewNote, targetReacted, ambiguous, ...rest } = t;
            return rest;
          }
          return t;
        });
    }
    return cl;
  };

  let barPlanBars = 0;
  let barPlanRejections = 0;
  let totalShadowReviews = 0;
  let readingPrefixChecks = 0;
  let shadowPrefixChecks = 0;

  for (const { id } of api.MARKET_CATALOG) {
    const data = json('markets/' + id);
    const total = data.meta.totalBars;
    const warm = data.meta.warmupEndIdx;

    // 1. barPlans schema & bounds checks
    const bp = data.master?.barPlans;
    assert.ok(bp && typeof bp === 'object', `${id} expected master.barPlans`);
    const bpKeys = Object.keys(bp);
    assert.ok(bpKeys.length > 0, `${id} expected non-empty master.barPlans`);
    barPlanBars += bpKeys.length;
    for (const k of bpKeys) {
      const idx = Number(k);
      assert.ok(Number.isInteger(idx) && idx >= 0 && idx < total, `${id} invalid barPlans key ${k}`);
      const entry = bp[k];
      assert.equal(typeof entry.blocked, 'boolean');
      assert.ok(Array.isArray(entry.items) && entry.items.length <= 3);
      assert.ok(Array.isArray(entry.rejected) && entry.rejected.length <= 3);
      for (const opt of entry.items) {
        assert.ok(opt.label && (opt.side === 1 || opt.side === -1));
        assert.ok(['STOP', 'LIMIT', 'DIRECT_CLOSE'].includes(opt.style));
        assert.ok(['SCALP', 'SWING'].includes(opt.horizon));
        assert.ok(['SELECTED', 'ALT'].includes(opt.status));
        assert.ok(opt.rr > 0);
      }
      for (const rej of entry.rejected) {
        assert.ok(rej.label && rej.reason && rej.detail);
        barPlanRejections++;
      }
    }

    // 2. barReadingEngine strict prefix invariance
    const sampleCuts = [
      Math.min(total - 5, warm + 20),
      Math.min(total - 5, Math.floor((warm + total) / 2)),
      Math.max(warm, total - 15),
    ];
    for (const cut of sampleCuts) {
      const mut = cloneAndMutateFuture(data, cut);
      assert.deepEqual(
        api.computeCausalBarReadings(data, cut),
        api.computeCausalBarReadings(mut, cut),
        `${id} computeCausalBarReadings leaked future at ${cut}`,
      );
      const liveOrig = api.getLiveBarReadingView(data, cut);
      const liveMut = api.getLiveBarReadingView(mut, cut);
      assert.deepEqual(liveOrig, liveMut, `${id} getLiveBarReadingView leaked future at ${cut}`);
      assert.ok(liveOrig.verifyText.length > 0 && liveOrig.expectText.length > 0 && liveOrig.invalidText.length > 0);
      assert.ok(liveOrig.tape.length >= 1 && liveOrig.tape.length <= 12);
      readingPrefixChecks++;
    }

    // 3. shadowReviewEngine zero-leak & prefix invariance
    const shadowMap = api.buildShadowExitComparisons(data);
    let checkedForMarket = 0;
    for (const [settledIdx, list] of shadowMap.entries()) {
      for (const rev of list) {
        totalShadowReviews++;
        assert.equal(rev.settledIdx, settledIdx);
        assert.equal(rev.settledIdx, Math.max(rev.managedExitIdx, rev.fixedExitIdx));
        assert.ok(Math.abs(rev.deltaR) >= 0.05);
        assert.ok(rev.summary.length > 0);
        // Must NEVER be visible even 1 bar before settledIdx
        if (settledIdx > 0) {
          const beforeList = api.getVisibleShadowReviews(data, settledIdx - 1, 6);
          assert.ok(
            !beforeList.some(x => x.tradeId === rev.tradeId),
            `${id} shadow review for trade #${rev.tradeId} leaked at ${settledIdx - 1} before settledIdx=${settledIdx}`,
          );
        }
        // Must be visible at settledIdx
        const atList = api.getVisibleShadowReviews(data, settledIdx, 6);
        assert.ok(
          atList.some(x => x.tradeId === rev.tradeId),
          `${id} shadow review for trade #${rev.tradeId} missing at settledIdx=${settledIdx}`,
        );
        // Prefix invariance check on first 3 comparisons per market
        if (checkedForMarket < 3) {
          const mutAt = cloneAndMutateFuture(data, settledIdx);
          assert.deepEqual(
            api.getVisibleShadowReviews(data, settledIdx, 6),
            api.getVisibleShadowReviews(mutAt, settledIdx, 6),
            `${id} shadow review prefix invariance failed at ${settledIdx}`,
          );
          if (settledIdx > 0) {
            const mutBefore = cloneAndMutateFuture(data, settledIdx - 1);
            assert.deepEqual(
              api.getVisibleShadowReviews(data, settledIdx - 1, 6),
              api.getVisibleShadowReviews(mutBefore, settledIdx - 1, 6),
              `${id} shadow review pre-settle prefix invariance failed at ${settledIdx - 1}`,
            );
          }
          checkedForMarket++;
          shadowPrefixChecks++;
        }
      }
    }
  }

  assert.ok(totalShadowReviews >= 100, `Expected >= 100 shadow exit comparisons across 10 markets, got ${totalShadowReviews}`);
  assert.ok(barPlanRejections >= 100, `Expected >= 100 structural rejections recorded in barPlans, got ${barPlanRejections}`);
  console.log(
    `Causal passive observation passed (${readingPrefixChecks} reading prefix checks, ${totalShadowReviews} shadow reviews / ${shadowPrefixChecks} prefix checks, ${barPlanBars} barPlan bars / ${barPlanRejections} rejections).`,
  );
}
