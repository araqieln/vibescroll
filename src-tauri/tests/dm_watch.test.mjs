// Run: node --test src-tauri/tests/dm_watch.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/dm_watch.js', import.meta.url), 'utf8');

async function runWatcher(response) {
  const visited = [];
  let onLoad;
  const window = {
    location: { set href(url) { visited.push(new URL(url)); } },
    addEventListener: (_name, fn) => { onLoad = fn; },
  };
  window.top = window.self = window;
  const context = {
    window, URLSearchParams, setTimeout,
    document: { cookie: 'csrftoken=abc' },
    fetch: async () => response,
  };
  vm.runInNewContext(source, context);
  await onLoad();
  return visited;
}

test('reports only videos friends sent, once each, newest first', async () => {
  const item = (user_id, code, timestamp) => ({ user_id, timestamp: timestamp * 1000, clip: { clip: { code } } });
  const visited = await runWatcher({
    ok: true,
    json: async () => ({
      viewer: { pk: 1 },
      inbox: {
        threads: [
          {
            users: [{ pk: 2, username: 'ada' }, { pk: 3, username: 'can' }],
            items: [
              item(2, 'OLDCODE', 1000),
              item(1, 'MYOWN11', 9000),
              { user_id: 3, timestamp: 2_000_000, text: 'hi' },
              { user_id: 3, timestamp: 3_000_000, xma: [{ target_url: 'https://www.instagram.com/reel/LINKED1/?id=5' }] },
              { user_id: 3, timestamp: 4_000_000, media_share: { media_type: 1, code: 'PHOTO11' } },
            ],
          },
          { users: [{ pk: 3, username: 'can' }], items: [item(3, 'OLDCODE', 5000)] },
        ],
      },
    }),
  });
  const sent = visited.filter((u) => u.pathname === '/dm-ingest').map((u) => [u.searchParams.get('id'), u.searchParams.get('sender')]);
  assert.deepEqual(sent, [['OLDCODE', 'can'], ['LINKED1', 'can']]);
  assert.equal(visited.at(-1).pathname, '/dm-watch-done');
  assert.equal(visited.at(-1).searchParams.get('ok'), '1');
});

test('a signed-out answer counts as a failed check', async () => {
  const [done] = await runWatcher({ ok: false, status: 401 });
  assert.equal(done.searchParams.get('ok'), '0');
  assert.equal(done.searchParams.get('note'), 'http_401');
});
