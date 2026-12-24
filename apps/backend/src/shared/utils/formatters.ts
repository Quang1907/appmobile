export function formatSqlDateTime(val: unknown): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}
