// US discovery is research only. Never take a merchant, URL, price or commission from a directory.
const clean = x => typeof x==='string' ? x.replace(/\s+/g,' ').trim() : '';
const safe = s => s.length>=2 && s.length<=100 && !/[<>{}*;,/\\|?=]/.test(s) && [...s].every(c=>c.charCodeAt(0)>=32);
const candidate=(source,category,brand,model,region,when) => {
  brand=clean(brand);model=clean(model);
  return safe(brand) && safe(model) && !/^(na|n\/a|none|unknown|various|tbd|all|family|-+)$/i.test(model)
    ? {source,category,brand,model,region,date:when||null} : null;
};
const epa=(code,order,connected)=>'https://data.energystar.gov/resource/'+code+'.json?$limit=300&$order='+order+'%20DESC'+(connected?'&connected_capable=Yes':'');
export const feeds=[
  {id:'room-air',category:'air-purifier',url:epa('gaa3-swy6','date_certified',true)},
  {id:'room-ac',category:'air-conditioner',url:epa('5xn2-dv4h','date_certified',true)},
  {id:'thermostats',category:'smart-thermostat',url:epa('7p2p-wkbf','date_qualified',false)},
  {id:'home-assistant',url:'https://works-with.home-assistant.io/certified-products/'},
];
export const keyFor=(brand,model)=>[brand,model].map(x=>clean(x).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'')).join(':');
const types=[
  [/doorbell/i,'video-doorbell'],[/camera/i,'security-camera'],[/lock/i,'smart-lock'],
  [/blind|shade|curtain|cover/i,'smart-blinds'],[/bulb|light|dimmer/i,'smart-lighting'],
  [/motion|presence|occupancy/i,'motion-sensor'],[/plug|outlet/i,'smart-plug'],
  [/hub|bridge|gateway/i,'smart-hub'],[/thermostat/i,'smart-thermostat'],
  [/vacuum/i,'robot-vacuum'],[/air purifier/i,'air-purifier'],[/switch|relay/i,'smart-switch'],
  [/sensor/i,'sensor'],[/speaker/i,'smart-speaker'],[/garage/i,'garage-door-opener']
];
export function parseDevices(feed,body,now){
  if(feed.id==='home-assistant'){
    const items=[];
    for(const [,attrs,cells] of body.matchAll(/<tr\b([^>]{1,1800})>([\s\S]*?)<\/tr>/gi)){
      const attr=k=>attrs.match(new RegExp('data-'+k+'="([^"]+)"','i'))?.[1]||'';
      const region=attr('regions').split(',').map(clean);
      if(!region.includes('USA')&&!region.includes('Worldwide'))continue;
      const category=types.find(([regex])=>regex.test(attr('device-type')))?.[1];
      if(!category)continue;
      const td=[...cells.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)];
      if(!td[2]||td[0][1].trim()!==attr('brand'))continue;
      const row=candidate(feed.id,category,attr('brand'),td[2][1],region.includes('USA')?'USA':'Worldwide');
      if(row&&/[0-9]/.test(row.model)&&!row.model.includes('&'))items.push(row);
    }
    return items;
  }
  const items=JSON.parse(body);
  if(!Array.isArray(items)||items.length>300) throw Error('invalid_dataset');
  const thermostat=feed.id==='thermostats';
  return items.flatMap(x=>{
    if(!clean(x?.markets).split(',').map(clean).includes('United States')||(!thermostat&&x.connected_capable!=='Yes'))return [];
    const when=clean(thermostat?x.date_qualified:x.date_certified).slice(0,10);
    if(!/^\d{4}-\d\d-\d\d$/.test(when)||!(Date.parse(when)<=+now))return [];
    const c=candidate(feed.id,feed.category,x.brand_name,x.model_number,'USA',when);
    return c?[c]:[];
  });
}
async function get(feed,send){
  const res=await send(feed.url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{'user-agent':'FlowHome catalog research (+https://flowhome.dev/about/)'}});
  if(!res.ok||!res.body)throw Error('unavailable');
  const parts=[];let n=0;
  for await(const bytes of res.body){
    n+=bytes.length;if(n>2500000)throw Error('large_dataset');
    parts.push(bytes);
  }
  return Buffer.concat(parts).toString('utf8');
}
export async function researchFeeds(now,send=fetch){
  const results=await Promise.all(feeds.map(async feed=>{
    try{
      const body=await get(feed,send);
      const rows=parseDevices(feed,body,now);
      if(!rows.length&&feed.id!=='home-assistant'&&JSON.parse(body).length===0)return {id:feed.id,status:'empty',count:0,rows};
      if(rows.length)return {id:feed.id,status:'received',count:rows.length,rows};
    }catch{ /* isolate a failed provider, never renew an old observation */ }
    return {id:feed.id,status:'unavailable',count:0,rows:[]};
  }));
  return {sources:results.map(({id,status,count})=>({id,status,count})),rows:results.flatMap(r=>r.rows)};
}
export function mergeCandidates(candidates,products){
  const known=new Set(products.map(p=>keyFor(p.brand,p.model||p.name)));
  const merged=new Map();
  for(const row of candidates){
    const key=keyFor(row.brand,row.model);
    if(known.has(key)||key.startsWith(':')||key.endsWith(':'))continue;
    if(!merged.has(key))merged.set(key,{key,...row,sources:[row.source]});
    else{
      const orig=merged.get(key);
      if(!orig.sources.includes(row.source))orig.sources.push(row.source);
      if(clean(orig.model).toLowerCase()!==clean(row.model).toLowerCase() || orig.category!==row.category) orig.ambiguous=true;
    }
  }
  return [...merged.values()].sort((a,b)=>a.key.localeCompare(b.key));
}
