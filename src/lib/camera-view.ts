// These two views are explicit navigation choices. Analytics parameters never
// choose a product. A native anchor always wins over the optional fallback.
export function cameraView(hash: string, search: string) {
  if (hash) return hash === '#porch' ? 'porch' : hash === '#nest-view' ? 'nest-view' : null;
  const values = new URLSearchParams(search).getAll('view');
  if (values.length !== 1) return null;
  const [view] = values;
  return view === 'porch' || view === 'nest-view' ? view : null;
}
