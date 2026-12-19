import assert from 'node:assert/strict';
import test from 'node:test';
import { projectContaining, projectList } from '../src/enterprise/projects.ts';
import { WorkspaceFiles } from '../src/enterprise/files.ts';

test('Project identities survive reopening and two folders with the same display name', () => {
  const a = projectList('/home/demo', ['/a/app', '/b/app', '/a/app']);
  const b = projectList('/home/demo', ['/b/app', '/a/app']);
  assert.equal(a.length, 3);
  assert.deepEqual(a[1], b[2]);
  assert.deepEqual(a[2], b[1]);
  assert.equal(a[0]?.workspaceId, 'local');
  assert.notEqual(a[1]?.workspaceId, a[2]?.workspaceId);
});

test('File and Git operations stay on the project that opened them', async () => {
  const events: number[] = [];
  const files = new WorkspaceFiles(
    {
      authorizedDirectory: '/repo/a',
      projectId: 42,
      files: async (op, path) => [op, path],
      generateCommitMessage: async () => 'test',
    },
    (e) => events.push(e.projectId),
    (e) => events.push(e.projectId),
  );
  assert.deepEqual(await files.invoke('readFile', [42, '/repo/a/demo']), ['readFile', 'demo']);
  await assert.rejects(files.invoke('readFile', [1, '/repo/a/demo']));
  await assert.rejects(files.git('getTree', [42, '/repo/b']));
  await files.git('stageFiles', [42, '/repo/a', ['demo']]);
  assert.deepEqual(events, [42]);
});

test('Reveal uses the closest authorized project and checks path boundaries', () => {
  const projects = projectList('/home/demo', ['/a/app', '/a/app/sub']);
  assert.equal(projectContaining(projects, '/a/app/sub/file.txt'), projects[2]);
  assert.equal(projectContaining(projects, '/a/app'), projects[1]);
  assert.equal(projectContaining(projects, '/a/application'), undefined);
  assert.equal(projectContaining(projects, '/tmp'), undefined);
});
