export interface EditorTheme {
  name: string;
  type: 'light' | 'dark';
  displayName?: string;
  colors: {
    'editor.background': string;
    'editor.foreground': string;
    'editor.lineHighlightBackground'?: string;
    'editor.selectionBackground'?: string;
    'editorCursor.foreground'?: string;
    'editorLineNumber.foreground'?: string;
    'editorLineNumber.activeForeground'?: string;
    'diffEditor.insertedTextBackground'?: string;
    'diffEditor.removedTextBackground'?: string;
    'diffEditor.deletedTextBackground'?: string;
    'diffEditor.insertedLineBackground'?: string;
    'diffEditor.removedLineBackground'?: string;
    'gitDecoration.addedResourceForeground'?: string;
    'gitDecoration.deletedResourceForeground'?: string;
    'gitDecoration.modifiedResourceForeground'?: string;
    [key: string]: string | undefined;
  };
  tokenColors: Array<{
    name?: string;
    scope: string | string[];
    settings: {
      foreground?: string;
      background?: string;
      fontStyle?: 'italic' | 'bold' | 'underline' | 'strikethrough' | string;
    };
  }>;
  semanticTokenColors?: Record<string, string | { foreground?: string; fontStyle?: string }>;
}
