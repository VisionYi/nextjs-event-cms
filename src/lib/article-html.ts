import sanitizeHtml from 'sanitize-html';
import { ARTICLE_LINK_ATTRIBUTES } from './constants';

const classes = [
  'event-story__quote',
  'event-story__paragraph',
  'event-story__chapter',
  'event-story__chapter--warm',
  'event-story__photos',
  'event-story__caption',
  'event-story__table-scroll',
  'event-story__table',
  'event-story__reminders',
  'sr-only',
  'article-image--left',
  'article-image--center',
  'article-image--right',
];

export function isArticleImageSource(src: string): boolean {
  if (/^\/images\/[a-zA-Z0-9._/-]+$/.test(src) && !src.includes('..')) return true;
  try {
    const url = new URL(src);

    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

// Only colour literals are accepted: CSS URLs and positioning stay blocked.
const colour = [/^#(?:[a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i, /^rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+|1\.0+)\s*\)$/i];

export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
      'span',
      'br',
      'h3',
      'h4',
      'section',
      'blockquote',
      'strong',
      'em',
      'mark',
      'ul',
      'ol',
      'li',
      'a',
      'div',
      'figure',
      'figcaption',
      'img',
      'table',
      'caption',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'aside',
      'small',
    ],
    allowedAttributes: {
      '*': ['class', 'style'],
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height'],
      div: ['role', 'aria-label', 'tabindex'],
      aside: ['aria-label'],
      th: ['scope'],
    },
    allowedStyles: { '*': { color: colour, 'background-color': colour, 'text-align': [/^(?:left|center|right)$/] } },
    allowedClasses: { '*': classes, div: ['flex-row', 'flex-col'] },
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attrs) => ({
        tagName,
        attribs: { ...attrs, ...(attrs.href ? ARTICLE_LINK_ATTRIBUTES : { target: '', rel: '' }) },
      }),
      img: (_tag, attrs) => {
        const src = attrs.src || '';

        if (!isArticleImageSource(src))
          return { tagName: 'span', attribs: {} as Record<string, string>, text: attrs.alt || '' };

        return {
          tagName: 'img',
          attribs: {
            src,
            class: attrs.class || '',
            style: attrs.style || '',
            alt: attrs.alt || '',
            width: /^\d{1,4}$/.test(attrs.width || '') ? attrs.width : '512',
            height: /^\d{1,4}$/.test(attrs.height || '') ? attrs.height : '384',
          },
        };
      },
    },
  });
}
