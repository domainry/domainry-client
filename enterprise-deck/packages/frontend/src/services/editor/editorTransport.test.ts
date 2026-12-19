import { describe, expect, it } from 'vitest';
import { resolveEditorModelTransport } from './editorTransport';

describe('resolveEditorModelTransport', () => {
  it('fills missing editor transport namespaces from ipcService', () => {
    const fallback = resolveEditorModelTransport();
    const resolved = resolveEditorModelTransport({ git: fallback.git });

    expect(resolved.file).toBeDefined();
    expect(resolved.git).toBe(fallback.git);
    expect(resolved.lsp).toBeDefined();
  });
});
