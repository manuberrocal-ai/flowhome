// Build-only. Read the existing private reconciliation and return ONLY the order
// of approved covers. No report, dollar value, click count or user id enters HTML.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { periodFor } from './income.mjs';

const count = n => Number.isSafeInteger(n) && n >= 0;
const money = n => Number.isFinite(n) && Math.abs(n)<1e8;
const sameMoney = (a,b) => money(a) && money(b) && Math.abs(a-b)<0.000001;
const per100 = (amount,users) => Number((100*amount/users).toFixed(4));

export function coverOrder(slugs,report,now=new Date()) {
  const keep = reason => ({order:slugs.slice(),reason});
  if(!report) return keep('missing');
  const timestamp=Date.parse(report.asOf);
  if(!Number.isFinite(timestamp)||timestamp>+now||+now-timestamp>=86400000)return keep('expired');
  const expected=periodFor(new Date(timestamp));
  const p=report.period;
  if(!expected.eligible || !p || p.amazonDayClosed===false || p.amazonTag!=='flowhomedev-20' ||
      ['eligible','from','through','since','before','amazonTag'].some(key=>p[key]!==expected[key])) return keep('window');
  if(!Array.isArray(report.issues)||report.issues.length||!report.clickDetail||!report.amazon?.hasDetail||
      report.publicStore?.status!=='current'||report.cj?.unassigned!==0||!Array.isArray(report.products)||
      report.milestone?.amazon!=='confirmed'||!['none','pending','confirmed'].includes(report.milestone?.cj))return keep('incomplete');
  if(!count(report.users)||report.users<100)return keep('sample');
  const {amazon,cj,users}=report;
  if(!money(amazon.netUSD)||!money(cj.firmUSD)||!sameMoney(amazon.netUSD+cj.firmUSD,report.netUSD)||
     !sameMoney(report.per100,per100(report.netUSD,users))||!count(amazon.shipped))return keep('totals');
  for(const source of [report.googleAt,report.amazonAt]){
    if(!(Date.parse(source)>=Date.parse(p.before)&&Date.parse(source)<=timestamp&&timestamp-Date.parse(source)<86400000))return keep('coverage');
  }
  const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'});
  if(localDay.format(Date.parse(report.amazonAt))<=p.through)return keep('window');
  const seen=new Set(), qualified=new Map();
  let earnings=0, shipped=0, partner=0;
  for(const r of report.products){
    if(!r||!['Amazon','CJ'].includes(r.network)||typeof r.slug!=='string'||!/^[a-z0-9-]+$/.test(r.slug))return keep('unassigned');
    const key=r.network+'/'+r.slug;
    if(seen.has(key))return keep('duplicate');
    seen.add(key);
    if(r.clicks!==null&&!count(r.clicks))return keep('invalid');
    if(r.netUSD===null && r.orders===null)continue;
    if(!money(r.netUSD)||!count(r.orders)||!sameMoney(r.per100,per100(r.netUSD,users)))return keep('invalid');
    if(r.network==='CJ'){partner+=r.netUSD;continue;}
    earnings+=r.netUSD;
    shipped+=r.orders;
    // These creative slots represent Amazon models only. Outbound clicks are
    // consenting signals, never a denominator for unobserved sales.
    if(slugs.includes(r.slug)&&r.priority==='priorizar'&&r.netUSD>0&&r.orders>=3&&r.clicks>=20)
      qualified.set(r.slug,{value:r.per100,units:r.orders,interest:r.clicks});
  }
  if(shipped!==amazon.shipped||!sameMoney(earnings,amazon.netUSD)||!sameMoney(partner,cj.firmUSD))return keep('totals');
  if(!qualified.size)return keep('sample');
  const empty={value:0,units:0,interest:0};
  const order=slugs.slice().sort((a,b)=>{
    const x=qualified.get(a)??empty,y=qualified.get(b)??empty;
    return y.value-x.value || y.units-x.units || y.interest-x.interest;
  });
  return {order,reason:'qualified'};
}
export function readCoverOrder(slugs) {
  const path=process.env.FLOWHOME_FEATURE_REPORT || resolve('reports/commerce/income.json');
  try {
    const report=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
    return coverOrder(slugs,report);
  } catch { return {order:slugs.slice(),reason:'missing'}; }
}
