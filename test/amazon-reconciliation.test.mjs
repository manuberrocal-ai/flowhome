import test from 'node:test';
import assert from 'node:assert/strict';
import {combine,periodFor} from '../scripts/lib/income.mjs';
import {firstSignals} from '../scripts/lib/commission-signals.mjs';
import {markdown} from '../scripts/commerce-income.mjs';

// Offline fixtures only. No observations, network, scheduler or live ledger.
const now=new Date('2026-12-29T15:00:00Z');
const period=periodFor(now);
const first='B111111111',second='B222222222';
function cut(products,overrides={},extra={}){
  const amazon={source:'amazon.products',tag:period.amazonTag,market:'US',currency:'USD',complete:true,
    from:period.from,through:period.through,checkedAt:now.toISOString(),netUSD:2,orders:3,shipped:3,
    clicks:3,excludesBonus:true,products,...overrides};
  return combine({period,now,amazon,asins:new Map([[first,'camera'],[second,'light']]),...extra});
}
const details=[{asin:first,shipped:3,netUSD:3},{asin:second,shipped:0,netUSD:-1}];

test('an Amazon headline is valid accounting evidence but cannot match a product by itself',()=>{
  const report=cut(null);
  assert.equal(report.amazon.netUSD,2);
  assert.equal(report.milestone.amazon,'summary');
  assert.equal(report.amazon.positiveAsins,null);
  assert.equal(report.per100,null);
  assert.deepEqual(firstSignals([],report).map(x=>x.kind),['amazon_firm']);
  assert.match(markdown(report),/desglose por ASIN pendiente/);
});

test('a fee adjustment and a shipment for different ASINs never establish a sale together',()=>{
  const report=cut([{asin:first,shipped:3,netUSD:0},{asin:second,shipped:0,netUSD:2}]);
  assert.equal(report.milestone.amazon,'review');
  assert.equal(report.amazon.positiveAsins,0);
  assert.equal(report.products.find(x=>x.slug==='light').priority,'revisar ajustes');
  assert.deepEqual(firstSignals([],report),[]);
  assert.equal(report.amazon.netUSD,2);
  assert.match(markdown(report),/Revisar los envíos y los ajustes/);
  const other=cut([{asin:first,shipped:3,netUSD:0},{asin:second,shipped:0,netUSD:2}],{},{asins:new Map()});
  assert.equal(other.products.length,1);
  assert.equal(other.products[0].slug,null);
  assert.equal(other.milestone.amazon,'review');
});

test('the first detailed confirmation can arrive later than the first store balance',()=>{
  const history=firstSignals([],cut(null));
  const report=cut(details);
  const verified=firstSignals(history,report);
  assert.equal(report.milestone.amazon,'confirmed');
  assert.equal(report.amazon.positiveAsins,1);
  assert.deepEqual(verified.map(x=>[x.kind,x.tag,x.count,x.windowUSD]),
    [['amazon_firm','flowhomedev-20',3,2],['amazon_matched','flowhomedev-20',1,2]]);
  assert.deepEqual(firstSignals(verified,report),verified);
  assert.throws(()=>firstSignals([verified[1]],report));
  assert.throws(()=>firstSignals([],{...report,amazon:{...report.amazon,positiveAsins:4}}));
  assert.doesNotMatch(JSON.stringify(verified),/B111111111|B222222222/);
  assert.match(markdown({...report,signals:verified}),/1 ASIN con envíos y comisión positiva/);
  assert.equal(report.products[0].priority,'priorizar');
});

test('a later return changes the current balance and does not manufacture a new milestone',()=>{
  const old=firstSignals([],cut(details));
  const corrected=cut([details[0],{asin:second,shipped:0,netUSD:-3}],{netUSD:0});
  assert.equal(corrected.milestone.amazon,'review');
  assert.equal(corrected.amazon.netUSD,0);
  assert.deepEqual(firstSignals(old,corrected),old);
  assert.deepEqual(firstSignals([],corrected),[]);
});

test('invalid ASIN types and wrong store observations cannot enter the new reporting window',()=>{
  assert.throws(()=>cut([{...details[0],asin:[first]},details[1]]));
  assert.throws(()=>cut(details,{tag:'flowhome-20'}));
  assert.throws(()=>cut(details,{checkedAt:'2026-12-28T20:00:00Z'}));
  assert.throws(()=>cut(details,{netUSD:8}));
});

test('the net per 100 uses the store total once, including refunds, before and after detail arrives',()=>{
  const google={source:'ga4.totalUsers',count:50,host:'flowhome.dev',property:'543571866',
    zone:'America/Argentina/Buenos_Aires',complete:true,from:period.from,through:period.through,checkedAt:now.toISOString()};
  const cj={rows:[],sales:{status:'complete',unassigned:0,positiveFirm:0,positivePending:0,
    positiveWithLink:0,originals:0,pendingUSD:0,firmUSD:0}};
  const summary=cut(null,{},{google,cj});
  const matched=cut(details,{},{google,cj});
  assert.equal(summary.per100,4);
  assert.equal(matched.per100,4);
  assert.equal(matched.netUSD,2);
  assert.deepEqual(summary.issues,['amazon_resumen']);
  assert.deepEqual(matched.issues,[]);
  const returned=cut([{asin:first,shipped:3,netUSD:0}],{netUSD:0},{google,cj});
  assert.equal(returned.per100,0);
  assert.equal(returned.milestone.amazon,'none');
  const rows=firstSignals(firstSignals([],summary),matched);
  assert.deepEqual(firstSignals(rows,returned),rows);
});
