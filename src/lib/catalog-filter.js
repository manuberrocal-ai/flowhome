import { cameraFeatures } from './camera-intent.ts';

import { c120Search } from './c120-search.ts';
import { normalizeCatalogText } from './search-text.js';
export { normalizeCatalogText };

const aliases = new Map(Object.entries({
  'alexa speaker':'echo dot', 'alexa display':'echo show','echp':'echo',
  'vacuum cleaner':'robot vacuum', 'vacuum robot':'robot vacuum',
  'light bulb':'bulb','smart garage door opener':'garage door opener',
  'smartplug':'smart plug','thermostat control':'thermostat',
  'turn on a lamp':'lamp','lamp timer':'lamp','ep 10':'ep10','apple home':'apple','home kit':'homekit','zig bee':'zigbee',
  'window covering':'window', 'window treatment':'window', 'robot cleaner':'robot vacuum',
  'door bell':'doorbell','doorbell camera':'video doorbell','doorbell with camera':'video doorbell',
  'camera doorbell':'video doorbell','front door camera':'outdoor camera','watch my front door':'outdoor camera',
  'front door security camera':'outdoor camera','camera for front door':'outdoor camera',
  'smart lock for front door':'door lock','smart door lock':'door lock','turn on light':'lighting',
  'change brightness':'dimming','best robot vacuum':'robot vacuum','apple homekit':'homekit', 'smart blind':'blind', 'smart shade':'shade', 'smart curtain':'curtain',
  'front door':'entry', 'air cleaner':'air purifier', 'smart light':'lighting', 'smart bulb':'bulb',
  'smart switch':'switch', 'security cam':'security camera', 'google assistant':'google',
  'blind motor':'blind', 'motorized blind':'blind', 'smart outlet':'outlet',
  'watch the porch':'outdoor camera', 'watch my porch':'outdoor camera', 'watch porch':'outdoor camera',
  'front porch':'outdoor camera','porch':'outdoor camera','outdoor security':'outdoor camera',
  'control light':'lighting', 'control my light':'lighting', 'schedule a lamp':'lamp timer',
  'turn a lamp on and off':'lamp timer','turn on the light':'lighting','dim the light':'dimming',
  'clean floor':'robot vacuum', 'clean my floor':'robot vacuum', 'vacuum floor':'robot vacuum',
  'vacuum the floor':'robot vacuum','floor cleaning':'robot vacuum','floor cleaner':'robot vacuum',
  'automate my blind':'blind', 'tilt my blind':'tilt blind',
  'lock the front door':'door lock', 'lock my front door':'door lock', 'front door lock':'door lock',
  'adjust climate':'thermostat', 'control temperature':'thermostat','heating and cooling':'thermostat'
}));
const singular = new Map(Object.entries({
  blinds:'blind', shades:'shade', curtains:'curtain', coverings:'covering', treatments:'treatment',
  slats:'slat', wands:'wand', rails:'rail', tracks:'track', panels:'panel', drapes:'drape',
  sensors:'sensor', cameras:'camera', cams:'camera', cam:'camera', locks:'lock', lights:'light', bulbs:'bulb', lamps:'lamp',
  switches:'switch', plugs:'plug', outlets:'outlet', thermostats:'thermostat', vacuums:'vacuum', robots:'robot',
  cleaners:'cleaner', purifiers:'purifier', doorbells:'doorbell', speakers:'speaker', displays:'display',
  hubs:'hub', strips:'strip', motors:'motor', remotes:'remote', timers:'timer', floors:'floor',
  vacum:'vacuum', vaccum:'vacuum', roborok:'roborock', kassa:'kasa', alxea:'alexa', alexea:'alexa', alxa:'alexa',
}));
function searchTerms(query) {
  const words = normalizeCatalogText(query).replace(/(\w)\?$/,'$1').replace(/\bc 120\b/g,'c120')
    .replace(/\b(j7|q5)\s*plus\b/g,'$1+').replace(/\b(\d+(?:st|nd|rd|th)) generation\b/g,'$1 gen')
    .split(' ').map(word => singular.get(word) ?? word).join(' ');
  return (aliases.get(words) ?? words)
    .replace(/\bwi fi\b/g,'wifi').replace(/\bdoor bell\b/g,'doorbell')
    .replace(/\bdoorbell (?:with )?camera\b|\bcamera doorbell\b/g,'video doorbell')
    .replace(/\bfront door (?:security )?camera\b|\b(?:security )?camera for (?:my |the )?front door\b/g,'outdoor camera')
    .replace(/^(?:best|compare) (?=(?:outdoor |indoor |security )?camera\b|robot vacuum\b)/,'')
    .replace(/\bwith (?=(?:a )?(?:self emptying |auto empty )?dock\b|self emptying\b|lidar\b|mapping\b|keypad\b|(?:a )?neutral\b)/g,'')
    .replace(/\ba neutral\b/g,'neutral')
    .replace(/\ba dock\b/g,'dock')
    .replace(/\b(?:that |which )?(?:works? with|(?:is )?compatible with|supports?) (?=alexa\b|google\b|apple\b|smartthings\b)/g,'')
    .replace(/\b(alexa|google home|google assistant|apple home|smartthings) compatible\b/g,'$1')
    .replace(/\b(?:for (?:my |the |a )?|with )(?=lamp\b|bedroom\b|alexa\b|google\b|apple\b)/g,'')
    .replace(/\bapple home\b/g,'apple').replace(/\bgoogle (?:home|assistant)\b/g,'google')
    .replace(/\bsmart home hub for smartthings\b/g,'smart hub smartthings')
    .split(' ').filter(Boolean);
}

// A side of a comparison has to stand on its own. Never unpack a negative
// query into two positive choices or match a blank side against every model.
export function comparisonTerms(query) {
  const raw=normalizeCatalogText(query).replace(/^compare /,'');
  if(!/\b(?:vs\.?|versus) /.test(raw) || /\b(?:no|not|without)\b/.test(raw))return;
  const sides=raw.split(/\s+(?:vs\.?|versus)\s+/);
  if(sides.length===2 && sides.every(s=>s.length>1))return sides;
}

// Prefer one device from each side. Two members of the same side (such as
// two bulbs when looking for a plug vs a bulb) aren't the requested pair.
export function requestedPair(candidates,query,peers) {
  const sides=comparisonTerms(query);
  if(!sides)return;
  const [left,right]=sides.map(part=>candidates.filter(p=>matchesCatalogQuery(p,part)));
  for(const a of left){
    const options=peers(a.slug);
    const b=right.find(p=>p.slug!==a.slug&&options.includes(p.slug));
    if(b)return [a.slug,b.slug];
  }
}

export function quizCameraContext(query,need,power) {
  const terms=searchTerms(query);
  if(terms.includes('doorbell'))return {space:'doorbell',power:'',placement:'',recording:''};
  const camera=cameraQuery(query);
  if(need!=='porch'&&!camera&&!terms.includes('camera'))return;
  return {space:'camera',power:power==='outlet'||power==='battery'?power:camera?.outlet?'outlet':camera?.battery?'battery':'',
    placement:need==='porch'||camera?.outdoor?camera?.indoor?'both':'outdoor':camera?.indoor?'indoor':'',
    recording:camera?.local?'local':''};
}

// Recognize a buying question while keeping every extra requirement in the
// text match. "No subscription" is a request to compare local recording hardware,
// never evidence that a service, cloud storage or every alert is free.
export function cameraQuery(query) {
  const terms = searchTerms(query);
  if(terms.includes('doorbell') || terms.includes('versus') || terms.includes('vs') || terms.includes('vs.'))return;
  if (!terms.some(word=>['camera','c120','arlo','blink','porch'].includes(word))) return;
  const words = terms.join(' ')
    .replace(/\b(?:without|no) (?:a |an )?(?:paid |recurring |monthly |annual )?(?:subscriptions?|plans?|fees?|payments?)(?: fees?)?(?: required)?\b/g,'local')
    .replace(/\b(?:subscription free|local (?:recording|storage)|(?:record|save) locally)\b/g,'local')
    .replace(/\b(?:with (?:an? )?)?(?:micro ?sd|sd)(?: card)?\b/g,'local')
    .replace(/\b(?:front |back )?porch\b|\b(?:outside|outdoors|exterior|backyard|driveway|yard)\b/g,'outdoor')
    .replace(/\b(?:inside|indoors|interior)\b/g,'indoor')
    .replace(/\b(?:(?:without|no|not) (?:a )?(?:battery(?: powered)?|batteries)|battery free|plug in|plugged in|indoor outlet|power cable|wired)\b/g,'outlet')
    .replace(/\b(?:battery (?:powered|operated)|batteries|without (?:an? )?outlet|no outlet|wire free)\b/g,'battery')
    .replace(/\b(local|outdoor|indoor|battery|outlet) and (?=local\b|outdoor\b|indoor\b|battery\b|outlet\b)/g,'$1 ')
    .split(' ');
  const local = words.includes('local');
  const outdoor = words.includes('outdoor');
  const indoor = words.includes('indoor');
  const battery = words.includes('battery');
  const outlet = words.includes('outlet');
  if (!local && !outdoor && !indoor && !battery && !outlet) return;
  const rest = words.filter(word=>!['local','outdoor','indoor','battery','outlet','for','the','a','my','on','with','an','in'].includes(word));
  return { local, outdoor, indoor, battery, outlet, rest };
}
export function catalogIntent(p) {
  const extra = {
    'smart-plug':'lamp schedule timer outlet living room', 'smart-lighting':'light lighting living room bedroom', 'robot-vacuum':'cleaning floors living room',
    'smart-hub':'controller bridge','smart-display':'screen living room','smart-speaker':'voice music living room',
    'video-doorbell':'entryway front door security','smart-lock':'entryway front door security',
    'smart-thermostat':'heating cooling energy', 'security-camera':'entryway front door camera', 'air-purifier':'bedroom air care',
    'smart-blinds':'window coverings treatments bedroom living room', 'smart-curtain':'window curtain', 'smart-shade':'window shade'
  };
  const slug = p.slug || p.liveGenerated || p.searchExtra;
  const mechanism = {
    'switchbot-blind-tilt':'twist wand horizontal slat tilt',
    'switchbot-curtain-3':'u rail track panel drape curtain',
    'switchbot-roller-shade':'roller shade'
  }[slug];
  const lidar = slug==='roborock-q5-plus' && p.asin==='B09NM56KJM' && p.model==='Roborock Q5+ Robot Vacuum';
  const dock = p.category==='robot-vacuum' && (lidar ||
    slug==='irobot-roomba-j7-plus' && p.asin==='B094NYHTMF' && p.model==='iRobot Roomba j7+');
  const lock = p.category==='smart-lock' ? (slug==='august-wifi-smart-lock' && p.asin==='B082VXK9CK' && p.model==='August Wi-Fi Smart Lock'?'retrofit keep my keys deadbolt':
    slug==='schlage-encode-smart-wifi-deadbolt' && p.asin==='B07HXMLCBT' && p.model==='BE489WB CEN 622'?'keypad':'') : '';
  const neutral = slug==='tp-link-kasa-smart-light-switch-hs200'&&p.asin==='B01EZV35QU'&&p.model==='HS200' ||
    slug==='tp-link-kasa-smart-dimmer-hs220'&&p.asin==='B079775ZZQ'&&p.model==='HS220';
  return [extra[p.category],lock,neutral?'neutral wire':'',dock?'self emptying auto empty dock mapping':'',lidar?'lidar':'',mechanism ? mechanism+' motor motorized automatic automate' : '',p.slug==='wyze-bulb-color'?'lamp dim dimming dimmable color e26':p.slug==='philips-hue-white-color-starter-kit'?'lamp dim dimming dimmable e26 bridge':'',p.slug==='meross-smart-garage-door-opener'?'homekit setup':'',
    p.slug==='aqara-hub-m2'?'zigbee matter': '',p.slug==='switchbot-hub-2'?'matter':'',p.slug==='aeotec-smartthings-hub'?'smartthings zigbee':'',
    p.slug==='google-nest-hub-2nd-gen'?'google home':''].join(' ');
}
export function isWindowSearch(query) {
  return searchTerms(query).some(term=>['blind','shade','curtain','window','wand','tilt','drape','rail','slat'].includes(term));
}

// Carry one explicit system into the fit check, never infer compatibility from a search.
export function windowSearchSystem(query) {
  const terms = searchTerms(query);
  const systems = ['alexa','google','apple','smartthings'].filter(name=>terms.includes(name));
  return systems.length===1 ? systems[0] : '';
}

export const windowLink = (kind, system = '') => '/#studio-window-'+kind+(['apple','alexa','google'].includes(system)?'-'+system:'');
export function updateWindowPaths(panel, visible, system = '') {
  panel.hidden = !visible;
  if (!visible) return;
  panel.querySelector('[data-window-demos]').hidden = system === 'smartthings';
  panel.querySelector('[data-window-smartthings]').hidden = system !== 'smartthings';
  for (const link of panel.querySelectorAll('[data-window-kind]')) {
    link.href = windowLink(link.dataset.windowKind,system);
  }
}
export function matchesCatalogQuery(product, query = '', category = '', installation = '') {
  if (category && product.category !== category) return false;
  if (installation && product.installation !== installation) return false;
  const c120 = c120Search(query);
  if (c120) {
    const id = cameraFeatures(product)?.slug;
    return id === 'tapo-c120-security-camera' && c120.tapo || id === 'eufy-security-indoor-cam-c120' && c120.eufy;
  }
  const pair=comparisonTerms(query);
  if(pair)return pair.some(part=>matchesCatalogQuery(product,part));
  const camera = cameraQuery(query);
  if (camera) {
    const fit = cameraFeatures(product);
    if (!fit || (camera.local && !fit.local) || (camera.outdoor && !fit.outdoor) || (camera.indoor && !fit.indoor)
      || (camera.battery && fit.power!=='battery') || (camera.outlet && fit.power!=='outlet')) return false;
  }
  const terms = camera?.rest ?? searchTerms(query);
  // An unhandled exclusion must never match a fragment of a brand or model.
  if (terms.some(t=>['no','without','not','except','excluding'].includes(t))) return false;
  if (terms.includes('doorbell') && product.category!=='video-doorbell') return false;
  if (/\b(?:works? with|compatible|supports?)\b/.test(normalizeCatalogText(query))) {
    const platforms = terms.filter(t=>['alexa','google','apple','smartthings'].includes(t));
    if (platforms.some(t=>!product.systems?.split(' ').includes(t))) return false;
  }
  const wifi = terms.includes('wifi') && (product.wifi === true || product.wifi === 'true') ? 'wifi' : '';
  const text = normalizeCatalogText([wifi, product.name, product.brand, product.model, product.category, product.asin, product.systems, product.intent, catalogIntent(product)].filter(Boolean).join(' ')).replace(/\bwi fi\b/g,'wifi');
  return terms.every(term => text.includes(term));
}

// A suggestion is an explicit new search. Never silently drop a term or a filter.
export function recoveryQueries(products, query) {
  const terms = searchTerms(query);
  const camera = cameraQuery(query);
  const rest = camera?.rest ?? terms;
  if (rest.some(t=>['no','without','except','excluding'].includes(t))) return [];
  if (terms.some(t=>['pack','packs','rental','renters','weatherproof','mop','drilling'].includes(t))) return [];
  if (terms.includes('neutral')&&terms.includes('free')) return [];
  if (terms.includes('doorbell')) {
    if(terms.some(t=>['battery','wireless','local','subscription','not','alexa','google','homekit'].includes(t)))return [];
    const candidate=terms.includes('wired')?'wired doorbell':'video doorbell';
    return products.some(p=>matchesCatalogQuery(p,candidate))?[candidate]:[];
  }
  if (rest.includes('not')) {
    // Fall back to the category only. Never turn a negated attribute into a filter.
    return terms.includes('camera') && !camera && products.some(p=>matchesCatalogQuery(p,'camera')) ? ['camera'] : [];
  }
  const systems=terms.filter(t=>['alexa','google','apple','smartthings','homekit','matter'].includes(t));
  // Keep decisions about placement, recording and power together, even when
  // offering a shorter search. Wireless by itself doesn't identify a power source.
  const constraints = [camera?.outdoor && 'outdoor',camera?.indoor && 'indoor',
    camera?.local && 'local storage',camera?.outlet && 'plug-in',camera?.battery && 'battery',...systems].filter(Boolean);
  if (camera || terms.includes('camera')) {
    const power = terms.includes('wireless') && !camera?.battery && !camera?.outlet ? ['battery','plug-in'] : [''];
    return power.map(p=>[...constraints,p,'camera'].filter(Boolean).join(' ')).filter(term =>
      term !== normalizeCatalogText(query) && products.some(p=>matchesCatalogQuery(p,term)));
  }
  if (systems.length) return [];
  const primary=terms.find(t=>['vacuum','lock','switch','plug','lamp','thermostat','light','bulb','blind','shade','curtain','speaker','doorbell'].includes(t));
  const candidates = primary?[primary]:terms.filter(word => word.length >= 3 && !['smart','for','with','without','the','and','that','versus','from','works'].includes(word));
  return [...new Set(candidates)].filter(term =>
    term !== normalizeCatalogText(query) && products.some(p => matchesCatalogQuery(p, term))
  ).slice(0, 3);
}

export function rentalGoal(category){
  if(category==='robot-vacuum')return 'cleaning';
  if(category==='security-camera')return 'security';
  if(['smart-plug','smart-lighting','air-purifier'].includes(category))return 'comfort';
  if(['smart-speaker','smart-display'].includes(category))return 'entertainment';
}

export function matchesTask(product, task) {
  if (!task) return true;
  if (task === 'rental') return product.rental === 'basic' || ['shelf','bulbs','dock'].includes(product.rental);
  if (task === 'living') return ['smart-speaker', 'smart-display'].includes(product.category);
  if (task === 'blinds') return product.category === 'smart-blinds';
  if (task === 'entry') return ['smart-lock', 'video-doorbell', 'security-camera'].includes(product.category);
  return matchesCatalogQuery(product, task);
}

// Match a task, not a sales promise. Missing evidence stays outside the matched set.
export function catalogDecision(row, filters) {
  const { product, inStock, price } = row;
  if (filters.stock && !inStock || filters.category && product.category !== filters.category
    || !matchesTask(product, filters.task) || (filters.query && !matchesCatalogQuery(product, filters.query))) return null;
  const missing = [];
  if (filters.installation && !product.installation) missing.push('setup');
  else if (filters.installation && product.installation !== filters.installation) return null;
  if (filters.limit && !(Number.isFinite(price) && price > 0)) missing.push('price');
  else if (filters.limit && price > Number(filters.limit)) return null;
  if (filters.system && !product.systems?.split(' ').includes(filters.system)) missing.push('system support');
  return missing;
}

// Treat a missing price separately from a verified price above the cap.
// Evaluate without the price cap only to explain coverage, never to add a match.
export function priceCoverage(rows, filters) {
  const eligible = rows.filter(row => catalogDecision(row, { ...filters, limit: '' })?.length === 0);
  const priced = eligible.filter(({ price }) => Number.isFinite(price) && price > 0);
  const above = filters.limit ? priced.filter(({ price }) => price > Number(filters.limit)).length : 0;
  return { eligible: eligible.length, priced: priced.length, above };
}

/** Each choice count keeps every other filter, including stock and text. */
export function catalogFacets(rows, filters, choices) {
  const result = new Map();
  const base = rows.filter(row => (!filters.stock || row.inStock) && matchesCatalogQuery(row.product, filters.query));
  for (const [key, values] of Object.entries(choices)) {
    const counts = new Map();
    for (const value of values) {
      const next = { ...filters, query: '', [key]: value };
      counts.set(value, base.filter(row => catalogDecision(row, next)?.length === 0).length);
    }
    result.set(key, counts);
  }
  return result;
}

/** Read only supported filters; unknown setup evidence never becomes a match. */
export function readCatalogFilters(search, categories = []) {
  const params = new URLSearchParams(search);
  const category = params.get('category') ?? '';
  const installation = params.get('setup') ?? '';
  return {
    query: (params.get('q') ?? '').slice(0, 120),
    category: categories.includes(category) ? category : '',
    installation: ['plug-and-play', 'light-setup', 'advanced'].includes(installation) ? installation : '',
  };
}

export function writeCatalogFilters(search, filters) {
  const params = new URLSearchParams(search);
  for (const [key, value] of [['q', filters.query.trim().slice(0, 120)], ['category', filters.category], ['setup', filters.installation]]) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return params.toString();
}
