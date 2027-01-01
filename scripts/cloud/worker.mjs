import {projectPicks,picksKey} from './picks.mjs';
import {key, permitted, policy, publicOffers} from './public-offers.mjs';

const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
export async function serve(request,env,p=policy,clock=()=>new Date()) {
  const selection=request.url==='https://flowhome.dev/api/catalog/picks';
  if(!selection && request.url!=='https://flowhome.dev/api/catalog/offers') return new Response(null,{status:404,headers});
  if(request.method!=='GET') return new Response(null,{status:405,headers:{...headers,Allow:'GET'}});
  try {
    if(selection){
      if(env.US_PICKS_ENABLED!=='true')return new Response(null,{status:503,headers});
      const batch=await env.US_PICKS.get(picksKey,{type:'json',cacheTtl:60});
      return Response.json(projectPicks(batch,clock()),{headers});
    }
    if(env.US_OFFERS_ENABLED==='true' && permitted(p,env.WEBSITE_ID,clock())) {
      const value=await env.US_OFFERS.get(key,{type:'json',cacheTtl:60});
      return Response.json(publicOffers(value,p,env.WEBSITE_ID,clock()),{headers});
    }
  } catch { /* Fail closed on revocation, clock drift, invalid data or KV failure. */ }
  return new Response(null,{status:503,headers});
}
export default { fetch(request,env) {return serve(request,env);} };
