import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {periodFor,combine} from '../scripts/lib/income.mjs';
import {firstSignals,recordSignals} from '../scripts/lib/commission-signals.mjs';
import {markdown} from '../scripts/commerce-income.mjs';

function cut({day='2026-12-29',sale,store}={}){
  const now=new Date(day+'T12:00:00Z'),period=periodFor(now);
  const cj=sale?{rows:[],sales:{status:'complete',unassigned:0,originals:1,positivePending:0,positiveFirm:0,
    positiveWithLink:0,pendingUSD:0,firmUSD:0,...sale}}:null;
  const amazon=store?{complete:true,from:period.from,through:period.through,checkedAt:now.toISOString(),
    source:'amazon.products',tag:period.amazonTag,market:'US',currency:'USD',clicks:4,orders:2,
    shipped:2,netUSD:3.4,excludesBonus:true,...store}:null;
  return combine({now,period,cj,amazon,asins:new Map()});
}
const pending={positivePending:1,pendingUSD:4};
const firm={positiveFirm:1,positiveWithLink:1,firmUSD:4};
test('a partial cut preserves CJ pending and firm signals independently of GA4 and Amazon',()=>{
  const report=cut({sale:{...pending,...firm,originals:2}});
  const rows=firstSignals([],report);
  assert.deepEqual(rows.map(x=>[x.kind,x.count,x.withEntry]),[['cj_pending',1,null],['cj_firm',1,1]]);
  assert.equal(report.netUSD,null);
  assert.equal(report.per100,null);
  assert.equal(firstSignals([],cut({sale:pending})).length,1);
  assert.match(markdown({...report,signals:rows}),/primera señal firme/);
});
test('overlap, reversals and lost coverage never double count or carry forward income',()=>{
  const first=firstSignals([],cut({sale:pending}));
  const next=firstSignals(first,cut({sale:firm,day:'2026-12-30'}));
  assert.equal(first.length,1);
  assert.equal(next.length,2);
  const reversed=cut({sale:{firmUSD:-4},store:{netUSD:0},day:'2026-12-31'});
  assert.deepEqual(firstSignals(next,cut({sale:{...firm,firmUSD:20},day:'2026-12-31'})),next);
  assert.deepEqual(firstSignals(next,reversed),next);
  assert.deepEqual(firstSignals(next,cut({day:'2027-01-31'})),next);
  assert.equal(reversed.netUSD,-4);
  assert.equal(reversed.milestone.cj,'none');
  assert.match(markdown({...reversed,signals:next}),/CJ · sin comisión positiva confirmada/);
});
test('only verified positive Amazon balances with shipments qualify, separated by tag',()=>{
  const old=firstSignals([],cut({day:'2026-12-28',store:{}}));
  const both=firstSignals(old,cut({store:{}}));
  assert.deepEqual(both.map(r=>[r.tag,r.count]),[['flowhome-20',2],['flowhomedev-20',2]]);
  assert.deepEqual(firstSignals([],cut({store:{shipped:0}})),[]);
  assert.deepEqual(firstSignals([],cut({store:{netUSD:-3}})),[]);
  assert.deepEqual(firstSignals([],cut({sale:{...firm,unassigned:1}})),[]);
  assert.deepEqual(firstSignals([],cut({sale:firm,day:'2026-12-19'})),[]);
});
test('preserve CJ evidence with unrelated adjustments and reject injected or inconsistent history',()=>{
  const report=cut({sale:{...firm,firmUSD:-1}});
  const [row]=firstSignals([],report);
  assert.equal(row.windowUSD,-1);
  for(const change of [{count:0},{tag:'other'},{withEntry:2},{observedAt:'2028-01-01T00:00:00.000Z'},
    {from:'2026-01-01'},{kind:'unknown'},{extra:'<script>'},{windowUSD:null}])
    assert.throws(()=>firstSignals([{...row,...change}],report));
  assert.throws(()=>firstSignals([row,row],report));
  assert.match(markdown({...report,signals:null}),/No se pudo comprobar/);
});
test('journal writes aggregates once under a temporary path and preserves malformed files',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'fh-signals-'));
  const path=join(dir,'signals.json');
  t.after(async()=>{await unlink(path).catch(()=>{});await rmdir(dir);});
  assert.deepEqual(await recordSignals(path,cut()),[]);
  await assert.rejects(readFile(path),{code:'ENOENT'});
  const report=cut({sale:firm});
  report.privateId='do-not-save';
  report.products=[{orderId:'do-not-save'}];
  const initial=await recordSignals(path,report);
  const text=await readFile(path,'utf8');
  assert.doesNotMatch(text,/do-not-save/);
  assert.deepEqual(await recordSignals(path,cut()),initial);
  assert.equal(await readFile(path,'utf8'),text);
  for(const invalid of ['{','{}','[{"kind":"unknown"}]']){
    await writeFile(path,invalid);
    await assert.rejects(recordSignals(path,report));
    assert.equal(await readFile(path,'utf8'),invalid);
  }
});
