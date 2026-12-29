import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {withReportLock} from '../scripts/lib/report-lock.mjs';

async function lock(t){
  const root=await mkdtemp(join(tmpdir(),'flowhome-report-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return join(root,'report.lock');
}
const prior=JSON.stringify({pid:200,startedAt:'2026-01-12T01:00:00.000Z'});
test('only one report writer can recover a dead monitor, including the previous local format',async t=>{
  const path=await lock(t);
  await writeFile(path,prior);
  let n=0;
  const results=await Promise.all(Array.from({length:8},()=>withReportLock(path,async()=>{
    n++;
    await new Promise(resolve=>setTimeout(resolve,60));
    return {status:'ok'};
  },pid=>pid===200)));
  assert.equal(n,1);
  assert.equal(results.filter(x=>x.status==='busy').length,7);
  assert.deepEqual(await readdir(join(path,'..')),[]);
});
test('live, recent, missing and unreadable ownership never authorize a takeover',async t=>{
  const path=await lock(t);
  for(const val of [prior,JSON.stringify({pid:process.pid,startedAt:'2024-01-10T00:00:00.000Z'}),
    JSON.stringify({pid:200,startedAt:new Date().toISOString()}),'','{','{}']){
    await writeFile(path,val);
    const guard=val===prior?()=>false:val.includes(String(process.pid))?undefined:()=>true;
    assert.equal((await withReportLock(path,assert.fail,guard)).status,'busy');
    assert.equal(await readFile(path,'utf8'),val);
  }
});
test('an exception releases its own generation, never a successor',async t=>{
  const path=await lock(t);
  await assert.rejects(withReportLock(path,()=>{throw Error('test failure');}),/test failure/);
  await withReportLock(path,()=>writeFile(path,prior));
  assert.equal(await readFile(path,'utf8'),prior);
});
