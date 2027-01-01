import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {parse} from 'yaml';
import {c120Model, c120Pair, c120Path, c120Sources, isNestDisplay, cameraCards, c120Cards} from '../src/lib/c120.ts';
import {comparisonConfigs} from '../src/lib/comparison-content.ts';
import {cameraView,comparisonSetup} from '../src/lib/camera-view.ts';

const read = path => readFileSync(new URL('../src/'+path, import.meta.url), 'utf8');
const load = slug => parse(read('content/products/'+slug+'.yaml'));
const tapo = load('tapo-c120-security-camera');
const eufy = load('eufy-security-indoor-cam-c120');
const display = load('google-nest-hub-2nd-gen');

test('recording card choices are restricted to the documented capacity of the two fixed cameras',()=>{
  assert.deepEqual(c120Cards.map(c=>[c.gb,c.fits]),[
    [32,'both'],[64,'both'],[128,'both'],[256,'tapo'],[512,'tapo'],[1000,'neither']
  ]);
  for(const card of c120Cards) {
    const models=c120Pair([tapo,eufy]).filter(({info})=>info.storageLimit>=card.gb);
    assert.deepEqual(models.map(m=>m.id),{both:['tapo','eufy'],tapo:['tapo'],neither:[]}[card.fits]);
  }
  assert.equal(c120Cards.at(-1).label,'1 TB or more');
});

test('card choice works without scripts, filters both sets of purchase actions and explains the evidence',()=>{
  const choice=read('components/C120Choice.astro');
  const layout=read('layouts/CompareLayout.astro');
  assert.match(choice,/<label for="camera-card">/);
  assert.match(choice,/id="camera-card" aria-controls="camera-match"/);
  assert.match(choice,/data-fits=\{card.fits\}/);
  assert.match(choice,/checks capacity only/);
  assert.match(choice,/\[data-fits="neither"\]:checked\) ~ :global\(#comparison-table a\[data-fh-amazon-cta\]\)/);
  assert.match(choice,/\[data-fits="tapo"\]:checked\) ~ :global\(#comparison-table a\[data-fh-amazon-cta\]\[data-product-slug="eufy-security-indoor-cam-c120"\]\)/);
  for (const source of ['tapoCard','eufyCard','eufyContinuous']) {
    assert.ok(choice.includes('href={sources.'+source+'}'));
    assert.match(c120Sources[source],/^https:\/\/(?:www\.tp-link\.com\/us\/|service\.eufy\.com\/article-description\/)/);
  }
  assert.match(layout,/href="#camera-choice"/);
  assert.match(layout,/href="\/plans\/front-door\/"/);
});

test('the published porch fragment has a native outdoor view and a route back when the module fails',()=>{
  const choice=read('components/C120Choice.astro');
  const layout=read('layouts/CompareLayout.astro');
  assert.match(choice,/id="porch" class="porch-entry"/);
  assert.match(choice,/class="change-location" href="#camera-choice"/);
  assert.ok(choice.includes(':has(#porch:target:not([hidden])):has(#camera-inside:checked) :is(fieldset,.inside,.eufy,.larger)'));
  assert.ok(choice.includes(':has(#porch:target:not([hidden])) ~ :global(#comparison-table a[data-fh-amazon-cta][data-product-slug="eufy-security-indoor-cam-c120"])'));
  assert.ok(layout.includes('if (porch) porch.hidden = true'));
  assert.ok(layout.indexOf('outside.checked = true')>0&&layout.indexOf('outside.checked = true')<layout.indexOf('porch.hidden = true'));
});

test('explicit camera navigation tolerates a lost anchor and never guesses from analytics',()=>{
  for (const value of ['porch','nest-view']) {
    assert.equal(cameraView('#'+value,''),value);
    assert.equal(cameraView('','?view='+value+'&utm_source=pinterest'),value);
    assert.equal(cameraView('#other','?view='+value),null);
    assert.equal(cameraView('','?utm_content='+value),null);
  }
  assert.equal(cameraView('#porch','?view=nest-view'),'porch');
  for(const query of ['','?view=','?view=outside','?view=porch&view=nest-view','?view=porch&view=porch'])
    assert.equal(cameraView('',query),null);
});

test('an outdoor link respects the porch power choice, not tracking parameters',()=>{
  const battery={need:'porch', power:'battery'};
  for (const [hash,query] of [['#porch',''],['','?view=porch'],['#porch','?view=nest-view']]) {
    assert.equal(comparisonSetup(hash,query,battery),'battery');
    assert.equal(comparisonSetup(hash,query,{need:'entry',power:'battery'}),'outside');
    assert.equal(comparisonSetup(hash,query,{need:'porch',power:'unsure'}),'outside');
    assert.equal(comparisonSetup(hash,query),'outside');
  }
  assert.equal(comparisonSetup('','?utm_content=porch_qr'),undefined);
  assert.equal(comparisonSetup('','?utm_content=porch_qr',battery),'battery');
  assert.equal(comparisonSetup('','',{need:'porch',power:'outlet'}),'outside');
  assert.equal(comparisonSetup('','',{need:'porch',power:'unsure'}),undefined);
  for(const [hash,query] of [['#camera-choice',''],['#nest-view',''],['','?view=porch&view=bad'],['','?view=indoor']])
    assert.equal(comparisonSetup(hash,query,battery),undefined);
});

test('only a verified Tapo gets a direct, disclosed purchase option next to the Nest limit',()=>{
  const nest=read('components/C120Nest.astro');
  assert.match(nest,/c120Model\(camera\) === c120Models\.tapo/);
  assert.match(nest,/href=\{offer\.affiliateUrl\}/);
  assert.match(nest,/rel="nofollow sponsored noopener" referrerpolicy="strict-origin"/);
  assert.match(nest,/aria-describedby="nest-commission"/);
  assert.match(nest,/may earn a commission/);
  assert.match(nest,/data-cta-position="c120_nest"/);
  assert.match(nest,/data-product-slug=\{offer\.slug\}/);
  assert.match(nest,/href="\/product\/tapo-c120-security-camera\/#nest-view"/);
  assert.match(nest,/\[data-local-offer\]:not\(\[hidden\]\) a\[href\]/);
  assert.match(nest,/<summary>How do I connect it\?<\/summary>/);
  assert.match(nest,/@media \(min-width:64rem\)[\s\S]*a\[data-fh-amazon-cta\] \{display:none\}/);
  assert.doesNotMatch(nest,/\$\d|in stock/i);
});

test('camera links have distinct 1200 by 630 share cards with the buying constraints in text',()=>{
  assert.notEqual(cameraCards.nest.path,cameraCards.porch.path);
  assert.match(cameraCards.porch.alt,/power adapter indoors.*indoor use only/);
  assert.match(cameraCards.nest.alt,/10 minutes.*restart/);
  for(const {path} of Object.values(cameraCards)){
    const file=readFileSync(new URL('../public'+path,import.meta.url));
    assert.equal(file.subarray(1,4).toString(),'PNG');
    assert.deepEqual([file.readUInt32BE(16),file.readUInt32BE(20)],[1200,630]);
  }
});

test('the original C120 comparison URL keeps both products in a consistent display order',()=>{
  const config = comparisonConfigs.find(c => '/compare/'+c.slugs.join('-vs-')+'/' === c120Path);
  assert.ok(config);
  assert.equal(config.title, 'Tapo C120 vs eufy Indoor Cam C120');
  for(const products of [config.slugs.map(load), [tapo,eufy]]){
    const pair = c120Pair(products);
    assert.deepEqual(pair.map(({id,info,product})=>[id,product.asin,info.storageLimit]),
      [['tapo','B0CH45HPZT',512],['eufy','B08571VZ3Q',128]]);
    for(const {info,product} of pair){
      assert.equal(c120Model(product),info);
      assert.equal(product.affiliateUrl,'https://www.amazon.com/dp/'+product.asin+'?tag=flowhomedev-20');
      assert.doesNotMatch(info.description,/\$\d|in stock|hands-on/i);
    }
  }
});

test('do not promote an ambiguous or misdirected C120',()=>{
  for(const [camera,other] of [[tapo,eufy],[eufy,tapo]]){
    assert.equal(c120Pair([camera]),undefined);
    assert.equal(c120Pair([camera,other,camera]),undefined);
    for(const patch of [{catalogActive:false},{catalogActive:undefined},{slug:other.slug},{model:other.model},
      {asin:other.asin},{affiliateUrl:other.affiliateUrl},{affiliateUrl:camera.affiliateUrl.replace('flowhomedev-20','bad-20')}]){
      const invalid={...camera,...patch};
      assert.equal(c120Model(invalid),undefined);
      assert.equal(c120Pair([invalid,other]),undefined);
      assert.equal(c120Pair([invalid,other,camera]),undefined);
    }
  }
});

test('Nest advice is for the verified second-generation display and linked to the manufacturer',()=>{
  assert.equal(isNestDisplay(display),true);
  assert.equal(c120Model(display),undefined);
  for(const wrong of [tapo,eufy,{...display,catalogActive:false},{...display,model:'Google Nest Hub Max'},
    {...display,affiliateUrl:eufy.affiliateUrl}]) assert.equal(isNestDisplay(wrong),false);
  assert.equal(c120Sources.tapoGoogle,'https://www.tp-link.com/us/support/faq/4730/');
  const nest=read('components/C120Nest.astro');
  assert.match(nest,/10 minutes/);
  assert.match(nest,/href=\{c120Sources\.tapoGoogle\}/);
  assert.match(nest,/#store-choices/);
  assert.match(nest,/hasn’t tested this pairing/);
});

test('the placement choice uses native inputs and only sends verified model links to Amazon',()=>{
  const html=read('components/C120Choice.astro');
  assert.match(html,/type="radio"/);
  assert.match(html,/href=\{product\.affiliateUrl\}/);
  assert.match(html,/data-cta-position="c120_choice"/);
  assert.match(html,/data-product-slug=\{product\.slug\}/);
  assert.match(html,/href="\/product\/blink-outdoor-4\/"/);
  assert.match(html,/Neither C120 runs on batteries/);
  assert.match(html,/Keep its power adapter indoors/);
  assert.doesNotMatch(html,/\$\d|in stock|<script/i);
});
