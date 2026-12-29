import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acceptsQuizSpace,parseQuizState } from '../src/lib/quiz-recommend.ts';
import { showPending } from '../src/lib/catalog-feedback.js';
const read = path=>readFileSync(new URL('../'+path, import.meta.url),'utf8');

test('a shopper looking for a documented function sees actionable price checks first',()=>{
  const ordered=[];
  const list={replaceChildren(){},append(item){ordered.push(item.name)}};
  const panel={dataset:{},querySelector:selector=>selector==='ul'?list:{}};
  const prior=globalThis.document;
  globalThis.document={createElement:()=>({append(child){this.name=child.textContent;}})};
  try {
    const rows=[['price','system support'],['system support'],['price']].map((missing,i)=>({product:{name:'Device '+i},missing}));
    showPending(panel,rows);
    assert.deepEqual(ordered,['Device 2','Device 1','Device 0']);
  } finally {globalThis.document=prior;}
});

test('every room choice opens a valid quiz intent, keeping blinds scoped to the window',()=>{
  const items=JSON.parse(read('data/rooms.json')).flatMap(room=>room.items);
  for(const item of items){
    const params=new URLSearchParams('goal='+item.quiz);
    const {goal}=parseQuizState(params);
    const situation=params.get('space') || '';
    assert.ok(goal && acceptsQuizSpace(goal,situation),item.key);
    if(item.key==='blinds') assert.equal(situation,'blinds');
  }
});

test('four required answers are enough, value ordering needs evidence and no-match copy stays honest',()=>{
  const quiz=read('src/pages/quiz.astro');
  assert.match(quiz,/const keys: QuizKey\[\] = \['goal', 'ecosystem', 'budget', 'installation'\]/);
  assert.match(quiz,/if \(!state.extra\) \{state.extra='open'/);
  assert.match(quiz,/valueToggle.hidden=state.extra==='open' && comparable.length<2/);
  assert.match(quiz,/count \? 'Recommendations ready' : 'Review/);
});

test('model handoff uses a fragment, not a crawlable comparison query',()=>{
  const product=read('src/pages/product/[slug].astro');
  const picker=read('src/components/ModelPicker.astro');
  assert.ok(product.includes("'/compare/#pick-'+data.slug"));
  assert.ok(picker.includes("id={'pick-'+m.slug}"));
  assert.match(picker,/byId.get\(url.hash.slice\(6\)\)/);
  assert.match(picker,/next.hash=''/);
});

test('a saved room brings the visitor back to a whole plan, independent of the individual-model list',()=>{
  const home=read('src/pages/index.astro');
  assert.match(home,/savedPlans\(saved.getNamespace\(\)\)/);
  assert.ok(home.includes("link.href='/cart/#my-home'"));
  assert.ok(home.includes("document.addEventListener('flowhome:plans-updated',showSaved)"));
  assert.ok(read('src/lib/setup-studio.ts').includes("new Event('flowhome:plans-updated')"));
});
