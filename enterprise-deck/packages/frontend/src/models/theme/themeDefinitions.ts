import type { editor } from 'monaco-editor';

/**
 * ThemeColorConfig - configurable Monaco theme colors
 */
export interface ThemeColorConfig {
  // Token colors
  commentColor: string;
  stringColor: string;
  keywordColor: string;
  numberColor: string;
  typeColor: string;
  functionColor: string;
  variableColor: string;
  constantColor: string;

  // Editor colors
  backgroundColor: string;
  foregroundColor: string;
  selectionBackgroundColor: string;
  lineHighlightBackgroundColor: string;
  cursorColor: string;
  lineNumberColor: string;
  activeLineNumberColor: string;

  // Diff editor colors
  diffInsertedTextBackground: string;
  diffRemovedTextBackground: string;
  diffInsertedLineBackground: string;
  diffRemovedLineBackground: string;
  diffDiagonalFill: string;
}

export const DEFAULT_DARK_COLORS: ThemeColorConfig = {
  commentColor: '6A9955',
  stringColor: 'CE9178',
  keywordColor: '569CD6',
  numberColor: 'B5CEA8',
  typeColor: '4EC9B0',
  functionColor: 'DCDCAA',
  variableColor: '9CDCFE',
  constantColor: '4FC1FF',
  backgroundColor: '202123',
  foregroundColor: 'D4D4D4',
  selectionBackgroundColor: '264F78',
  lineHighlightBackgroundColor: '202022',
  cursorColor: 'AEAFAD',
  lineNumberColor: '858585',
  activeLineNumberColor: 'C6C6C6',
  // VSCode 默认深色主题 diff 颜色
  diffInsertedTextBackground: '9ccc2c33',
  diffRemovedTextBackground: 'ff000033',
  diffInsertedLineBackground: '9bb95533',
  diffRemovedLineBackground: 'ff000033',
  diffDiagonalFill: 'cccccc33',
};

export const DEFAULT_LIGHT_COLORS: ThemeColorConfig = {
  commentColor: '008000',
  stringColor: 'A31515',
  keywordColor: '0000FF',
  numberColor: '098658',
  typeColor: '267F99',
  functionColor: '795E26',
  variableColor: '001080',
  constantColor: '0070C1',
  backgroundColor: 'f9f9fa',
  foregroundColor: '000000',
  selectionBackgroundColor: 'ADD6FF',
  lineHighlightBackgroundColor: 'F0F0F0',
  cursorColor: '000000',
  lineNumberColor: '237893',
  activeLineNumberColor: '0B216F',
  // VSCode 默认亮色主题 diff 颜色
  diffInsertedTextBackground: '9ccc2c40',
  diffRemovedTextBackground: 'ff000033',
  diffInsertedLineBackground: '9bb95533',
  diffRemovedLineBackground: 'ff000033',
  diffDiagonalFill: '22222233',
};

export const THEME_NAMES = {
  DARK: 'pierre-dark',
  LIGHT: 'pierre-light',
} as const;

export function createThemeData(
  base: 'vs' | 'vs-dark',
  colors: ThemeColorConfig,
): editor.IStandaloneThemeData {
  return {
    base,
    inherit: true,
    rules: [],
    colors: {
      'editor.background': `#${colors.backgroundColor}`,
      'editor.lineHighlightBackground': `#${colors.lineHighlightBackgroundColor}`,
    },
  };
}
