import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
import {parse} from 'yaml';
import {documentedRole} from '../src/lib/buying-fit.ts';
import {cameraFit} from '../src/lib/camera-intent.ts';
import {matchesCatalogQuery,recoveryQueries} from '../src/lib/catalog-filter.js';
import {decisionHighlight,pickerAction} from '../src/lib/decision-facts.ts';
import {cardComparisons} from '../src/lib/card-compare.ts';

const dir=new URL('../src/content/products/',import.meta.url);
const products=readdirSync(dir).filter(f=>f.endsWith('.yaml')).map(f=>parse(readFileSync(new URL(f,dir),'utf8'))).filter(p=>p.catalogActive);
const index=products.map(({name,slug,asin,model,brand,category,wifi},i)=>({
  name,slug,asin,model,brand,category,wifi,systems:documentedRole(products[i])?.systems,cameraFit:cameraFit(products[i])
}));
const results=q=>index.filter(p=>matchesCatalogQuery(p,q)).map(p=>p.slug).sort();
const tapo='tapo-c120-security-camera', eufy='eufy-security-indoor-cam-c120', blink='blink-outdoor-4';

test('requests to avoid batteries return only documented plug-in cameras on both surfaces',()=>{
  for(const q of ['camera with no battery','camera without batteries','battery-free cameras','camera without a battery','camera not battery powered']){
    assert.deepEqual(results(q),[eufy,tapo],q);
  }
  assert.deepEqual(results('outdoor camera with no battery'),[tapo]);
  assert.deepEqual(results('battery camera without a battery'),[]);
  assert.deepEqual(results('camera no outlet'),['arlo-essential-outdoor-camera',blink]);
  for(const q of ['camera with no battery 8k','no battery camera solar']){
    assert.deepEqual(recoveryQueries(index,q),['plug-in camera']);
  }
  for(const q of ['camera without Wi-Fi','no hub smart plug','switch without neutral wire']){
    assert.deepEqual(results(q),[]);
    assert.deepEqual(recoveryQueries(index,q),[]);
  }
});

test('wireless is ambiguous and does not imply battery power or permit ignoring outdoor placement',()=>{
  const q='wireless outdoor camera';
  assert.deepEqual(results(q),[]);
  const options=recoveryQueries(index,q);
  assert.deepEqual(options,['outdoor battery camera','outdoor plug-in camera']);
  assert.deepEqual(results(options[1]),[tapo]);
  assert.deepEqual(results('indoor and outdoor camera'),[tapo]);
  assert.deepEqual(results('camera with local storage and no subscription required'),[blink,eufy,tapo]);
});

test('natural compatibility requests require a documented function, not a brand mention',()=>{
  for(const q of ['camera that works with Alexa','Alexa-compatible camera','cameras compatible with Alexa','camera which supports Alexa']){
    assert.deepEqual(results(q),[blink,tapo],q);
    assert.equal(matchesCatalogQuery({category:'security-camera',name:'Alexa camera'},q),false);
  }
  assert.deepEqual(results('camera that works with Google Home outside'),[tapo]);
  assert.deepEqual(results('smart plug that works with Alexa'),['tp-link-kasa-smart-plug-mini']);
  assert.deepEqual(results('smart plug that works with Alexa without a hub'),[]);
  assert.deepEqual(results('camera that works with Alexa with no battery'),[tapo]);
});

test('self-emptying searches require the reviewed dock model',()=>{
  const expected=['irobot-roomba-j7-plus','roborock-q5-plus'];
  for(const q of ['self-emptying vacuum','auto empty robot vacuum']){
    assert.deepEqual(results(q),expected);
    for(const item of index.filter(p=>expected.includes(p.slug)))assert.equal(matchesCatalogQuery({...item,asin:'unknown'},q),false);
  }
});

test('all reviewed card pairs have a grounded, reversible choice highlight',()=>{
  for(const [id,model] of cardComparisons(products)){
    for(const {slug} of model.choices){
      const highlight=decisionHighlight(id,slug);
      assert.ok(highlight,id+' and '+slug);
      assert.notEqual(highlight.values[0],highlight.values[1]);
      assert.deepEqual(highlight.values,[...decisionHighlight(slug,id).values].reverse());
    }
  }
  assert.equal(decisionHighlight(tapo,eufy).label,'Placement');
  assert.equal(decisionHighlight('irobot-roomba-j7-plus','roborock-q5-plus').label,'Navigation');
  assert.equal(decisionHighlight('unknown',tapo),undefined);
});

test('the picker does not offer a second model that does not exist',()=>{
  for(const id of ['ring-video-doorbell-wired','levoit-core-300s-air-purifier','meross-smart-garage-door-opener','aqara-motion-sensor-p1']){
    const action=pickerAction(id,[],[id]);
    assert.equal(action.broaden,false);
    assert.doesNotMatch(action.heading,/two models/i);
    assert.equal(action.entry,id==='ring-video-doorbell-wired');
  }
  assert.equal(pickerAction(tapo,[blink],[tapo]).broaden,true);
  assert.equal(pickerAction(tapo,[blink],[tapo,blink]).broaden,false);
});
