"use strict";

const bundled = chrome.runtime.id === "djcfkocpgemefcpggkbdpdclbegblcme";
if (!bundled) {
  chrome.action.onClicked.addListener(() => {
    chrome.tabs.create({ url: chrome.runtime.getURL("viewer.html") });
  });
}

function decodeMarkdownFile(buffer, encoding) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    // The browser can guess a legacy encoding before a file contains any Unicode.
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder(encoding).decode(bytes);
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "jk-markdown:read-file" || sender.id !== chrome.runtime.id ||
      !sender.tab || sender.frameId !== 0 || !sender.url?.startsWith("file://")) return;
  const fileUrl = new URL(sender.url);
  if (!/\.(?:md|markdown)$/i.test(fileUrl.pathname)) return;
  fileUrl.search = "";
  fileUrl.hash = "";
  (async () => {
    try {
      const stateKey = "jkModule:markdown";
      if (bundled && (await chrome.storage.local.get(stateKey))[stateKey] !== true) return null;
      const response = await fetch(fileUrl, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return null;
      return { text: decodeMarkdownFile(await response.arrayBuffer(), message.encoding) };
    } catch {
      return null;
    }
  })().then(respond);
  return true;
});

chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (sender.id !== "djcfkocpgemefcpggkbdpdclbegblcme" || message?.type !== "jk:language-changed") return;
  chrome.storage.local.set({ launcherLanguageChanged: Date.now() }).then(
    () => respond({ ok: true }),
    () => respond({ ok: false }),
  );
  return true;
});
