// Run: node --test src-tauri/tests/dm_watch.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/dm_watch.js', import.meta.url), 'utf8');

/** Each row is a list of texts; a leading `*` marks bold text. */
async function watch(rows) {
  const visited = [];
  let onLoad;
  const elements = rows.map((texts) => ({
    querySelectorAll: () =>
      texts.map((t) => ({ children: [], textContent: t.replace(/^\*/, ''), weight: t.startsWith('*') ? 700 : 400 })),
  }));
  const window = {
    location: { set href(url) { visited.push(new URL(url)); } },
    addEventListener: (_name, fn) => { onLoad = fn; },
    __vsInboxRows: () => elements,
  };
  window.top = window.self = window;
  vm.runInNewContext(source, {
    window, URLSearchParams,
    setTimeout: (fn) => fn(),
    getComputedStyle: (el) => ({ fontWeight: String(el.weight) }),
  });
  await onLoad();
  assert.equal(visited.length, 1);
  const q = visited[0].searchParams;
  return { ok: q.get('ok'), note: q.get('note'), ids: q.get('ids').split('.').filter(Boolean) };
}

test('counts only unread conversations whose last message is a friend\'s video', async () => {
  const { ok, note, ids } = await watch([
    ['ada', '*Bir reels videosu gönderdi', '·', '5 dk'],
    ['grup', 'can: bir ek gönderdi', '3s', 'Unread'],
    ['deniz', '*naber'],
    ['efe', 'sent a reel by someone', '2h'],
    ['ela', 'You sent an attachment.', '1d'],
  ]);
  assert.equal(ok, '1');
  assert.equal(ids.length, 2);
  assert.equal(note, 'rows_5_preview_5_unread_3_video_3');
});

test('the same message keeps its id while its age changes', async () => {
  const before = await watch([['ada', '*sent a reel by x', '5m']]);
  const after = await watch([['ada', '*sent a reel by x', '2h']]);
  assert.deepEqual(before.ids, after.ids);
});

test('an empty page counts as a failed check', async () => {
  assert.equal((await watch([])).ok, '0');
});
