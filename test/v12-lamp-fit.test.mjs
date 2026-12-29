import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync, readdirSync} from 'node:fs';
import {parse} from 'yaml';
import {lampFit} from '../src/lib/lamp-fit.ts';
import {documentedRole} from '../src/lib/buying-fit.ts';
import {matchesCatalogQuery} from '../src/lib/catalog-filter.js';
import {matchesQuizSpace,selectRecommendationResult,fitGaps} from '../src/lib/quiz-recommend.ts';
import {setupChoice,priceCheckOnly,priceCheckLink} from '../src/lib/quiz-recovery.ts';

const root=new URL('../src/content/products/',import.meta.url);
const all=readdirSync(root).filter(p=>p.endsWith('.yaml')).map(p=>parse(readFileSync(new URL(p,root),'utf8')))
  .map(p=>({...p,amazonUrl:p.affiliateUrl}));
const at=new Date('2026-12-28T06:00:00Z');
const lamp=all.filter(p=>matchesQuizSpace(p,'comfort','lamp'));
const wyze=lamp.find(p=>p.slug==='wyze-bulb-color');

test('the lamp decision requires a current, exact product and respects withdrawn evidence',()=>{
  assert.deepEqual(lamp.map(lampFit).sort(),['bulb','hue','plug']);
  for(const p of lamp){
    for(const patch of [{model:'different'},{brand:'different'},{asin:'B000000000'},{category:'other'},
      {catalogActive:false},{catalogActive:undefined},{compatibilityVerificationEnabled:true}]){
      assert.equal(lampFit({...p,...patch}),undefined);
      assert.equal(matchesQuizSpace({...p,...patch},'comfort','lamp'),false);
    }
    for(const goal of ['security','cleaning'])assert.equal(matchesQuizSpace(p,goal,'lamp'),false);
  }
});

test('Google Home and Alexa have distinct Wyze instructions and cannot imply Siri or SmartThings',()=>{
  const google=documentedRole(wyze,'google');
  assert.match(google.source,/support\.wyze\.com\/hc\/en-us\/articles\/360056605932-/);
  assert.match(google.function,/Google Home.*dim.*2\.4 GHz.*E26.*without a dimmer/);
  assert.match(google.setup,/360056417672-/);
  assert.match(documentedRole(wyze,'alexa').source,/360056605772-/);
  for(const system of ['apple','smartthings'])assert.equal(documentedRole(wyze,system),undefined);
  const indexed={...wyze,systems:documentedRole(wyze).systems};
  for(const query of ['wyze bulb color','wyze e26 dimming','google home wyze lamp','Alexa dimmable Wyze'])assert.ok(matchesCatalogQuery(indexed,query));
  for(const query of ['wyze apple home','wyze smartthings'])assert.equal(matchesCatalogQuery(indexed,query),false);
});

test('for one lamp the bridge kit never displaces a simpler equally ranked option at the two-price limit',()=>{
  const state={goal:'comfort',budget:'under50',installation:'advanced',ecosystem:'google',extra:'open'};
  for(const order of [lamp,[...lamp].reverse()]){
    const result=selectRecommendationResult(state,order,4,at,'lamp');
    assert.equal(result.recommendations.length,0);
    assert.deepEqual(result.pending.filter(p=>priceCheckOnly(p,state,at)).map(lampFit),['plug','bulb','hue']);
    const apple=selectRecommendationResult({...state,ecosystem:'apple',budget:'open'},order,4,at,'lamp');
    assert.deepEqual(apple.recommendations.map(lampFit),['hue']);
  }
});

test('all 135 table lamp states preserve system and budget and require consent for a more involved setup',()=>{
  let casesChecked=0;
  for(const goal of ['comfort','energy','entertainment'])for(const ecosystem of ['open','apple','alexa','google','smartthings'])
  for(const installation of ['plug-and-play','light-setup','advanced'])for(const budget of ['open','under50','under150']){
    const state=Object.freeze({goal,ecosystem,budget,installation,extra:'open'});
    const result=selectRecommendationResult(state,lamp,4,at,'lamp');
    const proposed=setupChoice(state,lamp,at,'lamp');
    const next=proposed?{...state,installation:proposed.installation}:state;
    if(proposed){
      assert.equal(result.recommendations.length,0);
      assert.notEqual(next.installation,installation);
      assert.ok(proposed.options.every(p=>fitGaps(p,state,at).conflicts.includes('more installation work')));
    }
    const rows=proposed?.options??(result.recommendations.length?result.recommendations:result.pending.filter(p=>priceCheckOnly(p,state,at)).slice(0,2));
    assert.ok(rows.length>0);
    for(const p of rows){
      if(ecosystem!=='open')assert.ok(documentedRole(p,ecosystem));
      if(goal==='entertainment')assert.notEqual(lampFit(p),'plug');
      if(budget==='open')assert.deepEqual(fitGaps(p,next,at),{missing:[],conflicts:[]});
      else{
        assert.equal(result.recommendations.length,0);
        assert.deepEqual(fitGaps(p,next,at),{missing:['current price'],conflicts:[]});
        assert.equal(priceCheckLink(p,next,at),p.amazonUrl);
      }
    }
    casesChecked++;
  }
  assert.equal(casesChecked,135);
});
