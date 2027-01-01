import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {projectPicks,picksKey} from './picks.mjs';

export async function uploadPicks(batch,allowed,env,now,send=fetch){
  const {CF_ACCOUNT_ID:account,CF_NAMESPACE_ID:ns,CF_KV_TOKEN:token}=env;
  if(env.US_PICKS_UPLOAD!=='true'||env.FLOWHOME_DAILY_KILL_SWITCH==='true'||
    ![account,ns].every(v=>typeof v==='string'&&/^[0-9a-f]{32}$/.test(v))||!token)throw Error('disabled');
  const data=projectPicks(batch,now);
  if(data.items.some(x=>!allowed.has(x.slug)))throw Error('unknown_product');
  const endpoint='https://api.cloudflare.com/client/v4/accounts/'+account+'/storage/kv/namespaces/'+ns+'/values/'+picksKey;
  const response=await send(endpoint+'?expiration_ttl=86400',{method:'PUT',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!response.ok||(await response.json())?.success!==true)throw Error('write_failed');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const {readProducts}=await import('../lib/content-utils.mjs');
    const root=fileURLToPath(new URL('../../',import.meta.url));
    const allowed=new Set(readProducts(root).filter(p=>p.catalogActive===true).map(p=>p.slug));
    const batch=JSON.parse(await readFile(resolve(root,'reports/commerce/trial-picks.json'),'utf8'));
    await uploadPicks(batch,allowed,process.env,new Date());
  }catch{console.error('Selection could not be published. Check the source, settings and permissions.');process.exitCode=1;}
}
