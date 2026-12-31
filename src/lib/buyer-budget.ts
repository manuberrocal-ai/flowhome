// Monetary comparisons use integer cents when converting "under" to a ceiling.
// Reject malformed or ambiguous numbers instead of silently rounding them.
export function itemCap(raw:unknown):number|undefined {
  if(typeof raw!=='string' && typeof raw!=='number')return;
  const value=String(raw);
  if(!/^(?:0|[1-9]\d{0,4})(?:\.\d{1,2})?$/.test(value))return;
  const n=Number(value);
  return n>0 && n<=99999 ? n : undefined;
}

export function budgetIntent(input:string,other:unknown=''){
  const source=input.trim();
  const selected=itemCap(other);
  const fallback={query:source,limit:selected?String(selected):'',fromText:false};
  const matches=Array.from(source.matchAll(/\b(under|below|less than|up to|at most|no more than|max(?:imum)?)\s+(?:usd\s*)?\$?\s*(\d{1,5}(?:\.\d{1,2})?)(?:\s*(?:usd|dollars?))?(?=\s|$|\?$)/gi));
  if(matches.length!==1)return fallback;
  const [phrase,comparison,value]=matches[0];
  const parsed=itemCap(value);
  if(!parsed)return fallback;
  const cap=/^(under|below|less than)$/i.test(comparison) ? (Math.round(parsed*100)-1)/100 : parsed;
  if(!itemCap(cap))return fallback;
  const query=source.replace(phrase,' ').replace(/\s+/g,' ').trim().replace(/\s+\?$/,'').replace(/^(?:for\s+)?\?$/,'').replace(/\s+for$/i,'');
  return {query,limit:String(Math.min(cap,selected??cap)),fromText:true};
}

export function readBudgetCode(raw:string){
  return raw.startsWith('under') ? itemCap(raw.slice(5)) : undefined;
}
