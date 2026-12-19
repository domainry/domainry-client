import type { AppConfig } from '@verdent/main/types';
import type * as monaco from 'monaco-editor';

/**
 * Validates if a position object has valid lineNumber and column fields for Monaco editor.
 * Uses Number.isInteger to reject NaN, Infinity, and decimals.
 */
export const isValidPosition = (
  position: monaco.Position | monaco.IPosition | null | undefined,
): position is monaco.IPosition => {
  return (
    position !== null &&
    position !== undefined &&
    Number.isInteger(position.lineNumber) &&
    Number.isInteger(position.column) &&
    position.lineNumber > 0 &&
    position.column > 0
  );
};

/**
 * Validates and normalizes a line number for Monaco editor.
 * Returns a valid integer line number (>= 1), or null if invalid.
 */
export const normalizeLineNumber = (lineNumber: unknown): number | null => {
  if (typeof lineNumber !== 'number' || !Number.isFinite(lineNumber)) {
    return null;
  }
  const normalized = Math.max(1, Math.floor(lineNumber));
  return normalized;
};

export const getFileNameFromPath = (filePath: string): string => {
  return filePath.split('/').pop() || filePath;
};

export const getLanguageFromExtension = (filePath: string): string => {
  const ext = filePath.split('.').pop()?.toLowerCase();
  const languageMap: Record<string, string> = {
    js: 'javascript',
    jsx: 'javascriptreact',
    ts: 'typescript',
    tsx: 'typescriptreact',
    py: 'python',
    json: 'json',
    html: 'html',
    css: 'css',
    scss: 'scss',
    sass: 'sass',
    less: 'less',
    md: 'markdown',
    yml: 'yaml',
    yaml: 'yaml',
    xml: 'xml',
    sql: 'sql',
    sh: 'shell',
    bash: 'shell',
    rs: 'rust',
    go: 'go',
    java: 'java',
    c: 'c',
    cpp: 'cpp',
    cs: 'csharp',
    php: 'php',
    rb: 'ruby',
    swift: 'swift',
    kt: 'kotlin',
    r: 'r',
    m: 'objective-c',
    vue: 'vue',
    lua: 'lua',
    dart: 'dart',
  };
  return languageMap[ext || ''] || 'plaintext';
};

export const getMonacoOptions = (
  prefs: AppConfig['editor'],
  isFileUnavailable?: boolean,
): monaco.editor.IStandaloneEditorConstructionOptions => ({
  minimap: { enabled: false },
  fontSize: prefs.fontSize,
  lineNumbers: prefs.showLineNumbers ? 'on' : 'off',
  roundedSelection: false,
  scrollBeyondLastLine: false,
  readOnly: isFileUnavailable ?? false,
  automaticLayout: true,
  wordWrap: prefs.wordWrap ? 'on' : 'off',
  tabSize: prefs.tabSize,
  insertSpaces: true,
  formatOnPaste: prefs.formatOnPaste,
  formatOnType: prefs.formatOnType,
  renderWhitespace: prefs.renderWhitespace,
  smoothScrolling: prefs.smoothScrolling,
  mouseWheelZoom: prefs.mouseWheelZoom,
  stickyScroll: { enabled: prefs.stickyScroll },
  bracketPairColorization: { enabled: prefs.bracketPairColorization },
  folding: prefs.folding,
  renderLineHighlight: prefs.renderLineHighlight,
  cursorBlinking: prefs.cursorBlinking,
  cursorStyle: prefs.cursorStyle,
  guides: {
    indentation: prefs.highlightActiveIndentGuide,
    highlightActiveIndentation: prefs.highlightActiveIndentGuide,
  },
  padding: { top: 12 },
  fixedOverflowWidgets: true, // Use fixed positioning for tooltip to avoid clipping by parent overflow:hidden
  definitionLinkOpensInPeek: false,
  gotoLocation: {
    multiple: 'goto',
    multipleDefinitions: 'goto',
    multipleTypeDefinitions: 'goto',
    multipleDeclarations: 'goto',
    multipleImplementations: 'goto',
    multipleReferences: 'peek',
  },
  unicodeHighlight: {
    ambiguousCharacters: false,
  },
  showUnused: true,
});
