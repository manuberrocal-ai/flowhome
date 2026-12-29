import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {shadeWidth} from '../src/lib/purchase-path.ts';
import {publishLinks,validStoreLink} from '../src/lib/local-offers.ts';
import {accessories,shoppingPlan} from '../src/lib/home-plans.ts';
import {variantLink} from '../src/lib/cj-switchbot-link.ts';
import {readSetup,checkBudget,publicPlanFragment} from '../src/lib/setup-plan.ts';

test('S grey shade accepts both boundaries but never infers complete fit',()=>{
  assert.equal(shadeWidth(''),'empty');
  assert.equal(shadeWidth('',false),'invalid');
  for(const bad of ['abc','-1','0','Infinity'])assert.equal(shadeWidth(bad),'invalid');
  for(const size of ['22.79','31.51','48'])assert.equal(shadeWidth(size),'outside');
  for(const size of ['22.8','28.5','31.5'])assert.equal(shadeWidth(size),'matches');
  assert.match(accessories.roller.url,/variant=47713875067113$/);
  assert.ok(!publicPlanFragment(readSetup({mode:'blinds',fit:'roller',width:28.5})).includes('28.5'));
});
test('no price or availability inferred from a CJ destination, including in saved rooms',()=>{
  const now=Date.now(),iso=ms=>new Date(now+ms).toISOString();
  const {slug,url:sourceUrl}=accessories.botLock;
  const url=variantLink('https://www.tkqlhce.com/click-222-15037301-1765904904000',sourceUrl,47817424175337);
  const link={slug,url,sourceUrl,observedAt:iso(-2000),validUntil:iso(3600000)};
  assert.ok(validStoreLink(link,now));
  for(const changes of [{validUntil:iso(0)},{validUntil:iso(86400000)},{observedAt:iso(1)},
    {slug:accessories.mini.slug},{url:url.replace('sid=fh8-','sid=wrong-')},{url:sourceUrl}])
    assert.equal(validStoreLink({...link,...changes},now),false);
  const lock=readSetup({mode:'lock',room:'entry',checked:true,pick:'botLock'});
  publishLinks([link]);
  const plan=shoppingPlan(lock,[]);
  assert.equal(plan.lines[0].destination,url);
  assert.equal(plan.lines[0].shop,'SwitchBot');
  assert.deepEqual(plan.prices,[undefined]);
  assert.equal(checkBudget(plan.prices,400).status,'partial');
  assert.equal(plan.cartHref,null);
  publishLinks([]);
  assert.equal(shoppingPlan(lock,[]).lines[0].destination,undefined);
});
test('the primary store selection precedes budget, plan saving and optional add-ons',async()=>{
  const html=await readFile(new URL('../src/components/SetupStudio.astro',import.meta.url),'utf8');
  const keys=['class="shop-band"','class="studio-products"','data-local-offer','data-ceiling','data-keep','class="room-extras"'];
  const positions=keys.map(k=>html.indexOf(k));
  assert.ok(positions.every((n,i)=>n>=0&&(!i||n>positions[i-1])));
  assert.ok(html.indexOf('data-air-interest')<html.indexOf('class="extras-note"'));
});
test('the link-only path cannot claim stock, a price, savings or a commission amount',async()=>{
  const lib=await readFile(new URL('../src/lib/local-offers.ts',import.meta.url),'utf8');
  const panel=lib.slice(lib.indexOf('function checkPricePanel'),lib.indexOf('function showPriceChecks'));
  assert.match(panel,/nofollow sponsored noopener noreferrer/);
  assert.match(panel,/retailer_click/);
  assert.doesNotMatch(panel,/dataset\.price|In stock|grossUSD|salePriority|innerHTML/);
  for(const file of ['search','quiz']){
    const src=await readFile(new URL('../src/pages/'+file+'.astro',import.meta.url),'utf8');
    assert.match(src,/showPriceChecks\(/);
    assert.match(src,/flowhome:(catalog-updated|retail-rendered)/);
  }
});
