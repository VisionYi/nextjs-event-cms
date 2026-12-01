import { describe, expect, it } from 'vitest';
import { sanitizeArticleHtml, isArticleImageSource } from './article-html';
import { DETAIL } from '../../scripts/fixtures';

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
  it('forces public links to open in a separate tab and preserves callouts', () => {
    const html = sanitizeArticleHtml('<aside aria-label="活動提醒"><p><a href="/events/forest" target="_self" rel="opener">詳情</a> <a href="https://example.test">外部</a></p></aside>');

    expect(html).toContain('<aside aria-label="活動提醒">');
    expect(html).toContain('<a href="/events/forest" target="_blank" rel="noopener noreferrer">詳情</a>');
    expect(html).toContain('<a href="https://example.test" target="_blank" rel="noopener noreferrer">外部</a>');
    expect(sanitizeArticleHtml(html)).toBe(html);
  });
  it('preserves external HTTPS image URLs and query parameters across sanitization', () => {
    const src = 'https://images.example.test/demo.jpg?q=80&w=2070&auto=format&fit=crop';
    const html = sanitizeArticleHtml(`<img src="${src}" alt="外部圖片" onerror="alert(1)">`);

    expect(html).toContain('<img ');
    expect(html).toContain('images.example.test/demo.jpg?q=80&amp;w=2070');
    expect(html).not.toContain('onerror');
    expect(sanitizeArticleHtml(html)).toBe(html);
  });
  it.each(['http://example.test/a.jpg', '//example.test/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA', 'blob:https://example.test/id', 'https://user:password@example.test/a.jpg', '/images/../secret'])('rejects unsupported image source %s', src => {
    expect(isArticleImageSource(src)).toBe(false);
    expect(sanitizeArticleHtml(`<img src="${src}" alt="替代文字">`)).not.toContain('<img');
  });

  it('preserves colours, highlighting and block alignment across saves', () => {
    const source = '<p style="text-align: center"><span style="color: #cc0000; background-color: rgb(255, 255, 0)">重點</span></p><figcaption style="text-align: right">圖說</figcaption>';
    const clean = sanitizeArticleHtml(source);

    expect(clean).toContain('color:#cc0000');
    expect(clean).toContain('background-color:rgb(255, 255, 0)');
    expect(clean).toContain('text-align:center');
    expect(clean).toContain('text-align:right');
    expect(sanitizeArticleHtml(clean)).toBe(clean);
  });
  it.each(['left', 'center', 'right'])('preserves image %s alignment', align => {
    const clean = sanitizeArticleHtml(`<img src="/images/a.jpg" class="article-image--${align} evil" onerror="alert(1)">`);

    expect(clean).toContain(`class="article-image--${align}"`);
    expect(clean).not.toMatch(/evil|onerror/);
    expect(sanitizeArticleHtml(clean)).toBe(clean);
  });
  it('keeps two-column layout classes on divs and removes unrelated styling', () => {
    const clean = sanitizeArticleHtml('<div class="flex-row fixed" style="position:fixed"><div class="flex-col"><p style="text-align:center">左側</p></div><div class="flex-col"><p class="flex-row">右側</p></div></div>');

    expect(clean).toBe('<div class="flex-row"><div class="flex-col"><p style="text-align:center">左側</p></div><div class="flex-col"><p>右側</p></div></div>');
    expect(sanitizeArticleHtml(clean)).toBe(clean);
  });
  it('drops unsafe CSS while retaining allowed literals', () => {
    const clean = sanitizeArticleHtml('<span style="color:expression(alert(1));background-color:url(https://evil.test/track);position:fixed;left:0;text-align:center">安全文字</span><img src="/images/a.jpg" style="width:100vw;background-image:url(https://evil.test/track);color:#123456">');

    expect(clean).not.toMatch(/expression|url\(|evil|position|100vw|left:0/);
    expect(clean).toContain('text-align:center');
    expect(clean).toContain('color:#123456');
  });

});
