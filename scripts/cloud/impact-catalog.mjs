// Partner catalog & contract reads only. Do not follow URLs in API responses.
const check=ok=>{if(!ok)throw Error('impact_incomplete');};
const numeric=s=>typeof s==='string'&&/^[1-9]\d{0,17}$/.test(s);
const active=(start,end,now)=>Date.parse(start)<=+now&&(end==null||Date.parse(end)>+now);
const empty=a=>Array.isArray(a)&&a.length===0;
const day=86400000;

// Keep contract versions and item exceptions explicit. Even a public headline rate
// or a default rate is insufficient when groups or custom restrictions apply.
export function impactRate(contract,item,rules,now){
  const terms=contract.Terms;
  if(terms?.Currency!=='USD'||contract.HasCampaignTerms!==false||terms.EventPayouts?.length!==1)return null;
  const [e]=terms.EventPayouts;
  if(e.EventCategory!=='SALE'||e.PayoutLevel!=='ITEM'||!empty(e.PayoutGroups)||!empty(e.PayoutRestrictions))return null;
  const found=rules.filter(t=>t.contract===contract.Id&&t.campaign===item.CampaignId&&t.catalog===item.CatalogId&&
    t.version===terms.VersionId&&t.template===terms.TemplateId&&t.item===item.CatalogItemId&&t.event===e.EventTypeId&&
    t.rate===e.DefaultPayoutRate&&typeof t.rate==='string'&&t.rate.length>0&&t.evidence&&t.until&&active(t.from,t.until,now)&&
    Number.isInteger(t.bps)&&t.bps>0&&t.bps<=10000&&/^\d{1,3}(?:\.\d{1,2})?%$/.test(t.rate)&&Number.parseFloat(t.rate)===t.bps/100);
  return found.length===1?found[0]:null;
}

export async function impactCatalog(env,now,request=fetch,rules=[]){
  const sid=env.IMPACT_ACCOUNT_SID,token=env.IMPACT_AUTH_TOKEN;
  check(typeof sid==='string'&&/^[A-Za-z0-9_-]{8,90}$/.test(sid)&&token&&!/\s/.test(token));
  const headers={Accept:'application/json',Authorization:'Basic '+Buffer.from(sid+':'+token).toString('base64')};
  let budget=35;
  async function get(path,key,expected){
    const values=[],seen=new Set();
    for(let page=1;page<=20;page++){
      check(--budget>=0);
      const url='https://api.impact.com/Mediapartners/'+sid+'/'+path+(path.includes('?')?'&':'?')+'PageSize=100&Page='+page;
      const res=await request(url,{headers,method:'GET',redirect:'error',signal:AbortSignal.timeout(15000)});
      check(res.ok);
      const data=await res.json(),list=data[key];
      check(Array.isArray(list)&&list.length<=100&&Number(data['@page']??page)===page);
      for(const v of list){check(v?.Id&&!seen.has(v.Id));seen.add(v.Id);values.push(v);}
      const size=Number(data['@total']??expected);
      const last=Number(data['@numpages']);
      if(Number.isFinite(size))check(size>=values.length);
      if(Number.isFinite(last)?last<=page:Number.isFinite(size)?size===values.length:list.length<100){
        check((!Number.isFinite(size)||size===values.length)&&(expected===undefined||values.length===expected));
        return values;
      }
      check(list.length>0);
    }
    throw Error('impact_page_limit');
  }
  const contracts=await get('Contracts?Status=ACTIVE','Contracts');
  const catalogs=await get('Catalogs','Catalogs');
  let current=0,total=0;
  const rows=[];
  for(const c of catalogs){
    if(!numeric(c.Id)||!numeric(c.CampaignId)||c.Currency!=='USD'||!/(?:^|[,;| ])US(?:$|[,;| ])/i.test(c.ServiceAreas??'')||
      !/\b(roborock|eufy|govee|dreame|mova)\b/i.test(c.CampaignName))continue;
    const match=contracts.filter(t=>t.CampaignId===c.CampaignId&&t.Status==='ACTIVE'&&active(t.StartDate,t.EndDate,now));
    if(match.length!==1)continue;
    const [contract]=match,n=Number(c.NumberOfItems),stamp=Date.parse(c.DateLastUpdated);
    check(Number.isSafeInteger(n)&&n>=0);
    total+=n;
    if(!n||!(stamp<=+now&&stamp>+now-day))continue;
    const items=await get('Catalogs/'+c.Id+'/Items','Items',n);
    current+=items.length;
    for(const item of items){
      check(item.CatalogId===c.Id&&item.CampaignId===c.CampaignId);
      if(!item.CatalogItemId||item.IsParent!==false||item.Condition!=='New'||item.Currency!=='USD'||
        item.StockAvailability!=='InStock'||!/^https:\/\/[a-z0-9.-]+\//i.test(item.Url)||
        !/^(0|[1-9]\d{0,5})(\.\d{1,2}0*)?$/.test(item.CurrentPrice)||Number(item.CurrentPrice)<=0||
        !active(item.LaunchDate??c.DateLastUpdated,item.ExpirationDate,now))continue;
      const term=impactRate(contract,item,rules,now);
      const expires=Math.min(stamp+day,...[contract.EndDate,item.ExpirationDate,term?.until].filter(Boolean).map(s=>Date.parse(s)));
      rows.push({source:'impact',account:c.CampaignId,product:item.Id,market:'US',currency:'USD',price:item.CurrentPrice,
        stock:'IN_STOCK',bps:term?.bps??null,observedAt:c.DateLastUpdated,expires:new Date(expires).toISOString()});
    }
  }
  return {rows,total,current};
}
