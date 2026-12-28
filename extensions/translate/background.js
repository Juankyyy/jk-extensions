let draftOperation = Promise.resolve();

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.url !== chrome.runtime.getURL("popup/popup.html") || message?.type !== "translationDraft") return;

  const operation = draftOperation.then(async () => {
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
