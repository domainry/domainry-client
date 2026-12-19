// Invoked by the SDK loopback test. Only a public thumbprint crosses stdout.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { text } from 'node:stream/consumers';
import { proxy } from '../deck-preview.mjs';
import { build } from 'esbuild';

const { chromium } = createRequire(new URL('../../../enterprise-deck/package.json', import.meta.url))('playwright');
const origin = process.argv[2];
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const bundle = await build({
  stdin: {
    resolveDir: new URL('../src/enterprise/', import.meta.url).pathname,
    contents: `import {WorkspaceFiles} from "./files.ts"; import {cloudWorkspace} from './cloud.ts';
      import {relayProofKeyThumbprintPort} from '../desktop_relay.ts';
      window.deck = {WorkspaceFiles, cloudWorkspace, relayProofKeyThumbprintPort};`,
  },
  bundle: true, format: 'iife', write: false, define: { 'import.meta.env.DEV': 'false' },
});
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const web = 'http://127.0.0.1:4173';
  await page.route('**/*', route => route.abort());
  await page.route(web + '/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(web);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const thumbprint = await page.evaluate(() => window.deck.relayProofKeyThumbprintPort());
  console.log(JSON.stringify(thumbprint));
  const grant = JSON.parse(await text(process.stdin));
  assert.equal(new URL(grant.relay.endpoint).origin, origin);
  await page.route(web + '/api/engineer/relay/**', async route => {
    const r = route.request();
    const url = new URL(r.url());
    const req = { headers: await r.allHeaders(), url: url.pathname, method: r.method() };
    // Playwright intercepts before Chromium adds transport headers.
    assert.equal(req.headers.origin, web);
    assert.equal(url.origin, web);
    assert.equal(r.frame().url(), web + '/');
    req.headers.host = url.host;
    req.headers['content-length'] = String(r.postDataBuffer().length);
    req.headers['sec-fetch-site'] = 'same-origin';
    if (proxy['^/api/engineer/relay/'].bypass(req) === false) {
      console.error('Web proxy refused browser request', Object.keys(req.headers));
      return route.abort();
    }
    const response = await fetch(origin + req.url, {
      method: req.method, headers: req.headers, body: r.postDataBuffer(), redirect: 'error',
    });
    console.error('relay HTTP', response.status);
    await route.fulfill({ status: response.status, body: Buffer.from(await response.arrayBuffer()),
      contentType: response.headers.get('content-type') ?? 'text/plain' });
  });
  await page.route(web + '/api/code/v1/workspaces/workspace-a/connection', async route => {
    const request = route.request();
    assert.equal(request.method(), 'POST');
    assert.equal(request.postDataJSON().proofKeyThumbprint, thumbprint);
    await route.fulfill({ json: grant });
  });
  const result = await page.evaluate(async () => {
    const workspace = window.deck.cloudWorkspace(location.origin, { controlToken: async () => 'fixture' }, 'workspace-a');
    try {
      let session, id;
      const assigned = Promise.withResolvers();
      const finished = Promise.withResolvers();
      const changes = [];
      workspace.onEvent(({ sessionId, data }) => {
        if (data.event !== 'run_status_changed' || data.payload.runId !== 'delegated-run') return;
        changes.push(data.payload.current);
        if (data.payload.current === 'completed') finished.resolve(sessionId);
      });
      const [, models, auth] = await Promise.all([
        workspace.openSidebar(rows => { session = rows[0]?.name; id = rows[0]?.id; }, task => {
          assigned.resolve({ task, active: workspace.activeRun(task.id) });
        }),
        workspace.cliModels('codex'),
        workspace.codexAuth('status'),
      ]);
      const binding = await workspace.binding(id);
      let loginRequired = false;
      try {
        await workspace.create('must not be created', { agent: 'codex/default' });
      } catch (error) {
        loginRequired = error.message.includes('登录 Codex');
      }
      const files = new window.deck.WorkspaceFiles(workspace, () => {});
      const tree = await files.git('getTree', [1, workspace.authorizedDirectory]);
      const repo = tree.roots[0].gitRepoPath;
      const [commit] = await files.git('getCommitHistory', [1, repo, 20, 0]);
      const next = await files.git('getCommitHistory', [1, repo, 20, 1]);
      const [snapshot] = await files.git('getCommitDiff', [1, repo, commit.hash]);
      const names = await files.invoke('searchFiles', [1, {
        projectPath: workspace.authorizedDirectory, query: '工程ab', includeDirectories: true, limit: 50,
      }]);
      const lines = await files.invoke('grepSearch', [1, {
        searchPath: repo, regex: 'worktree\\s+line', glob: '*.txt', outputMode: 'content',
      }]);
      const status = await files.git('getGitStatus', [1, repo]);
      const name = status.staged[0].path;
      const staged = await files.git('getFileDiff', [1, repo, name, true]);
      const current = await files.git('getFileDiff', [1, repo, name, false]);
      const index = await files.git('show', [1, repo, ':./' + name]);
      const { task, active } = await Promise.race([assigned.promise,
        new Promise((_, reject) => setTimeout(() => reject(Error('Missing delegated task')), 5000))]);
      const assignment = [task.name, task.status, task.runKey, active];
      await workspace.binding(task.id);
      const completedId = await Promise.race([finished.promise,
        new Promise((_, reject) => setTimeout(() => reject(Error('Missing replayed terminal status')), 5000))]);
      const recovered = completedId === task.id && !workspace.activeRun(task.id);
      return { commit, next, snapshot, names, lines, assignment, changes, recovered, repo, name, staged, current, index, session, binding, count: models.length, efforts: models.some(m => m.efforts?.length), state: auth.state, loginRequired };
    } finally {
      workspace.close();
    }
  });
  assert.equal(result.repo, '/workspaces/workspace-a/工程');
  assert.equal(result.name, 'a & b.txt');
  assert.deepEqual(result.names.result.map(item => item.path), ['工程/a & b.txt']);
  assert.deepEqual(result.lines.contentMatches, [{
    filePath: result.repo + '/a & b.txt', lineNumber: 1, content: 'worktree line', matches: [{ start: 0, end: 13 }],
  }]);
  console.error('Deck file mentions and scoped text search verified via Relay');
  assert.equal(result.commit.message, 'Initial snapshot');
  assert.deepEqual(result.next, []);
  assert.deepEqual(result.snapshot, { path: '初始 & 文件.txt', original: '', modified: 'initial line\n', isBinary: false });
  console.error('Deck Git history, pagination, changed files and committed text verified via Relay');
  assert.equal(result.index, 'staged line');
  assert.equal(result.staged.before, '');
  assert.equal(result.staged.after, result.index);
  assert.equal(result.current.before, result.index);
  assert.equal(result.current.after, 'worktree line');
  console.error('Git tree, status, staged and unstaged diffs, index preview verified');
  assert.equal(result.session, 'Restart check');
  assert.deepEqual(result.assignment, ['Delegated task', 'running', 'delegated-run', 'delegated-run']);
  assert.deepEqual(result.changes, ['running', 'completed']);
  assert.equal(result.recovered, true);
  console.error('Delegated SQLite run reached browser sidebar via Relay SSE and completed through replay');
  assert.deepEqual(result.binding, { model: 'fixture-model', effort: 'high' });
  console.error('Cloud task model and reasoning effort restored via Relay');
  assert.equal(result.state, 'idle');
  assert.equal(result.loginRequired, true);
  assert.ok(result.count > 0 && result.efforts);
  console.error('Native Codex models via Relay:', result.count);
} finally {
  await browser.close();
}
