import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { loadCommerceConfig } from '../scripts/lib/commerce-config.mjs';
import { createPreview } from '../scripts/commerce-preview.mjs';
import { digest, publicCatalog, productKey } from '../scripts/lib/commerce-cycle-core.mjs';
import { previewSwitchBot } from '../scripts/lib/switchbot-preview.mjs';

const now=new Date('2026-12-16T22:30:00.000Z');
const until=new Date(+now+86400000);
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const config=await read('../data/commerce-cycle.json');
const registry=await read('../data/commerce-market.json');
const [model]=config.switchBotCJ.templates;
const ref={store:'SwitchBot',storeId:'switchbot',catalogReference:model.slug,market:'US',handle:model.handle,
  variantId:model.variantId,sku:model.sku,variant:model.pack,directCheck:true,currency:'USD',price:74.99,
  url:'https://us.switch-bot.com/products/'+model.handle+'?variant='+model.variantId,
  available:true,observedAt:now.toISOString(),validUntil:until.toISOString()};
const fixture=(rows=[ref])=>({catalogIdentities:{[model.slug]:productKey('SwitchBot',model.model)},
  market:{checked:true,fingerprint:digest(registry),references:rows}});
const check=(s,c=config,r=registry,d=now)=>previewSwitchBot(s,c,r,d);
async function example(t) {
  const root=await mkdtemp(join(tmpdir(),'flowhome-check-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  for(const name of ['dist','data','reports/commerce']) await mkdir(join(root,name),{recursive:true});
  for(const [path,value] of [['data/commerce-cycle.json',config],['data/commerce-market.json',registry],['reports/commerce/state.json',fixture()]]){
    await writeFile(join(root,path),JSON.stringify(value));
  }
  return root;
}

test('publisher binding supplies IDs only and cannot grant affiliate permissions',async t=>{
  const proj=await example(t),path=join(proj,'reports/commerce/switchbot-cj.local.json');
  const binding={publisherCompanyId:'987654',websiteId:'987655'};
  const before=await loadCommerceConfig(proj);
  await writeFile(path,JSON.stringify(binding));
  assert.deepEqual((await loadCommerceConfig(proj)).switchBotCJ,{...before.switchBotCJ,...binding});
  for(const change of [{enabled:true},{token:'demo'},{websiteId:'invalid'},{websiteId:binding.publisherCompanyId}]){
    await writeFile(path,JSON.stringify({...binding,...change}));
    await assert.rejects(loadCommerceConfig(proj),/invalid_local_cj_identity/);
  }
  await writeFile(path,JSON.stringify(binding));
  before.switchBotCJ.websiteId='111';
  await writeFile(join(proj,'data/commerce-cycle.json'),JSON.stringify(before));
  await assert.rejects(loadCommerceConfig(proj),/invalid_local_cj_identity/);
});

test('preview validates exact tracked model and variant while leaving public offers empty',()=>{
  const state=fixture();
  assert.equal(check(state)[0].price,74.99);
  assert.deepEqual(publicCatalog(state,config,now).products,[]);
  for (const patch of [{directCheck:false},{sku:'wrong'},{variantId:1},{handle:'different'},{storeId:'other'},
    {market:'UK'},{currency:'EUR'},{catalogReference:'wrong'},{variant:'5-pack'},{price:0},
    {url:ref.url+'&tag=foreign'},{url:ref.url.replace('us.switch-bot.com','outside.test')},
    {validUntil:now.toISOString()},{observedAt:until.toISOString()}]){
    assert.deepEqual(check(fixture([{...ref,...patch}])),[],JSON.stringify(patch));
  }
  assert.deepEqual(check(fixture([ref,ref])),[]);
  assert.deepEqual(check({...state,catalogIdentities:{}}),[]);
  assert.deepEqual(check(state,config,{...registry,collectionLimit:1}),[]);
  assert.deepEqual(check(state,{...config,switchBotCJ:{...config.switchBotCJ,enabled:true}}),[]);
  assert.deepEqual(check(state,config,registry,until),[]);
});
test('reviewed US templates get private cards without inventing catalog identities or affiliate offers',()=>{
  const templates=config.switchBotCJ.templates;
  const rows=templates.map(t=>({...ref,catalogReference:t.slug,handle:t.handle,variantId:t.variantId,
    sku:t.sku,variant:t.pack,url:'https://us.switch-bot.com/products/'+t.handle+'?variant='+t.variantId}));
  const state=fixture(rows);
  for (const t of templates.filter(t=>!t.previewCard)) state.catalogIdentities[t.slug]=productKey('SwitchBot',t.model);
  const all=check(state);
  assert.equal(all.length,8);
  assert.equal(all.filter(p=>p.card).length,6);
  assert.equal(all.find(p=>p.slug==='switchbot-hub-mini').pack,'White / 1-pack');
  assert.deepEqual(publicCatalog(state,config,now).products,[]);
  for (const [i,t] of templates.entries()) {
    assert.equal(all[i].url,rows[i].url);
    assert.equal(all[i].pack,t.packLabel||t.pack);
    assert.equal(all[i].card?.name,t.previewCard?t.name:undefined);
  }
  const t=templates.find(t=>t.previewCard);
  const r=rows.find(row=>row.catalogReference===t.slug);
  assert.deepEqual(check(fixture([{...r,variant:'wrong package'}])),[]);
  assert.deepEqual(check(fixture([{...r,sku:'wrong'}])),[]);
  assert.deepEqual(check(fixture([r]),config,registry,until),[]);
  const sold=check(fixture([{...r,available:false}]))[0];
  assert.ok(sold.card && !('price' in sold) && !('url' in sold));
  assert.deepEqual(check({...fixture([r]),catalogIdentities:{[t.slug]:'another-model'}}),[]);
  assert.deepEqual(check({...fixture([r]),catalogIdentities:{other:productKey('SwitchBot',t.model)}}),[]);
  const disabled=structuredClone(config);
  delete disabled.switchBotCJ.templates.find(p=>p.slug===t.slug).previewCard;
  assert.deepEqual(check(fixture([r]),disabled),[]);
});
test('out of stock check contains no price or destination; malformed data stays hidden',()=>{
  const [checkOut]=check(fixture([{...ref,available:false}]));
  assert.equal(checkOut.available,false);
  assert.equal('price' in checkOut,false);
  assert.equal('url' in checkOut,false);
  assert.deepEqual(check(fixture([{...ref,available:null}])),[]);
});
test('only the opted-in local preview exposes the limited, expiring store check',async t=>{
  const project=await example(t);
  await writeFile(join(project,'reports/commerce/switchbot-cj.local.json'),JSON.stringify({publisherCompanyId:'987654',websiteId:'987655'}));
  for(const enabled of [false,true]) {
    let clock=now;
    const server=createPreview({project,now:()=>clock,switchBotPreview:enabled});
    server.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(()=>new Promise(done=>server.close(done)));
    const origin='http://127.0.0.1:'+server.address().port;
    const get=async()=> (await fetch(origin+'/__local/catalog')).json();
    const response=await get();
    assert.deepEqual(response.products,[]);
    assert.equal('switchBotPreview' in response,enabled);
    if(enabled) assert.equal(response.switchBotPreview[0].url,ref.url);
    assert.doesNotMatch(JSON.stringify(response),/987654|987655|editorialCostUSD|commission|rightsEvidence|fingerprint|publisherCompanyId|websiteId/);
    assert.equal((await fetch(origin+'/reports/commerce/switchbot-cj.local.json')).status,404);
    clock=until;
    assert.deepEqual((await get()).switchBotPreview??[],[]);
  }
});
