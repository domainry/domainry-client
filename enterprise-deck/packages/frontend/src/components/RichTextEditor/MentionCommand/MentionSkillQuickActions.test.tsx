import type { SkillPathImporter } from '@verdent/app-shared-ui/skill-import';
import type { BatchImportResult } from '@verdent/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { ModelTransport } from '../../../models/modelTransport';
import type { MentionContext } from './MentionContext';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  importDesktopCloudSkillArchives: vi.fn(),
  importForManager: vi.fn(),
  importSkills: vi.fn(),
  openMultipleFilesDialog: vi.fn(),
  importSelectedSkills: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarn: vi.fn(),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings.join(''),
}));

vi.mock('@/components/Skill/SkillsQuickActions', () => ({
  SkillsQuickActions: ({ onImport }: { onImport: () => void }) => (
    <button type='button' onClick={onImport}>
      Import Skill
    </button>
  ),
}));

vi.mock('@/components/Toast', () => ({
  toastController: {
    error: mocks.toastError,
    success: mocks.toastSuccess,
    warn: mocks.toastWarn,
  },
}));

vi.mock('../../../models/AppController', () => ({
  appController: {
    managerSession: { session: undefined },
    router: {},
  },
}));

vi.mock('../../../services/desktopCloudSkillImport', () => ({
  importDesktopCloudSkillArchives: mocks.importDesktopCloudSkillArchives,
}));

vi.mock('../../../services/IPCService', () => ({
  ipcService: {
    file: { openMultipleFilesDialog: mocks.openMultipleFilesDialog },
    skills: {
      import: mocks.importSkills,
      importForManager: mocks.importForManager,
    },
  },
}));

vi.mock('@verdent/app-shared-ui/skill-import', () => ({
  importSelectedSkills: mocks.importSelectedSkills,
}));

import { MentionSkillQuickActions } from './MentionSkillQuickActions';

const successResult: BatchImportResult = { total: 1, success: 1, failed: [] };

type MentionTransport = Pick<ModelTransport, 'file' | 'client' | 'skills'>;

function createContext(overrides: Partial<MentionContext> = {}): MentionContext {
  return {
    getWorkingDir: () => '/workspace',
    getProjectId: () => 42,
    getProjectSource: () => 'cloud',
    getTransport: () =>
      ({
        file: {},
        client: {},
        skills: {},
      }) as MentionTransport,
    ...overrides,
  };
}

describe('MentionSkillQuickActions', () => {
  let container: HTMLDivElement;
  let root: Root;
  let onRefresh: Mock;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    onRefresh = vi.fn().mockResolvedValue(undefined);
    mocks.importDesktopCloudSkillArchives.mockReset();
    mocks.importForManager.mockReset();
    mocks.importSkills.mockReset();
    mocks.openMultipleFilesDialog.mockReset();
    mocks.importSelectedSkills.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastWarn.mockReset();
    mocks.importSkills.mockResolvedValue(successResult);
    mocks.importSelectedSkills.mockImplementation(async (importPaths: SkillPathImporter) => {
      const picked = await mocks.openMultipleFilesDialog();
      if (!picked.success || !picked.data?.length) return null;
      return importPaths(picked.data);
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function renderAndImport(context: MentionContext) {
    await act(async () => {
      root.render(
        <MentionSkillQuickActions
          context={context}
          onClose={vi.fn()}
          onCommitSkill={vi.fn()}
          onRefresh={onRefresh}
        />,
      );
    });
    const button = container.querySelector('button');
    await act(async () => button?.click());
  }

  it('uses the registered Cloud skill importer', async () => {
    mocks.importSelectedSkills.mockResolvedValueOnce(successResult);

    await renderAndImport(createContext());

    expect(mocks.importSelectedSkills).toHaveBeenCalledTimes(1);
    expect(mocks.openMultipleFilesDialog).not.toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('imports from a local project into the personal skill directory', async () => {
    mocks.openMultipleFilesDialog.mockResolvedValue({
      success: true,
      data: ['/Users/test/local.skill'],
    });

    await renderAndImport(
      createContext({
        getProjectSource: () => 'local',
        getTransport: () => {
          throw new Error('Local import must not use the project transport');
        },
      }),
    );

    expect(mocks.importSkills).toHaveBeenCalledWith(['/Users/test/local.skill']);
  });

  it('imports from an SSH project into the personal skill directory', async () => {
    mocks.openMultipleFilesDialog.mockResolvedValue({
      success: true,
      data: ['/Users/test/remote.skill'],
    });

    await renderAndImport(
      createContext({
        getProjectSource: () => 'local',
        getTransport: () => {
          throw new Error('Remote import must keep using scoped IPC');
        },
        isRemote: () => true,
      }),
    );

    expect(mocks.importSkills).toHaveBeenCalledWith(['/Users/test/remote.skill']);
  });
});
