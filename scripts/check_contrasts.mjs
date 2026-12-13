import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const compiled = await build({
  stdin:{ contents: 'export * from "./src/engine/contrastPractice.ts";export * from "./src/engine/progressStore.ts";export * from "./src/engine/contrastTerms.ts";',
    resolveDir:process.cwd(),loader:'ts' }, bundle:true,write:false,platform:'node',format:'esm',
});
const api = await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
const read = name => JSON.parse(readFileSync('public/data/v4/'+name+'.json','utf8'));
const deck = read('contrast');
const { CUT, STEPS, WEEK, facts, evaluate, exercises, eligible, validPlan, validRound, summarize, recordContrast } = api;
// The same saved keys are read differently for long and short plans.
assert.equal(api.tradeTerms(1).first, '第一阻力位');
assert.equal(api.tradeTerms(-1).first, '第一支撑位');
assert.equal(api.tradeTerms(1).confirmation, api.tradeTerms(-1).invalid);
assert.equal(api.tradeTerms(-1).confirmation, api.tradeTerms(1).invalid);
assert.equal(api.exitLabel('收破锚点', 1), '跌破 #32 低点');
assert.equal(api.exitLabel('收破锚点', -1), '站上 #32 高点');
assert.equal(api.pathLabel['保护'], '触及止损');
assert.equal(api.actionLabel['按计划做'], '直接入场');
const items = exercises(deck);
const clips = items.flatMap(e=>e.clips);
const ids = clips.map(c=>c.id).sort();
assert.equal(new Set(ids).size,200);
assert.equal(deck.pairs.length,80);
assert.equal(deck.transfer.length,2);
const basePlan = { regime:'V',reason:api.reasons[2],side:1,goal:2,stop:1,barrier:0,
  decision:api.decisions[0],thesis:api.invalidations[0],probability:70 };
const template = {bars:Array.from({length:CUT},()=>[100,105,95,100]),ema:Array(CUT).fill(100),dp:0};
const simulate = (rows,patch={})=>evaluate({...template,bars:template.bars.concat(rows,...Array(STEPS-rows.length).fill([[100,101,99,100]]))},{...basePlan,...patch});
assert.equal(simulate([[100,110,95,100]]).path.state,'次序不明');
assert.equal(simulate([[110,111,93,99]]).path.state,'目标');
assert.equal(simulate([[94,111,93,108]]).path.state,'保护');
assert.equal(simulate([[100,110,90,100]]).brier,null);
assert.equal(simulate([[100,105,90,94]],{side:-1}).path.state,'次序不明');
assert.equal(simulate([[100,104,90,94]],{side:-1}).path.state,'目标');
assert.equal(simulate([]).path.state,'到期');
assert.equal(simulate([],{thesis:'两根无跟进'}).path.step,2);
assert.equal(simulate([[100,103,98,99],[99,102,97,98]],{thesis:'两收逆向'}).path.state,'前提失效');
assert.equal(simulate([[100,102,95,96],[96,110,96,109]]).recovered,true);
assert.equal(simulate([[100,110,99,109]]).wait,null);
assert.equal(simulate([[100,109,99,108]]).wait.remaining,2/13);
assert.equal(simulate([[100,101,96,98],[98,101,97,99],[99,108,99,106]]).wait,null);
assert(!validPlan(template,{...basePlan,stop:33}));
assert(!validPlan(template,{...basePlan,barrier:-1}));
assert(!validPlan(template,basePlan,-1));

const names = {H2_L2_PB:['H2','L2'], WEDGE_THREE_PUSH:['WB','WT'], BREAKOUT_FT_OK:['BU','BD'],FAILED_BREAKOUT_TRAP:['FD','FU']};
const tally = {};
for(const key of Object.keys(names)){
  const list = deck.pairs.filter(p=>p.kind===key);
  assert.equal(list.length,20);
  const stats = {missingStart:0,forward:0,against:0,neither:0,ambiguous:0};
  for(const {side,cases} of list){
    assert.equal(cases.length,2);
    assert.equal(cases[0].symbol,cases[1].symbol);
    const [a,b] = cases.map(facts);
    assert(Math.abs(a.location-b.location)/100+Math.abs(a.above-b.above)/24 >= .25);
    for(const c of cases){
      if (c.points) {
        const extra = c.lead?.bars.length ?? 0;
        assert(c.points[0]+extra>=1);
        if (c.lead) {
          const {times,requires} = c.lead;
          assert.equal(times.length,extra);
          assert.equal(c.lead.ema.length,extra);
          assert(times.every((v,i)=>v<c.t-(CUT-1)*300 && (!i||v>times[i-1])));
          const overlap = clips.filter(x=>x.symbol===c.symbol && times.some(v=>v>x.t && v<=x.t+STEPS*300));
          assert.deepEqual(overlap.map(x=>x.id).sort(),[...requires].sort());
          assert.equal(api.canExpand(c,new Set()), !overlap.length);
          assert(api.canExpand(c,new Set(requires)));
        }
        if(c.points[0]<1) stats.missingStart++;
        assert.equal(c.points.at(-1)+c.lag,CUT);
        if(key==='H2_L2_PB') for(const j of c.points){
          assert(j>1);
          assert((api.level(c,j,side)-api.level(c,j-1,side))*side>0);
        }
      } else assert(Number.isInteger(c.boundary));
      const stop = c.bars.findIndex((_,i)=>eligible(c,-side,i+1))+1;
      const s = evaluate(c,{...basePlan,side,stop}).standard.state;
      stats[{目标:'forward',保护:'against',到期:'neither',次序不明:'ambiguous'}[s]]++;
    }
  }
  tally[key]=stats;
}

for(const sym of Object.keys(api.instruments)){
  const sorted = clips.filter(c=>c.symbol===sym).sort((a,b)=>a.t-b.t);
  assert.equal(sorted.length,50);
  sorted.slice(1).forEach((c,i)=>assert(c.t-sorted[i].t >= (CUT+STEPS)*300));
  for(const [j,pool] of deck.transfer.entries()){
    const batch = pool.filter(c=>c.symbol===sym);
    assert.equal(batch.length,5);
    assert.deepEqual(batch.sort((a,b)=>a.t-b.t),sorted.slice(40+j*5,45+j*5));
  }
  for(const k of Object.keys(names)) assert.equal(deck.pairs.filter(p=>p.kind===k&&p.cases[0].symbol===sym).length,5);
}
for(const c of clips){
  assert.equal(c.bars.length,CUT+STEPS); assert.equal(c.ema.length,CUT+STEPS);
  assert(facts(c).atr>0);
  for(const [o,h,l,z] of c.bars) {
    assert([o,h,l,z].every(Number.isInteger));
    assert(h>=Math.max(o,z)&&l<=Math.min(o,z));
  }
  for(const side of [1,-1]){
    const stop = c.bars.findIndex((_,i)=>eligible(c,-side,i+1))+1;
    if(!stop) continue;
    const p = {...basePlan,side,stop,barrier:api.pivot(c,side)};
    const g = evaluate(c,p);
    assert(g.risk>0 && (g.room===null || g.room>0));
    assert(g.wait===null || (g.wait.remaining>0 && g.wait.remaining<p.goal));
    for(let n=0;n<=STEPS;n++){
      const truncated = {...c,bars:c.bars.slice(0,CUT+n),ema:c.ema.slice(0,CUT+n)};
      assert.deepEqual(evaluate(c,p,n),evaluate(truncated,p,n));
      if(n<STEPS) assert.equal(evaluate(c,p,n).brier,null);
    }
  }
}

const e = items[0];
const r = {id:e.id,at:10,plans:e.clips.map(c=>({...basePlan,side:e.pair.side,stop:c.bars.findIndex((_,i)=>eligible(c,-e.pair.side,i+1))+1}))};
assert(validRound(e,r));
assert(!validRound(e,{...r,plans:[r.plans[0]]}));
const once = recordContrast(api.createDefaultProgress(),r);
assert.equal(recordContrast(once,r),once);
assert.equal(recordContrast(once,{...r,retry:true,at:r.at+WEEK-1}),once);
const twice = recordContrast(once,{...r,retry:true,at:r.at+WEEK});
assert.equal(twice.contrastRounds.length,2);
assert.equal(recordContrast(twice,{...r,retry:true,at:r.at+WEEK*2}),twice);
assert.deepEqual(summarize(items,once.contrastRounds),summarize(items,twice.contrastRounds));
assert.equal(summarize(items,twice.contrastRounds).count,2);
const mixed = items.find(item => item.pair && item.clips.every((c,i) => {
  const stop = c.bars.findIndex((_,j)=>eligible(c,-item.pair.side,j+1))+1;
  return evaluate(c,{...basePlan,side:item.pair.side,stop}).standard.state === (i===0?'目标':'保护');
}));
const attempt = {id:mixed.id,at:1,plans:mixed.clips.map(c=>({...basePlan,side:mixed.pair.side,
  stop:c.bars.findIndex((_,j)=>eligible(c,-mixed.pair.side,j+1))+1}))};
assert.equal(api.discrimination(items,[attempt]).tied,1);
attempt.plans[1].probability=30;
assert.equal(api.discrimination(items,[attempt]).better,1);
attempt.plans[0].probability=30;
attempt.plans[1].probability=70;
assert.deepEqual(api.discrimination(items,[attempt]).examples,[mixed]);
assert(api.failureIndex(mixed,attempt)>=0);
console.log('Contrast: 80 pairs, 2 x 20 unprompted cases, price levels, blind prefixes, path timing and progress OK');
if(process.argv.includes('--report')){
  console.table(tally);
}
