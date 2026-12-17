import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import config from '../vite.config.ts';

test('preview keeps Code and plugin callbacks on the same origin and leaves other redirects alone', () => {
  const entry = Object.entries(config.server!.proxy!).find(([key]) => new RegExp(key).test('/api/auth/authorize'));
  assert.ok(entry);
  const options = entry[1];
  assert.ok(typeof options === 'object' && options.configure);
  const proxy = new EventEmitter();
  options.configure(proxy as Parameters<typeof options.configure>[0], options);
  const redirect = (location: string) => {
    const response = { headers: { location } };
    proxy.emit('proxyRes', response);
    return response.headers.location;
  };
  for (const service of ['code', 'plugins']) {
    const path = '/api/' + service + '/v1/auth/callback?code=test&state=test';
    assert.equal(redirect('http://127.0.0.1:31800' + path), path);
    assert.equal(redirect('https://other.example.com' + path), 'https://other.example.com' + path);
  }
  const other = 'http://127.0.0.1:31800/api/other/v1/auth/callback?code=test';
  assert.equal(redirect(other), other);
});
