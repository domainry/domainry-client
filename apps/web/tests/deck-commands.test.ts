import assert from 'node:assert/strict';
import test from 'node:test';
import { projectCommands } from '../src/enterprise/commands.ts';
import { taskPrompt } from '../src/enterprise/files.ts';
import type { LocalCodeRuntime } from '../src/zcode/localCodeRuntime.ts';

const runtime = {
  authorizedDirectory: '/demo',
  cliSkills: async () => [{ name: 'sample', scope: 'project', description: 'Sample' }],
  files: async (op: string, path: string) => {
    if (op === 'listDirectory') {
      if (path === '.verdent/commands') return [{ name: 'team', isDirectory: true }];
      if (path === '.verdent/commands/team')
        return [
          { name: 'review.md', size: 90 },
          { name: 'too-big.md', size: 200000 },
          { name: '../escape.md', size: 10 },
        ];
    }
    if (op === 'readFile' && path === '.verdent/commands/team/review.md')
      return '---\r\ndescription: "Code review"\r\n---\r\nInspect the diff.';
    throw Error('unexpected file');
  },
} as unknown as LocalCodeRuntime;

test('Deck loads scoped project commands and expands the selected command before sending', async () => {
  const { commands } = await projectCommands(runtime, {
    projectId: 1,
    projectPath: '/demo',
    query: 'REVIEW',
  });
  assert.equal(commands.length, 1);
  assert.equal(commands[0]?.title, 'team:review');
  assert.equal(commands[0]?.description, 'Code review');
  assert.deepEqual(commands[0]?.highlights, [[5, 11]]);
  assert.equal(
    taskPrompt({
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'command', command: 'team:review', content: commands[0]!.content },
            { type: 'text', text: 'src/' },
          ],
        },
      ],
    }),
    'Inspect the diff.\nsrc/',
  );
});

test('Skills reference their project path and inaccessible commands cannot disappear silently', async () => {
  const { commands } = await projectCommands(runtime, {});
  assert.deepEqual(
    commands.map((c) => c.title),
    ['sample', 'team:review'],
  );
  assert.match(commands[0]!.content, /\.agents\/skills\/sample\/SKILL.md/);
  await assert.rejects(projectCommands(runtime, { projectPath: '/another' }));
  await assert.rejects(projectCommands(runtime, { projectId: 2 }));
  assert.throws(
    () =>
      taskPrompt({ content: [{ type: 'paragraph', content: [{ type: 'command', command: 'missing' }] }] }),
    /missing/,
  );
});

test('The selected CLI determines personal Skill names and invocation syntax', async () => {
  const scoped = {
    ...runtime,
    cliSkills: async (client: string) => [
      { name: client === 'Codex' ? 'codex-only' : 'claude-only', scope: 'user', description: 'Personal' },
    ],
  } as unknown as LocalCodeRuntime;
  const codex = await projectCommands(scoped, { cliAgent: 'codex/default', query: 'only' });
  const claude = await projectCommands(scoped, { cliAgent: 'claudecode/default', query: 'only' });
  assert.deepEqual(
    codex.commands.map((c) => c.title),
    ['codex-only'],
  );
  assert.deepEqual(
    claude.commands.map((c) => c.title),
    ['claude-only'],
  );
  assert.match(codex.commands[0]!.content, /\$codex-only/);
  assert.match(claude.commands[0]!.content, /\/claude-only/);
  assert.equal(claude.commands[0]!.filePath, '');
  await assert.rejects(projectCommands(scoped, { cliAgent: 'other' }));
});
