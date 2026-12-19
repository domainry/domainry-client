import assert from 'node:assert/strict';
import test from 'node:test';
import { installedSkills, searchInstalled, skillDetail, skillPrompts } from '../src/enterprise/skills.ts';
import { taskPrompt } from '../src/enterprise/files.ts';

const project = { id: 3, workspaceId: 'local-3', path: '/demo', name: 'demo' };
const runtime = {
  deckProjects: [project],
  async nativeSkills(client: 'Codex' | 'Claude Code', root?: string, detail?: string) {
    const entries = [
      { name: 'review', scope: 'user' as const, description: 'Inspect changes' },
      ...(root ? [{ name: 'check', scope: 'project' as const, description: 'Local' }] : []),
      ...(root && client === 'Claude Code'
        ? [{ name: 'draft', scope: 'claude-project' as const, description: 'Draft' }] : []),
    ];
    return detail === undefined ? entries :
      entries.filter(entry => entry.name === detail).map(entry => ({ ...entry, markdown: 'Private ' + client }));
  },
};

test('settings separate personal CLI profiles and group shared project skills once', async () => {
  const global = await installedSkills(runtime);
  assert.deepEqual(global.map(s => s.id), ['codex:user:review', 'claude:user:review']);
  assert.equal(searchInstalled(global, 'inspect').length, 2);
  assert.deepEqual(searchInstalled(global, 'ViE')[0]?.highlights, [[2,5]]);
  const all = await installedSkills(runtime, { projectId: 3, workspacePath: '/demo' });
  assert.equal(all.filter(s => s.level === 'project').length, 2);
  assert.ok(all.every(s => s.isUndeletable && !('markdown' in s)));
  assert.equal((await installedSkills(runtime, { projectId: 3, cliAgent: 'codex/default' })).length, 2);
  await assert.rejects(installedSkills(runtime, { projectId: 3, workspacePath: '/other' }), /未授权/);
  await assert.rejects(installedSkills(runtime, { cliAgent: 'unknown' }));
});

test('details are resolved by id, profile and authorized project', async () => {
  const entry = await skillDetail(runtime, 'claude:user:review');
  assert.equal(entry.markdown, 'Private Claude Code');
  assert.equal(entry.path, '');
  const ctx = { projectId: 3 };
  assert.equal((await skillDetail(runtime, 'claude:3:draft', ctx)).path, '/demo/.claude/skills/draft/SKILL.md');
  await assert.rejects(skillDetail(runtime, 'claude:4:draft', ctx));
  await assert.rejects(skillDetail(runtime, 'claude:3:../draft', ctx));
  await assert.rejects(skillDetail(runtime, 'claude:3:missing', ctx));
});

test('mentions use live CLI metadata, not display text, and cannot silently switch profiles', async () => {
  const codex = await skillPrompts(runtime, project, 'codex/default');
  const claude = await skillPrompts(runtime, project, 'claudecode/default');
  const prompt = (skillId: string, refs?: Map<string,string>) => taskPrompt({
    content: [{ type: 'paragraph', content: [
      { type: 'mention', subtype: 'skill', skillId, name: 'forged', description: 'untrusted text' },
      { type: 'text', text: 'next step' },
    ] }],
  }, refs);
  assert.equal(prompt('codex:user:review', codex), '请使用已安装的 Skill $review。\nnext step');
  assert.equal(prompt('claude:user:review', claude), '请调用已安装的 Skill /review。\nnext step');
  assert.match(prompt('agents:3:check', codex), /\.agents\/skills\/check\/SKILL.md/);
  assert.match(prompt('claude:3:draft', claude), /\.claude\/skills\/draft\/SKILL.md/);
  assert.throws(() => prompt('claude:user:review', codex));
  assert.throws(() => prompt('agents:4:check', codex));
  assert.throws(() => prompt('codex:user:review'));
  assert.throws(() => prompt('codex:user:review', new Map()));
});

test('enterprise recommendations never label a server installation as a native CLI installation', async () => {
  const { enterpriseSkills } = await import('../src/enterprise/skills.ts');
  const item = { tenant_id: 'tenant', plugin_key: 'approved', kind: 'skill', name: 'Approved', status: 'approved',
    active_version: '1', installed: true, package_sha256: 'a'.repeat(64) };
  const rows = enterpriseSkills({ items: [item, { ...item, plugin_key: 'some-mcp', kind: 'mcp' }] }, 'tenant');
  assert.deepEqual(rows.map(r => [r.name, r.installStatus]), [['approved', 'catalog_only']]);
  assert.throws(() => enterpriseSkills({ items: [item] }, 'other'));
  assert.throws(() => enterpriseSkills({ items: [{ ...item, status: 'revoked' }] }, 'tenant'));
});

test('Deck imports appear once for both clients, without copying private skill text into history', async () => {
  const revision = 'c'.repeat(32);
  const id = 'deck:' + revision + ':inspect';
  const deck = {
    deckProjects: [project],
    async nativeSkills() {
      return [{ name:'inspect', description:'inspect', scope:'deck' as const, revision, markdown:'Private instructions' }];
    },
  };
  const rows = await installedSkills(deck);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.id, id);
  assert.equal(rows[0]?.isUndeletable, false);
  assert.equal((await skillDetail(deck, id)).markdown, 'Private instructions');
  await assert.rejects(skillDetail(deck, id.replace(revision, 'd'.repeat(32))));
  for (const agent of ['codex/default', 'claudecode/default']) {
    const prompts = await skillPrompts(deck, project, agent);
    assert.equal(prompts.get(id), '[[deck-skill:inspect:' + revision + ']]');
  }
});

test('import rejects arbitrary paths and delete rejects native identifiers', async () => {
  const { managedId, importSkillPackages } = await import('../src/enterprise/skills.ts');
  assert.equal(managedId('codex:user:inspect'), undefined);
  assert.equal(managedId('deck:' + 'c'.repeat(32) + ':../other'), undefined);
  const result = await importSkillPackages({
    lifetime: new AbortController().signal, async changeSkill() { assert.fail('unexpected local write'); },
  }, ['/tmp/path.zip']);
  assert.equal(result.success, 0);
  assert.equal(result.failed.length, 1);
});
