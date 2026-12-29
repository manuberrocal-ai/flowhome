import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesCatalogQuery, recoveryQueries, catalogFacets, catalogDecision } from '../src/lib/catalog-filter.js';
import { acceptsQuizSpace, matchesQuizSpace, parseQuizState, GOAL_QUIZ_OPTIONS } from '../src/lib/quiz-recommend.ts';
import { updateChoiceCounts } from '../src/lib/catalog-feedback.js';

const blind = { name:'SwitchBot Blind Tilt', category:'smart-blinds', slug:'switchbot-blind-tilt' };
const camera = { name:'Front security camera', category:'security-camera', systems:'alexa google', installation:'light-setup' };
const cleaner = { name:'Roborock', category:'robot-vacuum', systems:'alexa', installation:'plug-and-play' };
const rows = [{product:blind,price:45,inStock:true},{product:camera,price:49,inStock:true},{product:cleaner,price:200,inStock:false}];

test('English plurals, tasks, alternate terms and spelling still keep all model constraints',()=>{
  for(const term of ['blinds','blind motors','window treatments','SwitchBot blinds','motorized blinds']) assert.ok(matchesCatalogQuery(blind,term),term);
  for(const term of ['cameras','security cams','entry cameras']) assert.ok(matchesCatalogQuery(camera,term),term);
  for(const term of ['roborok vacuums','robot vacuums','vacuum cleaners']) assert.ok(matchesCatalogQuery(cleaner,term),term);
  assert.equal(matchesCatalogQuery(cleaner,'vacuum cleaners cameras'),false);
  assert.equal(matchesCatalogQuery(blind,'curtains'),false);
  assert.equal(matchesCatalogQuery(blind,'shades'),false);
  assert.equal(matchesCatalogQuery(blind,'Apple Home'),false);
  assert.equal(matchesCatalogQuery({category:'smart-plug'},'outlets'),true);
});

test('suggested searches always return at least one product from the supplied filtered set',()=>{
  const products=[camera,cleaner];
  const suggestions=recoveryQueries(products,'not-a-model cameras');
  assert.equal(suggestions[0],'camera');
  assert.ok(suggestions.every(q=>products.some(p=>matchesCatalogQuery(p,q))));
  assert.deepEqual(recoveryQueries([],'cameras'),[]);
  assert.ok(!recoveryQueries(products,'blinds').includes('blinds'));
});

test('missing evidence is separate from an affirmative match or a hard limit conflict',()=>{
  assert.deepEqual(catalogDecision(rows[0],{system:'apple',limit:'50'}),['system support']);
  assert.deepEqual(catalogDecision({...rows[0],price:NaN},{installation:'advanced',limit:150,system:'apple'}),['setup','price','system support']);
  assert.equal(catalogDecision(rows[2],{limit:150,system:'apple'}),null);
  assert.equal(catalogDecision(rows[2],{stock:true}),null);
  assert.deepEqual(catalogDecision(rows[1],{system:'alexa',limit:'50',task:'entry'}),[]);
  assert.deepEqual(catalogDecision(rows[0],{task:'blinds'}),[]);
  assert.equal(catalogDecision(rows[2],{task:'blinds'}),null);
  assert.deepEqual(catalogDecision({product:{name:'Apple Home Cam'}},{system:'apple'}),['system support']);
});

test('facets retain the other filters and recompute when offers disappear',()=>{
  const choices={limit:['','50','150'],system:['','apple','alexa'],task:['','cleaning','blinds','entry']};
  const facets=catalogFacets(rows,{limit:'50',system:'alexa'},choices);
  assert.deepEqual([...facets.get('limit').values()],[2,1,1]);
  assert.deepEqual([...facets.get('system').values()],[2,0,1]);
  assert.deepEqual([...facets.get('task').values()],[1,0,0,1]);
  const controls={system:{options:[{value:'alexa',dataset:{},textContent:'Alexa'}]}};
  const counts=updateChoiceCounts(rows,{limit:50},controls,[]);
  assert.equal(counts.get('system').get('alexa'),1);
  assert.equal(controls.system.options[0].textContent,'Alexa (1)');
  updateChoiceCounts(rows.slice(2),{limit:50},controls,[]);
  assert.equal(controls.system.options[0].textContent,'Alexa (0)');
});

test('room selectors prevent contradictory goals, including old links, without changing the goal',()=>{
  for(const {id} of GOAL_QUIZ_OPTIONS) {
    assert.equal(acceptsQuizSpace(id,'blinds'),['comfort','energy'].includes(id));
    assert.equal(acceptsQuizSpace(id,'lamp'),!['cleaning','security'].includes(id));
    assert.equal(acceptsQuizSpace(id,''),true);
  }
  const {goal}=parseQuizState('?goal=cleaning&ecosystem=open&budget=open&installation=advanced&extra=open&space=lamp');
  assert.equal(acceptsQuizSpace(goal,'lamp'),false);
  assert.equal(matchesQuizSpace(cleaner,goal,''),true);
  assert.equal(matchesQuizSpace(blind,'comfort','blinds'),true);
  assert.equal(matchesQuizSpace(cleaner,'comfort','blinds'),false);
  assert.equal(matchesQuizSpace(blind,'comfort','rental'),false);
  assert.equal(matchesQuizSpace({slug:'wyze-bulb-color'},'security','lamp'),false);
});
