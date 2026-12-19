import { Editor } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { expect, it } from 'vitest';
import { MessageLinkExtension } from './MessageLinkExtension';

it('preserves confirmed links while editing large documents', () => {
  for (const size of [100_000, 400_000]) {
    const unit = 'https://example.com/path ';
    const text = unit.repeat(1000).padEnd(size, 'x');
    const editor = new Editor({ extensions: [Document, Paragraph, Text,
      MessageLinkExtension.configure({ leadingIcon: 'globe' })],
      content: `<p>${text}</p>` });
    const times: number[] = [];
    try {
      for (let index = 0; index < 10; index += 1) {
        const started = performance.now();
        editor.view.dispatch(editor.state.tr.insertText('a', editor.state.doc.content.size - 1));
        times.push(performance.now() - started);
      }
      expect(editor.view.dom.querySelectorAll('.message-link')).toHaveLength(1000);
      expect(editor.state.doc.textContent).toBe(text + 'a'.repeat(10));
      console.info(JSON.stringify({ size, links: 1000, maxMs: Math.max(...times), meanMs: times.reduce((a,b) => a+b,0)/times.length }));
    } finally { editor.destroy(); }
  }
}, 30000);
