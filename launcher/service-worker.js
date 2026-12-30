const extensionIds = [
  "ehmbjelcplelkiccianbjhacmopccfmf", // JK Volume
  "goabjegimpnbakimpppjeoggmhihclhb", // JK YouTube
  "jlnolmpmgkbadhhjfgkcdkmhooaelbfd", // JK Translate
  "ghkijhfcbfhejkmakfjfcgpjhegnolde", // JK Markdown
];

chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (message?.type !== "jk:get-language" || !extensionIds.includes(sender.id)) return;

  chrome.storage.local.get({ language: "en" }).then(
    ({ language }) => respond({ language: language === "es" ? "es" : "en" }),
    () => respond(null),
  );
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.language) return;
  for (const id of extensionIds) {
    chrome.runtime.sendMessage(id, { type: "jk:language-changed" }).catch(() => {
      // The extension may be disabled, absent, or have no open UI.
    });
  }
});
