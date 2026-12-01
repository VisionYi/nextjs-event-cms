import { describe, it, expect } from 'vitest';
import { publishedOnly } from './public-events';

describe('公開活動', () => {
  it('未發布資料不進公開清單', () => {
    const entries = [
      { slug: 'public', published: true },
      { slug: 'draft', published: false },
    ];

    expect(publishedOnly(entries).map((e) => e.slug)).toEqual(['public']);
    expect(entries).toHaveLength(2);
  });
});
