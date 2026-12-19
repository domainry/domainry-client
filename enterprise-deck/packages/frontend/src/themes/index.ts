export type { EditorTheme } from './schema';
export { themeRegistry, type ThemePreference } from './ThemeRegistry';
export { toCSSVars, toCSSString, injectCSSVars } from './adapters/CSSVarsAdapter';
export { builtinThemes } from './definitions';

import type { Highlighter } from 'shiki';
import { themeRegistry } from './ThemeRegistry';
import { builtinThemes } from './definitions';
import type { EditorTheme } from './schema';
import { BUILTIN_SHIKI_THEMES } from './editorThemes';

let initialized = false;

export function initializeThemes(): void {
  if (initialized) return;
  themeRegistry.registerAll(builtinThemes);
  initialized = true;
}

export function registerShikiThemes(highlighter: Highlighter): void {
  for (const themeName of BUILTIN_SHIKI_THEMES) {
    if (themeRegistry.get(themeName)) continue;

    const shikiTheme = highlighter.getTheme(themeName);
    if (!shikiTheme) continue;

    const editorTheme: EditorTheme = {
      name: themeName,
      type: shikiTheme.type === 'light' ? 'light' : 'dark',
      displayName: shikiTheme.displayName || shikiTheme.name,
      colors: {
        'editor.background': shikiTheme.bg || '#1e1e1e',
        'editor.foreground': shikiTheme.fg || '#d4d4d4',
        ...((shikiTheme.colors || {}) as Record<string, string>),
      },
      tokenColors: [],
    };

    themeRegistry.register(editorTheme);
  }
}
