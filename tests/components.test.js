import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

async function read(relativePath) {
  return readFile(new URL(relativePath, root), 'utf8');
}

test('baked nav keeps visible labels synchronized with runtime nav', async () => {
  const [runtime, baked] = await Promise.all([
    read('src/components/nav.js'),
    read('scripts/bake-components.js'),
  ]);

  for (const label of ['Case_Studies', 'Client_Work']) {
    assert.match(runtime, new RegExp(`>${label}</a>`));
    assert.match(baked, new RegExp(`>${label}</a>`));
  }

  assert.doesNotMatch(baked, />Advisory<\/a>/);
  assert.doesNotMatch(baked, />The_Proof<\/a>/);
});

test('baked footer preserves the runtime footer layout contract', async () => {
  const [runtime, baked] = await Promise.all([
    read('src/components/footer.js'),
    read('scripts/bake-components.js'),
  ]);

  for (const marker of [
    'md:col-span-5',
    'md:col-span-2',
    'My Services',
    'My Work',
    'My Experiments',
    'Casual commercial works &amp; side quests',
  ]) {
    assert.match(runtime, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(baked, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }

  assert.doesNotMatch(baked, /md:col-span-6/);
});
