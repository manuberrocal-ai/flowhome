import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync, readdirSync} from 'node:fs';
import {parse} from 'yaml';
import {documentedRole} from '../src/lib/buying-fit.ts';
import {acceptsQuizSpace,matchesQuizSpace,selectRecommendationResult,fitGaps,GOAL_QUIZ_OPTIONS,
  ECOSYSTEM_QUIZ_OPTIONS,BUDGET_QUIZ_OPTIONS,INSTALLATION_QUIZ_OPTIONS} from '../src/lib/quiz-recommend.ts';
import {alternativePath, priceCheckOnly, priceCheckLink, setupChoice} from '../src/lib/quiz-recovery.ts';
import {matchesCatalogQuery} from '../src/lib/catalog-filter.js';

const at=new Date('2026-12-28T06:00:00Z');
const root=new URL('../src/content/products/',import.meta.url);
const products=readdirSync(root).filter(p=>p.endsWith('.yaml')).map(p=>parse(readFileSync(new URL(p,root),'utf8')))
  .map(p=>({...p,amazonUrl:p.affiliateUrl}));
const hue='philips-hue-white-color-starter-kit', august='august-wifi-smart-lock', tilt='switchbot-blind-tilt';
const get=slug=>products.find(p=>p.slug===slug);
const scope=(state,list=products)=>space=>list.filter(p=>matchesQuizSpace(p,state.goal,space));

test('exact US models have a scoped source for each supported action, never a generic Apple or Matter match',()=>{
  for(const [slug,host,systems] of [[hue,'www.philips-hue.com',['apple','alexa','google','smartthings']],
    [august,'august.com',['apple','alexa','google','smartthings']],[tilt,'support.switch-bot.com',['alexa','google','apple']]]){
    const p=get(slug);
    assert.deepEqual(documentedRole(p).systems.split(' ').sort(),[...systems].sort());
    for(const system of systems){
      const role=documentedRole(p,system);
      assert.equal(new URL(role.source).hostname,host);
      assert.ok(role.function.length>40);
      for(const key of ['model','brand','asin','slug','category']) assert.equal(documentedRole({...p,[key]:'other'},system),undefined);
      assert.equal(documentedRole({...p,compatibilityVerificationEnabled:true},system),undefined);
    }
    for(const system of ['open','unknown','toString'])assert.equal(documentedRole(p,system),undefined);
  }
  assert.match(documentedRole(get(august),'smartthings').function,/routines/i);
  assert.match(documentedRole(get(hue),'apple').function,/Hue Bridge/);
  assert.match(documentedRole(get(tilt),'apple').function,/downward only.*Hub 2.*controller/);
  assert.equal(documentedRole(get(tilt),'smartthings'),undefined);
  const blind={...get(tilt),systems:documentedRole(get(tilt)).systems};
  assert.ok(matchesCatalogQuery(blind,'Apple Home blinds'));
  assert.ok(!matchesCatalogQuery(blind,'HomeKit blinds'));
});

test('optional movie lighting requires a deliberate room selection and never replaces a speaker',()=>{
  const state=Object.freeze({goal:'entertainment',ecosystem:'apple',installation:'plug-and-play',budget:'under50',extra:'privacy'});
  const pool=scope(state);
  assert.ok(!pool('').some(p=>p.slug===hue));
  assert.deepEqual(pool('movie').map(p=>p.slug),[hue]);
  assert.equal(acceptsQuizSpace('security','movie'),false);
  const option=alternativePath(state,'',pool,at);
  assert.equal(option.kind,'movie');
  assert.deepEqual(option.answers,state);
  assert.equal(option.space,'movie');
  assert.equal(alternativePath(state,'rental',pool,at),null);
  assert.equal(alternativePath(state,'echo',pool,at),null);
  assert.equal(alternativePath(state,'',scope(state,products.filter(p=>p.slug!==hue)),at),null);
  assert.equal(alternativePath(state,'',scope(state,products.map(p=>({...p,compatibilityVerificationEnabled:true}))),at),null);
  const fit=setupChoice(state,pool('movie'),at);
  assert.equal(fit.installation,'light-setup');
  assert.equal(fit.confirmed,false);
  assert.equal(priceCheckLink(get(hue),state,at),null);
  assert.equal(priceCheckLink(get(hue),{...state,installation:fit.installation},at),get(hue).affiliateUrl);
});

test('changing vacuum platform is opt-in and cannot hide a high price or bypass the dock check',()=>{
  const state=Object.freeze({goal:'cleaning',ecosystem:'smartthings',installation:'plug-and-play',budget:'under150',extra:'open'});
  const pool=scope(state);
  const plan=alternativePath(state,'',pool,at);
  assert.deepEqual(plan.answers,{...state,ecosystem:'open'});
  assert.equal(plan.space,'');
  assert.equal(setupChoice(plan.answers,pool(''),at).dock,true);
  const rental=alternativePath(state,'rental',pool,at);
  assert.equal(rental.kind,'vacuum');
  assert.equal(rental.space,'rental');
  assert.deepEqual(rental.answers,{...state,ecosystem:'open'});
  assert.equal(setupChoice(rental.answers,pool('rental'),at,'rental').dock,true);
  assert.equal(alternativePath(state,'rental',scope(state,[]),at),null);
  const expensive=products.map(p=>({...p,retailerOffer:{slug:p.slug,model:p.model,brand:p.brand,price:250,currency:'USD',
    observedAt:'2026-12-28T05:30:00Z',validUntil:'2026-12-28T07:00:00Z'}}));
  assert.equal(alternativePath(state,'',scope(state,expensive),at),null);
  assert.equal(alternativePath({...state,ecosystem:'alexa'},'',scope(state,expensive),at),null);
});

test('all 225 starting combinations keep price, setup and platform requirements until each explicit change',()=>{
  const totals={immediate:0,price:0,setup:0,vacuum:0,movie:0};
  for(const {id:goal} of GOAL_QUIZ_OPTIONS)for(const {id:ecosystem} of ECOSYSTEM_QUIZ_OPTIONS)
  for(const {id:budget} of BUDGET_QUIZ_OPTIONS)for(const {id:installation} of INSTALLATION_QUIZ_OPTIONS){
    const state=Object.freeze({goal,ecosystem,budget,installation,extra:'open'});
    const pool=scope(state);
    const result=selectRecommendationResult(state,pool(''),4,at);
    const price=result.pending.filter(p=>priceCheckOnly(p,state,at));
    const setup=setupChoice(state,pool(''),at);
    const alternative=alternativePath(state,'',pool,at);
    if(result.recommendations.length||price.length||setup){
      assert.equal(alternative,null);
      totals[result.recommendations.length?'immediate':price.length?'price':'setup']++;
      continue;
    }
    assert.ok(alternative);
    assert.deepEqual(result.relaxedFilters,[]);
    totals[alternative.kind]++;
    const next=alternative.answers, list=pool(alternative.space);
    assert.equal(next.budget,state.budget);
    assert.equal(next.installation,state.installation);
    assert.equal(next.ecosystem,goal==='cleaning'?'open':state.ecosystem);
    const change=setupChoice(next,list,at);
    const final=change?{...next,installation:change.installation}:next;
    const fits=selectRecommendationResult(final,list,4,at);
    const eligible=budget==='open'?fits.recommendations:fits.pending.filter(p=>priceCheckOnly(p,final,at));
    assert.ok(eligible.length);
    for(const p of eligible){
      assert.equal(p.category,goal==='cleaning'?'robot-vacuum':'smart-lighting');
      assert.deepEqual(fitGaps(p,final,at),{conflicts:[],missing:budget==='open'?[]:['current price']});
    }
  }
  assert.deepEqual(totals,{immediate:53,price:106,setup:30,vacuum:18,movie:18});
});
