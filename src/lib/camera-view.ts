// These two views are explicit navigation choices. Analytics parameters never
// choose a product. A native anchor always wins over the optional fallback.
export function cameraView(hash: string, search: string) {
  if (hash) return hash === '#porch' ? 'porch' : hash === '#nest-view' ? 'nest-view' : null;
  const values = new URLSearchParams(search).getAll('view');
  if (values.length !== 1) return null;
  const [view] = values;
  return view === 'porch' || view === 'nest-view' ? view : null;
}

// An exterior placement doesn't tell us whether an outlet is available.
// Only a recent porch choice from this tab can supply that missing detail.
export function comparisonSetup(hash: string, search: string, task?: {need: string; power: string}) {
  const view = cameraView(hash, search);
  const plain = !hash && !new URLSearchParams(search).has('view');
  if (view !== 'porch' && !plain) return;
  if (task?.need === 'porch') {
    if (task.power === 'battery') return 'battery';
    if (task.power === 'outlet') return 'outside';
  }
  return view === 'porch' ? 'outside' : undefined;
}
