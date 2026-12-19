import { resolveFilePath } from '@/platform/common/path';
import { ChangesEditorInput } from './ChangesEditorInput';
import { DiffEditorInput } from './DiffEditorInput';
import type { EditorInput } from './EditorInput';
import { FileEditorInput } from './FileEditorInput';
import { ImageEditorInput } from './ImageEditorInput';
import { PdfEditorInput } from './PdfEditorInput';

export function getEditorInputFilePath(input: EditorInput): string | null {
  if (input instanceof FileEditorInput) {
    const path = input.resource;
    if (path.startsWith('git:')) {
      return null;
    }
    return path;
  }

  if (input instanceof DiffEditorInput) {
    if (input.modified instanceof FileEditorInput) {
      return resolveFilePath(input.modified.workingDir, input.modified.filePath);
    }
    return null;
  }

  if (input instanceof ChangesEditorInput) {
    if (input.workingDir && input.targetFile) {
      return resolveFilePath(input.workingDir, input.targetFile);
    }
    return null;
  }

  if (input instanceof ImageEditorInput) {
    return resolveFilePath(input.workingDir, input.filePath);
  }

  if (input instanceof PdfEditorInput) {
    return resolveFilePath(input.workingDir, input.filePath);
  }

  return null;
}
