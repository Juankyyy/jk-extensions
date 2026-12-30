"use strict";

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("viewer.html") });
});

chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (sender.id !== "djcfkocpgemefcpggkbdpdclbegblcme" || message?.type !== "jk:language-changed") return;
  chrome.storage.local.set({ launcherLanguageChanged: Date.now() }).then(
    () => respond({ ok: true }),
    () => respond({ ok: false }),
  );
  return true;
});
