import { Extension } from '@tiptap/core';
import {
  Fragment,
  DOMParser as PMDOMParser,
  Node as PMNode,
  Schema,
  Slice,
} from '@tiptap/pm/model';
import { Plugin, Selection, Transaction } from '@tiptap/pm/state';
import { markMessageLinkPaste } from './MessageLinkExtension';
import { insertClipboardBlocksIntoTransaction } from './PasteTransaction';
import { splitTextToParagraphs } from './textUtils';

interface ParsedHtmlCache {
  doc: Document;
  body: HTMLElement;
  textContent: string;
  hasRichMedia: boolean;
  hasParagraph: boolean;
  hasCodeOrPre: boolean;
  hasLarkClipboard: boolean;
  hasVerdentNode: boolean;
  lineBreakCount: number;
  isPlainText: boolean;
}

function parseHtmlOnce(html: string): ParsedHtmlCache | null {
  if (!html) return null;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const body = doc.body;

    const hasRichMedia = !!body.querySelector('img, video, audio, iframe, object, embed, source');
    const hasParagraph = !!body.querySelector('p');
    const hasCodeOrPre = !!body.querySelector('pre, code');
    const hasLarkClipboard = !!body.querySelector('[data-lark-html-role], .lark-record-clipboard');
    const hasVerdentNode = !!body.querySelector('[data-verdent-node]');
    const textContent = body.textContent || '';
    const lineBreakCount = (textContent.match(/\r\n|\r|\n/g) || []).length;

    const isPlainText = (function checkPlainText(node: Node): boolean {
      if (node.nodeType === Node.TEXT_NODE) return true;
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        const tag = el.tagName.toLowerCase();
        const allowedTags = [
          'html',
          'head',
          'body',
          'meta',
          'span',
          'div',
          'p',
          'br',
          'pre',
          'code',
        ];
        if (!allowedTags.includes(tag)) return false;
        for (const child of Array.from(el.childNodes)) {
          if (!checkPlainText(child)) return false;
        }
      }
      return true;
    })(body);

    return {
      doc,
      body,
      textContent,
      hasRichMedia,
      hasParagraph,
      hasCodeOrPre,
      hasLarkClipboard,
      hasVerdentNode,
      lineBreakCount,
      isPlainText,
    };
  } catch {
    return null;
  }
}

function isCodeLikeHtml(cache: ParsedHtmlCache): boolean {
  if (cache.hasCodeOrPre) return true;
  if (cache.hasLarkClipboard) return true;
  return cache.lineBreakCount >= 1;
}

function textToParagraphNodes(text: string, schema: Schema): PMNode[] {
  const paragraphs = splitTextToParagraphs(text);
  return paragraphs.map(p =>
    p.content.length > 0
      ? schema.nodes.paragraph.create({}, schema.text(p.content[0].text))
      : schema.nodes.paragraph.create(),
  );
}

function insertLinesIntoTransaction(tr: Transaction, lines: string[], schema: Schema): void {
  if (lines.length === 0) return;

  const first = lines[0];
  if (first.length > 0) {
    const textNode = schema.text(first);
    tr.replaceSelection(new Slice(Fragment.from(textNode), 0, 0));
  }

  for (let i = 1; i < lines.length; i++) {
    const $from = tr.selection.$from;
    const afterParent = $from.after($from.depth);
    // Insert a new empty paragraph after the current block
    const newPara = schema.nodes.paragraph.create();
    tr.insert(afterParent, newPara);
    // Place selection inside the newly inserted paragraph
    tr.setSelection(Selection.near(tr.doc.resolve(afterParent + 1)));

    const text = lines[i];
    if (text.length > 0) {
      const textNode = schema.text(text);
      tr.replaceSelection(new Slice(Fragment.from(textNode), 0, 0));
    }
  }
}

export const SmartPaste = Extension.create({
  name: 'SmartPaste',
  priority: 110,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handlePaste: (view, event) => {
            const clipboardData = event.clipboardData;
            if (!clipboardData) return false;

            const hasFiles = Array.from(clipboardData.items || []).some(
              item => item.kind === 'file',
            );
            if (hasFiles) return false;

            const html = clipboardData.getData('text/html') || '';
            const plain = clipboardData.getData('text/plain') || '';

            const htmlCache = parseHtmlOnce(html);

            if (htmlCache?.hasRichMedia) {
              return false;
            }

            const { state } = view;
            const { schema } = state;
            const pasteFrom = state.selection.from;
            const dispatchPaste = (transaction: Transaction) => {
              view.dispatch(
                markMessageLinkPaste(transaction, { from: pasteFrom }).scrollIntoView(),
              );
            };

            // 如果 HTML 中不包含自定义 inline-node，直接粘贴 plaintext
            if (!htmlCache?.hasVerdentNode) {
              if (!plain) return false;

              event.preventDefault();
              const paragraphs = textToParagraphNodes(plain, schema);

              if (paragraphs.length === 1) {
                const content = paragraphs[0].content;
                if (content.size > 0) {
                  const slice = new Slice(content, 0, 0);
                  dispatchPaste(state.tr.replaceSelection(slice));
                }
              } else {
                const frag = Fragment.from(paragraphs);
                const slice = new Slice(frag, 0, 0);
                dispatchPaste(state.tr.replaceSelection(slice));
              }
              return true;
            }

            // 包含自定义 inline-node，走拆段逻辑
            const pmParser = PMDOMParser.fromSchema(schema);

            if (html && htmlCache && isCodeLikeHtml(htmlCache)) {
              const sourceText = htmlCache.textContent;
              if (sourceText.length > 0) {
                event.preventDefault();
                const preferBlock = !htmlCache.hasParagraph;

                if (preferBlock) {
                  const paragraphs = textToParagraphNodes(sourceText, schema);
                  const frag = Fragment.from(paragraphs);
                  const slice = new Slice(frag, 0, 0);
                  dispatchPaste(state.tr.replaceSelection(slice));
                } else {
                  const normalized = sourceText.replace(/\u00A0/g, ' ');
                  const lines = normalized.split(/\r\n|\r|\n/);
                  const tr = state.tr;
                  insertLinesIntoTransaction(tr, lines, schema);
                  dispatchPaste(tr);
                }
                return true;
              }
            }

            if (html && htmlCache) {
              const wrapAll = document.createElement('div');
              wrapAll.innerHTML = html;

              const parsedAll = pmParser.parseSlice(wrapAll, {
                preserveWhitespace: true,
              });

              const blocks: PMNode[] = [];
              const isTextblock = (node: PMNode) => node.type.isTextblock;

              for (let i = 0; i < parsedAll.content.childCount; i++) {
                const node = parsedAll.content.child(i);
                if (node.type === schema.nodes.paragraph || isTextblock(node)) {
                  blocks.push(node);
                }
              }

              if (blocks.length > 0) {
                event.preventDefault();
                const tr = state.tr;
                insertClipboardBlocksIntoTransaction(tr, blocks);
                dispatchPaste(tr);
                return true;
              }

              if (parsedAll.content.childCount > 0) {
                event.preventDefault();
                dispatchPaste(state.tr.replaceSelection(parsedAll));
                return true;
              }
            }

            const htmlLooksPlain =
              htmlCache && (htmlCache.isPlainText || isCodeLikeHtml(htmlCache));

            let sourceText = plain;
            if (!sourceText && htmlLooksPlain && htmlCache) {
              sourceText = htmlCache.textContent;
            }

            if (!sourceText) return false;

            event.preventDefault();

            const preferBlock = htmlCache ? !htmlCache.hasParagraph : true;

            if (preferBlock) {
              const paragraphs = textToParagraphNodes(sourceText, schema);
              const frag = Fragment.from(paragraphs);
              const slice = new Slice(frag, 0, 0);
              dispatchPaste(state.tr.replaceSelection(slice));
            } else {
              const normalized = sourceText.replace(/\u00A0/g, ' ');
              const lines = normalized.split(/\r\n|\r|\n/);
              const tr = state.tr;
              insertLinesIntoTransaction(tr, lines, schema);
              dispatchPaste(tr);
            }

            return true;
          },
        },
      }),
    ];
  },
});
