import sanitizeHtml from 'sanitize-html';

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
];

export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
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
    ],
    allowedAttributes: {
      '*': ['class'],
      a: ['href', 'title'],
      img: ['src', 'alt', 'width', 'height'],
      div: ['role', 'aria-label', 'tabindex'],
      aside: ['aria-label'],
      th: ['scope'],
    },
    allowedClasses: { '*': classes },
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
    transformTags: {
      img: (_tag, attrs) => {
        const src = attrs.src || '';

        if (!/^\/images\/[a-zA-Z0-9._/-]+$/.test(src) || src.includes('..'))
          return { tagName: 'span', attribs: {} as Record<string, string>, text: attrs.alt || '' };

        return {
          tagName: 'img',
          attribs: {
            src,
            alt: attrs.alt || '',
            width: /^\d{1,4}$/.test(attrs.width || '') ? attrs.width : '512',
            height: /^\d{1,4}$/.test(attrs.height || '') ? attrs.height : '384',
          },
        };
      },
    },
  });
}
