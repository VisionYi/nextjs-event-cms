import { describe, expect, it } from 'vitest';
import { readActivityFilters } from './activity-list';

describe('活動篩選條件', () => {
  it('接受公開搜尋、分類與時段，忽略發布狀態', () => {
    expect(readActivityFilters({ query: ' 森林 ', category: '親子', published: 'false', featured: true, period: '3' }, false))
      .toEqual({ query: '森林', category: '親子', published: '', featured: true, period: '3' });
  });

  it('驗證後台發布狀態', () => {
    expect(readActivityFilters({ query: 'forest', published: 'false', category: '親子', period: '6' }, true))
      .toEqual({ query: 'forest', category: '', published: 'false', featured: false, period: '' });
    expect(readActivityFilters({ status: 'constructor', featured: 'true' }, true))
      .toEqual({ query: '', category: '', published: '', featured: false, period: '' });
  });
});
