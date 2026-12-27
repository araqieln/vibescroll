// Run: node --test src-tauri/tests/chats.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/inject/13_chats.js', import.meta.url), 'utf8');
const isVideo = (pathname) =>
  vm.runInNewContext(`${source}\nisChatVideo()`, { state: { friendsMode: true }, location: { pathname }, window: { addEventListener() {} } });

test('an opened video is told apart from the message pages', () => {
  for (const p of ['/p/DhQY9-_a/', '/reel/DhQY9/', '/some.one/reel/DhQY9/', '/@some.one/video/7301', '/@_/photo/7301']) assert.equal(isVideo(p), true, p);
  for (const p of ['/direct/inbox/', '/direct/t/123456/', '/messages', '/reels/', '/some.one/', '/stories/some.one/1/']) assert.equal(isVideo(p), false, p);
});
