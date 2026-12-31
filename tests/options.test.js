'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = ['preferences.js', 'options.js'].map((file) =>
  fs.readFileSync(path.join(__dirname, '../extensions/youtube-tweaks/options', file), 'utf8')
).join('\n');

function optionsPage() {
  function checkbox() {
    return {
      checked: false,
      disabled: true,
      addEventListener(_type, listener) { this.change = listener; }
    };
  }
  const channelVideos = checkbox();
  const mediaControls = checkbox();
  const status = { textContent: '' };
  const elements = {
    '#open-channel-videos': channelVideos,
    '#fix-media-controls': mediaControls,
    '.youtube-settings-status': status
  };
  const runtime = {};
  let settingsCallback;
  let storageListener;
  let pendingWrite;
  vm.runInNewContext(source, {
    startLanguage: () => ({ text: (element, message) => { element.textContent = message; } }),
    document: { querySelector: (selector) => elements[selector] },
    chrome: {
      runtime,
      storage: {
        local: {
          get(defaults, callback) { settingsCallback = (settings) => callback({ ...defaults, ...settings }); },
          set(settings, callback) { pendingWrite = { settings, callback }; }
        },
        onChanged: { addListener(listener) { storageListener = listener; } }
      }
    }
  });
  return {
    channelVideos,
    mediaControls,
    status,
    finishSettings: settingsCallback,
    changeSetting(key, value) { storageListener({ [key]: { newValue: value } }, 'local'); },
    finishWrite(error) {
      runtime.lastError = error;
      pendingWrite.callback();
      delete runtime.lastError;
      return { ...pendingWrite.settings };
    }
  };
}

test('a delayed initial read does not overwrite a newer setting or block an unrelated setting', () => {
  const app = optionsPage();
  app.changeSetting('openChannelVideos', false);
  app.finishSettings();
  assert.equal(app.channelVideos.checked, false);
  assert.equal(app.channelVideos.disabled, false);
  assert.equal(app.mediaControls.checked, true);
  assert.equal(app.mediaControls.disabled, false);
});

test('media controls can be saved independently and recover the latest preference on error', () => {
  const app = optionsPage();
  app.finishSettings({ fixMediaControls: false });
  assert.equal(app.mediaControls.checked, false);
  app.mediaControls.checked = true;
  app.mediaControls.change();
  assert.deepEqual(app.finishWrite(), { fixMediaControls: true });
  assert.equal(app.channelVideos.checked, true);
  assert.equal(app.mediaControls.checked, true);

  app.mediaControls.checked = false;
  app.mediaControls.change();
  app.finishWrite({ message: 'Storage failed' });
  assert.equal(app.mediaControls.checked, true);
  assert.equal(app.status.textContent, 'Could not save the setting.');
  app.changeSetting('fixMediaControls', false);
  assert.equal(app.mediaControls.checked, false);
  app.changeSetting('fixMediaControls', undefined);
  assert.equal(app.mediaControls.checked, true);
});
