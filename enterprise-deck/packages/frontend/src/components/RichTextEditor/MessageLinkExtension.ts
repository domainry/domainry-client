import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';
import { Extension, Mark } from '@tiptap/core';
import {
  Fragment,
  type Node as ProseMirrorNode,
  Slice,
} from '@tiptap/pm/model';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { EarthIcon } from '@verdent/design/icons';

import { isMac } from '../../utils/platform';

const HTTP_URL_START_RE = /https?:\/\//giu;
const URL_TERMINATOR_RE = /[\s<>"'`\\，。！？；：、（【《“”„‟‘’‚‛«»‹›「」『』＂＇〝〞〟]/u;
const ASCII_PROSE_SEPARATOR = new Set([',', ';', '!']);
const ADJACENT_URL_SEPARATOR = new Set(['.', ...ASCII_PROSE_SEPARATOR]);
const CJK_TEXT_START_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const TRAILING_PROSE_PUNCTUATION_RE = /^[.,!?;:，。！？；：、)\]}）】》”’」』＂＇〞〟»›]*$/u;
const LINK_ICON_WORD_JOINER = '\u2060';
const MESSAGE_LINK_CONFIRMATION_MARK = 'messageLinkConfirmation';
const ALWAYS_TRIM_TRAILING = new Set(['.', ',', '!', '?', ';', ':', '，', '。', '！', '？', '；', '：', '、']);
const IPV4_HOST_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const BRACKET_PAIRS = new Map([
  [')', '('],
  [']', '['],
  ['}', '{'],
  ['）', '（'],
  ['】', '【'],
  ['》', '《'],
]);
const OPENING_BRACKETS = new Set(BRACKET_PAIRS.values());
const MESSAGE_LINK_PLUGIN_KEY = new PluginKey<DecorationSet>(
  'messageLinkDecorations',
);

interface HttpLinkMatch {
  href: string;
  start: number;
  end: number;
}

interface FindHttpLinkOptions {
  allowSingleLabelHosts?: boolean;
}

interface PositionedHttpLink extends HttpLinkMatch {
  from: number;
  to: number;
  confirmationSource: MessageLinkConfirmationSource | null;
}

type MessageLinkConfirmationSource = 'delimiter' | 'paste' | 'restored';

interface ConfirmationMarkRange {
  from: number;
  to: number;
  source: MessageLinkConfirmationSource;
}

function normalizeConfirmationSource(value: unknown): MessageLinkConfirmationSource {
  if (value === 'delimiter' || value === 'paste') return value;
  return 'restored';
}

const MessageLinkConfirmationMark = Mark.create({
  name: MESSAGE_LINK_CONFIRMATION_MARK,
  inclusive: true,

  addAttributes() {
    return {
      source: {
        default: 'restored',
        parseHTML: element =>
          normalizeConfirmationSource(element.getAttribute('data-message-link-confirmed')),
        renderHTML: attributes => ({
          'data-message-link-confirmed': normalizeConfirmationSource(attributes.source),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-message-link-confirmed]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0];
  },
});

function stripMessageLinkConfirmationFromNode(
  node: ProseMirrorNode,
): ProseMirrorNode {
  const marks = node.marks.filter(
    mark => mark.type.name !== MESSAGE_LINK_CONFIRMATION_MARK,
  );
  if (node.isLeaf) {
    return marks.length === node.marks.length ? node : node.mark(marks);
  }

  const children: ProseMirrorNode[] = [];
  node.content.forEach(child => {
    children.push(stripMessageLinkConfirmationFromNode(child));
  });
  const copy = node.copy(Fragment.fromArray(children));
  return marks.length === node.marks.length ? copy : copy.mark(marks);
}

export function stripMessageLinkConfirmationMarks(slice: Slice): Slice {
  const children: ProseMirrorNode[] = [];
  slice.content.forEach(child => {
    children.push(stripMessageLinkConfirmationFromNode(child));
  });
  return new Slice(
    Fragment.fromArray(children),
    slice.openStart,
    slice.openEnd,
  );
}

function trimTrailingUrlPunctuation(value: string): string {
  const counts = new Map<string, number>();
  for (const character of value) {
    counts.set(character, (counts.get(character) ?? 0) + 1);
  }
  let end = value.length;

  while (end > 0) {
    const trailing = value[end - 1];
    if (!trailing) break;

    if (ALWAYS_TRIM_TRAILING.has(trailing)) {
      end -= 1;
      counts.set(trailing, (counts.get(trailing) ?? 1) - 1);
      continue;
    }

    const openingBracket = BRACKET_PAIRS.get(trailing);
    if (
      openingBracket &&
      (counts.get(trailing) ?? 0) > (counts.get(openingBracket) ?? 0)
    ) {
      end -= 1;
      counts.set(trailing, (counts.get(trailing) ?? 1) - 1);
      continue;
    }

    break;
  }

  return value.slice(0, end);
}

interface UrlScanState {
  enteredResource: boolean;
  hasQueryOrHash: boolean;
  resourceHasCjk: boolean;
}

function startsWithHttpUrlAt(text: string, index: number): boolean {
  const protocol = text.slice(index, index + 8).toLowerCase();
  return protocol.startsWith('http://') || protocol.startsWith('https://');
}

function isUrlTerminator(
  text: string,
  index: number,
  scanState: UrlScanState,
): boolean {
  const character = text[index];
  if (!character) return false;
  if (URL_TERMINATOR_RE.test(character)) return true;

  if (
    ADJACENT_URL_SEPARATOR.has(character) &&
    startsWithHttpUrlAt(text, index + 1)
  ) {
    return true;
  }
  return (
    ASCII_PROSE_SEPARATOR.has(character) &&
    CJK_TEXT_START_RE.test(text[index + 1] ?? '') &&
    !scanState.hasQueryOrHash &&
    !scanState.resourceHasCjk
  );
}

function updateUrlScanState(scanState: UrlScanState, character: string): void {
  if (character === '?' || character === '#') {
    scanState.enteredResource = true;
    scanState.hasQueryOrHash = true;
  } else if (!scanState.enteredResource && character === '/') {
    scanState.enteredResource = true;
  }

  if (scanState.enteredResource && CJK_TEXT_START_RE.test(character)) {
    scanState.resourceHasCjk = true;
  }
}

function hasExplicitPort(candidate: string): boolean {
  const authority = /^https?:\/\/([^/?#]*)/iu.exec(candidate)?.[1];
  if (!authority) return false;

  const hostAndPort = authority.slice(authority.lastIndexOf('@') + 1);
  if (hostAndPort.startsWith('[')) {
    return /^\[[^\]]+\]:\d+$/u.test(hostAndPort);
  }
  return /:\d+$/u.test(hostAndPort);
}

function hasCompleteHttpHost(
  url: URL,
  candidate: string,
  options: FindHttpLinkOptions,
): boolean {
  const hostname = url.hostname.toLowerCase().replace(/\.+$/u, '');
  return (
    hostname === 'localhost' ||
    hostname.includes('.') ||
    IPV4_HOST_RE.test(hostname) ||
    hostname.includes(':') ||
    hasExplicitPort(candidate) ||
    url.pathname !== '/' ||
    url.search.length > 0 ||
    url.hash.length > 0 ||
    (options.allowSingleLabelHosts === true && hostname.length > 0)
  );
}

export function findHttpLinks(
  text: string,
  options: FindHttpLinkOptions = {},
): HttpLinkMatch[] {
  const matches: HttpLinkMatch[] = [];
  HTTP_URL_START_RE.lastIndex = 0;

  for (let startMatch = HTTP_URL_START_RE.exec(text); startMatch; startMatch = HTTP_URL_START_RE.exec(text)) {
    const start = startMatch.index;
    let candidateEnd = HTTP_URL_START_RE.lastIndex;
    const bracketDepth = new Map<string, number>();
    const scanState: UrlScanState = {
      enteredResource: false,
      hasQueryOrHash: false,
      resourceHasCjk: false,
    };
    while (
      candidateEnd < text.length &&
      !isUrlTerminator(text, candidateEnd, scanState)
    ) {
      const current = text[candidateEnd];
      if (OPENING_BRACKETS.has(current)) {
        bracketDepth.set(current, (bracketDepth.get(current) ?? 0) + 1);
      }
      const openingBracket = BRACKET_PAIRS.get(current);
      if (openingBracket) {
        const depth = bracketDepth.get(openingBracket) ?? 0;
        if (depth === 0) break;
        bracketDepth.set(openingBracket, depth - 1);
      }
      updateUrlScanState(scanState, current);
      candidateEnd += 1;
    }

    const candidate = trimTrailingUrlPunctuation(text.slice(start, candidateEnd));
    if (candidate.length > startMatch[0].length) {
      try {
        const url = new URL(candidate);
        if (
          (url.protocol === 'http:' || url.protocol === 'https:') &&
          hasCompleteHttpHost(url, candidate, options)
        ) {
          matches.push({ href: url.href, start, end: start + candidate.length });
        }
      } catch {
        // Ignore malformed URL-like text and keep rendering it as plain text.
      }
    }

    HTTP_URL_START_RE.lastIndex = candidateEnd;
  }

  return matches;
}

function findDocumentHttpLinks(
  doc: ProseMirrorNode,
  options: FindHttpLinkOptions = {},
): PositionedHttpLink[] {
  const links: PositionedHttpLink[] = [];

  const confirmationRanges = findConfirmationMarkRanges(doc);
  let confirmationIndex = 0;
  doc.descendants((block, blockPos) => {
    if (!block.isTextblock || block.type.spec.code) return;

    let text = '';
    let textFrom = blockPos + 1;
    const flush = () => {
      for (const match of findHttpLinks(text, { allowSingleLabelHosts: true })) {
        const from = textFrom + match.start;
        while (confirmationIndex < confirmationRanges.length &&
          confirmationRanges[confirmationIndex].to <= from) confirmationIndex += 1;
        const candidate = confirmationRanges[confirmationIndex];
        const confirmation = candidate && candidate.from <= from ? candidate : undefined;
        if (
          !options.allowSingleLabelHosts &&
          !confirmation &&
          findHttpLinks(text.slice(match.start, match.end)).length === 0
        ) {
          continue;
        }
        links.push({
          ...match,
          from,
          to: textFrom + match.end,
          confirmationSource: confirmation?.source ?? null,
        });
      }
      text = '';
    };

    // Formatting and confirmation marks must not split a contiguous URL.
    block.forEach((node, offset) => {
      if (
        !node.isText ||
        node.marks.some(mark => mark.type.spec.code || mark.type.name === 'code')
      ) {
        flush();
        return;
      }
      if (!text) textFrom = blockPos + 1 + offset;
      text += node.text ?? '';
    });
    flush();
    return false;
  });

  return links;
}

function findConfirmationMarkRanges(doc: ProseMirrorNode): ConfirmationMarkRange[] {
  const ranges: ConfirmationMarkRange[] = [];

  doc.descendants((node, pos) => {
    if (!node.isText) return;

    const confirmationMark = node.marks.find(
      mark => mark.type.name === MESSAGE_LINK_CONFIRMATION_MARK,
    );
    if (!confirmationMark) return;

    ranges.push({
      from: pos,
      to: pos + node.nodeSize,
      source: normalizeConfirmationSource(confirmationMark.attrs.source),
    });
  });

  return ranges;
}

function findConfirmableLinkBefore(
  doc: ProseMirrorNode,
  position: number,
): PositionedHttpLink | undefined {
  const links = findDocumentHttpLinks(doc, {
    allowSingleLabelHosts: true,
  });

  for (let index = links.length - 1; index >= 0; index -= 1) {
    const link = links[index];
    if (!link || link.to > position) continue;

    const trailingText = doc.textBetween(link.to, position, '\n', '\uFFFC');
    return TRAILING_PROSE_PUNCTUATION_RE.test(trailingText) ? link : undefined;
  }

  return undefined;
}

function hasDelimiterConfirmationAfterLink(
  doc: ProseMirrorNode,
  linkEnd: number,
): boolean {
  const resolvedLinkEnd = doc.resolve(linkEnd);
  const parent = resolvedLinkEnd.parent;
  // Stop at the first delimiter or non-punctuation character instead of copying
  // the entire remaining paragraph once for every link.
  for (let index = resolvedLinkEnd.index(); index < parent.childCount; index += 1) {
    const node = parent.child(index);
    if (!node.isText) return false;
    const text = (node.text ?? '').slice(index === resolvedLinkEnd.index() ? resolvedLinkEnd.textOffset : 0);
    for (const character of text) {
      if (/\s/u.test(character)) return true;
      if (!TRAILING_PROSE_PUNCTUATION_RE.test(character)) return false;
    }
  }
  return resolvedLinkEnd.after() < doc.content.size;
}

function addConfirmationMarks(
  transaction: Transaction,
  from: number,
  to: number,
  source: MessageLinkConfirmationSource,
): Transaction {
  const markType = transaction.doc.type.schema.marks[MESSAGE_LINK_CONFIRMATION_MARK];
  if (!markType) return transaction;

  const links = findDocumentHttpLinks(transaction.doc, {
    allowSingleLabelHosts: true,
  }).filter(
    link => link.from >= from && link.to <= to,
  );
  for (const link of links) {
    transaction.addMark(link.from, link.to, markType.create({ source }));
  }

  return transaction;
}

export function markMessageLinkPaste(
  transaction: Transaction,
  input: { from: number },
): Transaction {
  return addConfirmationMarks(transaction, input.from, transaction.selection.from, 'paste');
}

export function markAllMessageLinksConfirmed(transaction: Transaction): Transaction {
  return addConfirmationMarks(
    transaction,
    0,
    transaction.doc.content.size,
    'restored',
  ).setMeta('addToHistory', false);
}

function createIconContainer(href: string): HTMLSpanElement {
  const icon = document.createElement('span');

  icon.className = 'message-link-icon';
  icon.contentEditable = 'false';
  icon.dataset.messageUrl = href;
  icon.setAttribute('aria-hidden', 'true');

  return icon;
}

function renderGlobeIcon(icon: HTMLElement): void {
  icon.classList.add('message-link-globe');
  icon.append(
    EarthIcon.createElement(14),
    document.createTextNode(LINK_ICON_WORD_JOINER),
  );
}

function createGlobeIcon(href: string): HTMLElement {
  const icon = createIconContainer(href);

  renderGlobeIcon(icon);

  return icon;
}

export type MessageLinkLeadingIcon = 'none' | 'globe';

export function getMessageLinkOpenShortcutHint(isMacPlatform: boolean): string {
  return isMacPlatform
    ? t`Hold ⌘ and click to open link`
    : t`Hold Ctrl and click to open link`;
}

function buildLinkDecorations(
  doc: ProseMirrorNode,
  leadingIcon: MessageLinkLeadingIcon,
  openShortcutHint: string | null,
): DecorationSet {
  const decorations: Decoration[] = [];
  const links = findDocumentHttpLinks(doc);

  for (const link of links) {
    const { from, to, href, confirmationSource } = link;
    const attributes: Record<string, string> = {
      class: 'message-link',
      'data-message-url': href,
      href,
      nodeName: 'a',
      rel: 'noreferrer noopener',
    };
    if (openShortcutHint) {
      attributes['aria-description'] = openShortcutHint;
    } else {
      attributes.title = href;
    }

    if (leadingIcon === 'globe' && confirmationSource) {
      decorations.push(
        Decoration.widget(from, () => createGlobeIcon(href), {
          key: `message-link-globe:${from}:${href}`,
          side: -1,
        }),
      );
    }
    decorations.push(Decoration.inline(from, to, attributes));
  }

  return DecorationSet.create(doc, decorations);
}

interface MessageLinkEventTarget {
  href: string;
}

function getMessageLinkEventTarget(
  view: EditorView,
  event: MouseEvent,
): MessageLinkEventTarget | null {
  if (!(event.target instanceof Element)) return null;

  const link = event.target.closest<HTMLElement>('[data-message-url]');
  if (!link || !view.dom.contains(link)) return null;

  const href = link.dataset.messageUrl;
  if (!href) return null;

  return {
    href,
  };
}

interface MessageLinkOptions {
  leadingIcon: MessageLinkLeadingIcon;
  onOpen: ((href: string) => void) | null;
  showOpenShortcutHint: boolean;
}

export const MessageLinkExtension = Extension.create<MessageLinkOptions>({
  name: 'messageLink',

  addOptions() {
    return {
      leadingIcon: 'none',
      onOpen: null,
      showOpenShortcutHint: false,
    };
  },

  addExtensions() {
    return [MessageLinkConfirmationMark];
  },

  onCreate() {
    if (this.options.leadingIcon !== 'globe') return;

    const transaction = markAllMessageLinksConfirmed(this.editor.state.tr);
    if (transaction.docChanged) {
      this.editor.view.dispatch(transaction);
    }
  },

  addProseMirrorPlugins() {
    const { leadingIcon, onOpen, showOpenShortcutHint } = this.options;
    const getOpenShortcutHint = () => showOpenShortcutHint
      ? getMessageLinkOpenShortcutHint(isMac())
      : null;
    return [
      new Plugin({
        key: MESSAGE_LINK_PLUGIN_KEY,
        state: {
          init: (_config, state) =>
            buildLinkDecorations(state.doc, leadingIcon, getOpenShortcutHint()),
          apply: (transaction, decorations) =>
            transaction.docChanged || transaction.getMeta(MESSAGE_LINK_PLUGIN_KEY)
              ? buildLinkDecorations(
                  transaction.doc,
                  leadingIcon,
                  getOpenShortcutHint(),
                )
              : decorations,
        },
        view: view => {
          const unsubscribe = i18n.on('change', () => {
            view.dispatch(view.state.tr
              .setMeta(MESSAGE_LINK_PLUGIN_KEY, true)
              .setMeta('addToHistory', false));
          });
          return { destroy: unsubscribe };
        },
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some(transaction => transaction.docChanged)) return null;

          const markType = newState.schema.marks[MESSAGE_LINK_CONFIRMATION_MARK];
          if (!markType) return null;

          const confirmationRanges = findConfirmationMarkRanges(newState.doc);
          const links = findDocumentHttpLinks(newState.doc, {
            allowSingleLabelHosts: true,
          });
          const confirmedLinks = links.flatMap(link => {
            const hasDelimiter = hasDelimiterConfirmationAfterLink(newState.doc, link.to);
            const source = link.confirmationSource;
            if (source === 'delimiter' && !hasDelimiter) return [];
            const confirmationSource = source ?? (hasDelimiter ? 'delimiter' : null);
            return confirmationSource ? [{ ...link, confirmationSource }] : [];
          });
          const transaction = newState.tr;
          let firstLinkIndex = 0;
          for (const range of confirmationRanges) {
            while (firstLinkIndex < confirmedLinks.length &&
              confirmedLinks[firstLinkIndex].to <= range.from) firstLinkIndex += 1;
            let cursor = range.from;
            for (let index = firstLinkIndex; index < confirmedLinks.length; index += 1) {
              const link = confirmedLinks[index];
              if (link.from >= range.to) break;
              if (link.to <= cursor) continue;
              if (link.confirmationSource !== range.source) continue;
              if (cursor < link.from) transaction.removeMark(cursor, link.from, markType);
              cursor = Math.min(range.to, link.to);
            }
            if (cursor < range.to) transaction.removeMark(cursor, range.to, markType);
          }
          for (const link of confirmedLinks) {
            let fullyMarked = true;
            newState.doc.nodesBetween(link.from, link.to, node => {
              if (node.isText && !node.marks.some(mark =>
                mark.type === markType && mark.attrs.source === link.confirmationSource,
              )) {
                fullyMarked = false;
              }
            });
            if (!fullyMarked) {
              transaction.addMark(
                link.from,
                link.to,
                markType.create({ source: link.confirmationSource }),
              );
            }
          }
          return transaction.docChanged ? transaction : null;
        },
        props: {
          transformCopied: slice => stripMessageLinkConfirmationMarks(slice),
          handleDOMEvents: {
            click: (view, event) => {
              if (!(event instanceof MouseEvent) || event.button !== 0) return false;
              const target = getMessageLinkEventTarget(view, event);
              if (!target) return false;

              const shouldOpen =
                !view.editable ||
                event.metaKey ||
                event.ctrlKey ||
                event.detail === 0;

              event.preventDefault();
              if (!shouldOpen) return false;

              event.stopPropagation();
              onOpen?.(target.href);
              return true;
            },
            auxclick: (view, event) => {
              if (!(event instanceof MouseEvent) || event.button !== 1) return false;
              const target = getMessageLinkEventTarget(view, event);
              if (!target) return false;

              event.preventDefault();
              event.stopPropagation();
              onOpen?.(target.href);
              return true;
            },
          },
          decorations: state =>
            MESSAGE_LINK_PLUGIN_KEY.getState(state) ?? DecorationSet.empty,
          handleTextInput: (view, from, to, text) => {
            if (leadingIcon !== 'globe' || text !== ' ' || from !== to) return false;

            const currentLink = findConfirmableLinkBefore(view.state.doc, from);
            if (!currentLink) return false;

            const markType = view.state.schema.marks[MESSAGE_LINK_CONFIRMATION_MARK];
            if (!markType) return false;

            const transaction = view.state.tr
              .insertText(text, from, to)
              .removeMark(from, from + text.length, markType)
              .addMark(
                currentLink.from,
                currentLink.to,
                markType.create({
                  source: currentLink.confirmationSource ?? 'delimiter',
                }),
              )
              .scrollIntoView();
            view.dispatch(transaction);
            return true;
          },
        },
      }),
    ];
  },
});
