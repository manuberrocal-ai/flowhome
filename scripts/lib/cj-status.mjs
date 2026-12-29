// Diagnostic only. Never change permissions, activate a channel or retain raw replies.
const advertiser='5661292';
const lookup='https://advertiser-lookup.api.cj.com/v2/advertiser-lookup';
const graph='https://ads.api.cj.com/query';
function relationship(body) {
  // Deliberately accept only the documented single-record response. No entity expansion.
  if(body.includes('<!') || !/^\s*(?:<\?xml[^>]*>\s*)?<cj-api>\s*<advertisers\b[^>]*>\s*<advertiser>[\s\S]*<\/advertiser>\s*<\/advertisers>\s*<\/cj-api>\s*$/.test(body) ||
    body.match(/<advertiser>/g)?.length!==1) return 'unknown';
  const field=key=>{
    const all=[...body.matchAll(new RegExp('<'+key+'>([^<>]*)</'+key+'>','g'))];
    return all.length===1?all[0][1].trim().toLowerCase():'';
  };
  if(field('advertiser-id')!==advertiser || field('account-status')!=='active') return 'unknown';
  const status=field('relationship-status');
  return status==='joined'?'joined':status?'not_confirmed':'unknown';
}
export async function diagnoseCJ(config,env=process.env,fetcher=fetch) {
  const cid=config?.publisherCompanyId;
  if(config?.advertiserId!==advertiser || typeof cid!=='string' || !/^[1-9]\d{0,17}$/.test(cid)) return {status:'publisher_required'};
  if(env.FLOWHOME_CJ_SWITCHBOT_READ_APPROVED!=='true') return {status:'read_permission_required'};
  const token=env.FLOWHOME_CJ_TOKEN?.trim();
  if(!token) return {status:'credentials_required'};
  async function read(url,query) {
    const res=await fetcher(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+token,Accept:query?'application/json':'application/xml',...(query?{'Content-Type':'application/json'}:{})},
      ...(query?{method:'POST',body:JSON.stringify({query})}:{method:'GET'})});
    if(!res.ok || Number(res.headers.get('content-length'))>500000) throw Error('not_available');
    const body=await res.text();
    if(body.length>500000) throw Error('oversize');
    return body;
  }
  let status='unknown';
  try {
    status=relationship(await read(lookup+'?requestor-cid='+cid+'&advertiser-ids='+advertiser));
    if(status!=='joined') return {status};
    const payload=JSON.parse(await read(graph,'{shoppingProducts(companyId:"'+cid+'",partnerIds:["'+advertiser+
      '"],partnerStatus:JOINED,currency:"USD",includeDeletedProducts:false,limit:1,offset:0){totalCount}}'));
    const count=payload?.data?.shoppingProducts?.totalCount;
    if(payload.errors || !Number.isSafeInteger(count) || count<0) return {status,usdRecords:null};
    return {status,usdRecords:count};
  } catch {return status==='joined'?{status,usdRecords:null}:{status:'lookup_unavailable'};}
}
