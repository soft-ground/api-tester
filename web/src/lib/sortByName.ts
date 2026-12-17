export type NameSort = 'default' | 'asc' | 'desc';

// Display-only ordering: returns a copy (or the input for 'default'), so the stored order is kept.
// Numeric-aware, so "v2" comes before "v10".
export function sortByName<T extends { name: string }>(items: T[], sort: NameSort): T[] {
  if (sort === 'default') return items;
  const direction = sort === 'asc' ? 1 : -1;
  return [...items].sort(
    (a, b) => direction * a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
  );
}
