import test from 'node:test'; import assert from 'node:assert/strict'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { chatId, inside, toAbsolute } from '../lib/paths.js';
test('containment', () => {
  assert.equal(inside(join(tmpdir(), 'a'), tmpdir()), true); assert.equal(inside(tmpdir() + '-other', tmpdir()), false);
  assert.equal(inside(join(tmpdir(), '..', 'x'), tmpdir()), false); assert.equal(inside(join(tmpdir(), '..notes'), tmpdir()), true);
});
test('windows spellings', { skip: process.platform !== 'win32' }, () => {
  assert.equal(inside(tmpdir().toUpperCase() + '\\A.TXT', tmpdir()), true); assert.equal(inside('D:\\x', 'C:\\x'), false);
  assert.equal(inside(toAbsolute('/tmp/a.txt', 'C:\\w'), tmpdir()), true);
  assert.equal(toAbsolute('/c/nope-x/a.txt', 'C:\\w').toLowerCase(), 'c:\\nope-x\\a.txt');
  assert.equal(inside(toAbsolute(tmpdir().replaceAll('\\', '/') + '/a', 'C:\\w'), tmpdir()), true);
});
test('chat id is stable and short', () => { assert.equal(chatId('s1'), chatId('s1')); assert.notEqual(chatId('s1'), chatId('s2')); assert.equal(chatId('s1').length, 8); });
