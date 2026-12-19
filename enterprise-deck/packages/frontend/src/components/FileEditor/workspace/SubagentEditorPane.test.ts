import type { AgentWorkingTreeData } from '@verdent/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getProjectByRef: vi.fn(),
}));

vi.mock('../../../models/AppController', () => ({
  appController: {
    getProjectByRef: mocks.getProjectByRef,
    managerSession: {
      initialActiveSessionId: null,
      managerSessions: [],
      session: null,
      workspace: null,
    },
  },
}));

import { findSessionContext, getSubagentProcessStatus } from './SubagentEditorPane';

function createTree(messages: AgentWorkingTreeData['messages']): AgentWorkingTreeData {
  return {
    id: 'subagent-tree',
    todos: [],
    messages,
  };
}

describe('getSubagentProcessStatus', () => {
  it('keeps a completed subagent successful when its parent batch reports an error', () => {
    const tree = createTree([
      {
        id: 'final-output',
        type: 'view',
        textType: 'text',
        phase: 'final',
        status: 'finished',
        text: 'The file was created and verified.',
      },
    ]);

    expect(getSubagentProcessStatus('error', tree)).toBe('success');
  });

  it('preserves a real error when the subagent has no completed final output', () => {
    const tree = createTree([]);

    expect(getSubagentProcessStatus('error', tree)).toBe('error');
  });
});

describe('findSessionContext', () => {
  beforeEach(() => {
    mocks.getProjectByRef.mockReset();
  });

  it('resolves the session from the source-qualified editor project instead of the active project', () => {
    const tree = createTree([
      {
        id: 'final-output',
        type: 'view',
        textType: 'text',
        phase: 'final',
        status: 'finished',
        text: 'Brazil analysis completed.',
      },
    ]);
    const session = {
      id: 'session-1',
      chatTurns: [],
    };
    const workspace = {
      id: 'workspace-1',
      sessions: [session],
    };
    const project = {
      id: 7,
      sourceKind: 'cloud',
      findWorkspaceById: vi.fn(() => workspace),
    };
    mocks.getProjectByRef.mockReturnValue(project);

    const context = findSessionContext(
      { source: 'cloud', projectId: 7 },
      'workspace-1',
      'session-1',
      'tool-1',
      'tool-1',
      0,
      tree,
    );

    expect(mocks.getProjectByRef).toHaveBeenCalledWith({
      source: 'cloud',
      projectId: 7,
    });
    expect(project.findWorkspaceById).toHaveBeenCalledWith('workspace-1');
    expect(context).toMatchObject({
      project,
      workspace,
      session,
      childTree: tree,
    });
  });
});
