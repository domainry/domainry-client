import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { LocalLanguage } from '../src/enterprise/localLanguage.ts';

test('bundled compiler handles local projects, edits, relative imports and shutdown', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-lang-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ['build-language-worker.mjs', dir], {
    cwd: new URL('../', import.meta.url),
  });
  const code = readFileSync(join(dir, 'deck-language.js'), 'utf8');
  let active = 0;
  class TestWorker {
    onmessage?: (message: unknown) => void;
    private scope = {
      postMessage: (data: unknown) => this.onmessage?.({ data }),
      onmessage: (_event: unknown) => {},
    };
    constructor() {
      runInNewContext(code, { self: this.scope, console, setTimeout, clearTimeout });
      active++;
    }
    postMessage(data: unknown) {
      this.scope.onmessage({ data });
    }
    terminate() {
      active--;
    }
  }
  Object.defineProperty(globalThis, 'Worker', { value: TestWorker, configurable: true });
  Object.defineProperty(globalThis, 'document', {
    value: { baseURI: 'http://localhost/' },
    configurable: true,
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'Worker');
    Reflect.deleteProperty(globalThis, 'document');
  });
  let lib = 'export const answer={count:42}';
  const paths: string[] = [];
  const projects = {
    deckProjects: [
      { id: 1, path: '/demo 1' },
      { id: 2, path: 'C:\\demo' },
    ],
    forProject: () => ({
      files: async (action: string, path: string) => {
        paths.push(action + ':' + path);
        if (action === 'listDirectory') return [{ name: 'lib.ts', size: 45, isDirectory: false }];
        if (path === 'lib.ts') return lib;
        throw Error('not available');
      },
    }),
  } as unknown as ConstructorParameters<typeof LocalLanguage>[0];
  const prefs = new Map<string, string>();
  const storage = {
    getItem: (key: string) => prefs.get(key) ?? null,
    setItem: (key: string, value: string) => prefs.set(key, value),
  };
  const runtime = new LocalLanguage(projects, 'account', storage);
  const call = (action: string, ...args: unknown[]) => runtime.invoke(action, args) as Promise<any>;
  const file = '/demo 1/main.ts';
  await call('documentOpened', 1, file, "import {answer} from './lib';\nanswer.count;\nanswer.");
  await call('documentOpened', 1, '/outside/main.ts', 'const privileged=3;');
  assert.equal(active, 0);
  assert.equal(await call('getDefinition', 1, '/demo 1/../outside/main.ts', 1, 1), null);
  assert.equal(await call('getHover', 4, file, 1, 1), null);
  assert.equal((await call('getDefinition', 1, file, 1, 1))[0].uri, 'file:///demo%201/lib.ts');
  assert.deepEqual(paths, ['listDirectory:', 'readFile:lib.ts']);
  assert.match((await call('getHover', 1, file, 1, 9)).contents[0].value, /count: number/);
  assert.ok((await call('getCompletion', 1, file, 2, 7)).some((i: any) => i.label === 'count'));
  assert.ok((await call('getReferences', 1, file, 1, 1)).length >= 3);
  await call('documentOpened', 2, 'C:\\demo\\main.js', 'const answer=99; answer;');
  assert.match((await call('getHover', 2, 'main.js', 0, 18)).contents[0].value, /99/);
  assert.equal((await call('getDefinition', 2, 'main.js', 0, 18))[0].uri, 'file:///C%3A/demo/main.js');
  assert.equal(active, 2);
  await call('documentChanged', 1, file, "import '../secret';\nconst changed = 4; changed;");
  assert.equal((await call('getDocumentSymbols', 1, file))[0].name, 'changed');
  assert.match((await call('getHover', 1, file, 1, 20)).contents[0].value, /4/);
  assert.equal(paths.length, 2);
  lib = "export const answer={count:'v2'}";
  runtime.changed(1, [{ relativePath: 'lib.ts', type: 'change' }]);
  await call('documentChanged', 1, file, "import {answer} from './lib';\nanswer.count;");
  assert.match((await call('getHover', 1, file, 1, 9)).contents[0].value, /count: string/);
  await call('documentChanged', 1, file, 'const changed = 4; changed;');

  runtime.closeProject(2);
  assert.equal(active, 1);
  await call('setLanguageAutoInstall', 'typescript', false);
  assert.equal(active, 0);
  assert.equal(await call('getHover', 1, file, 1, 20), null);
  for (const [scope, expected] of [
    ['account', false],
    ['different', true],
  ] as const) {
    const info: any = await new LocalLanguage(projects, scope, storage).invoke('getGlobalLspInfo', []);
    assert.equal(info.languages[0].autoInstall, expected);
  }
  await call('setLanguageAutoInstall', 'typescript', true);
  assert.match((await call('getHover', 1, file, 0, 20)).contents[0].value, /4/);
  await call('documentChanged', 1, file, 'const wrong: string = 42;');
  const diagnostics = await call('getDiagnostics', 1, file);
  assert.equal(diagnostics[0].code, 2322);
  assert.equal(diagnostics[0].range.start.character, 6);
  await call('documentChanged', 1, file, 'const ok: string = "text";');
  assert.equal((await call('getDiagnostics', 1, file)).length, 0);
  await call('documentClosed', 1, file);
  assert.equal(active, 0);
  assert.doesNotMatch(await call('readRecentLogs', 100), /secret|changed|demo/);

  const updates: number[] = [];
  const observed = new LocalLanguage(projects, 'account', storage, ({ uri, diagnostics }) => {
    assert.equal(uri, 'file:///demo%201/main.ts');
    updates.push(diagnostics.length);
  });
  await observed.invoke('documentOpened', [1, file, 'const invalid: string = 1;']);
  for (let i = 0; i < 80 && !updates.length; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(updates, [1]);
  await observed.invoke('documentChanged', [1, file, 'const invalid: string = 2;']);
  observed.close();
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.deepEqual(updates, [1, 0]);
  assert.equal(active, 0);
});
