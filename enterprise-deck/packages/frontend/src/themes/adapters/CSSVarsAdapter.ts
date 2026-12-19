import type { EditorTheme } from '../schema';

const CSS_VAR_MAPPING: Record<string, string[]> = {
  '--editor-bg': ['editor.background'],
  '--editor-fg': ['editor.foreground'],
  '--editor-selection-bg': ['editor.selectionBackground'],
  '--editor-line-highlight-bg': ['editor.lineHighlightBackground'],
  '--editor-cursor': ['editorCursor.foreground'],
  '--editor-line-number': ['editorLineNumber.foreground'],
  '--editor-line-number-active': ['editorLineNumber.activeForeground'],
  '--diff-added-bg': ['diffEditor.insertedLineBackground', 'diffEditor.insertedTextBackground'],
  '--diff-removed-bg': [
    'diffEditor.removedLineBackground',
    'diffEditor.deletedTextBackground',
    'diffEditor.removedTextBackground',
  ],
  '--diff-added-text-bg': ['diffEditor.insertedTextBackground'],
  '--diff-removed-text-bg': [
    'diffEditor.deletedTextBackground',
    'diffEditor.removedTextBackground',
  ],
  '--git-added': ['gitDecoration.addedResourceForeground'],
  '--git-deleted': ['gitDecoration.deletedResourceForeground'],
  '--git-modified': ['gitDecoration.modifiedResourceForeground'],
};

export function toCSSVars(theme: EditorTheme): Record<string, string> {
  const result: Record<string, string> = {};

  for (const [cssVar, colorKeys] of Object.entries(CSS_VAR_MAPPING)) {
    for (const colorKey of colorKeys) {
      const value = theme.colors[colorKey];
      if (value) {
        result[cssVar] = value;
        break;
      }
    }
  }

  return result;
}

export function toCSSString(vars: Record<string, string>, selector = ':root'): string {
  const declarations = Object.entries(vars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
  return `${selector} {\n${declarations}\n}`;
}

export function injectCSSVars(theme: EditorTheme, selector = ':root'): void {
  const vars = toCSSVars(theme);
  const css = toCSSString(vars, selector);

  let styleEl = document.getElementById('editor-theme-vars');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'editor-theme-vars';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = css;
}
