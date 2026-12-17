import { describe, expect, it } from 'vitest';
import { sortByName } from './sortByName';

const items = [{ name: 'v10' }, { name: 'B' }, { name: 'v2' }, { name: 'a' }, { name: '가' }];
const names = (list: { name: string }[]) => list.map((x) => x.name);

describe('sortByName', () => {
  it('keeps the stored order by default', () => {
    expect(sortByName(items, 'default')).toBe(items);
  });

  it('sorts case-insensitively and numerically without mutating the input', () => {
    const asc = names(sortByName(items, 'asc'));
    expect(asc.indexOf('a')).toBeLessThan(asc.indexOf('B'));
    expect(asc.indexOf('v2')).toBeLessThan(asc.indexOf('v10'));
    expect(names(sortByName(items, 'desc'))).toEqual([...asc].reverse());
    expect(names(items)).toEqual(['v10', 'B', 'v2', 'a', '가']);
  });
});
