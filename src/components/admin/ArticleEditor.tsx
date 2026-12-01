'use client';

import { useRef } from 'react';
import { Editor } from '@tinymce/tinymce-react';
import { IMAGE_ASSETS } from '@/lib/image-assets';
import { ARTICLE_LINK_ATTRIBUTES } from '@/lib/constants';

const articleTokens = ['font-body', 'gray-900', 'gray-700', 'gray-200', 'gray-300', 'primary-500', 'primary-100', 'orange-500', 'warning-100', 'warning-800', 'radius-card'];

export default function ArticleEditor({
  initialValue,
  disabled,
  onChange,
}: {
  initialValue: string;
  disabled: boolean;
  onChange: (html: string) => void;
}) {
  const lastContent = useRef<string | null>(null);

  return (
    <Editor
      tinymceScriptSrc="/tinymce/tinymce.min.js"
      licenseKey="gpl"
      initialValue={initialValue}
      disabled={disabled}
      onInit={(_event, editor) => {
        const tokens = getComputedStyle(document.documentElement);

        for (const token of articleTokens) {
          editor.getBody().style.setProperty(`--${token}`, tokens.getPropertyValue(`--${token}`));
        }
        lastContent.current = editor.getContent();
      }}
      onEditorChange={html => {
        if (lastContent.current === null || html === lastContent.current) return;
        lastContent.current = html;
        onChange(html);
      }}
      init={{
        height: '100dvh',
        iframe_aria_text: '文章內文編輯器',
        menubar: false,
        toolbar_mode: 'wrap',
        plugins: 'lists link autolink image table',
        link_default_target: ARTICLE_LINK_ATTRIBUTES.target,
        link_target_list: false,
        body_class: 'event-story__body',
        content_css: '/article-content.css',
        table_header_type: 'sectionCells',
        content_style: 'body { margin: 16px; }',
        paste_preprocess: (editor, args) => {
          if (args.internal) return;
          const plain = args.content.trim().replace(/^<p>([^<>]*)<\/p>$/i, '$1');
          const url = editor.dom.decode(plain).trim();

          if (!/^https?:\/\/[^<>\s]+$/i.test(url) || !URL.canParse(url)) return;
          args.content = editor.dom.createHTML('a', { href: url, ...ARTICLE_LINK_ATTRIBUTES }, editor.dom.encode(url));
        },
        toolbar:
          'undo redo | blocks | bold italic forecolor backcolor | articlealignleft articlealigncenter articlealignright | bullist numlist | blockquote articleCallout insertTwoCols | link image table',
        setup: editor => {
          editor.on('PreInit', () => {
            for (const pipeline of [editor.parser, editor.serializer]) {
              pipeline.addNodeFilter('a', (links) => {
                for (const link of links) {
                  if (link.attr('href')) link.attr(ARTICLE_LINK_ATTRIBUTES);
                }
              });
            }
          });
          editor.on('init', () => {
            editor.formatter.register('articleCallout', { block: 'aside', wrapper: true, remove: 'all' });
          });
          editor.ui.registry.addButton('insertTwoCols', {
            text: '插入兩欄',
            tooltip: '插入左右兩欄區塊',
            onAction: () => {
              editor.insertContent(`
                <div class="flex-row">
                  <div class="flex-col"><p>左側內容...</p></div>
                  <div class="flex-col"><p>右側內容...</p></div>
                </div>
              `);
            },
          });

          editor.ui.registry.addButton('articleCallout', {
            text: '提示框',
            tooltip: '提示框',
            onAction: () => editor.formatter.toggle('articleCallout'),
          });
          const selectedImage = () => {
            const node = editor.selection.getNode();

            return node.nodeName === 'IMG' ? node : editor.getBody().querySelector<HTMLElement>('img[data-mce-selected="1"]');
          };

          for (const alignment of ['left', 'center', 'right'] as const) {
            editor.ui.registry.addToggleButton(`articlealign${alignment}`, {
              icon: `align-${alignment}`,
              tooltip: `Align ${alignment}`,
              onAction: () => {
                const image = selectedImage();

                if (image) {
                  editor.undoManager.transact(() => {
                    editor.dom.removeClass(image, 'article-image--left article-image--center article-image--right');
                    editor.dom.addClass(image, `article-image--${alignment}`);
                  });
                  editor.nodeChanged();
                  editor.dispatch('change');
                } else {
                  editor.execCommand(`Justify${alignment[0].toUpperCase()}${alignment.slice(1)}`);
                }
              },
              onSetup: api => {
                const update = () => {
                  const image = selectedImage();

                  api.setActive(image ? image.classList.contains(`article-image--${alignment}`) : editor.formatter.match(`align${alignment}`));
                };

                editor.on('NodeChange init', update);

                return () => editor.off('NodeChange init', update);
              },
            });
          }
        },
        formats: {
          alignleft: [{ selector: 'img', collapsed: false, classes: 'article-image--left' }, { selector: 'p,h3,h4,small,div,figure,figcaption,td,th,li,blockquote', inherit: false, styles: { textAlign: 'left' } }],
          aligncenter: [{ selector: 'img', collapsed: false, classes: 'article-image--center' }, { selector: 'p,h3,h4,small,div,figure,figcaption,td,th,li,blockquote', inherit: false, styles: { textAlign: 'center' } }],
          alignright: [{ selector: 'img', collapsed: false, classes: 'article-image--right' }, { selector: 'p,h3,h4,small,div,figure,figcaption,td,th,li,blockquote', inherit: false, styles: { textAlign: 'right' } }],
          small: [{ block: 'small' }],
        },
        block_formats: 'p 段落=p; h3 標題=h3; h4 小標=h4; small 小字=small',
        promotion: false,
        branding: true,
        relative_urls: false,
        remove_script_host: true,
        convert_urls: false,
        paste_data_images: false,
        automatic_uploads: false,
        image_list: IMAGE_ASSETS.map((image) => ({
          title: image.alt,
          value: image.src,
        })),
        valid_elements:
          'p[class|style],span[class|style],br,h3[class|style],h4[class|style],small[class|style],section[class|style],blockquote[class|style],strong[style],em[style],mark[style],ul[class|style],ol[class|style],li[style],a[href|title|target|rel|style],div[class|style|role|aria-label|tabindex],figure[class|style],figcaption[class|style],img[src|alt|width|height|class|style],table[class|style],caption[style],thead,tbody,tr,th[scope|style],td[style],aside[class|aria-label|style]' ,

      }}
    />
  );
}
