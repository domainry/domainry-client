import { Extension } from '@tiptap/core';
import { Fragment, DOMParser as PMDOMParser, type Node as PMNode, Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import { markMessageLinkPaste } from '../MessageLinkExtension';
import { insertClipboardBlocksIntoTransaction } from '../PasteTransaction';
import { ImageAttachmentController } from './ImageAttachmentController';
import {
  extractImageTokenFromHtml,
  stripImageTokenWrapper,
  takeImageClipboardBuffer,
} from './imageClipboardBuffer';

/**
 * Insert clipboard HTML through the editor schema so structured inline nodes
 * (mentions / commands) survive the paste, then fall back to text/plain only
 * when the HTML carries no usable content. Returns true when something was
 * inserted.
 */
export function insertStructuredContent(view: EditorView, html: string, plain: string): boolean {
  const { state } = view;
  const { schema } = state;
  const pasteFrom = state.selection.from;
  const dispatchPaste = (transaction: Transaction) => {
    view.dispatch(
      markMessageLinkPaste(transaction, { from: pasteFrom }).scrollIntoView(),
    );
  };

  if (html) {
    const container = document.createElement('div');
    container.innerHTML = html;
    const slice = PMDOMParser.fromSchema(schema).parseSlice(container, {
      preserveWhitespace: true,
    });
    const blocks: PMNode[] = [];
    const inlineNodes: PMNode[] = [];
    slice.content.forEach(node => {
      if (node.isInline) {
        inlineNodes.push(node);
      } else if (node.type.isTextblock) {
        blocks.push(node);
      }
    });

    if (blocks.length > 1) {
      const transaction = state.tr;
      insertClipboardBlocksIntoTransaction(transaction, blocks);
      dispatchPaste(transaction);
      return true;
    }

    if (blocks.length === 1) {
      blocks[0].forEach(node => inlineNodes.push(node));
    }

    // Keep a single pasted block inline so inserting at a paragraph cursor does
    // not let replaceRange expand and wipe text around the selection.
    if (inlineNodes.length > 0) {
      const inlineSlice = new Slice(Fragment.fromArray(inlineNodes), 0, 0);
      dispatchPaste(state.tr.replaceSelection(inlineSlice));
      return true;
    }
  }

  if (plain) {
    dispatchPaste(state.tr.insertText(plain));
    return true;
  }

  return false;
}

export interface ImageAttachmentOptions {
  controller: ImageAttachmentController;
  onImagesSelected?: (files: File[]) => Promise<void> | void;
}

export const ImageAttachmentExtension = Extension.create<ImageAttachmentOptions>({
  name: 'imageAttachment',
  // Run before SmartPaste (110) so the in-app multi-image token branch is
  // handled first; otherwise SmartPaste may consume the text and drop images
  // in the fallback path where no native image blob is on the clipboard.
  priority: 120,

  addOptions() {
    return {
      controller: null as any,
    };
  },

  addProseMirrorPlugins() {
    const controller = this.options.controller;

    return [
      new Plugin({
        key: new PluginKey('imageAttachment'),
        props: {
          handlePaste: (view, event) => {
            const items = Array.from(event.clipboardData?.items || []);
            const imageItems = items.filter(item => item.type.startsWith('image/'));

            // When the copy originated from within the app, a token embedded
            // in the copied text/html carries every image (the OS clipboard can
            // only hold one). Restore all buffered images instead of the single
            // native one.
            const tokenHtml = event.clipboardData?.getData('text/html') ?? '';
            const token = extractImageTokenFromHtml(tokenHtml);
            const bufferedFiles = token ? takeImageClipboardBuffer(token) : null;
            if (bufferedFiles && bufferedFiles.length > 0) {
              event.preventDefault();
              const imageHandler =
                this.options.onImagesSelected ?? controller.handleFilesSelected.bind(controller);
              void imageHandler(bufferedFiles);

              // Re-parse the structured HTML (mentions / commands) through the
              // editor schema instead of degrading it to plain text. We strip
              // the token-carrying wrapper first so it does not leak into the
              // parsed content.
              const innerHtml = stripImageTokenWrapper(tokenHtml);
              const plain = event.clipboardData?.getData('text/plain') ?? '';
              insertStructuredContent(view, innerHtml, plain);
              return true;
            }

            if (imageItems.length > 0) {
              event.preventDefault();
              const files = items
                .map(item => item.getAsFile())
                .filter((file): file is File => file !== null);
              const imageHandler =
                this.options.onImagesSelected ?? controller.handleFilesSelected.bind(controller);
              void imageHandler(files);

              // The clipboard may carry both an image and text (e.g. copying a
              // user message that contains both). Inserting only the image
              // would drop the text, so insert the remaining content too. Parse
              // the HTML through the schema first to keep mentions / commands
              // intact, falling back to text/plain.
              const html = event.clipboardData?.getData('text/html') ?? '';
              const plain = event.clipboardData?.getData('text/plain') ?? '';
              insertStructuredContent(view, html, plain);
              return true;
            }

            const html = event.clipboardData?.getData('text/html');
            if (html) {
              const parser = new DOMParser();
              const doc = parser.parseFromString(html, 'text/html');
              const imgElements = Array.from(doc.querySelectorAll('img'));
              const dataImageElements = imgElements.filter(img =>
                img.getAttribute('src')?.startsWith('data:'),
              );

              if (imgElements.length > 0) {
                event.preventDefault();
                const files: File[] = [];

                dataImageElements.forEach((img, index) => {
                  const src = img.getAttribute('src');
                  if (!src?.startsWith('data:')) return;

                  const match = src.match(/^data:([^;]+);base64,(.+)$/);
                  if (!match) return;

                  const mimeType = match[1];
                  const base64Data = match[2];

                  try {
                    const byteString = atob(base64Data);
                    const ab = new ArrayBuffer(byteString.length);
                    const ia = new Uint8Array(ab);
                    for (let i = 0; i < byteString.length; i++) {
                      ia[i] = byteString.charCodeAt(i);
                    }
                    const ext = mimeType.split('/')[1] || 'png';
                    const file = new File([ab], `pasted-image-${index + 1}.${ext}`, {
                      type: mimeType,
                    });
                    files.push(file);
                  } catch {
                    // ignore invalid base64
                  }
                });

                if (files.length > 0) {
                  const imageHandler =
                    this.options.onImagesSelected ??
                    controller.handleFilesSelected.bind(controller);
                  void imageHandler(files);
                }

                // Remote images are not imported as attachments, matching the
                // editor schema's existing behavior. Handle the remaining
                // structured content here so accompanying URLs share the same
                // paste-confirmation path as native and buffered images.
                for (const img of imgElements) img.remove();
                const plain = event.clipboardData?.getData('text/plain') ?? '';
                insertStructuredContent(view, doc.body.innerHTML, plain);
                return true;
              }
            }

            return false;
          },
        },
      }),
    ];
  },
});
