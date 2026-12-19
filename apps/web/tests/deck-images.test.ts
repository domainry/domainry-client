import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareImages } from '../src/enterprise/images.js';

const file = { name: 'demo.png', type: 'image/png', data: new Uint8Array([0, 127, 255]) };
test('image input keeps bytes across history and resend', () => {
  const [item] = prepareImages([file]);
  assert.equal(item.encoded, 'AH//');
  assert.equal(item.block.size, 3);
  assert.deepEqual(prepareImages([{name:file.name, type:file.type, urlPath:item.block.path}]), [item]);
});
test('image input rejects arbitrary paths, non-images and excess sizes', () => {
  assert.throws(() => prepareImages([{...file, data: undefined, urlPath: 'file:///tmp/example'}]));
  assert.throws(() => prepareImages([{...file, type:'image/svg+xml'}]));
  assert.throws(() => prepareImages(Array(11).fill(file)));
  assert.throws(() => prepareImages([{...file, data:new Uint8Array(5*1024*1024+1)}]));
});
