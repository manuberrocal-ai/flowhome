import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {parse} from 'yaml';
import {garage,isGarageKit,garagePath,motorAdvice} from '../src/lib/garage-fit.ts';
import {acceptsQuizSpace,matchesQuizSpace,selectRecommendationResult} from '../src/lib/quiz-recommend.ts';
import {priceCheckOnly,setupChoice} from '../src/lib/quiz-recovery.ts';
import {packageNote} from '../src/lib/buying-fit.ts';

const folder=new URL('../src/content/products/',import.meta.url);
const products=readdirSync(folder).filter(f=>f.endsWith('.yaml'))
  .map(f=>parse(readFileSync(new URL(f,folder),'utf8'))).filter(p=>p.catalogActive);
const model=products.find(p=>p.slug===garage.slug);
const now=new Date('2026-12-28T06:00:00Z');
const state={goal:'security',installation:'advanced',ecosystem:'open',extra:'open',budget:'open'};
test('MSG100 owners can find the official setup and troubleshooting guides without using a store link',()=>{
  const page=readFileSync(new URL('../src/pages/product/[slug].astro',import.meta.url),'utf8');
  const guide=readFileSync(new URL('../src/components/GarageGuide.astro',import.meta.url),'utf8');
  assert.match(page,/data-cta-position="profile_first"[\s\S]*?forGarage && <a class="choose-compare" href="#garage-setup"[\s\S]*?forGarage && <a class="choose-compare" href="#msg100-install"/);
  assert.equal(guide.match(/id="msg100-install"/g)?.length,1);
  assert.match(guide,/href="#garage-check"/);
  assert.match(guide,/href=\{garage.install\}/);
  assert.match(guide,/href=\{garage.statusHelp\}/);
  assert.equal(garage.install,'https://www.meross.com/en-gc/support/fAQ/679.html');
  assert.equal(garage.statusHelp,'https://www.meross.com/en-gc/support/FAQ/406.html');
  assert.match(guide,/Never bridge unidentified terminals/);
});
test('MSG100 title, manufacturer checks and seller link are bound to one catalog record',()=>{
  assert.deepEqual(products.filter(isGarageKit),[model]);
  assert.equal(model.affiliateUrl,'https://www.amazon.com/dp/B084Z5QZR2?tag=flowhomedev-20');
  assert.equal(model.name,'Meross MSG100 Garage Door Opener');
  assert.equal(model.installation.assessment,'advanced');
  assert.match(garage.title,/MSG100.*Setup/);
  assert.match(garage.description,/accessory.*wired sensor.*HomeKit/);
  assert.doesNotMatch(garage.title+garage.description,/review|guaranteed|\$|works with/i);
  assert.equal(garagePath,'/product/'+model.slug+'/#garage-check');
  assert.match(packageNote(model),/required accessory/);
  for(const key of ['checker','kit','accessory'])assert.ok(model.installation.sources.some(s=>s.url===garage[key]));
  for(const changes of [{asin:'B084Z5QZR3'},{model:'MSG100HK'},{slug:'other'},{category:'smart-lock'}])assert.ok(!isGarageKit({...model,...changes}));
});
test('unresolved motor or accessory suspends the sales prompt, with no automatic compatibility verdict',()=>{
  for(const raw of ['','anything','direct?','Direct','__proto__','homekit','https://example.test'])assert.equal(motorAdvice(raw),undefined);
  for(const option of ['accessory','unclear']){
    assert.equal(motorAdvice(option).hold,true);
    assert.equal(motorAdvice(option).url,garage.accessory);
  }
  assert.equal(motorAdvice('direct').hold,false);
  assert.equal(motorAdvice('direct').url,garage.homeKit);
  assert.match(motorAdvice('direct').text,/logo/);
});
test('a buyer who verified an accessory can compare the kit without claiming direct fit',()=>{
  for(const flag of [false,null,1,'true','yes',{},undefined]){
    assert.equal(motorAdvice('accessory',flag).hold,true);
  }
  const advice=motorAdvice('accessory',true);
  assert.equal(advice.hold,false);
  assert.equal(advice.url,garage.accessory);
  assert.match(advice.title,/still needs the accessory/);
  assert.match(advice.text,/ships separately.*extra cost/);
  assert.doesNotMatch(advice.text,/free|guaranteed|direct fit/i);
  assert.equal(motorAdvice('unclear',true).hold,true);
  assert.deepEqual(motorAdvice('direct',true),motorAdvice('direct'));
  for(const raw of ['','accessory?confirmed','accessory-confirmed','confirmed','__proto__']){
    assert.equal(motorAdvice(raw,true),undefined);
  }
});
test('garage intent never substitutes a doorbell or grants unsupported assistant or budget matches',()=>{
  const pool=products.filter(p=>matchesQuizSpace(p,'security','garage'));
  assert.deepEqual(pool,[model]);
  for(const goal of ['energy','cleaning','entertainment','comfort'])assert.equal(acceptsQuizSpace(goal,'garage'),false);
  assert.deepEqual(selectRecommendationResult(state,pool,4,now).recommendations,pool);
  for(const ecosystem of ['apple','alexa','google','smartthings']){
    const wanted={...state,ecosystem};
    assert.deepEqual(selectRecommendationResult(wanted,pool,4,now).recommendations,[]);
    assert.equal(priceCheckOnly(model,wanted,now),false);
    assert.equal(setupChoice(wanted,pool,now),null);
  }
  const small={...state,budget:'under50'};
  assert.equal(priceCheckOnly(model,small,now),true);
  assert.deepEqual(selectRecommendationResult(small,pool,4,now).recommendations,[]);
  const simple={...state,installation:'plug-and-play'};
  assert.deepEqual(selectRecommendationResult(simple,pool,4,now).recommendations,[]);
  assert.equal(setupChoice(simple,pool,now)?.installation,'advanced');
  assert.equal(simple.installation,'plug-and-play');
});
