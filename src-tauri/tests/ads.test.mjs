// Run: node --test src-tauri/tests/ads.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/inject/11_ads.js', import.meta.url), 'utf8');

/** What the page receives when the site answers `url` with `data`. */
async function receive(url, data, skipAds = true, seen = []) {
  const window = { fetch: async () => new Response(JSON.stringify(data)) };
  vm.runInNewContext(source, { window, Response, state: { skipAds }, hostKind: () => 'yt', location: { pathname: '/' },
    localStorage: { getItem: () => JSON.stringify(seen) } });
  return (await window.fetch(url)).json();
}

const short = (videoId, isAd) => ({ command: { reelWatchEndpoint: { videoId, ...(isAd && { adClientParams: { isAd } }) } } });
const YT = 'https://www.youtube.com/youtubei/v1/reel/reel_watch_sequence?x=1';
const TT = 'https://www.tiktok.com/api/recommend/item_list/?x=1';

test('sponsored entries are taken out of both lists, everything else stays', async () => {
  const yt = await receive(YT, { entries: [short('a'), short('ad', true), short('b')], next: 1 });
  assert.deepEqual(yt.entries.map((e) => e.command.reelWatchEndpoint.videoId), ['a', 'b']);
  assert.equal(yt.next, 1);
  const tt = await receive(TT, { itemList: [{ id: '1', isAd: true }, { id: '2', isAd: false }] });
  assert.deepEqual(tt.itemList.map((i) => i.id), ['2']);
});

test('an all-ad list, other answers and the switched-off setting are left alone', async () => {
  assert.equal((await receive(TT, { itemList: [{ isAd: true }] })).itemList.length, 1);
  assert.equal((await receive('https://www.tiktok.com/api/user/list/', { itemList: [{ isAd: true }, {}] })).itemList.length, 2);
  assert.equal((await receive(TT, { itemList: [{ isAd: true }, {}] }, false)).itemList.length, 2);
});

test('Instagram: the separate answer with sponsored reels arrives empty, others unchanged', () => {
  const get = (body, skipAds = true) => {
    class XMLHttpRequest { readyState = 4; get responseText() { return body; } get response() { return body; } }
    vm.runInNewContext(source, { window: { XMLHttpRequest }, state: { skipAds }, hostKind: () => 'ig' });
    const xhr = new XMLHttpRequest();
    assert.equal(xhr.response, xhr.responseText);
    return xhr.responseText;
  };
  const ads = JSON.stringify({ data: { xdt_injected_reels_units: { ad_media_items: [{ ad_id: '1' }] } }, ok: 1 });
  assert.deepEqual(JSON.parse(get(ads)), { data: { xdt_injected_reels_units: { ad_media_items: [] } }, ok: 1 });
  assert.equal(get(ads, false), ads);
  for (const body of ['{"data":{}}', '{"ad_media_items": cut off']) assert.equal(get(body), body);
});

test('Shorts that were already played are taken out while something new is left', async () => {
  const ids = async (seen) => (await receive(YT, { entries: [short('a'), short('ad', true), short('b')] }, true, seen)).entries.map((e) => e.command.reelWatchEndpoint.videoId);
  assert.deepEqual(await ids(['a']), ['b']);
  assert.deepEqual(await ids(['a', 'b']), ['a', 'b']);
});
