import type { SkillSearchResult } from '@verdent/main/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MentionContext } from './MentionContext';

const mocks = vi.hoisted(() => ({
  searchManagerSkills: vi.fn<() => Promise<SkillSearchResult[]>>(),
  searchSkills: vi.fn<() => Promise<SkillSearchResult[]>>(),
  ipcSearchSkills: vi.fn<() => Promise<SkillSearchResult[]>>(),
  catalog: vi.fn(),
}));

vi.mock('../../../models/AppController', () => ({
  appController: {
    managerSession: {
      session: { id: 'manager-session' },
    },
  },
}));

vi.mock('../../../services/IPCService', () => ({
  ipcService: {
    skills: {
      searchManagerSkills: mocks.searchManagerSkills,
      search: mocks.ipcSearchSkills,
    },
    enterpriseKnowledge: {
      catalog: mocks.catalog,
    },
  },
}));

vi.mock('../../../services/PlanCacheService', () => ({
  planCacheService: {
    ensureLoaded: vi.fn(),
    getPlans: vi.fn(() => []),
  },
}));

import { MentionController } from './MentionController';

function createSkill(overrides: Partial<SkillSearchResult> = {}): SkillSearchResult {
  return {
    id: 'skill-id',
    name: 'skill-name',
    displayName: 'Skill Name',
    description: 'Skill description',
    score: 100,
    highlights: [],
    source: 'project',
    level: 'manager',
    ...overrides,
  };
}

function createContext(managerMode: boolean): MentionContext {
  const transport = {
    file: {},
    client: {},
    skills: {
      search: mocks.searchSkills,
    },
  } as unknown as ReturnType<NonNullable<MentionContext['getTransport']>>;

  return {
    getWorkingDir: () => '/workspace',
    getCliAgent: () => 'claudecode/default',
    getProjectId: () => 1,
    isManagerMode: () => managerMode,
    isRemote: () => false,
    getTransport: () => transport,
  };
}

describe('MentionController skill page', () => {
  beforeEach(() => {
    mocks.searchManagerSkills.mockReset();
    mocks.searchSkills.mockReset();
    mocks.ipcSearchSkills.mockReset();
    mocks.catalog.mockReset();
  });

  it('renders manager skills directly without a manager section heading', async () => {
    const skill = createSkill();
    mocks.searchManagerSkills.mockResolvedValue([skill]);
    const controller = new MentionController();
    controller.setPage('skill');

    await controller.handleQuery('', createContext(true));

    expect(controller.mentionResult).toEqual([
      { type: 'skill', skill, key: `mgr-${skill.id}` },
    ]);
    expect(controller.mentionResult.some(item => item.type === 'custom')).toBe(false);
    expect(controller.mentionResult.some(item => item.type === 'divider')).toBe(false);
  });

  it('keeps project skill results unchanged', async () => {
    const skill = createSkill({ level: 'project' });
    mocks.searchSkills.mockResolvedValue([skill]);
    const controller = new MentionController();
    controller.setPage('skill');

    await controller.handleQuery('skill', createContext(false));

    expect(controller.mentionResult).toEqual([{ type: 'skill', skill, key: skill.id }]);
    expect(mocks.searchSkills).toHaveBeenCalledWith('skill', {
      cliAgent: 'claudecode/default',
      workspacePath: '/workspace',
      isRemote: undefined,
      projectId: 1,
    });
    expect(mocks.ipcSearchSkills).not.toHaveBeenCalled();
  });

  it('browses the Knowledge Catalog by hierarchy without calling content search', async () => {
    const hash = `sha256:${'a'.repeat(64)}`;
    const space = {
      provider: 'filez',
      sourceId: 'filez-main',
      spaceId: 'ent-1',
      nodeId: 'ent-1',
      scope: 'space' as const,
      kind: 'space' as const,
      title: '企业空间',
      breadcrumb: ['企业空间'],
      path: {
        version: 1 as const,
        provider: 'filez',
        sourceId: 'filez-main',
        spaceId: 'ent-1',
        nodeId: 'ent-1',
        segments: [],
        pathKey: '/filez/filez-main/ent-1',
        displayPath: '/',
        pathHash: hash,
        pathVersion: 1,
      },
      reference: {
        version: 1 as const,
        sourceId: 'filez-main',
        spaceId: 'ent-1',
        nodeId: 'ent-1',
        scope: 'space' as const,
        pathKey: '/filez/filez-main/ent-1',
        pathHash: hash,
        breadcrumb: ['企业空间'],
      },
      hasChildren: true,
    };
    mocks.catalog.mockResolvedValueOnce([space]).mockResolvedValueOnce([]);
    const controller = new MentionController();
    controller.setPage('knowledge');
    const context = { ...createContext(false), isKnowledgeScopeEnabled: () => true };

    await controller.handleQuery('', context);
    expect(controller.mentionResult).toEqual([
      { type: 'knowledge_scope', key: `knowledge:${space.path.pathKey}`, knowledge: space },
    ]);
    controller.navigateToKnowledgeChildren(space);
    await controller.handleQuery('', context);
    expect(mocks.catalog).toHaveBeenLastCalledWith({
      sourceId: 'filez-main',
      spaceId: 'ent-1',
      parentPathKey: '/filez/filez-main/ent-1',
      limit: 100,
    });
  });

  it('keeps Knowledge in a loading state until the Catalog request settles', async () => {
    let resolveCatalog: (value: []) => void = () => undefined;
    mocks.catalog.mockReturnValue(
      new Promise<[]>((resolve) => {
        resolveCatalog = resolve;
      }),
    );
    const controller = new MentionController();
    controller.setPage('knowledge');
    const context = { ...createContext(false), isKnowledgeScopeEnabled: () => true };

    const request = controller.handleQuery('', context);
    expect(controller.isLoading).toBe(true);

    resolveCatalog([]);
    await request;
    expect(controller.isLoading).toBe(false);
    expect(controller.mentionResult).toEqual([]);
  });

  it('preserves meaningful whitespace when searching Knowledge titles', async () => {
    mocks.catalog.mockResolvedValue([]);
    const controller = new MentionController();
    controller.setPage('knowledge');
    const context = { ...createContext(false), isKnowledgeScopeEnabled: () => true };

    await controller.handleQuery('  CUA   上线手册 回归 C  ', context);

    expect(mocks.catalog).toHaveBeenCalledWith({
      query: 'CUA 上线手册 回归 C',
      limit: 100,
    });
  });
});
