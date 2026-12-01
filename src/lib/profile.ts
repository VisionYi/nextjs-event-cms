export function normalizeName(value: string) {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
}
