import {test} from 'node:test';
import defaults from '../data/commerce-cycle.json' with {type:'json'};
import {evaluateCatalog,ingestEnvelope,mergeEvidence,validateCycleConfig} from '../scripts/lib/commerce-cycle-core.mjs';
import {selectUS} from '../scripts/discovery/us-selection.mjs';
import assert from 'node:assert/strict';
import {onlineBatch,publicFile} from '../scripts/cloud/online-catalog.mjs';
import {releaseSnapshot} from '../scripts/cloud/release-snapshot.mjs';
import {buildAffiliateUrl} from '../src/lib/amazon.ts';

const now=new Date('2026-08-05T17:04:00.000Z'),at=ms=>new Date(+now+ms).toISOString();
const asin='B00TEST123',slug='example-switch';
const profile={slug,asin,catalogActive:true,affiliateUrl:buildAffiliateUrl(asin),brand:'Example',model:'HS200'};
const trial={slug,brand:profile.brand,model:profile.model,stage:'trial',expiresAt:at(300000),score:41};
const offer={slug,affiliateAsin:asin,state:'listed',commissionValidUntil:at(120000),grossCommissionUSD:1.5,
  demand:{periodEnd:at(-4000),value:4,metric:'US-search-clicks'},
  view:{...profile,store:'Amazon US',observedAt:at(-12000),validUntil:at(360000),role:'primary',price:60,currency:'USD',url:'https://source.example.test/item'}};
const asOf=at(-500);
function project({row={},update={},view={},existing=true,products=existing?[profile]:[],direct=false}={}){
  const entry={...trial,...row};
  const scout={asOf,from:asOf,ranked:existing?[entry]:[],admissions:existing?[]:[entry]};
  const report={generatedAt:asOf,evaluations:direct?[]:[{...offer,...update,view:{...offer.view,...view}}]};
  return onlineBatch({scout,report,products,now});
}
test('public output does not include initial editorial exploration, certificates, or mere rankings',()=>{
  for(const stage of ['explore','research','monitor'])assert.deepEqual(project({row:{stage}}).items,[]);
  assert.equal(project({update:{demand:null},row:{search:{impressions:2,clicks:0}}}).items.length,0);
  assert.equal(project({direct:true}).items.length,0);
});
test('commercial recommendation never lives past commission, availability or demand evidence',()=>{
  assert.deepEqual(project().items,[{slug,expiresAt:offer.commissionValidUntil}]);
  for(const update of [{commissionValidUntil:at(-1)},{grossCommissionUSD:0.1},{assumptions:['rate']},{demand:null},{reasons:['insufficient_expected_net']}])
    assert.equal(project({update}).items.length,0);
  for(const view of [{validUntil:at(-1)},{currency:'CAD'},{store:'Other'},{model:'other'}])
    assert.equal(project({view}).items.length,0);
});
test('exact approved product without a detail page adds a short-lived card, no price, URL or private score',()=>{
  const card=project({existing:false}).items[0];
  assert.deepEqual(card,{slug,expiresAt:offer.commissionValidUntil,addition:{asin,brand:'Example',model:'HS200'}});
  assert.equal(project({existing:false,update:{affiliateAsin:null}}).items.length,0);
  assert.equal(project({existing:false,products:[{...profile,slug:'other'}]}).items.length,0);
  assert.throws(()=>publicFile({version:1,asOf,items:[{...card,addition:{...card.addition,model:'<b>fake</b>'}}]},now));
});
test('measured channel requires attributable earnings and a valid active destination',()=>{
  const row={stage:'measured',observation:{orders:2,clicks:40,netUSD:15,per100:37.5,until:+now+1000}};
  assert.equal(project({direct:true,row}).items[0].expiresAt,at(1000));
  assert.equal(project({row,products:[{...profile,catalogActive:false}]}).items.length,0);
  assert.equal(project({row:{...row,observation:{...row.observation,orders:0}}}).items.length,0);
});
test('real ingestion through scoring to a new card uses the approved program and SKU, never an imported Amazon URL',()=>{
  const url='https://approved.example.test/item',validUntil=at(750000);
  const identity={market:'US',store:'Amazon US',sku:asin,brand:profile.brand,model:profile.model,sourceUrl:url};
  const source={kind:'merchant-json',id:'approved-fixture',hosts:['approved.example.test'],program:'amazon-us',
    rightsEvidence:'test fixtures only',validUntil,scopes:['offers','commission','demand']};
  const model={...profile,market:'US',name:'Example switch',role:'primary',purpose:'Use a switch',conditions:'Check fit',
    editorialEvidence:'test only',editorialConfidence:0.95,validUntil,stores:{'Amazon US':{sku:asin,url,sourceId:source.id}}};
  const envelope={schemaVersion:1,sourceId:source.id,
    offers:[{...identity,currency:'USD',price:60,availability:'in-stock',observedAt:at(-600),validUntil,
      commissionRate:.025,commissionSource:url,commissionValidUntil:offer.commissionValidUntil,url}],
    demand:[{...identity,periodId:'a',periodStart:at(-172800000),periodEnd:at(-86400000),metric:'US-search-clicks',value:4}]};
  const run=(provider=source,data=envelope)=>{
    const config=validateCycleConfig({...defaults,approvedProducts:[model],commercialSources:[provider]});
    const incoming=ingestEnvelope(data,config,now);
    const evaluations=evaluateCatalog(mergeEvidence({},incoming),config,now);
    const report={generatedAt:now.toISOString(),evaluations,catalogReview:[]};
    const scout={...selectUS({config,now,products:[],report}),from:report.generatedAt};
    return onlineBatch({now,scout,report,products:[]}).items;
  };
  assert.deepEqual(run(),[{slug,expiresAt:offer.commissionValidUntil,addition:{asin,brand:profile.brand,model:profile.model}}]);
  assert.equal(run({...source,program:'other'}).length,0);
  for(const patch of [{availability:'out-of-stock'},{commissionRate:.001},{sku:'B000000000'},{url:profile.affiliateUrl}]){
    assert.equal(run(source,{...envelope,offers:[{...envelope.offers[0],...patch}]}).length,0);
  }
});
const rev='0'.repeat(40),tree='1'.repeat(40),commit='2'.repeat(40);
const env={GITHUB_TOKEN:'fixture',GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'manuberrocal-ai/flowhome',
  GITHUB_SHA:rev,FLOWHOME_ONLINE:'true',SNAPSHOT:Buffer.from(JSON.stringify(project())).toString('base64')};
function repo({initial=false,move=false,bad=false,changed=false}={}){
  const calls=[];let checks=0;
  const ref='refs/heads/catalog-data';
  const send=async(url,options)=>{
    assert.equal(options.redirect,'error');
    const path=url.split('/git/')[1];const body=options.body&&JSON.parse(options.body);
    calls.push({path,method:options.method,body});
    if(path==='ref/heads/main')return Response.json({object:{sha:move&&checks++?tree:rev}});
    if(path==='ref/heads/catalog-data')return initial?new Response(null,{status:404}):Response.json({ref,object:{sha:rev}});
    if(path==='commits/'+commit)return Response.json({sha:commit,tree:{sha:tree}});
    if(path.startsWith('trees/'))return Response.json({sha:path.slice(6),tree:[{path:bad?'different':'us.json',type:'blob',sha:'3'.repeat(40)}]});
    if(path==='blobs/'+'3'.repeat(40)){
      const saved=calls.find(c=>c.path==='trees').body.tree[0].content;
      return Response.json({encoding:'base64',content:Buffer.from(changed?'{}':saved).toString('base64')});
    }
    if(path==='trees')return Response.json({sha:tree});
    if(path==='commits')return Response.json({sha:commit});
    if(path==='refs/heads/catalog-data'||path==='refs')return Response.json({ref,object:{sha:commit}});
    throw Error('unexpected operation');
  };
  return {calls,send};
}
test('data publishing only updates a single JSON tree on the dedicated branch and never forces an update',async()=>{
  for(const initial of [true,false]){
    const mock=repo({initial});assert.equal(await releaseSnapshot(env,now,mock.send),1);
    const files=mock.calls.find(c=>c.path==='trees').body.tree;
    assert.equal(files.length,1);assert.equal(files[0].path,'us.json');assert.deepEqual(JSON.parse(files[0].content),project());
    const write=mock.calls.find(c=>c.path.startsWith('refs'));
    assert.equal(write.method,initial?'POST':'PATCH');
    if(initial)assert.equal(write.body.ref,'refs/heads/catalog-data');else assert.equal(write.body.force,false);
    assert.equal(mock.calls.filter(c=>c.path.includes('main')).every(c=>c.method==='GET'),true);
  }
});
test('publication fails closed on stale builds, excess fields, disabled controls or a branch already in use',async()=>{
  for(const changes of [{FLOWHOME_ONLINE:'false'},{FLOWHOME_DAILY_KILL_SWITCH:'true'},{GITHUB_REF:'refs/heads/dev'},
    {SNAPSHOT:Buffer.from(JSON.stringify({...project(),privateData:1})).toString('base64')}]){
    const mock=repo();await assert.rejects(releaseSnapshot({...env,...changes},now,mock.send));assert.equal(mock.calls.length,0);
  }
  for(const setup of [{move:true},{bad:true}]){
    const mock=repo(setup);await assert.rejects(releaseSnapshot(env,now,mock.send));
    assert.equal(mock.calls.some(c=>c.path.startsWith('refs')),false);
  }
});
test('the post-write check resolves the commit tree and verifies the exact stored JSON',async()=>{
  const mock=repo({changed:true});
  await assert.rejects(releaseSnapshot(env,now,mock.send),/unexpected_public_content/);
  assert.ok(mock.calls.some(c=>c.path==='trees/'+tree));
  assert.ok(!mock.calls.some(c=>c.path==='trees/'+commit));
});
test('zero eligible products actively replaces stale recommendations with an empty file',async()=>{
  const mock=repo(),empty=project({row:{stage:'explore'}});
  assert.equal(await releaseSnapshot({...env,SNAPSHOT:Buffer.from(JSON.stringify(empty)).toString('base64')},now,mock.send),0);
  assert.equal(JSON.parse(mock.calls.find(c=>c.path==='trees').body.tree[0].content).items.length,0);
});
