// Local editorial worklist. Only aggregate exact US observations from catalogCare.
// Do not persist retailer prices, change public rankings or infer Amazon stock.
const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Argentina/Buenos_Aires'});
const priority = ['missing_card','destination','lost','incomplete','sold_out','return','review_match',
  'lower','repeat_gap','regional','price_only','unverified','unavailable','ready'];

function classify(item, now) {
  const refs = [item.manufacturer,...(item.references ?? [])].filter(r => r &&
    Date.parse(r.observedAt) <= +now && Date.parse(r.validUntil) > +now &&
    Number.isFinite(r.price) && r.price > 0 && typeof r.available === 'boolean');
  const us = refs.filter(r => r.market === 'US');
  const active = us.filter(r => r.available);
  if (!item.linkValid) return 'destination';
  if (active.length) return active.some(r => r.change === 'lower') ? 'lower' : 'ready';
  if (item.failedSources?.length) return 'incomplete';
  if (us.length) return 'unavailable';
  if (refs.length) return 'regional';
  if (Date.parse(item.monitor?.validUntil) > +now && Date.parse(item.monitor.observedAt) <= +now) {
    if (item.monitor.status === 'review_candidate') return 'review_match';
    if (item.monitor.status === 'price_only') return 'price_only';
  }
  return 'unverified';
}

export function roomWatch({rooms=[],catalogReview,previous=[],networkAt,now}) {
  const placements = new Map(rooms.flatMap(room => room.items.map(item => [item.slug,room.name])));
  const last = new Map(previous.map(item => [item.slug,item]));
  const history = [];
  const today = day.format(now);
  const observedToday = Date.parse(networkAt) <= +now && day.format(new Date(networkAt)) === today;
  const rows = catalogReview.map(item => {
    const {slug} = item;
    const status = classify(item, now);
    const old = last.get(slug);
    const available = ['ready','lower'].includes(status);
    const coverage = available ? 'available' : status === 'unavailable' ? 'unavailable' : 'unknown';
    let reason = status;
    if (old?.coverage === 'available' && coverage === 'unavailable') reason = 'sold_out';
    if (old?.coverage === 'unavailable' && available) reason = 'return';
    if (old && old.coverage !== 'unknown' && coverage === 'unknown' && status !== 'destination') reason = 'lost';
    // A retry or an offline rebuild cannot create a new observation day.
    const fresh = observedToday && (!old || Date.parse(networkAt) > Date.parse(old.at));
    const gaps = coverage !== 'unknown' ? 0 : (old?.gaps ?? 0) + Number(fresh && old?.date !== today);
    if (fresh) history.push({slug,date:today,at:networkAt,coverage,gaps,reason});
    else if (old) {
      history.push(old);
      if (coverage === old.coverage && today === old.date && ['return','lost','sold_out'].includes(old.reason) && status !== 'destination') reason = old.reason;
    }
    if (reason === 'unverified' && gaps >= 2) reason = 'repeat_gap';
    return {slug, room:placements.get(slug) ?? null, reason, gaps, available};
  });
  const known = new Set(rows.map(item => item.slug));
  for (const [slug,room] of placements) if (!known.has(slug)) rows.push({slug,room,reason:'missing_card',gaps:0,available:false});
  rows.sort((a,b) => priority.indexOf(a.reason)-priority.indexOf(b.reason) ||
    Number(!!b.room)-Number(!!a.room) || b.gaps-a.gaps || a.slug.localeCompare(b.slug));
  return {history, watch:{rows, placed:placements.size, covered:rows.filter(item => item.room && item.available).length}};
}
