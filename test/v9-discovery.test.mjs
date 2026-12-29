import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import {parse} from 'yaml';
import {documentedRole} from '../src/lib/buying-fit.ts';
import {catalogDecision,isWindowSearch,matchesCatalogQuery,updateWindowPaths,windowSearchSystem} from '../src/lib/catalog-filter.js';
import {acceptsQuizSpace,matchesQuizSpace,parseQuizState,selectRecommendationResult} from '../src/lib/quiz-recommend.ts';

const read = path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const rooms = JSON.parse(read('data/rooms.json')).flatMap(room=>room.items);
const products = readdirSync(new URL('../src/content/products/',import.meta.url))
  .filter(file=>file.endsWith('.yaml')).map(file=>parse(read('src/content/products/'+file)));
const templates = JSON.parse(read('data/commerce-cycle.json')).switchBotCJ.templates;
const tilt = products.find(p=>p.slug==='switchbot-blind-tilt');

test('bedroom terms distinguish the wand, roller and U rail in catalog and search data',()=>{
  for(const field of ['liveGenerated','searchExtra']){
    const fixtures = templates.filter(p=>p.category==='smart-blinds').map(({slug,...p})=>({...p,[field]:slug}));
    for(const [slug,queries] of [
      ['switchbot-blind-tilt',['tilt motor','twist wand','horizontal slats']],
      ['switchbot-curtain-3',['automatic curtains','U rail','curtain motor','bedroom drapes']],
      ['switchbot-roller-shade',['roller shades','bedroom shades']]
    ]) for(const q of queries) {
      assert.equal(isWindowSearch(q),true,q);
      assert.deepEqual(fixtures.filter(p=>matchesCatalogQuery(p,q)).map(p=>p[field]),[slug],q);
    }
  }
  for(const q of ['bedroom blinds','automate blinds','window treatments']) assert.ok(matchesCatalogQuery(tilt,q),q);
  for(const q of ['curtains','roller shade','vertical blinds','apple home']) assert.equal(matchesCatalogQuery(tilt,q),false,q);
  for(const q of ['living room lighting','front door camera','entryway lock','bedroom air purifier']) {
    assert.ok(products.some(p=>matchesCatalogQuery(p,q)),q);
  }
});

test('window demos preserve the supported system and remove stale state on reset',()=>{
  const blind={...tilt,systems:documentedRole(tilt).systems};
  for (const [q,system] of [['alexa bedroom blinds','alexa'],['Google Home blinds','google'],['Apple Home blinds','apple'],['SmartThings blinds','smartthings']]) {
    assert.equal(windowSearchSystem(q),system);
    assert.equal(matchesCatalogQuery(blind,q),system==='alexa'||system==='google'||system==='apple');
  }
  assert.equal(windowSearchSystem('alexa google blinds'),'');
  const demos={}, notice={};
  const links=['wand','roller','curtain'].map(windowKind=>({dataset:{windowKind}}));
  const panel={querySelector:s=>s==='[data-window-demos]'?demos:notice,querySelectorAll:()=>links};
  for(const system of ['apple','alexa','smartthings','google','open','']){
    updateWindowPaths(panel,true,system);
    assert.equal(demos.hidden,system==='smartthings');
    assert.equal(notice.hidden,system!=='smartthings');
    const suffix = ['apple','alexa','google'].includes(system)?'-'+system:'';
    for(const link of links) assert.equal(link.href,'/#studio-window-'+link.dataset.windowKind+suffix);
  }
  updateWindowPaths(panel,false);
  assert.equal(panel.hidden,true);
});

test('all room handoffs keep the original model and limit recommendations to the selected situation',()=>{
  const quiz=read('src/pages/quiz.astro');
  for(const item of rooms) {
    const params=new URLSearchParams('goal='+item.quiz);
    const state={...parseQuizState(params),installation:'advanced',budget:'open',extra:'open'};
    if(!state.ecosystem)state.ecosystem='open';
    const space=params.get('space') || '';
    assert.ok(acceptsQuizSpace(state.goal,space));
    const pool=products.filter(p=>matchesQuizSpace(p,state.goal,space));
    const result=selectRecommendationResult(state,pool);
    assert.ok(result.recommendations.some(p=>p.slug===item.slug),item.key);
    if(['bedside','air','lock','camera','doorbell','blinds'].includes(item.key)){
      assert.equal(space,item.key);
      assert.equal(acceptsQuizSpace('cleaning',space),false);
      const source=products.find(p=>p.slug===item.slug);
      assert.ok(pool.every(p=>p.category===source.category));
      if(space!=='blinds') assert.ok(quiz.includes("['"+space+"',") && item.guide);
    }
  }
  assert.match(quiz,/data-guide=\{roomGuides.get\(key\)\}/);
});

test('documented voice tilt requires a hub, and an unpriced motor does not meet a price cap',()=>{
  const role=documentedRole(tilt);
  const row={product:{...tilt,systems:role.systems},price:NaN};
  for(const system of ['alexa','google','apple','smartthings']){
    const verified=['alexa','google','apple'].includes(system);
    if(verified)assert.match(documentedRole(tilt,system).function,/hub/i);
    assert.deepEqual(catalogDecision(row,{system,limit:'150'}),verified?['price']:['price','system support']);
    const state={goal:'comfort',installation:'advanced',ecosystem:system,budget:'open',extra:'open'};
    assert.equal(selectRecommendationResult(state,[tilt]).recommendations.length,Number(verified));
    assert.equal(selectRecommendationResult({...state,budget:'under150'},[tilt]).recommendations.length,0);
  }
});
