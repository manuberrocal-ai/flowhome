import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditPage, auditBuild, auditQuiz } from '../scripts/qa/amazon-build.mjs';

const asin='B012345678';
const slug='test-model';
const base='https://www.amazon.com/dp/'+asin;
const cta='<a data-product-slug="test-model" data-fh-amazon-cta data-cta-position="buy" href="'+base+'?tag=flowhomedev-20" target="_blank" rel="nofollow sponsored noopener noreferrer">View</a>';
const cart='<a data-cart-page-buy aria-disabled="true" data-fh-amazon-cta data-cta-position="cart_transfer" target="_blank" rel="nofollow sponsored noopener noreferrer">Cart</a>';
const source='<a href="'+base+'" rel="noopener noreferrer">Reference</a>';
const audit=html=>auditPage(html,'index.html',new Map([[slug,asin]]));
test('Quiz payload never loses or swaps an active model or its tracking tag',()=>{
  const link=base+'?tag=flowhomedev-20';
  const model={slug,asin,amazonUrl:link,affiliateUrl:link};
  const run=rows=>auditQuiz('<script type="application/json" id="quiz-catalog">'+JSON.stringify(rows)+'</script>',new Map([[slug,asin]]));
  assert.equal(run([model]),1);
  for(const rows of [[],[model,model],[{...model,slug:'other'}],[{...model,amazonUrl:base}],[{...model,affiliateUrl:base}],[{...model,asin:'B000000000'}]]){
    assert.throws(()=>run(rows));
  }
});
test('Amazon release guard keeps documentary citations separate from paid buttons',()=>{
  const page=audit(cta+source);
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
  await writeFile(join(page,'index.html'),source);
  const check=()=>auditBuild(dir,[{slug,asin}]);
  await assert.rejects(check,/Missing Amazon/);
  await writeFile(join(page,'index.html'),cta);
  assert.equal((await check()).transfers,1);
  await writeFile(join(dir,'client.js'),'const old="flowhome-20";');
  await assert.rejects(check,/retired Amazon ID/);
});
