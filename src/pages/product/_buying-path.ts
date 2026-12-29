// These pairs answer a specific question. Never fill an empty side with the
// first alphabetic product in the catalog or present a hub as a second motor.
const decisions = [
  ['switchbot-blind-tilt','switchbot-hub-2'],
  ['tp-link-kasa-smart-plug-mini','wyze-bulb-color'],
  ['tp-link-kasa-smart-dimmer-hs220','tp-link-kasa-smart-light-switch-hs200'],
  ['google-nest-hub-2nd-gen','echo-show-8-3rd-gen'],
] as const;

export function partner(slug:string, active:Set<string>, guides:{slugs:string[]}[]) {
  const editorial=guides.find(g=>g.slugs.includes(slug))?.slugs;
  const specific=decisions.find(([first])=>first===slug);
  const reverse=decisions.find(([,second])=>second===slug);
  return (specific ?? editorial ?? reverse)?.find(id=>id!==slug && active.has(id)) ?? '';
}

export function compareReturn(hash:string, current:string, active:Set<string>) {
  if(!hash.startsWith('#pair=') || hash.length>240) return null;
  const fields=hash.slice(6).split(',');
  const [first,second,filter]=fields;
  if(fields.length!==3 || !['all','diff'].includes(filter) || first===second ||
    !active.has(first) || !active.has(second) || ![first,second].includes(current)) return null;
  return '/compare/?'+new URLSearchParams({first,second,show:filter}).toString()+'#picker-heading';
}

// Keep the stated 12 mm option distinct from the 6.2–10.2 mm interval.
// Do not round readings toward the nearest supported value.
export function wandResult(raw:string) {
  const mm=raw.trim().replace(',','.');
  if(!mm) return 'empty';
  if(!/^(?:\d{1,3}(?:\.\d{1,3})?|\.\d{1,3})$/.test(mm) || Number(mm)<=0) return 'invalid';
  const diameter=Number(mm);
  return (diameter>=6.2 && diameter<=10.2) || diameter===12 ? 'listed' : 'unlisted';
}
