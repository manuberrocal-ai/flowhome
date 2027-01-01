import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {publicFile} from './online-catalog.mjs';

const repo='manuberrocal-ai/flowhome';
const branch='catalog-data';
const filename='us.json';
const sha=x=>typeof x==='string'&&/^[a-f\d]{40}$/.test(x);
export async function releaseSnapshot(env,now,send=fetch){
  if(env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||!sha(env.GITHUB_SHA)||
      env.FLOWHOME_ONLINE!=='true'||env.FLOWHOME_DAILY_KILL_SWITCH==='true'||!env.GITHUB_TOKEN||
      !env.SNAPSHOT||env.SNAPSHOT.length>8192)throw Error('disabled');
  const raw=Buffer.from(env.SNAPSHOT,'base64').toString('utf8');
  const clean=publicFile(JSON.parse(raw),now);
  if(JSON.stringify(clean)!==raw||+now-Date.parse(clean.asOf)>20*60000)throw Error('stale_or_unexpected');
  const api=async(path,method='GET',body,allowMissing=false)=>{
    const res=await send('https://api.github.com/repos/'+repo+'/git/'+path,{
      method,redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+env.GITHUB_TOKEN,
        'Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},
      ...(body?{body:JSON.stringify(body)}:{})});
    if(allowMissing&&res.status===404)return null;
    if(!res.ok)throw Error('snapshot_write_failed');
    return res.json();
  };
  const atHead=async()=>{
    const tip=await api('ref/heads/main');
    if(tip.object?.sha!==env.GITHUB_SHA)throw Error('source_changed');
  };
  await atHead();
  const prior=await api('ref/heads/'+branch,'GET',undefined,true);
  if(prior&&(!sha(prior.object?.sha)||prior.ref!=='refs/heads/'+branch))throw Error('invalid_ref');
  if(prior){
    const old=await api('trees/'+prior.object.sha);
    if(old.truncated||old.tree?.length!==1||old.tree[0].path!==filename||old.tree[0].type!=='blob')throw Error('branch_in_use');
  }
  const tree=await api('trees','POST',{tree:[{path:filename,mode:'100644',type:'blob',content:raw+'\n'}]});
  if(!sha(tree.sha))throw Error('invalid_tree');
  const commit=await api('commits','POST',{message:'Refresh US opportunities '+clean.asOf,
    tree:tree.sha,parents:prior?[prior.object.sha]:[]});
  if(!sha(commit.sha))throw Error('invalid_commit');
  await atHead();
  const ref=prior?await api('refs/heads/'+branch,'PATCH',{sha:commit.sha,force:false}):
    await api('refs','POST',{ref:'refs/heads/'+branch,sha:commit.sha});
  if(ref.ref!=='refs/heads/'+branch||ref.object?.sha!==commit.sha)throw Error('write_not_confirmed');
  // The trees endpoint echoes the requested identifier even when it is a commit.
  // Resolve the commit first and verify the actual file bytes under its tree ID.
  const recorded=await api('commits/'+commit.sha);
  if(recorded.sha!==commit.sha||recorded.tree?.sha!==tree.sha)throw Error('unexpected_public_commit');
  const verify=await api('trees/'+tree.sha);
  const file=verify.tree?.[0];
  if(verify.sha!==tree.sha||verify.truncated||verify.tree?.length!==1||file.path!==filename||
     file.type!=='blob'||!sha(file.sha))throw Error('unexpected_public_tree');
  const blob=await api('blobs/'+file.sha);
  if(blob.encoding!=='base64'||Buffer.from(blob.content,'base64').toString('utf8')!==raw+'\n')
    throw Error('unexpected_public_content');
  return clean.items.length;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log('Active catalog opportunities:',await releaseSnapshot(process.env,new Date()));}
  catch{console.error('Snapshot was not confirmed. Check the source commit, data branch and permissions.');process.exitCode=1;}
}
