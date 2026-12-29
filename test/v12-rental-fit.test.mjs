import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from 'yaml';
import {dockFit,measureDock} from '../src/lib/dock-fit.ts';
import {rentalFit} from '../src/lib/rental-fit.ts';
import {matchesTask, catalogDecision, rentalGoal} from '../src/lib/catalog-filter.js';
import {matchesQuizSpace,selectRecommendationResult, fitGaps} from '../src/lib/quiz-recommend.ts';
import {priceCheckOnly,priceCheckLink,setupChoice,alternativePath} from '../src/lib/quiz-recovery.ts';

const at=new Date('2026-12-28T06:30:00Z');
const folder=new URL('../src/content/products/',import.meta.url);
const all=readdirSync(folder).filter(file=>file.endsWith('.yaml')).map(f=>parse(readFileSync(new URL(f,folder),'utf8'))).map(p=>({...p,amazonUrl:p.affiliateUrl}));
const guided=all.filter(p=>p.installation.assessment!=='plug-and-play' && rentalFit(p,at));
const get=slug=>all.find(p=>p.slug===slug);
const tapo='tapo-c120-security-camera', hue='philips-hue-white-color-starter-kit', q5='roborock-q5-plus', j7='irobot-roomba-j7-plus';

test('the rental exception needs an exact model, allowed installation and cited manual',()=>{
  assert.deepEqual(guided.map(p=>p.slug).sort(),[tapo,hue,q5,j7].sort());
  for(const p of guided) {
    const fit=rentalFit(p,at);
    assert.ok(fit.tip.length>25);
    for(const patch of [{brand:'Other'},{asin:'B012345678'},{model:'replacement'},{category:'smart-lock'},{catalogActive:false},
      {compatibilityVerificationEnabled:true},{installation:{...p.installation,assessment:'advanced'}},
      {installation:{...p.installation,sources:[{label:'General',url:'https://example.org/manual',accessedAt:'2026-09-01'}]}}]){
      assert.equal(rentalFit({...p,...patch},at),undefined);
    }
    assert.equal(rentalFit(p,new Date('2020-01-01Z')),undefined);
    const product={category:p.category,installation:'light-setup',rental:fit.kind};
    assert.deepEqual(catalogDecision({product},{task:'rental'}),[]);
    assert.equal(catalogDecision({product},{task:'rental',installation:'plug-and-play'}),null);
    assert.equal(matchesTask({installation:'light-setup'},'rental'),false);
    assert.equal(matchesTask({installation:'plug-and-play'},'rental'),false);
    assert.ok(matchesQuizSpace(p,rentalGoal(p.category),'rental',at));
  }
  assert.equal(rentalFit(get('august-wifi-smart-lock'),at),undefined);
  assert.equal(rentalFit(get('govee-rgbic-led-strip-lights'),at),undefined);
});

test('dock measurements round up and reject incomplete, invalid or insufficient clearances',()=>{
  const q=dockFit(get(q5),at).inches,j=dockFit(get(j7),at).inches;
  assert.deepEqual(q,{front:60,side:20,above:40});
  assert.deepEqual(j,{front:48,side:20,above:12});
  const compare=(target,front,side,above)=>measureDock(target,{front,side,above});
  for(const bad of ['', ' ', '-1','NaN','2e6','-','39 in','0x50','Infinity']){
    assert.deepEqual(compare(q,bad,'20','40'),{missing:['front'],short:[],met:false});
  }
  assert.deepEqual(compare(q,'0','0','0').short,['front','side','above']);
  assert.equal(compare(q,'60','20','40').met,true);
  assert.equal(compare(q,'59.9','20','40').met,false);
  assert.equal(compare(j,'48','20','12').met,true);
  assert.equal(compare(j,'48','19.9','12').met,false);
  assert.equal(compare(j,'48','20','11.9').met,false);
});

test('225 rental states keep the selected system and accept only documented, removable placements',()=>{
  const modes={exact:0,price:0,setup:0,both:0,alternative:0,unmatched:0};
  for(const goal of ['comfort','energy','security','cleaning','entertainment'])
  for(const ecosystem of ['open','alexa','google','apple','smartthings'])
  for(const budget of ['open','under50','under150'])
  for(const installation of ['plug-and-play','light-setup','advanced']){
    const state=Object.freeze({goal,ecosystem,budget,installation,extra:'open'});
    const space='rental';
    const poolFor=room=>all.filter(p=>matchesQuizSpace(p,goal,room,at));
    const result=selectRecommendationResult(state,all,4,at,space);
    const pool=poolFor(space);
    assert.deepEqual(result,selectRecommendationResult(state,pool,4,at,space));
    const checks=result.pending.filter(p=>priceCheckOnly(p,state,at));
    const change=setupChoice(state,pool,at,space);
    const alt=alternativePath(state,space,poolFor,at);
    if(!result.recommendations.length && !checks.length && !change){
      assert.ok(['apple','smartthings'].includes(ecosystem));
      if(goal==='entertainment'){assert.equal(alt,null);modes.unmatched++;continue}
      assert.equal(alt.kind,goal==='security'?'camera':'vacuum');
      assert.deepEqual(alt.answers,{...state,ecosystem:'open'});
      assert.equal(alt.space,space);
      assert.equal(result.recommendations.length,0);
      modes.alternative++;continue;
    }
    assert.equal(alt,null);
    const next=change?{...state,installation:change.installation}:state;
    const rows=change?.options??(checks.length?checks:result.recommendations);
    if(change){
      assert.equal(installation,'plug-and-play');
      assert.equal(change.installation,'light-setup');
      assert.equal(result.recommendations.length+checks.length,0);
      assert.ok(change.options.every(p=>fitGaps(p,state,at).conflicts.includes('more installation work')));
    }
    const priceOnly=budget!=='open';
    modes[change?(priceOnly?'both':'setup'):(priceOnly?'price':'exact')]++;
    for(const p of rows){
      assert.ok(rentalFit(p,at));
      assert.deepEqual(fitGaps(p,next,at),{missing:priceOnly?['current price']:[],conflicts:[]});
      if(goal==='security')assert.equal(p.slug,tapo);
      if(goal==='entertainment')assert.ok(['smart-speaker','smart-display'].includes(p.category));
      if(priceOnly)assert.equal(priceCheckLink(p,next,at),p.amazonUrl);
    }
  }
  assert.equal(modes.unmatched,18);
  assert.equal(modes.alternative,36);
  assert.equal(Object.values(modes).reduce((a,b)=>a+b),225);
});

test('a known high price or revoked camera evidence cannot produce a rental fallback',()=>{
  const state={goal:'security',budget:'under50',installation:'advanced',extra:'open',ecosystem:'apple'};
  const camera=get(tapo);
  const retailerOffer={slug:tapo,brand:camera.brand,model:camera.model,currency:'USD',price:80,observedAt:'2026-12-28T06:00:00Z',validUntil:'2026-12-28T07:00:00Z'};
  for(const patch of [{retailerOffer},{catalogActive:false},{compatibilityVerificationEnabled:true},{asin:'B012345678'}]){
    assert.equal(alternativePath(state,'rental',()=>[{...camera,...patch}],at),null);
  }
});
