// CJ rotates its click hosts. Keep the entire issued path, including its revision.
const hosts = new Set(['www.anrdoezrs.net','www.dpbolvw.net','www.jdoqocy.com','www.kqzyfj.com','www.tkqlhce.com']);
export function isSwitchBotBase(base: unknown, websiteId?: string) {
  if (typeof base !== 'string') return false;
  const parts = /^https:\/\/([a-z.]+)\/click-([1-9]\d{0,17})-15037301-([1-9]\d{12})$/.exec(base);
  return !!parts && hosts.has(parts[1]) && (websiteId === undefined || parts[2] === websiteId);
}

export function switchBotSlug(handle: string, variantId: number) {
  if (handle==='switchbot-keypad-touch' && variantId===43240396652777) return 'switchbot-keypad';
  if (handle==='contact-sensor' || handle==='motion-sensor') return 'switchbot-'+handle;
  return handle;
}

export function variantLink(base: string, source: string, variant: number) {
  return base+'?sid=fh8-'+variant+'&url='+encodeURIComponent(source);
}

export function neutralOfferPage(path: string) {
  try { return !/%|switch|(?:^|[^a-z])bot(?:[^a-z]|$)/i.test(decodeURIComponent(path)); }
  catch { return false; }
}

export function isSwitchBotDestination(slug: string, source: unknown, click: unknown, requireSid=false) {
  if (typeof source !== 'string' || typeof click !== 'string' ||
    !/^switchbot-[a-z0-9-]+$/.test(slug)) return false;
  const match=/^https:\/\/us\.switch-bot\.com\/products\/([a-z0-9-]+)\?variant=([1-9]\d{0,15})$/.exec(source);
  if (!match || !Number.isSafeInteger(Number(match[2])) || switchBotSlug(match[1],Number(match[2]))!==slug) return false;
  const base = click.split('?')[0];
  return isSwitchBotBase(base) && (click===variantLink(base,source,Number(match[2])) ||
    (!requireSid && click===base+'?url='+encodeURIComponent(source)));
}
