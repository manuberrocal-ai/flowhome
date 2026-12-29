import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,mkdir,rm,rename} from 'node:fs/promises';
import {writeLocal} from '../scripts/lib/commerce-atomic.mjs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collectMarket, validateMarket, marketReport, publicPlan, allowsMarketRead, licensedStoreOffers, updatePresence} from '../scripts/lib/commerce-market.mjs';
import {evaluateCatalog, publicCatalog, ingestEnvelope} from '../scripts/lib/commerce-cycle-core.mjs';
import {marketBoard, inventoryCSV} from '../scripts/lib/commerce-board.mjs';
import {runCommerceCycle} from '../scripts/commerce-cycle.mjs';

const now=new Date('2026-12-16T14:00:00Z'), until='2027-01-15T00:00:00Z';
const day=86400000;
test('temporary Windows read lock retries safely without dropping the last report',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'flowhome-locked-test-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const file=join(folder,'report.json');
  await writeLocal(file,'before');
  let n=0;
  await writeLocal(file,'after',async(a,b)=>{
    assert.equal(await readFile(file,'utf8'),'before');
    if(++n===1) throw Object.assign(new Error('busy'),{code:'EPERM'});
    return rename(a,b);
  });
  assert.equal(n,2);
  assert.equal(await readFile(file,'utf8'),'after');
});
const base=JSON.parse(await readFile(new URL('../data/commerce-cycle.json',import.meta.url),'utf8'));
const store={id:'switchbot',host:'us.switch-bot.com',brand:'Example',collection:'best-selling',tracked:[]};
const registry={schemaVersion:1,market:'US',collectionLimit:12,stores:[store]};
const mock=(opts={})=>async ({url,kind})=>{
  if (kind==='store-policy') return 'User-agent: *\nDisallow: /cart\nDisallow: /collections/*sort_by*';
  if (url.endsWith('affiliate-program')) return 'Default Commission For New Publishers Commission Tier Incentive 12% for demonstration';
  const variant={sku:'F1',id:91234,title:'1-Pack',available:!opts.soldOut};
  const product={title:'Fixture Smart Hub',handle:'fixture-hub'};
  if (url.includes('products.json')) return JSON.stringify({products:[{...product,variants:[{...variant,price:opts.price??'100.00'}]}]});
  if (url.endsWith('.js')) return JSON.stringify({...product,variants:[{...variant,price:10000,...opts.change}]});
  return '<title>Best Selling</title><link rel="canonical" href="'+url+'">Shopify.country = "'+(opts.country??'US')+'"; Shopify.currency = {"active":"'+(opts.currency??'USD')+'"}';
};
function cfg() {
  const c=structuredClone(base);
  c.sources=[];
  c.commercialSources=[{id:'example',kind:'storefront-us',storeId:'switchbot',store:'Test',rightsEvidence:'TEST ONLY',validUntil:until,hosts:[store.host,'example.test'],scopes:['offers','commission','performance','demand']}];
  c.approvedProducts=[{slug:'test-hub',brand:'Example',model:'Hub Zero',market:'US',role:'primary',editorialEvidence:'isolated fixture',editorialConfidence:0.9,editorialCostUSD:1,
    name:'Synthetic Hub',purpose:'Tests only',conditions:'Not for sale',validUntil:until,stores:{Test:{sourceId:'example',handle:'fixture-hub',sku:'F1',variantId:91234,url:'https://example.test/fixture',commissionSource:'https://example.test/terms',commissionRate:0.05,commissionValidUntil:until}}}];
  return c;
}
const event=(offset=0)=>({
  store:'Test',market:'US',brand:'Example',model:'Hub Zero',sku:'F1',sourceUrl:'https://example.test/report',attribution:'product-store',periodId:'day'+offset,
  periodStart:new Date(+now-(offset+1)*day).toISOString(),periodEnd:new Date(+now-offset*day).toISOString(),
  clicks:20,purchases:2,returns:0,costsUSD:1,earnedCommissionUSD:8
});
async function sample(c=cfg(),performance=[event(),event(1)],demand=[]) {
  const market=await collectMarket(registry,c,now,mock());
  const state=ingestEnvelope({schemaVersion:1,sourceId:'example',performance,demand},c,now);
  state.offers=licensedStoreOffers(market,c,now);
  return {market,state,c,row:evaluateCatalog(state,c,now)[0]};
}

test('storefront source allowlist, robots and fresh US price in cents',async()=>{
  assert.throws(()=>validateMarket({...registry,stores:[{...store,host:'example.test'}]}));
  assert.equal(allowsMarketRead('User-agent: *\nDisallow: /collections/*sort_by*','https://example.test/collections/top?sort_by=x'),false);
  assert.equal(allowsMarketRead('User-agent: *\nDisallow: /','https://example.test/products/fixture.js'),false);
  assert.equal(allowsMarketRead('unreadable','https://example.test/'),false);
  const market=await collectMarket(registry,base,now,mock());
  assert.equal(market.references.length,1);
  assert.equal(market.references[0].price,100);
  assert.equal(market.references[0].directCheck,true);
  assert.equal(marketReport({market},base,now).shortlist[0].scenario,12);
  assert.deepEqual(licensedStoreOffers(market,base,now),[]);
  assert.deepEqual(publicCatalog({market},base,now).products,[]);
  assert.equal(marketReport({market},base,new Date(+now+day)).rows.length,0);
  assert.throws(()=>publicPlan('levoit','Sign up today for 90% off!'));
  assert.equal(publicPlan('wyze','Earn up to 10% when your fans buy eligible items.').kind,'ceiling');
});
test('no cross-market conversion, switched SKU, pack, availability or price',async()=>{
  for (const opts of [{price:'1e3'},{country:'AR'},{currency:'CAD'},{change:{sku:'F2'}},{change:{title:'2-Pack'}},{change:{price:9000}},{change:{available:false}}]) {
    const market=await collectMarket(registry,base,now,mock(opts));
    assert.equal(market.references.length,0,JSON.stringify(opts));
    assert.ok(market.issues.length);
  }
  const market=await collectMarket(registry,base,now,mock({soldOut:true}));
  assert.equal(marketReport({market},base,now).shortlist.length,0);
  assert.equal(marketReport({market},base,now).rows[0].hold,'out');
});
test('daily sampling is idempotent, capped at fourteen observations and independent of sales',async()=>{
  const m=await collectMarket(registry,base,now,mock());
  let presence=updatePresence([],m,now);
  presence=updatePresence(presence,m,now);
  assert.equal(presence.length,1);
  for(let i=1;i<=18;i++) presence=updatePresence(presence,m,new Date(+now+day*i));
  assert.equal(presence.length,14);
  const marketReportData=marketReport({market:m,marketPresence:presence},base,now);
  assert.equal(marketReportData.shortlist[0].appearances,14);
  assert.equal(marketReportData.shortlist[0].sampledDays,14);
});
test('explicit rights connect exact variants only and never promote the public recruiting rate',async()=>{
  const {market,state,c,row}=await sample();
  assert.equal(row.state,'featured');assert.equal(row.grossCommissionUSD,5);
  assert.equal(row.performance.days,2);assert.equal(row.performance.clicks,40);
  assert.equal(row.dailyNetUSD,6.5);assert.equal(row.retainedOrdersPerDay,2);
  assert.equal(market.plans.switchbot.pct,12);
  assert.doesNotMatch(JSON.stringify(publicCatalog(state,c,now)),/dailyNetUSD|pct|costsUSD|retainedOrders|earn|commission|reports/);
  const invalid=structuredClone(c); invalid.approvedProducts[0].stores.Test.variantId++;
  assert.deepEqual(licensedStoreOffers(market,invalid,now),[]);
  assert.deepEqual(publicCatalog(state,invalid,now).products,[]);
  const revoked=structuredClone(c);delete revoked.approvedProducts[0].stores.Test.commissionRate;
  assert.equal(publicCatalog(state,revoked,now).products[0].featured,false);
  c.commercialSources[0].rightsEvidence='';
  assert.deepEqual(licensedStoreOffers(market,c,now),[]);
  assert.deepEqual(publicCatalog(state,c,now).products,[]);
});
test('sales windows cannot bridge gaps or invent costs, returned units or settlement',async()=>{
  for (const rows of [[event(),event(2)],[event(),{...event(1),earnedCommissionUSD:null}],[event(),{...event(1),costsUSD:null}],[event(),{...event(1),returns:null}],[event(15),event(16)]]) {
    const {row}=await sample(cfg(),rows);
    assert.notEqual(row.state,'featured');
  }
  const {row}=await sample(cfg(),Array.from({length:32},(_,i)=>event(i)));
  assert.equal(row.performance.days,30);assert.equal(row.performance.clicks,600);
});
test('two contiguous comparable demand windows affect ranking within the cap',async()=>{
  const demand=(i,value,metric='product-views')=>({...event(i),value,metric});
  const boosted=await sample(cfg(),undefined,[demand(0,6000),demand(1,1)]);
  const cold=await sample(cfg(),undefined,[demand(0,0),demand(1,1)]);
  const mixed=await sample(cfg(),undefined,[demand(0,20),demand(1,2,'visits')]);
  const gap=await sample(cfg(),undefined,[demand(0,20),demand(2,2)]);
  assert.equal(boosted.row.demandFactor,1.2); assert.equal(cold.row.demandFactor,0.8);
  assert.equal(mixed.row.demandFactor,1);assert.equal(gap.row.demandFactor,1);
});
test('only the three strongest daily net contributors can feature',async()=>{
  const {state,c}=await sample();
  for(let i=2;i<=5;i++){
    const p=structuredClone(c.approvedProducts[0]);p.slug+='-'+i;p.model+=' '+i;p.stores.Test.sku+='-'+i;
    p.stores.Test.variantId+=i;
    c.approvedProducts.push(p);
    for(const k of ['offers','performance']) for(const r of state[k].filter(v=>v.sku==='F1')) {
      state[k].push({...r,model:p.model,key:r.key+' '+i,sku:p.stores.Test.sku,...(k==='performance'?{clicks:r.clicks*i,purchases:r.purchases*i,earnedCommissionUSD:r.earnedCommissionUSD*i}:{variantId:p.stores.Test.variantId})});
    }
  }
  const ranked=publicCatalog(state,c,now).products;
  assert.deepEqual(ranked.filter(r=>r.featured).map(r=>r.slug),['test-hub-5','test-hub-4','test-hub-3']);
  assert.equal(ranked.length,5);
});
test('isolated automatic run, new day, stock change and no public or stale private fallback',async t=>{
  const project=await mkdtemp(join(tmpdir(),'flowhome-market-test-'));
  t.after(()=>rm(project,{recursive:true,force:true}));
  for(const dir of ['data','src/content/products']) await mkdir(join(project,dir),{recursive:true});
  const c=cfg();
  await writeFile(join(project,'data/commerce-cycle.json'),JSON.stringify(c));
  await writeFile(join(project,'data/commerce-market.json'),JSON.stringify(registry));
  const run=(at,fetcher)=>runCommerceCycle({project,now:at,fetcher});
  assert.equal((await run(now,mock())).currentListings,1);
  assert.equal((await run(now,mock())).status,'not_due');
  assert.equal((await run(new Date(+now+day),mock({soldOut:true}))).currentListings,0);
  const absent=await run(new Date(+now+day*2),async()=>{throw Error('offline');});
  assert.equal(absent.privateUSVariants,0);assert.equal(absent.currentListings,0);
  const html=await readFile(join(project,'reports/commerce/mercado.html'),'utf8');
  assert.doesNotMatch(html,/Fixture Smart Hub|F1/);
});
test('seller text cannot become script, arbitrary links or CSV formulas',async()=>{
  const {market}=await sample();
  const m=marketReport({market},base,now);
  m.rows[0].name='=1+2<script>evil()</script>'; m.rows[0].url='javascript:bad';
  const html=marketBoard({market:m,summary:{},evaluations:[],errors:[]});
  assert.doesNotMatch(html,/<script>evil|href="javascript:/);
  assert.match(inventoryCSV(m),/"'=1\+2/);
});
