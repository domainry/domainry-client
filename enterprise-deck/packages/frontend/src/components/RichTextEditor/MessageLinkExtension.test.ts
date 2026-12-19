import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { Editor } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { UndoRedo } from '@tiptap/extensions';
import { closeHistory } from '@tiptap/pm/history';
import { describe, expect, it, vi } from 'vitest';

import {
  findHttpLinks,
  getMessageLinkOpenShortcutHint,
  MessageLinkExtension,
} from './MessageLinkExtension';
import { SmartPaste } from './SmartPaste';

function typeSpace(editor: Editor): boolean {
  const { from, to } = editor.state.selection;
  return Boolean(
    editor.view.someProp('handleTextInput', handler =>
      handler(editor.view, from, to, ' '),
    ),
  );
}

function typeText(editor: Editor, text: string): void {
  const { from, to } = editor.state.selection;
  editor.view.dispatch(editor.state.tr.insertText(text, from, to));
}

function pasteText(editor: Editor, text: string): Event {
  return pasteClipboard(editor, { plain: text });
}

function pasteClipboard(
  editor: Editor,
  input: { plain: string; html?: string },
): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      items: [],
      getData: (type: string) => {
        if (type === 'text/plain') return input.plain;
        if (type === 'text/html') return input.html ?? '';
        return '';
      },
    },
  });
  editor.view.dom.dispatchEvent(event);
  return event;
}

async function waitForEditorCreate(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0));
}

describe('findHttpLinks', () => {
  it('refreshes link descriptions on language changes without editing the document', () => {
    const editor = new Editor({
      extensions: [Document, Paragraph, Text, MessageLinkExtension.configure({
        showOpenShortcutHint: true,
      })],
      content: '<p>https://example.com </p>',
    });
    const macHint = msg`Hold ⌘ and click to open link`;
    const ctrlHint = msg`Hold Ctrl and click to open link`;
    const originalLocale = i18n.locale;
    const originalDoc = editor.state.doc;
    try {
      for (const [locale, translated] of [
        ['zh-CN', '按住快捷键并点击打开链接'],
        ['ja', '修飾キーを押しながらクリックしてリンクを開く'],
      ]) {
        i18n.loadAndActivate({ locale, messages: {
          [macHint.id]: translated,
          [ctrlHint.id]: translated,
        } });
        expect(getMessageLinkOpenShortcutHint(true)).toBe(translated);
        expect(getMessageLinkOpenShortcutHint(false)).toBe(translated);
        expect(editor.view.dom.querySelector('.message-link')?.getAttribute('aria-description'))
          .toBe(translated);
        expect(editor.state.doc.eq(originalDoc)).toBe(true);
      }
    } finally {
      editor.destroy();
      i18n.activate(originalLocale);
    }
  });

  it('uses the platform primary modifier in the composer open hint', () => {
    expect(getMessageLinkOpenShortcutHint(true)).toBe(
      'Hold ⌘ and click to open link',
    );
    expect(getMessageLinkOpenShortcutHint(false)).toBe(
      'Hold Ctrl and click to open link',
    );
  });

  it('finds http links and excludes surrounding punctuation', () => {
    const text =
      '参考 [Lovart](https://www.lovart.art/canvas?projectId=123)、以及 https://designkit.cn/team?room_id=456。';

    expect(findHttpLinks(text).map(match => match.href)).toEqual([
      'https://www.lovart.art/canvas?projectId=123',
      'https://designkit.cn/team?room_id=456',
    ]);
  });

  it('keeps balanced parentheses that belong to the URL', () => {
    expect(findHttpLinks('查看 https://example.com/releases(v2) 后继续')[0]?.href).toBe(
      'https://example.com/releases(v2)',
    );
  });

  it('stops bare URLs before full-width prose brackets', () => {
    for (const text of [
      '查看 https://example.com（说明）',
      '查看 https://example.com【备注】',
      '查看 https://example.com《详情》',
    ]) {
      expect(findHttpLinks(text)).toEqual([
        {
          href: 'https://example.com/',
          start: 3,
          end: 22,
        },
      ]);
    }
  });

  it('stops URLs before Unicode quotation marks', () => {
    for (const [text, expected] of [
      ['“https://example.com”', 'https://example.com/'],
      ['‘https://example.com/path’', 'https://example.com/path'],
      ['「https://例子.测试/path」', new URL('https://例子.测试/path').href],
      ['＂https://example.com＂', 'https://example.com/'],
    ]) {
      expect(findHttpLinks(text)[0]?.href).toBe(expected);
    }
  });

  it('splits URLs from ASCII prose punctuation without requiring spaces', () => {
    expect(
      findHttpLinks(
        'https://a.com,https://b.com;https://c.com.https://d.com 查看 https://example.com/path,继续 https://example.org/docs;正文',
      ).map(match => match.href),
    ).toEqual([
      'https://a.com/',
      'https://b.com/',
      'https://c.com/',
      'https://d.com/',
      'https://example.com/path',
      'https://example.org/docs',
    ]);
  });

  it('keeps ASCII punctuation inside unambiguous URL paths and queries', () => {
    const url = 'https://example.com/path,segment;param?tags=a,b;v=1!ok';

    expect(findHttpLinks(url)[0]?.href).toBe(url);
  });

  it('keeps ASCII punctuation inside internationalized paths and queries', () => {
    const urls = [
      'https://example.com/search?q=你好,世界',
      'https://example.com/你好,世界',
      'https://example.com/search?tags=甲;乙',
    ];

    expect(findHttpLinks(urls.join(' ')).map(match => match.href)).toEqual(
      urls.map(url => new URL(url).href),
    );
  });

  it('supports Unicode domains and paths', () => {
    const url = 'https://例子.测试/产品/详情';

    expect(findHttpLinks(`查看 ${url}，继续`)[0]?.href).toBe(new URL(url).href);
  });

  it('recognizes single-label hosts with an explicit port or path', () => {
    expect(
      findHttpLinks(
        'http://devbox:3000/path https://intranet/docs http://api/v1/health http://intranet:80 https://secure:443',
      ).map(match => match.href),
    ).toEqual([
      'http://devbox:3000/path',
      'https://intranet/docs',
      'http://api/v1/health',
      'http://intranet/',
      'https://secure/',
    ]);
  });

  it('ignores unsupported schemes and malformed URL-like text', () => {
    expect(findHttpLinks('javascript:alert(1) ftp://example.com https://')).toEqual([]);
  });

  it('waits for a trailing space before adding the globe to a manually entered URL', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
      content: '<p>https://designkit</p>',
    });

    expect(element.querySelector('.message-link')).toBeNull();
    expect(element.querySelector('.message-link-globe')).toBeNull();

    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.commands.insertContent('.cn/path');

    expect(element.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(
      'https://designkit.cn/path',
    );
    expect(element.querySelector('.message-link-globe')).toBeNull();

    expect(typeSpace(editor)).toBe(true);

    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.state.doc.textContent).toBe('https://designkit.cn/path ');

    const linkEnd = editor.state.doc.textContent.indexOf(' ') + 1;
    editor.view.dispatch(editor.state.tr.delete(linkEnd, linkEnd + 1));

    expect(element.querySelector('.message-link-globe')).toBeNull();

    editor.destroy();
  });

  it('confirms a URL after a trailing space when it directly follows Chinese text', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
      content: '<p>中国http://www.baidu.com</p>',
    });

    editor.commands.setTextSelection(editor.state.doc.content.size - 1);

    expect(typeSpace(editor)).toBe(true);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.state.doc.textContent).toBe('中国http://www.baidu.com ');

    editor.destroy();
  });

  it('confirms a bare single-label host only after paste or a trailing space', () => {
    const typedElement = document.createElement('div');
    const typedEditor = new Editor({
      element: typedElement,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
      content: '<p>https://intranet</p>',
    });

    expect(typedElement.querySelector('.message-link')).toBeNull();
    typedEditor.commands.setTextSelection(typedEditor.state.doc.content.size - 1);
    expect(typeSpace(typedEditor)).toBe(true);
    expect(typedElement.querySelector('.message-link-globe')).not.toBeNull();
    expect(typedElement.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(
      'https://intranet',
    );
    typedEditor.destroy();

    const pastedElement = document.createElement('div');
    const pastedEditor = new Editor({
      element: pastedElement,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        SmartPaste,
      ],
    });

    pasteText(pastedEditor, 'https://intranet');
    expect(pastedElement.querySelector('.message-link-globe')).not.toBeNull();
    expect(pastedElement.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(
      'https://intranet',
    );
    pastedEditor.destroy();
  });

  it('adds the globe immediately when a single complete URL is pasted', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        SmartPaste,
      ],
    });
    const url = 'https://designkit.cn/path';
    const event = pasteText(editor, url);

    expect(event.defaultPrevented).toBe(true);
    expect(element.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.state.doc.textContent).toBe(url);

    editor.destroy();
  });

  it('adds the globe when pasted URL is followed by a space and text', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        SmartPaste,
      ],
    });
    const url = 'http://yhao123.com';
    const pastedText = `${url} 啊实打实大师`;

    const event = pasteText(editor, pastedText);

    expect(event.defaultPrevented).toBe(true);
    expect(element.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.state.doc.textContent).toBe(pastedText);

    editor.destroy();
  });

  it('adds the globe when a URL is pasted with Verdent inline-node HTML', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        SmartPaste,
      ],
    });
    const url = 'https://designkit.cn/path';
    const secondUrl = 'http://intranet/docs';
    const pastedText = `@demo ${url} 和 ${secondUrl}`;

    const event = pasteClipboard(editor, {
      plain: pastedText,
      html: `<p><span data-verdent-node="mention">@demo</span> ${url} 和 ${secondUrl}</p>`,
    });

    expect(event.defaultPrevented).toBe(true);
    expect(editor.state.doc.textContent).toBe(pastedText);
    expect(element.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(url);
    expect(element.querySelectorAll('.message-link-globe')).toHaveLength(2);

    editor.destroy();
  });

  it('adds the globe when a complete URL replaces selected text', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        SmartPaste,
      ],
      content: '<p>replace me</p>',
    });
    const url = 'https://designkit.cn/path';
    editor.commands.setTextSelection({ from: 1, to: 11 });

    const event = pasteText(editor, url);

    expect(event.defaultPrevented).toBe(true);
    expect(element.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.state.doc.textContent).toBe(url);

    editor.destroy();
  });

  it('restores delimiter confirmation together with undo and redo', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        UndoRedo,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
    });
    const url = 'https://designkit.cn/path';

    editor.commands.insertContent(url);
    editor.view.dispatch(closeHistory(editor.state.tr));
    expect(typeSpace(editor)).toBe(true);
    expect(editor.state.doc.textContent).toBe(`${url} `);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();

    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).toBeNull();

    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(`${url} `);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();

    editor.destroy();
  });

  it('confirms a manually entered URL when prose punctuation precedes the space', () => {
    const url = 'https://designkit.cn/path';

    for (const punctuation of [',', '。']) {
      const element = document.createElement('div');
      const editor = new Editor({
        element,
        editable: true,
        extensions: [
          Document,
          Paragraph,
          Text,
          UndoRedo,
          MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        ],
        content: `<p>${url}</p>`,
      });
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);

      typeText(editor, punctuation);
      editor.view.dispatch(closeHistory(editor.state.tr));
      expect(element.querySelector('.message-link-globe')).toBeNull();
      expect(typeSpace(editor)).toBe(true);
      expect(editor.state.doc.textContent).toBe(`${url}${punctuation} `);
      expect(element.querySelector('.message-link-globe')).not.toBeNull();

      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.textContent).toBe(`${url}${punctuation}`);
      expect(element.querySelector('.message-link-globe')).toBeNull();
      expect(editor.commands.redo()).toBe(true);
      expect(editor.state.doc.textContent).toBe(`${url}${punctuation} `);
      expect(element.querySelector('.message-link-globe')).not.toBeNull();

      editor.destroy();
    }

    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        UndoRedo,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
      content: `<p>${url}</p>`,
    });
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    expect(typeSpace(editor)).toBe(true);
    editor.commands.setTextSelection(url.length + 1);
    typeText(editor, ',');

    expect(editor.state.doc.textContent).toBe(`${url}, `);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();

    editor.destroy();
  });

  it('restores pasted link confirmation after redo', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        UndoRedo,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        SmartPaste,
      ],
    });
    const url = 'https://designkit.cn/path';

    pasteText(editor, url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();

    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textContent).toBe('');
    expect(element.querySelector('.message-link-globe')).toBeNull();

    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();

    editor.destroy();
  });

  it('recomputes a joined URL across confirmation marks through undo and redo', () => {
    const element = document.createElement('div');
    const onOpen = vi.fn();
    const editor = new Editor({
      element,
      extensions: [
        Document,
        Paragraph,
        Text,
        UndoRedo,
        MessageLinkExtension.configure({ leadingIcon: 'globe', onOpen }),
        SmartPaste,
      ],
    });
    const base = 'https://example.com';
    pasteText(editor, base);
    typeSpace(editor);
    typeText(editor, '/private');
    editor.view.dispatch(closeHistory(editor.state.tr));
    const separator = base.length + 1;
    editor.view.dispatch(editor.state.tr.delete(separator, separator + 1));

    const expectTarget = (text: string, href: string) => {
      expect(editor.getText()).toBe(text);
      const anchor = element.querySelector<HTMLAnchorElement>('.message-link');
      expect(anchor?.getAttribute('href')).toBe(href);
      expect(element.querySelectorAll('.message-link-globe')).toHaveLength(1);
      anchor?.dispatchEvent(new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        detail: 1,
        metaKey: true,
      }));
      expect(onOpen).toHaveBeenLastCalledWith(href);
    };
    expectTarget(`${base}/private`, `${base}/private`);
    expect(editor.commands.undo()).toBe(true);
    expectTarget(`${base} /private`, `${base}/`);
    expect(editor.commands.redo()).toBe(true);
    expectTarget(`${base}/private`, `${base}/private`);
    editor.destroy();
  });

  it('keeps pasted confirmation after adding and removing a trailing space', () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        UndoRedo,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        SmartPaste,
      ],
    });
    const url = 'https://designkit.cn/path';

    pasteText(editor, url);
    editor.view.dispatch(closeHistory(editor.state.tr));
    expect(typeSpace(editor)).toBe(true);
    editor.view.dispatch(closeHistory(editor.state.tr));

    const linkEnd = editor.state.doc.textContent.indexOf(' ') + 1;
    editor.view.dispatch(editor.state.tr.delete(linkEnd, linkEnd + 1));

    expect(editor.state.doc.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.getHTML()).toContain('data-message-link-confirmed="paste"');

    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(`${url} `);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.getHTML()).toContain('data-message-link-confirmed="paste"');

    editor.destroy();
  });

  it('keeps restored confirmation after adding and removing a trailing space', async () => {
    const element = document.createElement('div');
    const url = 'https://designkit.cn/path';
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        UndoRedo,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
      content: `<p>${url}</p>`,
    });
    await waitForEditorCreate();
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);

    editor.view.dispatch(closeHistory(editor.state.tr));
    expect(typeSpace(editor)).toBe(true);
    editor.view.dispatch(closeHistory(editor.state.tr));
    const linkEnd = editor.state.doc.textContent.indexOf(' ') + 1;
    editor.view.dispatch(editor.state.tr.delete(linkEnd, linkEnd + 1));

    expect(editor.state.doc.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.getHTML()).toContain('data-message-link-confirmed="restored"');

    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(`${url} `);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(url);
    expect(element.querySelector('.message-link-globe')).not.toBeNull();
    expect(editor.getHTML()).toContain('data-message-link-confirmed="restored"');

    editor.destroy();
  });

  it('keeps pasted confirmation when prose punctuation follows the URL', () => {
    const url = 'https://designkit.cn/path';

    for (const punctuation of [',', '.', '。', ')']) {
      const element = document.createElement('div');
      const editor = new Editor({
        element,
        editable: true,
        extensions: [
          Document,
          Paragraph,
          Text,
          UndoRedo,
          MessageLinkExtension.configure({ leadingIcon: 'globe' }),
          SmartPaste,
        ],
      });

      pasteText(editor, url);
      editor.view.dispatch(closeHistory(editor.state.tr));
      typeText(editor, punctuation);

      expect(editor.state.doc.textContent).toBe(`${url}${punctuation}`);
      expect(element.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(
        url,
      );
      expect(element.querySelector('.message-link-globe')).not.toBeNull();
      expect(editor.getHTML()).toContain('data-message-link-confirmed="paste"');

      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.textContent).toBe(url);
      expect(element.querySelector('.message-link-globe')).not.toBeNull();
      expect(editor.commands.redo()).toBe(true);
      expect(editor.state.doc.textContent).toBe(`${url}${punctuation}`);
      expect(element.querySelector('.message-link-globe')).not.toBeNull();

      editor.destroy();
    }
  });

  it('keeps restored confirmation when prose punctuation follows the URL', async () => {
    const url = 'https://designkit.cn/path';

    for (const punctuation of [',', '.', '。', ')']) {
      const element = document.createElement('div');
      const editor = new Editor({
        element,
        editable: true,
        extensions: [
          Document,
          Paragraph,
          Text,
          UndoRedo,
          MessageLinkExtension.configure({ leadingIcon: 'globe' }),
        ],
        content: `<p>${url}</p>`,
      });
      await waitForEditorCreate();
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
      editor.view.dispatch(closeHistory(editor.state.tr));

      typeText(editor, punctuation);

      expect(editor.state.doc.textContent).toBe(`${url}${punctuation}`);
      expect(element.querySelector<HTMLAnchorElement>('.message-link')?.textContent).toBe(
        url,
      );
      expect(element.querySelector('.message-link-globe')).not.toBeNull();
      expect(editor.getHTML()).toContain('data-message-link-confirmed="restored"');

      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.textContent).toBe(url);
      expect(element.querySelector('.message-link-globe')).not.toBeNull();
      expect(editor.commands.redo()).toBe(true);
      expect(editor.state.doc.textContent).toBe(`${url}${punctuation}`);
      expect(element.querySelector('.message-link-globe')).not.toBeNull();

      editor.destroy();
    }
  });

  it('renders the design-system globe for a sent message without remote image requests', async () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: false,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
      content: '<p>打开 https://example.com/path?from=chat 查看</p>',
    });
    await waitForEditorCreate();

    const anchor = element.querySelector<HTMLAnchorElement>('.message-link');
    const icon = element.querySelector<HTMLElement>('.message-link-icon');
    const globe = element.querySelector<HTMLElement>('.message-link-globe');

    expect(anchor?.textContent).toBe('https://example.com/path?from=chat');
    expect(anchor?.dataset.messageUrl).toBe('https://example.com/path?from=chat');
    expect(icon?.dataset.messageUrl).toBe('https://example.com/path?from=chat');
    expect(icon?.textContent).toBe('\u2060');
    expect(globe?.querySelector('svg')?.getAttribute('width')).toBe('14');
    expect(element.querySelector('img')).toBeNull();
    expect(editor.state.doc.textContent).toBe('打开 https://example.com/path?from=chat 查看');

    editor.commands.selectAll();
    expect(editor.view.serializeForClipboard(editor.state.selection.content()).text).toBe(
      '打开 https://example.com/path?from=chat 查看',
    );

    editor.destroy();
  });

  it('does not create image requests for public, local, or private-network links', async () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: false,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe' }),
      ],
      content:
        '<p>https://example.com/path https://localhost.localdomain/admin http://127.0.0.1:3000/admin http://192.168.1.8/settings http://localhost.:3000/admin http://localhost%2e:3001/admin http://foo.local./settings http://nas.home.arpa./</p>',
    });
    await waitForEditorCreate();

    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelectorAll('.message-link-globe')).toHaveLength(8);

    editor.destroy();
  });

  it('renders a clickable anchor with the design-system globe in the composer', async () => {
    const element = document.createElement('div');
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({
          leadingIcon: 'globe',
          showOpenShortcutHint: true,
        }),
      ],
      content: '<p>打开 https://example.com/path 查看</p>',
    });
    await waitForEditorCreate();

    const anchor = element.querySelector<HTMLAnchorElement>('.message-link');
    expect(anchor?.dataset.messageUrl).toBe('https://example.com/path');
    expect(anchor?.hasAttribute('title')).toBe(false);
    expect(anchor?.getAttribute('aria-description')).toMatch(
      /^Hold (⌘|Ctrl) and click to open link$/,
    );
    const globe = element.querySelector<HTMLElement>('.message-link-globe');
    const globeSvg = globe?.querySelector('svg');

    expect(globe?.dataset.messageUrl).toBe('https://example.com/path');
    expect(globe?.textContent).toBe('\u2060');
    expect(globeSvg?.getAttribute('width')).toBe('14');
    expect(globeSvg?.getAttribute('height')).toBe('14');
    expect(element.querySelector('img')).toBeNull();

    editor.destroy();
  });

  it('keeps normal composer clicks editable and opens from the icon or modifier click', async () => {
    const element = document.createElement('div');
    const onOpen = vi.fn();
    const url = 'https://example.com/path';
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe', onOpen }),
      ],
      content: `<p>${url}</p>`,
    });
    await waitForEditorCreate();
    const anchor = element.querySelector<HTMLAnchorElement>('.message-link');
    const globe = element.querySelector<HTMLElement>('.message-link-globe');

    const normalClick = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      detail: 1,
    });
    anchor?.dispatchEvent(normalClick);
    expect(normalClick.defaultPrevented).toBe(true);
    expect(onOpen).not.toHaveBeenCalled();

    globe?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(onOpen).toHaveBeenLastCalledWith(url);

    anchor?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }),
    );
    expect(onOpen).toHaveBeenLastCalledWith(url);
    expect(onOpen).toHaveBeenCalledTimes(2);

    editor.destroy();
  });

  it('opens composer links from keyboard activation and middle click', () => {
    const element = document.createElement('div');
    const onOpen = vi.fn();
    const url = 'https://example.com/path';
    const editor = new Editor({
      element,
      editable: true,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe', onOpen }),
      ],
      content: `<p>${url}</p>`,
    });
    const anchor = element.querySelector<HTMLAnchorElement>('.message-link');

    const keyboardClick = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      detail: 0,
    });
    anchor?.dispatchEvent(keyboardClick);
    expect(keyboardClick.defaultPrevented).toBe(true);
    expect(onOpen).toHaveBeenLastCalledWith(url);

    const middleClick = new MouseEvent('auxclick', {
      bubbles: true,
      button: 1,
      cancelable: true,
      detail: 1,
    });
    anchor?.dispatchEvent(middleClick);
    expect(middleClick.defaultPrevented).toBe(true);
    expect(onOpen).toHaveBeenLastCalledWith(url);
    expect(onOpen).toHaveBeenCalledTimes(2);

    editor.destroy();
  });

  it('opens readonly links through the shared extension handler', () => {
    const element = document.createElement('div');
    const onOpen = vi.fn();
    const url = 'https://example.com/path';
    const editor = new Editor({
      element,
      editable: false,
      extensions: [
        Document,
        Paragraph,
        Text,
        MessageLinkExtension.configure({ leadingIcon: 'globe', onOpen }),
      ],
      content: `<p>${url}</p>`,
    });
    const anchor = element.querySelector<HTMLAnchorElement>('.message-link');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    anchor?.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(onOpen).toHaveBeenCalledWith(url);

    editor.destroy();
  });
});
