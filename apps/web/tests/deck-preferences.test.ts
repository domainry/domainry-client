import assert from 'node:assert/strict';
import test from 'node:test';
import { deckPreferences, projectPreferences } from '../src/enterprise/preferences.js';

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

test('Deck retains device appearance and isolates editor, terminal, diff and notifications by account', () => {
  const store = memory();
  const first = deckPreferences(store, 'tenant/a');
  first.setAppearance({ theme: 'dark' });
  first.setAppearance({ locale: 'en' });
  first.update({ editor: { fontSize: 16 }, terminal: { cursorBlink: true } });
  first.update({ editor: { tabSize: 2 }, diff: { viewMode: 'side-by-side' }, notificationSystemEnabled: false });
  const restored = deckPreferences(store, 'tenant/a').current;
  assert.equal(restored.editor?.fontSize, 16);
  assert.equal(restored.editor?.tabSize, 2);
  assert.equal(restored.terminal?.cursorBlink, true);
  assert.equal(restored.diff?.viewMode, 'side-by-side');
  assert.equal(restored.notificationSystemEnabled, false);
  const other = deckPreferences(store, 'tenant/b').current;
  assert.equal(other.theme, 'dark');
  assert.equal(other.locale, 'en');
  assert.equal(other.editor?.fontSize, 12);
  assert.equal(other.notificationSystemEnabled, true);
});

test('preferences never override CLI routing, trust or secrets, including on storage reload', () => {
  const store = memory();
  const prefs = deckPreferences(store, 'a');
  for (const patch of [{ permission_tier: 'yolo' }, { agentModels: [] }, { cliAgents: {} }, { editor: { fontSize: 'large' } }]) {
    assert.throws(() => prefs.update(patch));
  }
  assert.throws(() => deckPreferences(store).update({ smartSuggestionsEnabled: false }));
  assert.throws(() => prefs.setAppearance({ theme: 'invalid' }));
  store.setItem('deck.preferences.a', '{"cliAgents":{"token":"secret"}}');
  assert.equal(deckPreferences(store, 'a').current.cliAgents, undefined);
  store.setItem('deck.preferences.a', '{');
  assert.equal(deckPreferences(store, 'a').current.editor?.fontSize, 12);
});

test('project display names and script preferences stay with their account and authorized root', () => {
  const store = memory();
  const project = () => projectPreferences(store, 'a', '/demo');
  project().rename('My project');
  project().update({ runScript: 'npm start', buildScript: 'npm run build' });
  project().update({ runScript: 'npm run dev' });
  assert.equal(project().name, 'My project');
  assert.deepEqual(project().settings, { runScript: 'npm run dev', buildScript: 'npm run build' });
  assert.deepEqual(projectPreferences(store, 'b', '/demo').settings, {});
  assert.equal(projectPreferences(store, 'a', '/other').name, '');
  assert.throws(() => project().update({ path: '/other' }));
});
