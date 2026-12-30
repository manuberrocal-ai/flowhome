/** Match catalog text without treating punctuation or accents as model differences. */
export function normalizeCatalogText(value) {
  return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}
