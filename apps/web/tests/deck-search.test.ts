import assert from 'node:assert/strict';
import test from 'node:test';
import { historyWindow, type Session } from '../src/enterprise/history.ts';
import { searchMessages } from '../src/enterprise/search.ts';
import { projectList } from '../src/enterprise/projects.ts';

const [home, repo] = projectList('/home', ['/project']);
const projectFor = (id: string) => (id === 'a' ? home : id === 'b' ? repo : undefined);
const task = (id: string, time: number) =>
  ({
    id,
    updatedAt: new Date(time),
    name: 'renamed-' + id,
    seq: 5,
    turns: Array.from({ length: 90 }, (_, i) => ({
      userMessageId: 2 * i + 1,
      statusMessageId: 2 * i + 2,
      userMessage: {
        content: [
          {
            content: [
              { type: 'text', text: i === 7 ? '查询 [A+B]' : 'request' },
              { type: 'command', command: 'check', content: 'secret' },
              { type: 'mention', subtype: 'fs', path: 'sample.txt' },
              { type: 'image', data: 'secret' },
            ],
          },
        ],
      },
      agentWorkingTree: {
        messages: [
          { type: 'toolCall', toolResult: 'secret' },
          { type: 'view', textType: 'thinking', text: 'secret' },
          { type: 'view', textType: 'text', text: i === 8 ? '文本'.repeat(100) + '[a+b]' : 'answer' },
        ],
      },
    })),
  }) as unknown as Session;
test('Deck searches literal messages with correct role, preview and sparse history offset', () => {
  const session = task('a', 1);
  const results = searchMessages([session], projectFor, '[a+b]');
  assert.deepEqual(
    results.map((r) => [r.msgId, r.role]),
    [
      [18, 'assistant'],
      [15, 'user'],
    ],
  );
  const hit = results[0]!;
  const range = hit.matchRanges[0]!;
  assert.equal(hit.matchedText.slice(range.start, range.end), '[a+b]');
  const page = historyWindow(session, { cursor: { type: 'around', messageId: hit.msgId }, limit: 5 });
  assert.equal(page.loadedStartIndex + page.anchorIndex, 8);
  assert.equal(page.turns[page.anchorIndex]?.statusMessageId, 18);
  assert.equal(
    historyWindow(session, { cursor: { type: 'offset', globalIndex: 50 }, limit: 5 }).loadedStartIndex,
    48,
  );
  assert.equal(searchMessages([session], projectFor, 'secret').length, 0);
  assert.equal(searchMessages([session], projectFor, '/check').length, 90);
  assert.equal(searchMessages([session], projectFor, '@sample.txt').length, 90);
  assert.equal(searchMessages([session], projectFor, 'renamed-a')[0]?.msgId, 1);
});
test('Scope, ordering, result cap, missing authorization and archive exclusions', () => {
  const rows = [task('a', 1), task('b', 2), task('closed', 3), { ...task('a', 4), archived: true }];
  const search = (opts: Parameters<typeof searchMessages>[3]) =>
    searchMessages(rows, projectFor, 'answer', opts);
  assert.equal(search({ limit: 1 })[0]?.sessionId, 'b');
  assert.equal(search({ limit: 200 }).length, 100);
  assert.equal(search({ scope: { type: 'projects', excludedProjectIds: [repo!.id] } }).length, 89);
  assert.equal(
    search({ scope: { type: 'workspace', projectId: repo!.id, workspaceId: home!.workspaceId } }).length,
    0,
  );
  assert.equal(
    search({ scope: { type: 'workspace', projectId: repo!.id, workspaceId: repo!.workspaceId } }).length,
    89,
  );
  assert.deepEqual(search({ conversationType: 'thread' }), []);
  assert.deepEqual(searchMessages(rows, projectFor, ' '), []);
});

test('search finds visible steering messages and anchors to the original turn', () => {
  const session = task('a', 1);
  const turn = session.turns[8]!;
  for (const msgId of [501, 502]) {
    turn.agentWorkingTree.messages.push({
      type: 'userSteer', id: 'user-steer-' + msgId, msgId, timestamp: msgId,
      message: { thinkLevel: 0, content: [{ type: 'paragraph', content: [{ type: 'text', text: '追加' + msgId }] }] },
    });
  }
  const matches = searchMessages([session], projectFor, '追加');
  assert.deepEqual(matches.map(r => [r.msgId, r.feedAnchorMsgId, r.role, r.timestamp]),
    [[502, 17, 'user', 502], [501, 17, 'user', 501]]);
  const page = historyWindow(session, { limit: 4, cursor: { type: 'around', messageId: matches[0]!.feedAnchorMsgId } });
  assert.equal(page.turns[page.anchorIndex]!.userMessageId, 17);
});
