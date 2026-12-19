import type { BatchImportResult } from '@verdent/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openMultipleFilesDialog: vi.fn(),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings.join(''),
}));

vi.mock('./IPCService', () => ({
  ipcService: {
    file: {
      openMultipleFilesDialog: mocks.openMultipleFilesDialog,
    },
  },
}));

import { desktopSkillImportAdapter } from './desktopSkillImportAdapter';

const successResult: BatchImportResult = { total: 1, success: 1, failed: [] };

describe('desktopSkillImportAdapter', () => {
  beforeEach(() => {
    mocks.openMultipleFilesDialog.mockReset();
  });

  it('uses the Desktop file picker and delegates selected paths by default', async () => {
    mocks.openMultipleFilesDialog.mockResolvedValue({
      success: true,
      data: ['/Users/test/example.skill'],
    });
    const importPaths = vi.fn().mockResolvedValue(successResult);

    await expect(desktopSkillImportAdapter(importPaths)).resolves.toEqual(successResult);

    expect(importPaths).toHaveBeenCalledWith(['/Users/test/example.skill']);
  });

});
