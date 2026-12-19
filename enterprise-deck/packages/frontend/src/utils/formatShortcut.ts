import { isMac } from './platform';

const mac = isMac();

export const kbdKeysMap = {
  command: '⌘',
  cmd: '⌘',
  shift: mac ? '⇧' : 'Shift',
  ctrl: mac ? '⌃' : 'Ctrl',
  control: mac ? '⌃' : 'Ctrl',
  option: '⌥',
  opt: '⌥',
  enter: 'Enter',
  backspace: '⌫',
  delete: 'Delete',
  escape: 'Escape',
  tab: 'Tab',
  up: '↑',
  right: '→',
  down: '↓',
  left: '←',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  space: 'Space',
  win: 'Win',
  alt: mac ? '⌥' : 'Alt',
  add: '+',
};

type KbdKey = keyof typeof kbdKeysMap;

function isLetter(char: string): boolean {
  return /[a-zA-Z]/.test(char);
}

export function formatShortcut(kbd: string): string {
  let result = '';
  const normalized = kbd.replace(/\+\+/g, '+add');
  const parts = normalized.split('+');
  for (const part of parts) {
    if (result.length > 0) {
      result += ' + ';
    }
    if (kbdKeysMap[part as KbdKey]) {
      result += kbdKeysMap[part as KbdKey];
    } else {
      result +=
        part.length === 1
          ? part.toUpperCase()
          : `${part[0].toUpperCase()}${part.slice(1).toLowerCase()}`;
    }
  }
  return result;
}
