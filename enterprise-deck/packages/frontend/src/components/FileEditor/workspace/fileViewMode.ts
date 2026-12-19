import type { EditorInput } from '../../../services/editor/EditorInput';
import { FileEditorInput } from '../../../services/editor/FileEditorInput';
import { MarkdownPreviewInput } from '../../../services/editor/MarkdownPreviewInput';
import { SideBySideEditorInput } from '../../../services/editor/SideBySideEditorInput';

export type MarkdownPreviewSource = FileEditorInput | MarkdownPreviewInput;

export function getMarkdownPreviewSource(input: EditorInput): MarkdownPreviewSource | null {
  if (input instanceof MarkdownPreviewInput) return input;

  const source = input instanceof SideBySideEditorInput ? input.primary : input;
  return source instanceof FileEditorInput && source.filePath.toLowerCase().endsWith('.md')
    ? source
    : null;
}

export function getHtmlPreviewSource(input: EditorInput): FileEditorInput | null {
  const source = input instanceof SideBySideEditorInput ? input.primary : input;
  return source instanceof FileEditorInput && /\.html?$/i.test(source.filePath) ? source : null;
}
