const assert = require("node:assert/strict");
const { test } = require("node:test");

test("volume captures are isolated, capped and released", async (t) => {
  let audioListener;
  let workerListener;
  let onMute;
  let onLimit;
  let limit = 600;
  let documents = 0;
  let failOutput = false;
  const tracks = new Map();
  const gains = [];

  function send(message) {
    const listener = message.target === "volume-audio" ? audioListener : workerListener;
    if (message.target === "volume-popup") return Promise.resolve();
    assert.ok(listener, `Missing listener for ${message.target}`);
    return new Promise((resolve) => {
      assert.equal(listener(message, {}, resolve), true);
    });
  }

  t.mock.method(console, "warn", () => {});
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const navigator = {
    mediaDevices: {
      async getUserMedia({ audio, video }) {
        assert.equal(video, false);
        assert.equal(audio.mandatory.chromeMediaSource, "tab");
        const track = new EventTarget();
        track.readyState = "live";
        track.stop = () => { track.readyState = "ended"; };
        tracks.set(Number(audio.mandatory.chromeMediaSourceId), track);
        return { getTracks: () => [track], getAudioTracks: () => [track] };
      },
    },
  };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: navigator });
  globalThis.AudioContext = class {
    state = "running";
    destination = {};
    currentTime = 0;
    createMediaStreamSource() {
      if (failOutput) throw new Error("Output could not start");
      return { connect: (node) => node, disconnect() {} };
    }
    createGain() {
      const gain = {
        value: 1,
        cancelScheduledValues() {},
        setTargetAtTime(value) { this.value = value; },
      };
      gains.push(gain);
      return { gain, connect() {}, disconnect() {} };
    }
  };
  globalThis.chrome = {
    runtime: {
      getURL: (path) => `chrome-extension://test/${path}`,
      getContexts: async () => audioListener ? [{}] : [],
      onMessage: {
        addListener(listener) {
          if (workerListener) audioListener = listener;
          else workerListener = listener;
        },
      },
      sendMessage: send,
    },
    offscreen: {
      async createDocument({ reasons }) {
        assert.deepEqual(reasons, ["USER_MEDIA"]);
        assert.equal(audioListener, undefined);
        await import(`../extensions/volume/audio.js?instance=${++documents}`);
      },
      async closeDocument() { audioListener = undefined; },
    },
    storage: {
      local: { get: async () => ({ maxVolume: limit }) },
      onChanged: { addListener(listener) { onLimit = listener; } },
    },
    tabCapture: {
      getMediaStreamId: async ({ targetTabId }) => String(targetTabId),
    },
    tabs: {
      get: async (id) => ({ id }),
      onUpdated: { addListener(listener) { onMute = listener; } },
    },
  };
  t.after(() => {
    delete globalThis.AudioContext;
    delete globalThis.chrome;
    Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
  });

  await import("../extensions/volume/service-worker.js");
  const request = (type, data) => send({ target: "volume-worker", type, ...data });
  const set = (tabId, level) => request("set", { tabId, level });

  assert.deepEqual(await request("state"), { ok: true, limit: 600, sessions: [] });
  assert.equal(documents, 0);

  failOutput = true;
  assert.deepEqual(await set(1, 300), { ok: false });
  assert.equal(tracks.get(1).readyState, "ended");
  assert.equal(audioListener, undefined);
  failOutput = false;

  const adjusted = [{ tabId: 1, level: 300 }, { tabId: 2, level: 0 }];
  const results = await Promise.all([set(1, 300), set(2, 0)]);
  assert.deepEqual(results[1].sessions, adjusted);
  assert.equal(documents, 2);
  assert.deepEqual((await request("state")).sessions, adjusted);
  assert.deepEqual(gains.map(({ value }) => value), [3, 0]);

  onMute(1, { mutedInfo: { muted: true } });
  await request("state");
  assert.equal(gains[0].value, 0);
  onMute(1, { mutedInfo: { muted: false } });
  await request("state");
  assert.equal(gains[0].value, 3);

  limit = 200;
  onLimit({ maxVolume: { newValue: limit } }, "local");
  assert.deepEqual((await request("state")).sessions, [{ tabId: 1, level: 200 }, adjusted[1]]);
  assert.deepEqual(gains.map(({ value }) => value), [2, 0]);

  assert.deepEqual((await set(1, 100)).sessions, [adjusted[1]]);
  assert.equal(tracks.get(1).readyState, "ended");
  assert.equal(tracks.get(2).readyState, "live");
  tracks.get(2).dispatchEvent(new Event("ended"));
  assert.deepEqual((await request("state")).sessions, []);
  assert.equal(audioListener, undefined);

  limit = 100;
  assert.deepEqual((await set(3, 600)).sessions, []);
  assert.equal(documents, 2);
});
