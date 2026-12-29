/** Match catalog text without treating punctuation or accents as model differences. */
export function normalizeCatalogText(value) {
  return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}

const aliases = new Map(Object.entries({
  'alexa speaker':'echo dot', 'alexa display':'echo show','echp':'echo',
  'vacuum cleaner':'robot vacuum', 'vacuum robot':'robot vacuum',
  'light bulb':'bulb','smartplug':'smart plug','thermostat control':'thermostat',
  'turn on a lamp':'lamp','lamp timer':'lamp','ep 10':'ep10','apple home':'apple','home kit':'homekit','zig bee':'zigbee',
  'window covering':'window', 'window treatment':'window', 'robot cleaner':'robot vacuum',
  'door bell':'doorbell', 'smart blind':'blind', 'smart shade':'shade', 'smart curtain':'curtain',
  'front door':'entry', 'air cleaner':'air purifier', 'smart light':'lighting', 'smart bulb':'bulb',
  'smart switch':'switch', 'security cam':'security camera', 'google assistant':'google',
  'blind motor':'blind', 'motorized blind':'blind', 'smart outlet':'outlet'
}));
const singular = new Map(Object.entries({
  blinds:'blind', shades:'shade', curtains:'curtain', coverings:'covering', treatments:'treatment',
  slats:'slat', wands:'wand', rails:'rail', tracks:'track', panels:'panel', drapes:'drape',
  sensors:'sensor', cameras:'camera', cams:'camera', cam:'camera', locks:'lock', lights:'light', bulbs:'bulb', lamps:'lamp',
  switches:'switch', plugs:'plug', outlets:'outlet', thermostats:'thermostat', vacuums:'vacuum', robots:'robot',
  cleaners:'cleaner', purifiers:'purifier', doorbells:'doorbell', speakers:'speaker', displays:'display',
  hubs:'hub', strips:'strip', motors:'motor', remotes:'remote', timers:'timer',
  vacum:'vacuum', vaccum:'vacuum', roborok:'roborock', kassa:'kasa', alxea:'alexa', alexea:'alexa', alxa:'alexa',
}));
function searchTerms(query) {
  const words = normalizeCatalogText(query).split(' ').map(word => singular.get(word) ?? word).join(' ');
  return (aliases.get(words) ?? words).replace(/\bapple home\b/g,'apple').replace(/\bgoogle (?:home|assistant)\b/g,'google').split(' ').filter(Boolean);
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
  return [extra[p.category],mechanism ? mechanism+' motor motorized automatic automate' : '',p.slug==='wyze-bulb-color'?'lamp dim dimming dimmable color e26':p.slug==='philips-hue-white-color-starter-kit'?'lamp dim dimming dimmable e26 bridge':'',p.slug==='meross-smart-garage-door-opener'?'homekit':'',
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
  const terms = searchTerms(query);
  const text = normalizeCatalogText([product.name, product.brand, product.model, product.category, product.asin, product.systems, product.intent, catalogIntent(product)].filter(Boolean).join(' '));
  return terms.every(term => text.includes(term));
}

// A suggestion is an explicit new search. Never silently drop a term or a filter.
export function recoveryQueries(products, query) {
  const terms = searchTerms(query);
  const candidates = [
    ...terms.filter(word => word.length >= 3 && word !== 'smart'),
    'blinds', 'cameras', 'robot vacuums', 'lighting', 'smart plugs', 'hubs'
  ];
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
