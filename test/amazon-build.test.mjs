import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditPage, auditBuild, auditQuiz } from '../scripts/qa/amazon-build.mjs';
import { citedAmazonAsin } from '../src/lib/editorial.ts';

const asin='B012345678';
const slug='test-model';
const base='https://www.amazon.com/dp/'+asin;
const cta='<a data-product-slug="test-model" data-fh-amazon-cta data-cta-position="buy" href="'+base+'?tag=flowhomedev-20" target="_blank" rel="nofollow sponsored noopener" referrerpolicy="strict-origin">View</a>';
const cart='<a data-cart-page-buy aria-disabled="true" data-fh-amazon-cta data-cta-position="cart_transfer" target="_blank" rel="nofollow sponsored noopener" referrerpolicy="strict-origin">Cart</a>';
const source='<a href="'+base+'" rel="noopener noreferrer">Reference</a>';
const citation='<span data-amazon-reference="'+asin+'">Listing (ASIN '+asin+')</span>';
const audit=html=>auditPage(html,'index.html',new Map([[slug,asin]]));
test('Amazon actions identify the site without sending the visitor path or query',()=>{
  for(const html of [cta,cart]){
    const path=html===cart?'cart/index.html':'index.html';
    const check=input=>auditPage(input,path,new Map([[slug,asin]]));
    assert.doesNotThrow(()=>check(html));
    assert.throws(()=>check(html.replace('noopener','noopener noreferrer')),/CTA rel/);
    assert.throws(()=>check(html.replace(' referrerpolicy="strict-origin"','')),/referrerpolicy/);
    assert.throws(()=>check(html.replace('referrerpolicy=', 'data-referrerpolicy=')),/referrerpolicy/);
    for(const other of ['unsafe-url','no-referrer','origin-when-cross-origin']){
      assert.throws(()=>check(html.replace('strict-origin',other)),/referrerpolicy/);
    }
  }
});
test('Editorial references keep the ASIN of the cited listing, never the current replacement',()=>{
  for (const url of [base, base+'?tag=flowhomedev-20', base.replace('/dp/', '/title/dp/'),
    base.replace('www.amazon.com/dp/','amazon.com/gp/product/'),base.toLowerCase()+'/ref=abc']) {
    assert.equal(citedAmazonAsin(url),asin);
  }
  for (const url of [base+'0',base.replace('amazon.com','example.com'),
    'https://developer.amazon.com/docs/alexaplus/smarthome/matter-support.html',
    'https://digprjsurvey.amazon.com/csad/help/node/GHRYQ6GHE4A5TUD2',
    'https://m.media-amazon.com/images/manual.pdf']) assert.equal(citedAmazonAsin(url),undefined);
});
test('Quiz payload never loses or swaps an active model or its tracking tag',()=>{
  const link=base+'?tag=flowhomedev-20';
  const model={slug,asin,amazonUrl:link,affiliateUrl:link};
  const run=rows=>auditQuiz('<script type="application/json" id="quiz-catalog">'+JSON.stringify(rows)+'</script>',new Map([[slug,asin]]));
  assert.equal(run([model]),1);
  for(const rows of [[],[model,model],[{...model,slug:'other'}],[{...model,amazonUrl:base}],[{...model,affiliateUrl:base}],[{...model,asin:'B000000000'}]]){
    assert.throws(()=>run(rows));
  }
});
test('A duplicate product URL in the sources cannot bypass tracking, even next to a valid button',()=>{
  for (const link of [source, source.replace('www.', ''), source.replace('/dp/', '/gp/product/'),
    source.replace(base,base+'?tag=flowhomedev-20'), source.replace(base,'https://amzn.to/example'),
    source.replace(base,'https://a.co/d/example'), cta.replace('?tag=', '?tag=flowhomedev-20&tag=')]) {
    assert.throws(()=>audit(cta+link),link);
  }
});
test('Amazon release guard keeps non-clickable citations separate from paid buttons and manuals',()=>{
  const page=audit(cta+citation+'<a href="https://developer.amazon.com/docs/alexaplus/smarthome/matter-support.html">Manual</a>');
  assert.equal(page.buttons,1);
  assert.equal(page.sources,1);
  for(const broken of [cta.replace('flowhomedev-20','flowhome-20'),cta.replace('?tag=flowhomedev-20',''),
    cta.replace(asin,'B000000000'),cta.replace('test-model','other-model'),cta.replace('data-fh-amazon-cta',''),
    cta.replace('sponsored',''),cta.replace('amazon.com','example.com'),cart]){
    assert.throws(()=>audit(broken));
  }
});
test('A retired ID in client JavaScript or an unmonetized detail page aborts the release',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'flowhome-store-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const page=join(dir,'product',slug);
  await mkdir(page,{recursive:true});
  await mkdir(join(dir,'cart'));
  await writeFile(join(dir,'cart','index.html'),cart);
  await writeFile(join(page,'index.html'),citation);
  const check=()=>auditBuild(dir,[{slug,asin}]);
  await assert.rejects(check,/Missing Amazon/);
  await writeFile(join(page,'index.html'),cta);
  assert.equal((await check()).transfers,1);
  await writeFile(join(dir,'client.js'),'const old="flowhome-20";');
  await assert.rejects(check,/retired Amazon ID/);
});
