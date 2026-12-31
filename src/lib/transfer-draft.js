import { completeAmazonSelection } from './cart-store.js';

// A draft contains model identifiers and counts only. Re-resolve every line
// against the current namespace, catalog and shopping limits before reuse.
export function reviewedDraft(lines, eligible) {
  if (!Array.isArray(lines) || !lines.length || lines.length > eligible.length) return null;
  const result = new Map();
  for (const row of lines) {
    if (!row?.slug || !row.asin || !eligible.some(i => i.asin === row.asin && i.slug === row.slug)) return null;
    if (result.has(row.asin) || !Number.isInteger(row.count) || row.count < 1 || row.count > 9) return null;
    result.set(row.asin, row.count);
  }
  return completeAmazonSelection(lines) ? result : null;
}
// The plan snapshot records the quantities that were copied, independently
// of any later manual edits. Only the current validated rows may be applied.
let copies;
export function publishCopies(space, plans) {
  copies={space,plans};
  document.dispatchEvent(new Event('flowhome:plan-copies'));
}
export function copiedPlan(id, lines) {
  if(typeof id!=='string' || !/^[a-z]{2,12}-[a-z]{2,12}$/.test(id) || !Array.isArray(lines) || !lines.length)return;
  const signature=lines.map(item=>item.asin+':'+item.slug+':'+item.count).sort().join(',');
  return {id,signature};
}
export function changedPlan(space, source, eligible) {
  if(!source)return;
  const lines=copies?.space===space?copies.plans.get(source.id):undefined;
  const next=copiedPlan(source.id,lines);
  const selection=reviewedDraft(lines,eligible);
  if(!next || !selection)return {selection:null};
  if(next.signature!==source.signature)return {selection,source:next};
}
const key = space => 'flowhome.transfer.v1.' + space;
function storedDraft(space) {
  try {
    const raw=window.sessionStorage.getItem(key(space));
    const value=raw && JSON.parse(raw);
    return Array.isArray(value)?{lines:value}:value;
  } catch { return null; }
}
export function restoreDraft(space, eligible) {
  return reviewedDraft(storedDraft(space)?.lines, eligible);
}
export function restoreSource(space) {
  const source=storedDraft(space)?.source;
  if(source && typeof source.id==='string' && typeof source.signature==='string'
      && source.signature.length<3000 && /^[a-z]{2,12}-[a-z]{2,12}$/.test(source.id))
    return {id:source.id,signature:source.signature};
}
export function saveDraft(space, lines, source) {
  try {
    const storage = window.sessionStorage;
    storage.removeItem(key(space));
    if (lines.length) storage.setItem(key(space), JSON.stringify(source?{lines,source}:lines));
    return true;
  } catch { return false; }
}
