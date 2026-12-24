'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(
  path.join(__dirname, '../extensions/youtube-tweaks/channel-videos.js'),
  'utf8'
);

function browser(initialUrl, initialSetting = true, deferSettings = false) {
  const listeners = {};
  const replacements = [];
  let url = new URL(initialUrl);
  let storageListener;
  let finishSettings;
  const context = {
    URL,
    console,
    location: {
      get pathname() { return url.pathname; },
      get href() { return url.href; },
      replace(value) {
        replacements.push(value);
        url = new URL(value);
      }
    },
    window: {
      addEventListener(name, listener) { listeners[name] = listener; }
    },
    chrome: {
      runtime: {},
      storage: {
        onChanged: { addListener(listener) { storageListener = listener; } },
        local: {
          get(_defaults, callback) {
            finishSettings = () => callback({ openChannelVideos: initialSetting });
            if (!deferSettings) finishSettings();
          }
        }
      }
    }
  };
  vm.runInNewContext(source, context);
  return {
    replacements,
    finishSettings() { finishSettings(); },
    navigate(next, event = 'yt-navigate-finish') {
      url = new URL(next, url);
      listeners[event]();
    },
    emit(event) { listeners[event](); },
    setEnabled(value) {
      storageListener({ openChannelVideos: { newValue: value } }, 'local');
    }
  };
}

test('redirects supported channel home URLs and preserves query and fragment', () => {
  for (const channel of ['@creator', 'channel/UC123', 'user/name', 'c/name']) {
    for (const suffix of ['', '/', '/featured', '/featured/']) {
      const app = browser(`https://www.youtube.com/${channel}${suffix}?x=1#about`);
      assert.deepEqual(app.replacements, [
        `https://www.youtube.com/${channel}/videos?x=1#about`
      ]);
    }
  }
});

test('leaves other pages and channel tabs alone', () => {
  for (const page of ['/watch?v=1', '/@creator/videos', '/@creator/shorts',
    '/@creator/streams', '/@creator/playlists', '/channel/UC123/community']) {
    assert.deepEqual(browser(`https://www.youtube.com${page}`).replacements, []);
  }
});

test('redirects new channels but permits returning to the same channel home', () => {
  const app = browser('https://www.youtube.com/');
  app.navigate('/@first');
  app.navigate('/@first/featured');
  app.navigate('/@second');
  assert.deepEqual(app.replacements, [
    'https://www.youtube.com/@first/videos',
    'https://www.youtube.com/@second/videos'
  ]);
});

test('does not redirect history traversal or its later YouTube navigation event', () => {
  const app = browser('https://www.youtube.com/@first');
  app.navigate('/@second', 'popstate');
  app.emit('yt-navigate-finish');
  assert.equal(app.replacements.length, 1);
  app.navigate('/@third');
  assert.equal(app.replacements[1], 'https://www.youtube.com/@third/videos');
});

test('honors settings and updates already-open tabs', () => {
  const app = browser('https://m.youtube.com/@creator', false);
  assert.equal(app.replacements.length, 0);
  app.setEnabled(true);
  assert.deepEqual(app.replacements, ['https://m.youtube.com/@creator/videos']);
  app.setEnabled(false);
  app.navigate('/@other');
  assert.equal(app.replacements.length, 1);
});

test('does not overwrite a newer setting with a delayed initial read', () => {
  const app = browser('https://youtube.com/@creator', true, true);
  app.setEnabled(false);
  app.finishSettings();
  assert.equal(app.replacements.length, 0);
});
