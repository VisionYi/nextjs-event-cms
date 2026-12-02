import { describe, expect, it } from 'vitest';
import { sanitizeArticleHtml } from './article-html';
import { DETAIL } from '@/server/db/fixtures';

describe('article HTML', () => {
  it('preserves the demonstration article content', () => {
    const html = sanitizeArticleHtml(DETAIL.article.bodyHtml);

    expect(html).toBe(DETAIL.article.bodyHtml);
  });
  it('removes scripts, event handlers and unsafe URLs', () => {
    const html = sanitizeArticleHtml(
      '<script>alert(1)</script><img src="/images/a.jpg" onerror="alert(1)"><a href="javascript:alert(1)">x</a><img src="//evil.test/a" alt="bad">',
    );

    expect(html).not.toMatch(/script|onerror|javascript:|evil\.test/i);
    expect(html).toContain('/images/a.jpg');
  });
});
