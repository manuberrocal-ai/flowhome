// Only the grey S variant is in our US catalog. Width alone never confirms fit.
export function shadeWidth(value:string, valid=true) {
  if(!valid) return 'invalid';
  if(!value.trim()) return 'empty';
  const inches=Number(value);
  if(!Number.isFinite(inches)||inches<=0) return 'invalid';
  return inches>=22.8 && inches<=31.5 ? 'matches' : 'outside';
}
