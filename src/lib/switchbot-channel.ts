import {validStoreLink,type StoreLink,type Offer} from './local-offers.ts';
import { isSwitchBotDestination } from './cj-switchbot-link.ts';

// Category symbols, not product photos. No merchant assets or remote image requests.
const categoryArt = new Map([
  ['smart-plug',['Smart plug','M12 12h56v56H12zM28 30v12M52 30v12M36 54h8']],
  ['remote-control',['Remote','M22 6h36v68H22zM47 24a7 7 0 1 0-14 0 7 7 0 1 0 14 0M32 51h16M40 43v16']],
  ['lock-accessory',['Keypad','M18 6h44v68H18zM29 22h1M40 22h1M51 22h1M29 34h1M40 34h1M51 34h1M29 46h1M40 46h1M51 46h1M37 59h6']],
  ['security-camera',['Security camera','M15 12h50v44H15zM40 56v12M22 68h36M52 34a12 12 0 1 0-24 0 12 12 0 1 0 24 0M58 19h1']],
  ['video-doorbell',['Video doorbell','M25 6h30v68H25zM48 24a8 8 0 1 1-16 0 8 8 0 1 1 16 0M49 53a9 9 0 1 1-18 0 9 9 0 1 1 18 0']],
  ['room-sensor',['Room sensor','M10 14h60v52H10zM26 24v20a7 7 0 1 0 6 0V24zM45 30h12M45 40h12M45 50h12']],
  ['cordless-vacuum',['Cordless vacuum','M50 7h18v13H50zM49 14 19 61H7v9h46v-9H30l26-41']],
  ['humidifier',['Humidifier','M19 30h42v40H19zM19 58h42M30 21q-8-4 0-10M43 21q-8-8 0-16M54 21q-8-4 0-10']],
  ['power-accessory',['Power accessory','M17 12h46l9 54H8zM34 12l-4 54M47 12l4 54M15 29h50M12 47h56']],
  ['switch-pusher',['Switch control','M11 18h58v44H11zM25 30h30v20H25zM33 39h3']],
  ['smart-hub',['Smart hub','M17 14h46q6 0 6 6v40q0 6-6 6H17q-6 0-6-6V20q0-6 6-6ZM26 34q14-12 28 0M32 41q8-7 16 0M39 49h2']],
  ['air-purifier',['Air purifier','M23 11h34q6 0 6 6v46q0 6-6 6H23q-6 0-6-6V17q0-6 6-6ZM17 24h46M26 18h28M26 43v15m7-15v15m7-15v15m7-15v15m7-15v15M36 32h8']],
  ['smart-lock',['Smart lock','M25 36V24a15 15 0 0 1 30 0v12M21 35h38q6 0 6 6v22q0 6-6 6H21q-6 0-6-6V41q0-6 6-6ZM40 46a4 4 0 1 0 .01 0M40 54v6']],
  ['robot-vacuum',['Robot vacuum','M8 40a32 32 0 1 1 64 0 32 32 0 1 1-64 0ZM13 55q27 10 54 0M40 17a9 9 0 1 1-.01 0M34 45h12M35 65h10']],
  ['smart-blinds',['Window shades','M10 12h60v8H10zM15 20v42h50V20M15 44h50M40 44v18M70 20v25m0 4v2M10 68h60']],
  ['curtain',['Curtains','M6 12h68M13 12v55h54V12M35 13q-2 29-18 32 10 5 10 21M45 13q2 29 18 32-10 5-10 21M13 45h7m40 0h7M40 15v48']]
]);

export function addSwitchBotHeader(article: HTMLElement, p: Offer) {
  if (p.affiliate!==true || p.store!=='SwitchBot') return;
  addSwitchBotSymbol(article,p);
}

export function addSwitchBotSymbol(article: HTMLElement, p: Pick<Offer,'slug'|'category'>) {
  const art=categoryArt.get(p.slug==='switchbot-curtain-3'?'curtain':p.category??'');
  if (!art) return;
  const [label,outline]=art;
  const header=document.createElement('div');
  header.className='sb-symbol';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 80 80');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',outline);
  svg.append(path);
  const caption=document.createElement('span');
  caption.textContent=label;
  header.append(caption,svg);
  article.classList.add('sb-model');
  article.prepend(header);
}

export function trackingHosts(input: unknown): string[] {
  if (typeof input !== 'string' || !input.trim()) return [];
  const hosts = input.split(',').map(s => s.trim().toLowerCase());
  return hosts.every(h => /^(?:[a-z\d-]+\.)+[a-z]{2,15}$/.test(h) && !/(^|\.)(amazon|switch-bot)\./.test(h)) ? hosts : [];
}

export function channelLinks(input:unknown, hosts:string[], pid?:string, now=Date.now()):StoreLink[]{
  if(!pid||!/^[1-9]\d{0,17}$/.test(pid)||!Array.isArray(input)||input.length>60)return [];
  const seen=new Set();
  for(const row of input){
    if(!row||typeof row!=='object'||Object.keys(row).sort().join()!=='card,observedAt,slug,sourceUrl,url,validUntil'||
      !validStoreLink(row,now)||seen.has(row.slug)||!row.card||typeof row.card!=='object'||
      Object.keys(row.card).sort().join()!=='category,conditions,name,purpose'||
      !Object.values(row.card).every(v=>typeof v==='string'&&v.trim()&&v.length<=240&&!/[<>\p{Cc}\p{Cf}]/u.test(v))||
      !/^[a-z0-9-]+$/.test(row.card.category))return [];
    const url=new URL(row.url);
    if(!hosts.includes(url.hostname)||!url.pathname.startsWith('/click-'+pid+'-'))return [];
    seen.add(row.slug);
  }
  return input;
}

// A direct merchant offer needs an explicitly enabled CJ property and variant SID.
// Independent checks here keep a malformed response from becoming a retailer CTA.
export function channelOffer(p: Offer & {sourceUrl?: string;switchBotDirect?:boolean}, hosts: string[], directPid?:string) {
  const text = (s: unknown) => typeof s === 'string' && s.length > 0 && s.length <= 240 && !/[<>\p{Cc}]/u.test(s);
  if (p?.brand !== 'SwitchBot' || p.store !== 'SwitchBot' || p.affiliate !== true || p.promotion ||
      !/^switchbot-[a-z0-9-]+$/.test(p.slug) || ![p.name,p.model,p.pack,p.purpose,p.conditions].every(text) ||
      !p.sourceUrl || typeof p.url !== 'string' || /[\s\\]/.test(p.url) ||
      Date.parse(p.validUntil) - Date.parse(p.observedAt) > 86400000) return false;
  try {
    const click = new URL(p.url);
    if (p.switchBotDirect===true || directPid) {
      return p.switchBotDirect===true && !!directPid && /^[1-9]\d{0,17}$/.test(directPid) &&
        hosts.includes(click.hostname) && click.pathname.startsWith('/click-'+directPid+'-') &&
        p.featured===false && p.currency==='USD' && Number.isFinite(p.price) && p.price>0 &&
        isSwitchBotDestination(p.slug,p.sourceUrl,p.url,true);
    }
    const q = click.searchParams;
    if (!hosts.includes(click.hostname) || click.protocol !== 'https:' || click.username || click.password ||
        click.port || click.hash || !/^\/click-[1-9]\d*-[1-9]\d*$/.test(click.pathname) ||
        q.size !== 2 || !text(q.get('cjsku')) || !q.get('url')) return false;
    const target = new URL(q.get('url')!);
    if (target.origin !== 'https://us.switch-bot.com' || target.username || target.password || target.hash ||
        !/^\/products\/[a-z0-9-]+\/?$/.test(target.pathname) || !/^[1-9]\d+$/.test(target.searchParams.get('variant')??'') ||
        target.searchParams.getAll('variant').length !== 1 ||
        [...target.searchParams.keys()].some(k => k !== 'variant' && !/^utm_\w+$/.test(k))) return false;
    return target.pathname.replace(/\/$/,'')==='/products/'+p.slug &&
      target.origin+target.pathname.replace(/\/$/,'')+'?variant='+target.searchParams.get('variant') === p.sourceUrl;
  } catch { return false; }
}
