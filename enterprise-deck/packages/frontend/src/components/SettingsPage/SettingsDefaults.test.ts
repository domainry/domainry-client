import { describe, expect, it } from 'vitest';
import {
  defaultEditorSettings,
  defaultTerminalSettings,
  normalizeDiffSettings,
  normalizeEditorSettings,
  normalizeTerminalSettings,
} from './SettingsDefaults';

describe('SettingsDefaults', () => {
  it('fills missing terminal settings with defaults', () => {
    expect(normalizeTerminalSettings(undefined)).toEqual(defaultTerminalSettings);
    expect(normalizeTerminalSettings({ cursorStyle: 'bar' })).toEqual({
      ...defaultTerminalSettings,
      cursorStyle: 'bar',
    });
  });

  it('fills missing editor settings with defaults', () => {
    expect(normalizeEditorSettings(undefined)).toEqual(defaultEditorSettings);
    expect(normalizeEditorSettings({ theme: 'dark-plus', autoSave: true })).toEqual({
      ...defaultEditorSettings,
      theme: 'dark-plus',
      autoSave: true,
    });
  });

  it('fills missing diff settings with defaults', () => {
    const normalized = normalizeDiffSettings({ wordWrap: true });

    expect(normalized.wordWrap).toBe(true);
    expect(normalized.viewMode).toBe('inline');
    expect(normalized.showLineNumbers).toBe(true);
  });
});
