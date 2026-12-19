import { describe, expect, it } from 'vitest';
import { PlanEditorInput } from './PlanEditorInput';

function createInput(projectSource: 'local' | 'cloud', projectId = 7): PlanEditorInput {
  return new PlanEditorInput({
    toolReqId: 'tool-1',
    sessionId: 'session-1',
    markdown: '# Plan',
    editable: true,
    workspaceId: 'workspace-1',
    projectId,
    projectSource,
    workingDir: '/workspace',
  });
}

describe('PlanEditorInput source identity', () => {
  it('does not merge local and cloud plans with colliding raw ids', () => {
    const local = createInput('local');
    const cloud = createInput('cloud');

    expect(local.resource).not.toBe(cloud.resource);
    expect(local.matches(cloud)).toBe(false);
  });

  it('matches plans only within the same source-qualified project', () => {
    const input = createInput('cloud');

    expect(input.matches(createInput('cloud'))).toBe(true);
    expect(input.matches(createInput('cloud', 8))).toBe(false);
  });
});
