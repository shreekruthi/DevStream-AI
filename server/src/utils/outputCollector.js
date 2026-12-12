/** Retain at most maxBytes per stream, even while the child keeps emitting. */
export function createOutputCollector(maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError('maxBytes must be a positive safe integer');
  }
  const chunks = [];
  let size = 0;
  let truncated = false;
  return {
    write(chunk) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const remaining = maxBytes - size;
      if (bytes.length > remaining) truncated = true;
      if (remaining > 0 && bytes.length > 0) {
        // Copy the retained slice so a large source buffer can be released.
        const retained = Buffer.from(bytes.subarray(0, remaining));
        chunks.push(retained);
        size += retained.length;
      }
    },
    text() {
      return Buffer.concat(chunks, size).toString('utf8')
        + (truncated ? '\n...[output truncated]' : '');
    },
  };
}
