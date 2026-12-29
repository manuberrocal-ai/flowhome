import { writeFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

// On Windows a concurrent reader can briefly deny replace access. Do not unlink
// the current report: retain it intact until the new copy has been committed.
export async function writeLocal(path, value, replace=rename) {
  const temp=path+'.'+randomUUID()+'.tmp';
  await writeFile(temp,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n',{encoding:'utf8',flag:'wx'});
  try {
    for(let retry=0;;retry++) {
      try { await replace(temp,path); return; }
      catch(e) {
        if (!['EBUSY','EACCES','EPERM'].includes(e.code) || retry>=6) throw e;
        await new Promise(done=>setTimeout(done,20*2**retry));
      }
    }
  } catch(e) { await unlink(temp).catch(()=>{}); throw e; }
}
