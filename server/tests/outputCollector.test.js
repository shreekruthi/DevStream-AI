import test from 'node:test';
import assert from 'node:assert/strict';
import { createOutputCollector } from '../src/utils/outputCollector.js';

test('preserves output across chunk boundaries', () => {
  const output = createOutputCollector(8);
  output.write(Buffer.from('abc'));
  output.write(Buffer.from('def'));
  assert.equal(output.text(), 'abcdef');
});

test('exact limit is not marked truncated', () => {
  const output = createOutputCollector(3);
  output.write('abc');
  output.write('');
  assert.equal(output.text(), 'abc');
});

test('runaway output retains only the prefix and one marker', () => {
  const output = createOutputCollector(5);
  output.write('abc');
  output.write('defgh');
  for (let i = 0; i < 10000; i++) output.write('more output');
  assert.equal(output.text(), 'abcde\n...[output truncated]');
});

test('retained data does not reference a mutable source buffer', () => {
  const output = createOutputCollector(3);
  const source = Buffer.from('abcdef');
  output.write(source);
  source.fill(0);
  assert.equal(output.text(), 'abc\n...[output truncated]');
});

test('decodes a multibyte character split across chunks', () => {
  const output = createOutputCollector(4);
  const bytes = Buffer.from('😀');
  output.write(bytes.subarray(0, 2));
  output.write(bytes.subarray(2));
  assert.equal(output.text(), '😀');
});

test('empty stream and invalid limits', () => {
  assert.equal(createOutputCollector(1).text(), '');
  for (const limit of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => createOutputCollector(limit), RangeError);
  }
});
