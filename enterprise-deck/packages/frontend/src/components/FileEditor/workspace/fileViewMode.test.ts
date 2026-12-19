import { describe, expect, it } from 'vitest';
import { DiffEditorInput } from '../../../services/editor/DiffEditorInput';
import { FileEditorInput } from '../../../services/editor/FileEditorInput';
import { MarkdownPreviewInput } from '../../../services/editor/MarkdownPreviewInput';
import { getHtmlPreviewSource, getMarkdownPreviewSource } from './fileViewMode';

function createFileInput(filePath: string, uniqueId?: string) {
  return new FileEditorInput({
    filePath,
    workingDir: '/workspace',
    projectId: 1,
    content: '',
    readonly: true,
    uniqueId,
  });
}

describe('fileViewMode', () => {
  it('uses the modified Markdown snapshot when previewing a diff', () => {
    const original = createFileInput('DESIGN.md', 'original');
    const modified = createFileInput('DESIGN.md', 'modified');
    const diff = new DiffEditorInput('DESIGN.md (Incremental Changes)', undefined, original, modified);

    expect(getMarkdownPreviewSource(diff)).toBe(modified);
  });

  it('keeps standalone Markdown previews and files previewable', () => {
    const file = createFileInput('README.md');
    const preview = new MarkdownPreviewInput({
      workingDir: '/workspace',
      projectId: 1,
      filePath: 'README.md',
    });

    expect(getMarkdownPreviewSource(file)).toBe(file);
    expect(getMarkdownPreviewSource(preview)).toBe(preview);
  });

  it('uses the modified HTML snapshot when previewing a diff', () => {
    const file = createFileInput('index.html');
    const modified = createFileInput('index.html', 'modified');
    const diff = new DiffEditorInput(
      'index.html (Incremental Changes)',
      undefined,
      createFileInput('index.html', 'original'),
      modified,
    );

    expect(getHtmlPreviewSource(file)).toBe(file);
    expect(getHtmlPreviewSource(diff)).toBe(modified);
  });
});
