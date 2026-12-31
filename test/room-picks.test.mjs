import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'yaml';
import { devices, readSetup, publicPlanFragment, readPlanFragment } from '../src/lib/setup-plan.ts';
import { roomCard } from '../src/lib/room-card.ts';
import { choicesFor } from '../src/lib/room-choices.ts';
import { documentedRole } from '../src/lib/buying-fit.ts';
import { getLocalProductIllustration } from '../src/lib/product-image-policy.js';
import { thumbnailPath } from '../src/lib/product-thumbnails.js';
import { pickModel, roomPicks } from '../src/lib/room-picks.ts';

const items=JSON.parse(fs.readFileSync('data/rooms.json','utf8')).flatMap(r=>r.items);
const catalog={};
for(const [key,slug] of Object.entries(devices)){
  if(key==='hub')continue;
  const p=parse(fs.readFileSync('src/content/products/'+slug+'.yaml','utf8'));
  assert.equal(pickModel(p),key);
  const image=thumbnailPath(getLocalProductIllustration(p),240);
  assert.ok(image);
  catalog[key]={slug,image,systems:documentedRole(p)?.systems??''};
}
function select(input){
  const s=readPlanFragment(publicPlanFragment(readSetup(input)));
  const card=roomCard(s);
  return roomPicks(catalog,s.mode,s,devices[card.primary]??'',!card.profile);
}
test('nine room hotspots start on the exact current catalog model and use distinct options',()=>{
  assert.equal(items.length,9);
  for(const item of items){
    const result=roomPicks(catalog,item.key,null,item.slug);
    const [first,second]=result.options;
    assert.equal(first.art.slug,item.slug);
    assert.equal(first.href,'/product/'+item.slug+'/');
    assert.notEqual(first.href,second.href);
    assert.deepEqual(select({mode:item.key}),result);
    if(result.compare==='room')assert.match(item.guide,/^\/compare\//);
    if(item.key==='camera')assert.equal(result.compare,'/plans/front-door/#camera-power');
  }
});
test('the active studio device takes priority in both directions',()=>{
  for(const [mode,model,alternate,lamp] of [
    ['cleaning','robot','vacuum'],['lighting','plug','bulb','switch'],['voice','display','speaker'],
    ['lock','retrofit','deadbolt'],['camera','tapo','camera'],['bedside','bulb','hue'],
  ]){
    assert.deepEqual(select({mode,pick:model,lamp}).options.map(p=>p.art.slug),[devices[model],devices[alternate]]);
  }
});
test('a non-profile device, conflicting slug or retired model never falls through to a retailer',()=>{
  for(const input of [
    {mode:'air',pick:'botAir'}, {mode:'cleaning',pick:'botVacuum'},
    {mode:'blinds',fit:'curtain'}, {mode:'blinds',fit:'roller'}, {mode:'blinds',fit:'other'},
    {mode:'lock',pick:'botLock'}, {mode:'lighting',lamp:'switch',pick:'botPlug'},
    {mode:'voice',system:'apple'},{mode:'camera',system:'apple'},{mode:'camera',system:'google',pick:'camera'},
  ]){
    const result=select(input);
    assert.deepEqual(result.options.map(p=>p.href),['#studio']);
    assert.equal(result.compare,'');
  }
  assert.equal(pickModel({slug:devices.vacuum,asin:'B09NM56KJM',catalogActive:false}),undefined);
  assert.equal(pickModel({slug:devices.vacuum,asin:'B0CH45HPZT',catalogActive:true}),undefined);
  for(const r of [
    roomPicks(catalog,'cleaning',null,devices.tapo),
    roomPicks(catalog,'cleaning',null,devices.vacuum,true),
    roomPicks({},'cleaning',null,devices.vacuum),
    roomPicks(catalog,'cleaning',readSetup({mode:'camera'})),
    roomPicks(catalog,'constructor',null),
  ])assert.deepEqual(r.options.map(p=>p.href),['#studio']);
});
test('all system and task combinations hide unsupported product recommendations',()=>{
  for(const {key:mode} of items)for(const system of ['google','alexa','apple']){
    const s=readSetup({mode,system,fit:'wand',control:'remote'});
    for(const pick of [null,...choicesFor(s).map(c=>c.id)]){
      for(const option of select({...s,pick}).options){
        if(option.art)assert.ok(option.art.systems.split(' ').includes(system));
        assert.match(option.href,/^(\/product\/|\/plans\/|#studio$)/);
      }
    }
  }
  assert.equal(select({mode:'voice',system:'google'}).options[0].art.slug,devices.nest);
  assert.equal(select({mode:'camera',system:'google',pick:'tapo'}).compare,'');
  assert.equal(select({mode:'blinds',system:'apple',control:'near',fit:'wand'}).options[0].href,'#studio');
});
test('cost and equipment guidance follows the active storage and hub, without price claims',()=>{
  const local=select({mode:'camera',storage:'local'}).options;
  assert.match(local[0].note,/Sync Module/);
  assert.match(local[1].note,/microSD/);
  const cloud=select({mode:'camera',storage:'cloud'}).options;
  assert.match(cloud[0].note,/subscription/);
  assert.match(cloud[1].note,/Tapo Care/);
  assert.match(select({mode:'blinds',fit:'wand',control:'owned'}).options[1].note,/your hub/);
  assert.match(select({mode:'air'}).options[0].note,/filters/);
  assert.doesNotMatch(JSON.stringify(items.map(i=>select({mode:i.key}))),/\$|amazon\.com|switch-bot\.com/);
});
