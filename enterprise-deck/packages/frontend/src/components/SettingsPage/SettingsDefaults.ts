import type { AppConfig } from '@verdent/main/types';
import { defaultPreferences as defaultDiffPreferences } from '../MonacoDiffViewer/preferences';

export const defaultTerminalSettings: NonNullable<AppConfig['terminal']> = {
  fontSize: 12,
  fontFamily: '',
  cursorStyle: 'block',
  cursorBlink: false,
  lineHeight: 1,
  cursorWidth: 1,
  letterSpacing: 0,
};

export const defaultEditorSettings: NonNullable<AppConfig['editor']> = {
  fontSize: 12,
  tabSize: 4,
  theme: 'pierre',
  autoSave: false,
  autoSaveDelay: 1000,
  showMinimap: true,
  showLineNumbers: true,
  wordWrap: false,
  formatOnPaste: false,
  formatOnType: false,
  renderWhitespace: 'none',
  smoothScrolling: false,
  mouseWheelZoom: false,
  stickyScroll: false,
  bracketPairColorization: true,
  folding: true,
  renderLineHighlight: 'line',
  cursorBlinking: 'blink',
  cursorStyle: 'line',
  highlightActiveIndentGuide: true,
  lineBlame: true,
  dirtyDiff: true,
};

export const normalizeTerminalSettings = (
  terminal: Partial<NonNullable<AppConfig['terminal']>> | null | undefined,
): NonNullable<AppConfig['terminal']> => ({
  ...defaultTerminalSettings,
  ...(terminal ?? {}),
});

export const normalizeEditorSettings = (
  editor: Partial<NonNullable<AppConfig['editor']>> | null | undefined,
): NonNullable<AppConfig['editor']> => ({
  ...defaultEditorSettings,
  ...(editor ?? {}),
});

export const normalizeDiffSettings = (
  diff: Partial<NonNullable<AppConfig['diff']>> | null | undefined,
): NonNullable<AppConfig['diff']> => ({
  ...defaultDiffPreferences,
  ...(diff ?? {}),
});
