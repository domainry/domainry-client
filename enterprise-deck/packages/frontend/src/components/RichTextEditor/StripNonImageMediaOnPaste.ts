import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { markMessageLinkPaste } from './MessageLinkExtension';

function sanitizeHtml(html: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    // 移除所有非图片媒体相关标签
    const selectors = ['video', 'audio', 'iframe', 'object', 'embed', 'source'];
    selectors.forEach(sel => doc.querySelectorAll(sel).forEach(n => n.remove()));
    return doc.body.innerHTML || '';
  } catch {
    return '';
  }
}

// 目标：剔除剪贴板中的“非图片媒体”。
// 说明：
// - 对 Files：若只有非图片文件，阻止粘贴；若含图片则让 ImageAttachmentExtension 继续处理。
// - 对 HTML：移除 <video>/<audio>/<iframe>/<object>/<embed>/<source>，再将剩余内容插入。
export const StripNonImageMediaOnPaste = Extension.create({
  name: 'stripNonImageMediaOnPaste',
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        props: {
          handlePaste(view, event) {
            const cd = event.clipboardData;
            if (!cd) return false;

            // 1) 处理文件粘贴
            const items = Array.from(cd.items || []);
            const fileItems = items.filter(it => it.kind === 'file');
            if (fileItems.length > 0) {
              const files = fileItems.map(i => i.getAsFile()).filter((f): f is File => !!f);
              const hasImage = files.some(f => f.type.startsWith('image/'));
              const hasNonImage = files.some(f => !f.type.startsWith('image/'));

              // 仅非图片文件：直接拦截（达到“剔除”的效果）
              if (!hasImage && hasNonImage) {
                event.preventDefault();
                return true;
              }
              // 含有图片：交给 ImageAttachmentExtension 处理（此处不拦截）
              return false;
            }

            // 2) 处理 HTML 粘贴：移除非图片媒体标签
            if (cd.types.includes('text/html')) {
              const html = cd.getData('text/html');
              if (html) {
                // 仅当包含非图片媒体相关标签时才进行清理与拦截
                const hasNonImageMediaTag = /<(video|audio|iframe|object|embed|source)\b/i.test(
                  html,
                );
                if (hasNonImageMediaTag) {
                  const sanitized = sanitizeHtml(html);
                  event.preventDefault();
                  if (sanitized.trim().length > 0) {
                    const pasteFrom = editor.state.selection.from;
                    editor
                      .chain()
                      .insertContent(sanitized)
                      .command(({ tr }) => {
                        markMessageLinkPaste(tr, { from: pasteFrom });
                        return true;
                      })
                      .scrollIntoView()
                      .run();
                  }
                  return true;
                }
              }
            }

            return false;
          },
        },
      }),
    ];
  },
});
