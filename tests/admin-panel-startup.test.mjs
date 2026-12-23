import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const corePath = fileURLToPath(new URL('../admin-panel/src/core.jsx', import.meta.url));

test('Admin Root declares the backend compatibility state used by its render and effects', async () => {
  const source = await readFile(corePath, 'utf8');
  assert.match(
    source,
    /\[backendCompatibility,\s*setBackendCompatibility\]\s*=\s*useState\(""\)/,
    'Root must declare backendCompatibility before referencing it during render/load',
  );
  assert.match(source, /setBackendCompatibility\(/, 'load() must update the compatibility state');
  assert.match(source, /role === "admin" && backendCompatibility/, 'Admin warning must be guarded by the declared state');
});
