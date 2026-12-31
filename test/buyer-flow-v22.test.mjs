import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import {parse} from 'yaml';
import {itemCap,budgetIntent,readBudgetCode} from '../src/lib/buyer-budget.ts';
import {cameraFit} from '../src/lib/camera-intent.ts';
import {cameraChoices,fitsCamera,cameraSummary} from '../src/lib/quiz-camera.ts';
import {documentedRole} from '../src/lib/buying-fit.ts';
import {cardComparisons} from '../src/lib/card-compare.ts';
import {matchesCatalogQuery,recoveryQueries,requestedPair,quizCameraContext} from '../src/lib/catalog-filter.js';
import {saveCatalog,readCatalog,catalogUrl} from '../src/lib/catalog-return.ts';
import {parseQuizState,serializeQuizState,selectRecommendationResult} from '../src/lib/quiz-recommend.ts';
import {quizLimit} from '../src/lib/quiz-recovery.ts';
import {limitsFromQuiz,checkLimits} from '../src/lib/shopping-limits.ts';

const dir=new URL('../src/content/products/',import.meta.url);
const products=readdirSync(dir).filter(f=>f.endsWith('.yaml')).map(f=>parse(readFileSync(new URL(f,dir),'utf8'))).filter(p=>p.catalogActive);
const index=products.map(({name,slug,asin,model,brand,category,wifi},i)=>({
  name,slug,asin,model,brand,category,wifi,systems:documentedRole(products[i])?.systems,cameraFit:cameraFit(products[i])
}));
const models=cardComparisons(products);
const peers=slug=>models.get(slug)?.choices.map(p=>p.slug)??[];
const matches=q=>index.filter(p=>matchesCatalogQuery(p,q));
const results=q=>matches(q).map(p=>p.slug).sort();
const tapo='tapo-c120-security-camera',eufy='eufy-security-indoor-cam-c120',blink='blink-outdoor-4';

test('pairs resolve in the requested order across supported editorial alternatives',()=>{
  for(const [q,left,right] of [
    ['Roomba j7+ vs Roborock Q5+','irobot-roomba-j7-plus','roborock-q5-plus'],
    ['Roborock Q5 plus versus iRobot j7 plus','roborock-q5-plus','irobot-roomba-j7-plus'],
    ['Blink Outdoor 4 vs. Tapo C120',blink,tapo],
    ['Echo Dot vs Echo Show','echo-dot-5th-gen','echo-show-8-3rd-gen'],
    ['smart bulb vs smart plug','wyze-bulb-color','tp-link-kasa-smart-plug-mini'],
    ['Schlage vs Yale','schlage-encode-smart-wifi-deadbolt','yale-assure-lock-2-wifi'],
    ['Tapo C120 vs eufy C120',tapo,eufy],
  ]){
    assert.deepEqual(requestedPair(matches(q),q,peers),[left,right],q);
  }
  assert.equal(requestedPair(matches('Echo Dot vs unknown'),'Echo Dot vs unknown',peers),undefined);
  assert.equal(requestedPair(matches('Tapo vs Roomba'),'Tapo vs Roomba',peers),undefined);
});

test('location, category and power survive extra terms and recovery',()=>{
  assert.deepEqual(results('front door camera with no monthly fee'),[blink,tapo]);
  assert.deepEqual(results('wired doorbell camera'),['ring-video-doorbell-wired']);
  assert.deepEqual(results('battery doorbell camera'),[]);
  assert.deepEqual(recoveryQueries(index,'battery doorbell camera'),[]);
  assert.deepEqual(recoveryQueries(index,'camera without wifi'),[]);
  assert.deepEqual(results('camera for my front door with no battery'),[tapo]);
  assert.deepEqual(results('robot vacuum with LiDAR'),['roborock-q5-plus']);
  assert.equal(results('vacuum with self emptying dock').length,2);
});

test('the same outdoor position and power survive the quiz under Alexa; stale hardware identity cannot qualify',()=>{
  for(const [power,expected] of [['battery',blink],['outlet',tapo]]){
    const raw=quizCameraContext('','porch',power);
    const selected=cameraChoices(new URLSearchParams(raw));
    const pool=products.map(p=>({...p,cameraFit:cameraFit(p)})).filter(p=>fitsCamera(p,selected));
    const state=parseQuizState('goal=security&ecosystem=alexa&budget=open&installation=light-setup&extra=open');
    const picked=selectRecommendationResult(state,pool,4,new Date(),'camera').recommendations;
    assert.deepEqual(picked.map(p=>p.slug),[expected]);
    assert.equal(fitsCamera({...picked[0],asin:'unverified'},selected),false);
    assert.match(cameraSummary(selected),/Outdoors/);
  }
  const context=cameraChoices(new URLSearchParams('space=camera&recording=local&placement=outdoor'));
  assert.deepEqual(index.filter(p=>fitsCamera(p,context)).map(p=>p.slug).sort(),[blink,tapo]);
  assert.equal(cameraSummary(cameraChoices(new URLSearchParams('space=lamp&power=battery'))),'');
});

test('a typed ceiling narrows a preset, survives the quiz and remains unconfirmed without price evidence',()=>{
  const q=budgetIntent('outdoor camera under $100');
  assert.deepEqual(q,{query:'outdoor camera',limit:'99.99',fromText:true});
  assert.equal(budgetIntent('camera up to $100','50').limit,'50');
  assert.equal(budgetIntent('up to $100 camera').limit,'100');
  for(const raw of [0,-1,1.002,'1e2','invalid',Infinity,100000])assert.equal(itemCap(raw),undefined);
  assert.equal(budgetIntent('camera under $100.009').fromText,false);
  assert.equal(readBudgetCode('under900000'),undefined);
  const state=parseQuizState('goal=security&ecosystem=alexa&budget=under99.99&installation=light-setup&extra=open');
  assert.deepEqual(parseQuizState(serializeQuizState(state)),state);
  assert.equal(quizLimit(state),99.99);
  const item={...products.find(p=>p.slug===blink),price:undefined,retailerOffer:undefined};
  const unknown=selectRecommendationResult(state,[item]);
  assert.equal(unknown.recommendations.length,0);
  assert.equal(unknown.pending.length,1);
  const limit=limitsFromQuiz('open',quizLimit(state),'advanced');
  assert.equal(checkLimits(limit,[{price:100}]).blocked,true);
  assert.equal(checkLimits(limit,[{price:99.99}]).blocked,false);
});

test('retaining a price never needs raw query text in a shared URL; rejected text leaves the other choices intact',()=>{
  const map=new Map();
  globalThis.sessionStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  try{
    saveCatalog('porch','battery',{query:'outdoor camera under $100',system:'alexa'},[]);
    const data=readCatalog();
    assert.equal(data.filters.query,'outdoor camera');
    assert.equal(data.filters.limit,'99.99');
    assert.match(catalogUrl(data),/power=battery&system=alexa&limit=99\.99/);
    assert.doesNotMatch(catalogUrl(data),/outdoor|camera/);
    saveCatalog('porch','battery',{query:'contact@example.com',system:'alexa'},[blink]);
    assert.equal(readCatalog().filters.system,'alexa');
    assert.equal(readCatalog().filters.query,'');
    assert.equal(readCatalog().count,0);
    assert.ok(![...map.values()].some(x=>x.includes('@')));
  }finally{delete globalThis.sessionStorage;}
});
