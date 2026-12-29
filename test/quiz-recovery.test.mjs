import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parse} from 'yaml';
import {documentedRole} from '../src/lib/buying-fit.ts';
import {dockFit,priceCheckLink,priceCheckOnly,setupChoice} from '../src/lib/quiz-recovery.ts';
import {selectRecommendationResult, matchesQuizSpace,fitGaps, GOAL_QUIZ_OPTIONS, ECOSYSTEM_QUIZ_OPTIONS,
  BUDGET_QUIZ_OPTIONS,INSTALLATION_QUIZ_OPTIONS} from '../src/lib/quiz-recommend.ts';

const now=new Date('2026-12-28T08:00:00Z');
const root=new URL('../src/content/products/',import.meta.url);
const products=readdirSync(root).filter(f=>f.endsWith('.yaml')).map(f=>parse(readFileSync(new URL(f,root),'utf8')))
  .map(p=>({...p,amazonUrl:p.affiliateUrl}));
const vacuums=products.filter(p=>p.category==='robot-vacuum');
const state={goal:'cleaning',installation:'plug-and-play',ecosystem:'open',budget:'under150',extra:'open'};

test('camera display and Nest Hub functions require the exact documented US identity',()=>{
  const cam=products.find(p=>p.slug==='tapo-c120-security-camera');
  const hub=products.find(p=>p.slug==='google-nest-hub-2nd-gen');
  assert.match(documentedRole(cam,'alexa').setup,/2738/);
  assert.match(documentedRole(cam,'google').setup,/4730/);
  assert.match(documentedRole(hub,'google').source,/nest_hub_2nd_gen/);
  assert.ok(!documentedRole(hub,'alexa'));
  for(const p of [cam,hub]){
    for(const key of ['apple','smartthings'])assert.ok(!documentedRole(p,key));
    for(const change of [{model:'Another model'},{asin:'B000000000'},{compatibilityVerificationEnabled:true}])
      assert.ok(!documentedRole({...p,...change},'google'));
  }
});

test('offer only dock setup for cleaning, never a silent switch to wiring or an open budget',()=>{
  const s=Object.freeze({...state});
  const pick=setupChoice(s,vacuums,now);
  assert.equal(pick.installation,'light-setup');
  assert.ok(pick.dock);
  assert.equal(pick.confirmed,false);
  assert.equal(pick.options.length,2);
  assert.equal(selectRecommendationResult(s,vacuums,4,now).recommendations.length,0);
  assert.equal(setupChoice({...state,budget:'open'},vacuums,now).confirmed,true);
  assert.equal(setupChoice({...s,ecosystem:'apple'},vacuums,now),null);
  assert.equal(setupChoice(s,[],now),null);
  assert.equal(setupChoice({...s,installation:'light-setup'},vacuums,now),null);
  const robot=vacuums.find(p=>p.slug==='roborock-q5-plus');
  assert.equal(dockFit(robot,now).front,'4.9 ft');
  assert.equal(dockFit({...robot,asin:'B000000000'},now),undefined);
  assert.equal(dockFit({...robot,installation:{...robot.installation,sources:[]}},now),undefined);
});

test('unverified prices can be checked only for an otherwise matching exact model',()=>{
  const s={...state,installation:'light-setup'};
  const robot=vacuums[0];
  const offer={slug:robot.slug,brand:robot.brand,model:robot.model,price:190,currency:'USD',observedAt:'2026-12-28T07:59:00Z',validUntil:'2026-12-28T08:30:00Z'};
  assert.equal(priceCheckLink(robot,s,now),robot.affiliateUrl);
  for(const p of [{amazonUrl:robot.affiliateUrl+'x'},{asin:'B012345678'},{catalogActive:false},{installation:null},{retailerOffer:offer},{retailerOffer:{...offer,price:44}}]){
    assert.equal(priceCheckLink({...robot,...p},s,now),null);
  }
  for(const change of [{ecosystem:'apple'},{budget:'open'},{goal:'security'},{installation:'plug-and-play'},{extra:''}]){
    assert.equal(priceCheckLink(robot,{...s,...change},now),null);
  }
  assert.equal(priceCheckLink({...robot,retailerOffer:offer},s,new Date('2026-12-28T08:30:01Z')),robot.affiliateUrl);
});

test('all 225 basic answer sets respect price, setup and ecosystem conditions',()=>{
  let cases=0,checked=0,offers=0;
  for(const {id:goal} of GOAL_QUIZ_OPTIONS)for(const {id:ecosystem} of ECOSYSTEM_QUIZ_OPTIONS)
    for(const {id:budget} of BUDGET_QUIZ_OPTIONS)for(const {id:installation} of INSTALLATION_QUIZ_OPTIONS){
      cases++;
      const answers={goal,ecosystem,budget,installation,extra:'open'};
      const pool=products.filter(p=>matchesQuizSpace(p,goal,''));
      const base=selectRecommendationResult(answers,pool,4,now);
      const choice=setupChoice(answers,pool,now);
      const price=base.pending.filter(p=>priceCheckOnly(p,answers,now));
      if(price.length || base.recommendations.length)assert.equal(choice,null);
      if(choice){
        offers++;
        for(const product of choice.options){
          assert.deepEqual(fitGaps(product,{...answers,installation:choice.installation},now),{missing:choice.confirmed?[]:['current price'],conflicts:[]});
          assert.ok(base.excluded.includes(product));
        }
      }
      for(const p of price){
        checked++;
        assert.deepEqual(fitGaps(p,answers,now),{missing:['current price'],conflicts:[]});
        assert.ok(!base.recommendations.includes(p));
      }
    }
  assert.equal(cases,225);
  assert.ok(checked>0 && offers>0);
});
