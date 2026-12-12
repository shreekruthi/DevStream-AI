import test from 'node:test';
import assert from 'node:assert/strict';
import { asyncHandler, ApiError } from '../src/utils/http.js';
import { roomFor } from '../src/sockets/rooms.js';
import { buildUserPrompt } from '../src/services/reviewPrompt.js';

test('asyncHandler forwards rejected promises to middleware', async () => {
  const error = new Error('failed');
  const errors = [];
  await asyncHandler(async () => { throw error; })({}, {}, e => errors.push(e));
  assert.deepEqual(errors, [error]);
});

test('asyncHandler preserves request and response arguments', async () => {
  const req = {}, res = {};
  let called = false;
  await asyncHandler(async (r, s) => {
    assert.equal(r, req);
    assert.equal(s, res);
    called = true;
  })(req, res, () => assert.fail('unexpected error'));
  assert.equal(called, true);
});

test('ApiError preserves status and message', () => {
  const error = new ApiError(403, 'Forbidden');
  assert.ok(error instanceof Error);
  assert.equal(error.status, 403);
  assert.equal(error.message, 'Forbidden');
});

test('workspace and user rooms cannot collide for identical IDs', () => {
  assert.equal(roomFor.workspace('42'), 'workspace:42');
  assert.equal(roomFor.user('42'), 'user:42');
  assert.notEqual(roomFor.workspace('42'), roomFor.user('42'));
});

test('review prompt includes code and handles missing language', () => {
  const code = 'const x = 1;';
  assert.ok(buildUserPrompt({code, language: 'javascript'}).includes(code));
  assert.ok(buildUserPrompt({code}).includes('Language: unknown'));
});


test('asyncHandler forwards synchronous exceptions', async () => {
  const error = new Error('synchronous failure');
  const errors = [];
  await asyncHandler(() => { throw error; })({}, {}, e => errors.push(e));
  assert.deepEqual(errors, [error]);
});

test('asyncHandler accepts synchronous return values', async () => {
  assert.equal(await asyncHandler(() => 42)({}, {}, () => assert.fail('unexpected error')), 42);
});
