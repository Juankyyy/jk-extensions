let draftOperation = Promise.resolve();
const bundled = chrome.runtime.id === "djcfkocpgemefcpggkbdpdclbegblcme";
const popupPage = bundled ? "modules/translate/popup/popup.html" : "popup/popup.html";

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const senderPage = bundled ? sender.url?.split("#", 1)[0] : sender.url;
  if (senderPage !== chrome.runtime.getURL(popupPage) || message?.type !== "translationDraft") return;

  const operation = draftOperation.then(async () => {
    const stateKey = "jkModule:translate";
    if (bundled && (await chrome.storage.local.get(stateKey))[stateKey] !== true) return { ok: false };
    const storage = chrome.storage.session;
    if (message.action === "replace") {
      if (message.text) {
        await storage.set({ translationDraft: { id: message.id, text: message.text } });
      } else {
        await storage.remove("translationDraft");
      }
      return { ok: true };
    }

    const { translationDraft: draft } = await storage.get({ translationDraft: null });
    if (message.action === "read") return { ok: true, draft };
    if (message.action === "result" && draft?.id === message.id) {
      await storage.set({ translationDraft: { ...draft, result: message.result } });
    }
    return { ok: true };
  });
  draftOperation = operation.catch(() => {});
  void operation.then(respond, () => respond({ ok: false }));
  return true;
});
