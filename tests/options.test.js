'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(
  path.join(__dirname, '../extensions/youtube-tweaks/options/options.js'),
  'utf8'
);

test('a delayed initial read does not overwrite a newer setting', () => {
  const checkbox = { checked: false, disabled: true, addEventListener() {} };
  const status = { textContent: '' };
  let finishSettings;
  let storageListener;
  vm.runInNewContext(source, {
    startLanguage: () => ({ text: (element, message) => { element.textContent = message; } }),
    document: {
      querySelector(selector) {
        return selector === '#open-channel-videos' ? checkbox : status;
      }
    },
    chrome: {
      runtime: {},
      storage: {
        local: { get(_defaults, callback) { finishSettings = callback; } },
        onChanged: { addListener(listener) { storageListener = listener; } }
      }
    }
  });
  storageListener({ openChannelVideos: { newValue: false } }, 'local');
  finishSettings({ openChannelVideos: true });
  assert.equal(checkbox.checked, false);
  assert.equal(checkbox.disabled, false);
});
