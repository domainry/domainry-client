import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import type { GooseAcpRuntime } from '../src/zcode/praxisAcpRuntime.ts';

Object.assign(globalThis, { window: {} });
const { previewRef, workspaceAttachments } = await import('../src/zcode/workspaceAttachments.ts');
const target = { workspacePath: '/ws', sessionId: 'test' };

function setup() {
  const lifetime = new AbortController();
  let generation = 0;
  const api = workspaceAttachments({
    lifetime: lifetime.signal,
    attachmentScope: (session: string, path: string) => JSON.stringify([session, path, generation]),
  } as unknown as GooseAcpRuntime);
  const m = api.methods;
  const id = { ...target, uploadId: 'upload' };
  const begin = (bytes: Buffer, mime = 'text/plain', totalChunks = 1) => m.attachmentBeginV4({
    ...id, fileName: '测试.txt', mime, totalChunks, totalBytes: bytes.length,
    checksum: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
  });
  const chunk = (bytes: Buffer, chunkIndex = 0) => m.attachmentChunkV4({
    ...id, chunkIndex, dataBase64: bytes.toString('base64'),
  });
  return { api, m, id, begin, chunk, lifetime, restart: () => generation++ };
}

test('chunk validation, hash, abort and content checks', async () => {
  const { m, id, begin, chunk } = setup();
  await assert.rejects(begin(Buffer.alloc(1024 * 1024 + 1)));
  await begin(Buffer.from('a'));
  await assert.rejects(chunk(Buffer.from('a'), 1));
  await assert.rejects(m.attachmentCommitV4(id), /不完整/);
  await chunk(Buffer.from('b'));
  await assert.rejects(m.attachmentCommitV4(id), /校验/);
  await m.attachmentAbortV4(id);
  await assert.rejects(chunk(Buffer.from('a')), /失效/);
  for (const bytes of [Buffer.from([0]), Buffer.from([255]), Buffer.alloc(262145, 65)]) {
    await begin(bytes);
    await chunk(bytes);
    await assert.rejects(m.attachmentCommitV4(id), /UTF-8/);
    await m.attachmentAbortV4(id);
  }
});

test('image bytes survive multiple chunks and bounded reads, refs cannot cross scopes', async () => {
  const { api, m, id, begin, chunk, restart } = setup();
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  await begin(png, 'image/png', 2);
  await chunk(png.subarray(0, 3));
  await chunk(png.subarray(3), 1);
  const { ref } = await m.attachmentCommitV4(id);
  const item = { ref, bytes: png.length, fileName: '测试.txt', mime: 'image/png' };
  assert.deepEqual(api.resolve(target, [item], ''), [{ type: 'image', data: png.toString('base64'), mimeType: item.mime }]);
  assert.strictEqual(previewRef(item, api.resolve(target, [item], '')[0]), item);
  const read = { ...target, ref, offset: 1, limit: 2 };
  assert.equal((await m.attachmentReadV4(read)).nextOffset, 3);
  await assert.rejects(m.attachmentReadV4({ ...read, offset: -1 }));
  await assert.rejects(m.attachmentReadV4({ ...read, workspacePath: '/other' }));
  assert.throws(() => api.resolve({ ...target, sessionId: 'other' }, [item], ''));
  assert.throws(() => api.resolve(target, [{ ...item, bytes: 5 }], ''));
  restart();
  await assert.rejects(m.attachmentReadV4(read));
});

test('recheck generation after asynchronous digest', async () => {
  const { m, id, begin, chunk, restart } = setup();
  const bytes = Buffer.from('ok');
  await begin(bytes);
  await chunk(bytes);
  const committed = m.attachmentCommitV4(id);
  restart();
  await assert.rejects(committed, /失效/);
});

test('clipboard and replay use scoped memory only, no traversal or remote paths', async () => {
  const { api, lifetime } = setup();
  const text = '粘贴'.repeat(9000);
  await assert.rejects(api.paste({ text }));
  api.focus(target);
  const paste = await api.paste({ text, filename: '测试.txt' });
  const item = { ref: paste.localPath, mime: paste.mimeType, bytes: paste.sizeBytes, fileName: paste.filename };
  const uri = 'attachment://local/' + encodeURIComponent(item.fileName);
  assert.deepEqual(api.resolve(target, [item], ''), [{ type: 'resource', resource: { uri, mimeType: item.mime, text } }]);
  const resource = (path: string) => '--- Resource: ' + path + ' ---\n' + text + '\n---\n';
  const projected = previewRef(item, api.resolve(target, [item], '')[0]);
  assert.deepEqual(projected, { ...item, sourceKind: 'clipboard-text' });
  assert.deepEqual(api.restore(target, resource(uri)), projected);
  const fresh = setup();
  const recovered = fresh.api.restore(target, resource(uri))!;
  assert.equal(recovered.sourceKind, 'clipboard-text');
  assert.notEqual(recovered.ref, item.ref);
  const data = await fresh.m.attachmentReadV4({ ...target, ref:recovered.ref, offset:0, limit:recovered.bytes });
  assert.equal(Buffer.from(data.dataBase64,'base64').toString(), text);
  assert(!JSON.stringify(recovered).includes(text));
  for (const path of ['file:///tmp/tmp', 'attachment://local/..%2Fa', 'attachment://local/%zz']) {
    assert.equal(api.restore(target, resource(path)), null);
  }
  assert.throws(() => api.resolve(target, Array(17).fill(item), ''));
  assert.throws(() => api.resolve(target, [item], 'a'.repeat(1048576)));
  lifetime.abort();
  assert.throws(() => api.resolve(target, [item], ''));
  await assert.rejects(api.paste({ text }));
});

test('history reuses identical UTF-8 bytes only within one session and keeps same-name files distinct', async () => {
  const {api,m} = setup();
  const resource = (value:string) => '--- Resource: attachment://local/notes.txt ---\n' + value + '\n---\n';
  const first = api.restore(target, resource('相同前缀甲'))!;
  const second = api.restore(target, resource('相同前缀乙'))!;
  assert.equal(first.bytes,second.bytes);
  assert.notEqual(first.ref,second.ref);
  assert.equal(api.restore(target,resource('相同前缀甲'))?.ref,first.ref);
  assert.notEqual(api.restore({...target,sessionId:'other'},resource('相同前缀甲'))?.ref,first.ref);
  const result = await m.attachmentReadV4({...target,ref:second.ref,offset:0,limit:second.bytes});
  assert.equal(Buffer.from(result.dataBase64,'base64').toString(),'相同前缀乙');
  assert.equal(api.restore(target,resource('字'.repeat(90000))),null);
  assert.equal(api.restore(target,resource('a\0b')),null);
});
