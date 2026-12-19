import { describe, expect, it } from 'vitest';

import { isTemplateImportPreviewTargetActive } from './templateImportPreviewTarget';

describe('isTemplateImportPreviewTargetActive', () => {
  it('accepts the matching imported project task', () => {
    expect(
      isTemplateImportPreviewTargetActive(
        { kind: 'project-task', projectId: 1, taskId: 'session-1', workspaceId: 'workspace-1' },
        { projectId: 1 },
      ),
    ).toBe(true);
  });

  it('accepts a different task in the same imported project', () => {
    expect(
      isTemplateImportPreviewTargetActive(
        { kind: 'project-task', projectId: 1, taskId: 'session-2', workspaceId: 'workspace-2' },
        { projectId: 1 },
      ),
    ).toBe(true);
  });

  it('rejects preview-ready events after the user leaves the imported project', () => {
    const target = { projectId: 1 };

    expect(
      isTemplateImportPreviewTargetActive(
        { kind: 'project-task', projectId: 2, taskId: 'session-2', workspaceId: 'workspace-2' },
        target,
      ),
    ).toBe(false);
    expect(isTemplateImportPreviewTargetActive({ kind: 'templates' }, target)).toBe(false);
  });
});
