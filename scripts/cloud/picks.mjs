// Only internal page identifiers may cross this boundary. No URLs, rates or sales history.
export const picksKey='catalog-picks-us-v1';
export function projectPicks(batch,now){
  const asOf=Date.parse(batch?.asOf);
  if(batch?.version!==1||!Number.isFinite(asOf)||asOf>+now||asOf+86400000<=+now||
     !Array.isArray(batch.items)||batch.items.length>3)throw Error('invalid_batch');
  const seen=new Set();
  const items=[];
  for(const item of batch.items){
    const slug=item?.slug,expiry=Date.parse(item?.expiresAt);
    if(typeof slug!=='string'||slug.length>120||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||seen.has(slug)||
       !Number.isFinite(expiry)||expiry<=asOf||expiry>asOf+86400000)throw Error('invalid_item');
    seen.add(slug);
    if(expiry>+now)items.push({slug,expiresAt:new Date(expiry).toISOString()});
  }
  return {version:1,asOf:new Date(asOf).toISOString(),items};
}
