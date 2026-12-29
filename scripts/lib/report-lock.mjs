import {link,lstat,mkdir,readFile,rmdir,unlink,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

// Report writers share a local NTFS volume. Publish the complete owner record
// atomically, so a crash between open and write cannot leave an empty lock.
async function owner(path) {
  try {
    const info=await lstat(path);
    if(!info.isFile()||info.size>512)return null;
    return await readFile(path,'utf8');
  } catch(e){if(e.code==='ENOENT')return null;throw e;}
}
function dead(pid) {
  try {process.kill(pid,0);return false;}
  catch(e){return e.code==='ESRCH';}
}
async function reclaim(path,absent){
  const prior=await owner(path);
  let value;
  try {value=JSON.parse(prior);}catch{return false;}
  const pid=value?.pid, start=Date.parse(value?.startedAt);
  if(!Number.isSafeInteger(pid)||pid<1||pid>2147483647||!Number.isFinite(start)||
     new Date(start).toISOString()!==value.startedAt||Date.now()-start<30000||!absent(pid))return false;
  // Only one contender may examine and remove this exact dead generation.
  const guard=path+'.recover-'+pid+'-'+start;
  try {await mkdir(guard);}
  catch(e){if(e.code==='EEXIST')return false;throw e;}
  try{
    if((await owner(path))!==prior||!absent(pid))return false;
    await unlink(path);
    return true;
  }finally{await rmdir(guard);}
}
export async function withReportLock(path,work,absent=dead) {
  const token=randomUUID(), temp=path+'.'+token+'.tmp';
  const record=JSON.stringify({pid:process.pid,startedAt:new Date().toISOString(),token});
  await writeFile(temp,record,{flag:'wx',mode:0o600});
  try {
    try {await link(temp,path);}
    catch(e) {
      if(e.code!=='EEXIST')throw e;
      if(!await reclaim(path,absent))return {status:'busy'};
      try{await link(temp,path);}catch(err){if(err.code==='EEXIST')return {status:'busy'};throw err;}
    }
    try {return await work();}
    finally {if(await owner(path)===record)await unlink(path);}
  }finally {await unlink(temp);}
}
