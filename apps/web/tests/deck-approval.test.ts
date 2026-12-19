import assert from 'node:assert/strict';
import test from 'node:test';
import { codexApproval } from '../src/enterprise/approval.ts';

const request = { prompt: 'current turn', projectDir: '/project' };

test('shows the command verbatim without offering persistent approvals', () => {
  const prompt = codexApproval('command', {
    command: '/bin/zsh -lc pwd',
    cwd: '/project',
    reason: 'check directory',
    proposedExecpolicyAmendment: ['pwd'],
    threadId: 'private',
  }, 'demo', request);
  assert.match(prompt.text, /\/bin\/zsh -lc pwd/);
  assert.match(prompt.text, /\/project/);
  assert.match(prompt.text, /check directory/);
  assert.doesNotMatch(prompt.text, /private|Amendment/);
  assert.equal(prompt.action, '允许一次');
  assert.equal(codexApproval('permissions', {}, 'demo', request).action, '允许本轮');
});

test('full access identifies the active turn and workspace, not the original session title', () => {
  const prompt = codexApproval('fullAccess', {}, 'previous task', request);
  assert.match(prompt.text, /current turn/);
  assert.match(prompt.text, /\/project/);
  assert.doesNotMatch(prompt.text, /previous task/);
  assert.equal(prompt.action, '允许本轮');
});
