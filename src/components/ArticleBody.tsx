import type { CSSProperties } from 'react';
import parse, { Element, attributesToProps, domToReact, type DOMNode, type HTMLReactParserOptions } from 'html-react-parser';
import ActivityImage from './ActivityImage';
import { sanitizeArticleHtml } from '@/lib/article-html';

const options: HTMLReactParserOptions = {
  replace(node) {
    if (!(node instanceof Element)) return;
    if (node.name === 'img') {
      const { src, alt, width, height } = node.attribs;

      return (
        <ActivityImage
          className={node.attribs.class}
          style={attributesToProps(node.attribs).style as CSSProperties | undefined}
          image={{ src, alt, width: Number(width), height: Number(height) }}
        />
      );
    }
    if (node.name === 'table') {
      const parent = node.parent;
      const hasScrollRegion = parent instanceof Element && parent.attribs.class?.split(/\s+/).includes('event-story__table-scroll');

      if (hasScrollRegion) return;

      return (
        <div className="event-story__table-scroll" role="region" aria-label="文章表格，可水平捲動" tabIndex={0}>
          <table {...attributesToProps(node.attribs)}>
            {domToReact(node.children as DOMNode[], options)}
          </table>
        </div>
      );
    }
  },
};

export default function ArticleBody({ html }: { html: string }) {
  return <div className="event-story__body">{parse(sanitizeArticleHtml(html), options)}</div>;
}
