'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const extension = join(__dirname, '../extensions/youtube-tweaks');
const mainScript = readFileSync(join(extension, 'media-controls.js'), 'utf8');
const settingsScript = readFileSync(join(extension, 'media-controls-setting.js'), 'utf8');
const firstId = 'abcdefghijk';
const secondId = '12345678901';
const image = (id) => ({ src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });

class MediaMetadata {
  constructor({ title = '', artist = '', artwork = [] }) {
    Object.assign(this, { title, artist, artwork });
  }
}

function browser({ pathname = `/watch?v=${firstId}`, setting = true, storageError, settingsFirst = false } = {}) {
  let url = new URL(pathname, 'https://www.youtube.com');
  let storageRead;
  let modeChanged;
  const actionWrites = [];
  const metadataWrites = [];
  const stateWrites = [];
  const actions = new Map();
  const document = new EventTarget();
  const window = new EventTarget();

  class MediaSession {
    setActionHandler(action, handler) {
      if (handler != null && typeof handler !== 'function') throw new TypeError('Invalid handler');
      actionWrites.push(action);
      if (handler == null) actions.delete(action);
      else actions.set(action, handler);
    }
    get playbackState() { return stateWrites.at(-1) ?? 'none'; }
    set playbackState(value) { stateWrites.push(value); }
    get metadata() { return metadataWrites.at(-1) ?? null; }
    set metadata(value) { metadataWrites.push(value); }
  }
  const session = new MediaSession();
  const mainContext = {
    navigator: { mediaSession: session },
    MediaMetadata,
    document,
    window,
    get location() { return url; },
    URLSearchParams,
    Event,
    MutationObserver: class {
      constructor(callback) { modeChanged = callback; }
      observe() {}
      disconnect() {}
    }
  };
  const settingsContext = {
    document,
    CustomEvent: class extends Event {
      constructor(type, options) {
        super(type, options);
        this.detail = options.detail;
      }
    },
    chrome: {
      runtime: { lastError: storageError },
      storage: {
        local: { get(defaults, callback) { storageRead = () => callback({ ...defaults, fixMediaControls: setting }); } }
      }
    }
  };

  function mediaEvent(type, target) {
    const event = new Event(type);
    Object.defineProperty(event, 'target', { value: target });
    document.dispatchEvent(event);
  }

  const makeVideo = ({ main = true, paused = true } = {}) => ({
    matches: () => main,
    isConnected: true,
    readyState: 1,
    duration: 120,
    paused,
    ended: false
  });
  const makePlayer = (id, video = makeVideo()) => ({
    video,
    blocked: false,
    miniplayer: false,
    data: { video_id: id, title: `Title ${id}`, author: `Creator ${id}` },
    closest: (selector) => selector === 'ytd-watch-flexy' ? player : player.miniplayer,
    matches() { return this.blocked; },
    getVideoData() { return this.data; },
    querySelector() { return this.video; },
    playVideo() {
      this.video.paused = false;
      mediaEvent('play', this.video);
    },
    pauseVideo() {
      this.video.paused = true;
      mediaEvent('pause', this.video);
    }
  });
  let player = makePlayer(firstId);
  document.getElementById = () => player;

  vm.runInNewContext(settingsScript, settingsContext);
  if (settingsFirst) storageRead();
  vm.runInNewContext(mainScript, mainContext);
  return {
    session, actions, actionWrites, metadataWrites, stateWrites, document, window,
    finishSettings: storageRead,
    mediaEvent, makeVideo, makePlayer, modeChanged: () => modeChanged(),
    get player() { return player; },
    set player(value) { player = value; },
    navigate(next) { url = new URL(next, url); },
    emit(type) { window.dispatchEvent(new Event(type)); }
  };
}

test('the setting is applied in either startup order and leaves native APIs when off or unreadable', () => {
  const enabled = browser({ settingsFirst: true });
  assert.equal(enabled.session.playbackState, 'paused');
  assert.equal(typeof enabled.actions.get('play'), 'function');

  for (const options of [{ setting: false }, { storageError: { message: 'Not available' } }]) {
    const app = browser(options);
    const handler = () => {};
    app.session.setActionHandler('play', handler);
    app.session.playbackState = 'playing';
    assert.equal(app.actions.get('play'), handler);
    app.finishSettings();
    for (const name of ['setActionHandler', 'playbackState', 'metadata']) {
      assert.equal(Object.hasOwn(app.session, name), false);
    }
    app.mediaEvent('pause', app.player.video);
    assert.equal(app.session.playbackState, 'playing');
    assert.equal(app.actions.get('play'), handler);
  }
});

test('previews do not replace routed play and pause, the main state or its metadata', () => {
  const app = browser();
  const current = new MediaMetadata({
    title: `Title ${firstId}`, artist: `Creator ${firstId}`, artwork: [image(firstId)]
  });
  app.session.metadata = current;
  app.finishSettings();
  const original = () => assert.fail('The preview handler was called');
  const seek = () => {};
  app.session.setActionHandler('seekforward', seek);
  const writes = app.actionWrites.length;

  for (const id of [secondId, 'lmnopqrstuv']) {
    app.mediaEvent('play', app.makeVideo({ main: false, paused: false }));
    app.session.setActionHandler('play', original);
    app.session.setActionHandler('pause', null);
    app.session.playbackState = 'playing';
    app.session.metadata = new MediaMetadata({ title: 'Preview', artwork: [image(id)] });
    assert.equal(app.session.playbackState, 'paused');
    assert.equal(app.session.metadata, current);
  }
  assert.equal(app.metadataWrites.length, 1);
  assert.equal(app.actionWrites.length, writes);
  assert.equal(app.actions.get('seekforward'), seek);
  app.actions.get('play')({ action: 'play' });
  assert.equal(app.player.video.paused, false);
  app.session.playbackState = 'paused';
  assert.equal(app.session.playbackState, 'playing');
  app.actions.get('pause')({ action: 'pause' });
  assert.equal(app.player.video.paused, true);
  assert.deepEqual(app.stateWrites, ['paused', 'playing', 'paused']);
});

test('SPA navigation and player replacement reject stale IDs and replace metadata without guessing artwork', () => {
  const app = browser();
  const invoked = [];
  const original = (details) => invoked.push(details);
  app.session.setActionHandler('play', original);
  app.finishSettings();
  assert.equal(app.session.metadata.title, `Title ${firstId}`);
  const queued = app.actions.get('play');
  app.navigate(`/watch?v=${secondId}&list=queue`);
  app.emit('yt-navigate-start');
  app.emit('yt-navigate-finish');
  const details = { action: 'play' };
  queued(details);
  assert.deepEqual(invoked, [details]);
  assert.equal(app.player.video.paused, true);
  assert.equal(app.session.metadata, null);

  app.player = app.makePlayer(secondId);
  app.mediaEvent('loadedmetadata', app.player.video);
  assert.equal(app.session.metadata.title, `Title ${secondId}`);
  assert.deepEqual(Array.from(app.session.metadata.artwork), []);
  app.session.metadata = new MediaMetadata({ title: 'Preview', artwork: [image(firstId), image(secondId)] });
  assert.equal(app.session.metadata.artist, `Creator ${secondId}`);
  assert.deepEqual(Array.from(app.session.metadata.artwork), [image(secondId)]);
  app.actions.get('play')(details);
  assert.equal(app.player.video.paused, false);
  assert.equal(invoked.length, 1);
});

test('ads, live streams, miniplayer, PiP and routes without a main video retain native handlers', () => {
  const app = browser();
  const play = () => {};
  app.session.setActionHandler('play', play);
  app.finishSettings();
  app.session.setActionHandler('pause', null);
  app.player.blocked = true;
  app.modeChanged();
  assert.equal(app.actions.get('play'), play);
  assert.equal(app.actions.has('pause'), false);
  app.player.blocked = false;
  app.modeChanged();
  assert.notEqual(app.actions.get('play'), play);

  app.player.data.isLive = true;
  app.mediaEvent('loadedmetadata', app.player.video);
  assert.equal(app.actions.get('play'), play);
  app.player.data.isLive = false;
  app.player.miniplayer = true;
  app.mediaEvent('play', app.player.video);
  assert.equal(app.actions.get('play'), play);
  app.player.miniplayer = false;
  app.document.pictureInPictureElement = app.player.video;
  app.mediaEvent('enterpictureinpicture', app.player.video);
  assert.equal(app.actions.get('play'), play);
  app.document.pictureInPictureElement = null;
  app.mediaEvent('leavepictureinpicture', app.player.video);
  assert.notEqual(app.actions.get('play'), play);

  for (const pathname of ['/shorts/abcdefghijk', '/']) {
    app.navigate(pathname);
    app.emit('yt-navigate-finish');
    assert.equal(app.actions.get('play'), play);
    assert.equal(app.actions.has('pause'), false);
  }
});

test('a separate preview-only tab keeps its native session and never targets another tab', () => {
  const watch = browser();
  watch.finishSettings();
  const feed = browser({ pathname: '/' });
  feed.finishSettings();
  const handler = () => {};
  feed.session.setActionHandler('play', handler);
  feed.session.playbackState = 'playing';
  assert.equal(feed.actions.get('play'), handler);
  assert.equal(feed.session.playbackState, 'playing');
  assert.equal(watch.session.playbackState, 'paused');
});
