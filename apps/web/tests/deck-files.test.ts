import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkspaceFiles, taskPrompt } from '../src/enterprise/files.ts';
import type { LocalCodeRuntime } from '../src/zcode/localCodeRuntime.ts';

test('Deck editor sends only the current project and workspace-relative names to Code', async () => {
  const calls: unknown[][] = [];
  const runtime = {
    authorizedDirectory: '/projects/demo',
    files: async (...args: unknown[]) => {
      calls.push(args);
      return args[0] === 'listDirectory' ? [] : 'hello';
    },
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  await files.invoke('listDirectory', [1, '/projects/demo', 'src']);
  assert.equal(await files.invoke('readFile', [1, '/projects/demo/src/file.py']), 'hello');
  await files.invoke('writeFile', [1, 'src/file.py', 'text']);
  await assert.rejects(files.invoke('readFile', [2, 'src/file.py']));
  await assert.rejects(files.invoke('readFile', [1, '/projects/demo2/src/file.py']));
  await assert.rejects(files.invoke('listDirectory', [1, '/projects/other', 'src']));
  await assert.rejects(files.invoke('renameItem', [1, 'file.py', '/outside/file.py']));
  assert.deepEqual(calls, [
    ['listDirectory', 'src'],
    ['readFile', 'src/file.py'],
    ['writeFile', 'src/file.py', { content: 'text' }],
  ]);
});

test('Deck publishes added, modified and deleted paths for the open tree', () => {
  const events: unknown[] = [];
  const runtime = { authorizedDirectory: '/demo' } as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, (event) => events.push(event));
  const common = { original: '', modified: '', additions: 0, deletions: 0 };
  files.changed({
    truncated: false,
    files: [
      { ...common, path: 'first', status: 'A' },
      { ...common, path: 'second', status: 'M' },
      { ...common, path: 'third', status: 'D' },
    ],
  });
  assert.deepEqual(events, [
    {
      projectId: 1,
      workingPath: '/demo',
      changes: [
        { relativePath: 'first', type: 'add' },
        { relativePath: 'second', type: 'change' },
        { relativePath: 'third', type: 'unlink' },
      ],
    },
  ]);
});

test('Deck search stays scoped and file mentions reach the CLI prompt', async () => {
  const runtime = {
    authorizedDirectory: '/proj',
    files: async (...args: unknown[]) => args,
  } as unknown as LocalCodeRuntime;
  const f = new WorkspaceFiles(runtime, () => {});
  assert.deepEqual(await f.invoke('grepSearch', [1, { searchPath: '/proj/src', regex: 'Hello' }]), [
    'grepSearch',
    'src',
    { search: { regex: 'Hello' } },
  ]);
  await assert.rejects(f.invoke('searchFiles', [1, { projectPath: '/other', query: 'Hello' }]));
  assert.equal(
    taskPrompt({
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'read' },
            { type: 'mention', subtype: 'fs', path: 'src/a b.ts', name: 'a b.ts', startLine: 2, endLine: 5 },
          ],
        },
      ],
    }),
    'read @"src/a b.ts":2-5',
  );
});

test('Git IPC scopes the repository separately from index-relative file names', async () => {
  const runtime = {
    authorizedDirectory: '/proj',
    files: async (...args: unknown[]) => args,
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  assert.deepEqual(await files.git('getTree', [1, '/proj']), ['git:getTree', '', {}]);
  assert.deepEqual(await files.git('getFileDiff', [1, '/proj/sub', 'a.txt', true]), [
    'git:getFileDiff',
    'sub',
    { target: 'a.txt', content: 'staged' },
  ]);
  assert.deepEqual(await files.git('stageFiles', [1, '/proj/sub', ['a.txt']]), [
    'git:stageFiles',
    'sub',
    { paths: ['a.txt'] },
  ]);
  await assert.rejects(files.git('unstageFiles', [2, '/proj', ['x']]));
  await assert.rejects(files.git('getTree', [1, '/proj2']));
  await assert.rejects(files.git('push', [1, '/proj']));
});

test('Git editor virtual documents use the actual index and HEAD, even with a nested root', async () => {
  const runtime = {
    authorizedDirectory: '/proj',
    files: async (...args: unknown[]) => {
      assert.deepEqual(args, ['git:getFileDiff', 'sub', { target: 'a:b.txt', content: 'staged' }]);
      return { before: 'first', after: 'second', isBinary: false };
    },
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  assert.equal(await files.git('show', [1, '/proj/sub', ':./a:b.txt']), 'second');
  assert.equal(await files.git('show', [1, '/proj/sub', 'HEAD:./a:b.txt']), 'first');
  await assert.rejects(files.git('show', [1, '/proj/sub', 'HEAD']));
});

test('commit history loads both sides of renamed files with bounded concurrency', async () => {
  let busy = 0,
    peak = 0;
  const runtime = {
    authorizedDirectory: '/root',
    files: async (action: string, dir: string, opts: any) => {
      assert.equal(action, 'git:getCommitFileDiff');
      assert.equal(dir, 'repo');
      assert.equal(opts.content, 'hash');
      peak = Math.max(peak, ++busy);
      await Promise.resolve();
      busy--;
      return [opts.target, ...opts.paths];
    },
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  const entries = Array.from({ length: 12 }, (_, i) => ({ path: 'file' + i, originalPath: 'old' + i }));
  assert.deepEqual(
    await files.git('getCommitFileDiffBatch', [1, '/root/repo', 'hash', entries, 5]),
    entries.map((f) => [f.path, f.originalPath]),
  );
  assert.equal(peak, 5);
});

test('git operations publish successful index changes to workspace-level virtual documents', async () => {
  const events: unknown[] = [];
  const runtime = {
    authorizedDirectory: '/proj',
    files: async (action: string, dir: string, body: any) => {
      if (body.content === 'fail') throw Error('rejected');
      return [action, dir, body.content];
    },
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(
    runtime,
    () => {},
    (data) => events.push(data),
  );
  assert.deepEqual(
    await files.git('setGitConfig', [1, '/proj/repo', 'Tester', 'test@example.com', 'local']),
    ['git:setGitConfig', 'repo', '["Tester","test@example.com","local"]'],
  );
  await assert.rejects(files.git('commitChanges', [1, '/proj/repo', 'fail']));
  assert.equal(events.length, 0);
  assert.deepEqual(await files.git('commitChanges', [1, '/proj/repo', 'first']), [
    'git:commitChanges',
    'repo',
    'first',
  ]);
  await files.git('undoLastCommit', [1, '/proj/repo']);
  assert.deepEqual(events, Array(2).fill({ projectId: 1, workingPath: '/proj' }));
});

test('file explorer serializes multi-delete and refuses root or foreign paths', async () => {
  let active = 0;
  const calls: string[][] = [];
  const runtime = {
    authorizedDirectory: '/demo',
    async files(action: string, path: string) {
      calls.push([action, path]);
      assert.equal(++active, 1);
      await Promise.resolve();
      active--;
      if (path === 'missing') throw Error('missing');
    },
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  for (const path of ['/demo', '.', '../outside', '/demo/dir/..', '/other']) {
    await assert.rejects(files.invoke('deleteItem', [1, path]));
  }
  await Promise.all([
    files.invoke('deleteItem', [1, '/demo/a']),
    assert.rejects(files.invoke('deleteItem', [1, 'missing']), /missing/),
    files.invoke('deleteItem', [1, 'dir/file']),
  ]);
  assert.deepEqual(calls, [['deleteItem', 'a'], ['deleteItem', 'missing'], ['deleteItem', 'dir/file']]);
});

test('Deck file menu protects the workspace root and only pastes into directories', async () => {
  const { explorerActions } = await import('../src/enterprise/explorerMenu.ts');
  const actions = (menuType: 'file' | 'directory' | 'empty', isRoot: boolean, hasClipboard = true) =>
    explorerActions({menuType, isRoot, hasClipboard, allowRevealInFileManager: true}).map(([action]) => action);
  assert.deepEqual(actions('empty', true, false), ['create-file', 'create-directory', 'reveal-in-finder']);
  assert.ok(actions('file', false).includes('reveal-in-finder'));
  const remote = explorerActions({menuType: 'file', isRoot: false, hasClipboard: false, allowRevealInFileManager: false});
  assert.ok(!remote.some(([action]) => action === 'reveal-in-finder'));
  assert.ok(!actions('directory', true).includes('delete'));
  assert.ok(actions('directory', false).includes('paste'));
  assert.ok(!actions('file', false).includes('paste'));
  assert.ok(actions('file', false).includes('delete'));
});

test('Deck sends the displayed stash identity and scopes it to its repository', async () => {
  const calls: unknown[][] = [];
  const runtime = {
    authorizedDirectory: '/demo',
    files: async (...args: unknown[]) => {
      calls.push(args);
      if (args[0] === 'git:stashList') return [{ index: 0, hash: 'first' }];
    },
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  await files.git('listBranches', [1, '/demo/sub', { includeRemote: true }]);
  await files.git('stashList', [1, '/demo/sub']);
  await assert.rejects(files.git('stashDrop', [1, '/demo', 0]));
  await assert.rejects(files.git('stashDrop', [1, '/demo/sub', 1]));
  await files.git('stashPop', [1, '/demo/sub', 0]);
  assert.deepEqual(calls, [
    ['git:listBranches', 'sub', { content: 'remote' }],
    ['git:stashList', 'sub', {}],
    ['git:stashPop', 'sub', { content: '[0,"first"]' }],
  ]);
});

test('Git discard binds the selected versions before confirmation and rejects cancellation or replay', async () => {
  let version = 'old';
  const runtime = {
    authorizedDirectory: '/demo',
    files: async (op: string, path: string, opts: unknown) =>
      op === 'git:getGitStatus'
        ? { unstaged: [{ path: 'sample', version }], untracked: [{ path: 'new', version: 'fresh' }] }
        : [op, path, opts],
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  const discard = () => files.git('discardChanges', [1, '/demo/sub', ['new', 'sample']]);
  await files.git('getGitStatus', [1, '/demo/sub']);
  await files.confirmDiscard(() => false);
  await assert.rejects(discard());
  await files.confirmDiscard(async () => {
    version = 'new';
    await files.git('getGitStatus', [1, '/demo/sub']);
    return true;
  });
  assert.deepEqual(await discard(), ['git:discardChanges', 'sub', {
    paths: ['new', 'sample'], content: '["fresh","old"]',
  }]);
  await assert.rejects(discard());
});

test('project rules only read and save the authorized project AGENTS.md and detect external edits', async () => {
  let text: string | null = null;
  const writes: string[] = [];
  const runtime = {
    authorizedDirectory: '/demo',
    async files(action: string, path: string, options?: { content: string }) {
      assert.equal(path, 'AGENTS.md');
      if (action === 'checkPathType') return text === null ? null : 'file';
      if (action === 'readFile') return text;
      writes.push(action);
      text = options!.content;
    },
  } as unknown as LocalCodeRuntime;
  const files = new WorkspaceFiles(runtime, () => {});
  const read = () => files.invoke('readProjectVerdentFile', [1, '/demo', 'AGENTS.md']);
  const save = (content: string, dir = '/demo', name = 'AGENTS.md') =>
    files.invoke('writeProjectVerdentFile', [1, dir, name, content]);
  await assert.rejects(save('blind'));
  assert.deepEqual(await read(), { success: true, data: null });
  await assert.rejects(save('wrong', '/elsewhere'));
  await assert.rejects(save('wrong', '/demo', '../AGENTS.md'));
  await save('first');
  await save('second');
  assert.deepEqual(await read(), { success: true, data: 'second' });
  text = 'external';
  await assert.rejects(save('stale'), /变化/);
  assert.equal(text, 'external');
  assert.deepEqual(writes, ['createFile', 'writeFile']);
});
