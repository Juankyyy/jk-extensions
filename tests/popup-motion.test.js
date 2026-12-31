"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const source = readFileSync("launcher/popup/popup-motion.js", "utf8").replace(/^export /gm, "");
const homeUrl = "chrome-extension://test/popup/popup.html";
const moduleUrl = "chrome-extension://test/modules/translate/popup/popup.html#home";

function popup(href, storage, { reduced = false, blocked = false } = {}) {
  const animations = [];
  const navigations = [];
  let finish;
  let hide;
  const access = (operation) => (...args) => {
    if (blocked) throw new Error("Storage unavailable");
    return operation(...args);
  };
  const motion = vm.runInNewContext(`${source}\n({ navigatePopup, animatePopupArrival })`, {
    URL,
    location: { href, assign: (url) => navigations.push(url) },
    matchMedia: () => ({ matches: reduced }),
    sessionStorage: {
      getItem: access((key) => storage.get(key) ?? null),
      setItem: access((key, value) => storage.set(key, value)),
      removeItem: (key) => storage.delete(key),
    },
    window: { addEventListener: (_event, listener) => { hide = listener; } },
    document: {
      body: {
        animate(frames) {
          animations.push(frames);
          let cancel;
          const finished = new Promise((resolve, reject) => {
            finish = resolve;
            cancel = () => reject(new Error("Animation cancelled"));
          });
          return { finished, cancel };
        },
      },
    },
  });
  return { ...motion, animations, navigations, finish: () => finish(), hide: () => hide() };
}

test("the popup slides, scales and fades in opposite directions on return", async () => {
  const storage = new Map();
  const home = popup(homeUrl, storage);
  const opening = home.navigatePopup(moduleUrl, "forward");
  await home.navigatePopup(moduleUrl, "forward");
  assert.equal(home.animations.length, 1);
  assert.match(home.animations[0][1].transform, /translateX\(-18px\) scale\(\.97\)/);
  assert.equal(home.animations[0][1].opacity, 0);
  assert.deepEqual(home.navigations, []);
  home.finish();
  await opening;
  assert.deepEqual(home.navigations, [moduleUrl]);

  const translate = popup(moduleUrl, storage);
  translate.animatePopupArrival();
  translate.animatePopupArrival();
  assert.equal(translate.animations.length, 1);
  assert.match(translate.animations[0][0].transform, /translateX\(26px\)/);
  const returning = translate.navigatePopup(homeUrl, "back");
  assert.match(translate.animations[1][1].transform, /translateX\(18px\)/);
  translate.finish();
  await returning;
  assert.deepEqual(translate.navigations, [homeUrl]);
  home.animatePopupArrival();
  assert.match(home.animations[1][0].transform, /translateX\(-26px\)/);
});

test("reduced motion skips animation and blocked storage still allows navigation", async () => {
  for (const options of [{ reduced: true }, { blocked: true }]) {
    const storage = new Map();
    const home = popup(homeUrl, storage, options);
    const opening = home.navigatePopup(moduleUrl, "forward");
    if (options.blocked) home.finish();
    await opening;
    assert.deepEqual(home.navigations, [moduleUrl]);
    assert.equal(home.animations.length, options.reduced ? 0 : 1);
    assert.equal(storage.size, 0);
    const translate = popup(moduleUrl, storage, options);
    translate.animatePopupArrival();
    assert.deepEqual(translate.animations, []);
  }
});

test("closing during the exit animation does not trigger another navigation", async () => {
  const storage = new Map();
  const home = popup(homeUrl, storage);
  const opening = home.navigatePopup(moduleUrl, "forward");
  home.hide();
  await opening;
  assert.deepEqual(home.navigations, []);
  assert.equal(storage.size, 0);
});
