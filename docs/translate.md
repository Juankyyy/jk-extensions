# JK Translate providers

Google Translate and DeepL · Experimental are built into the extension. They call public web endpoints directly and need no account, API key, server, or billing setup. Google Translate is the default provider. It uses a public fallback key and fetches the current web key from `translate.googleapis.com` if Google rejects it. The web client key and the DeepL endpoint are undocumented and may be rotated, rate-limited, changed, or blocked without notice. Long text is split into requests of at most 800 UTF-16 code units for Google and 1,500 UTF-16 code units for DeepL · Experimental; the input limit is 5,000 characters counted by code points. A failed request is never forwarded to another provider.

The extension requests host access to `translate-pa.googleapis.com`, `translate.googleapis.com`, and `oneshot-free.www.deepl.com`. Google Translate and DeepL · Experimental make no requests when the popup opens. Text is sent to the active provider after a 500 ms pause when you type, paste, or change languages, or immediately when you select **Translate**. Switching providers keeps the draft without sending it to the new provider. Google Translate attribution is shown next to Google results.

## DeepL API

1. Open **Settings** in JK Translate. In **DeepL account**, choose **Free** or **Pro** based on your DeepL API plan.
2. Enter your own DeepL API key and select **Validate and save**. Grant the browser permission to access the selected endpoint. If the key has restricted scopes, allow text translation, language listing, and usage reads.
3. Select **Back to translation** and choose **DeepL API** from the provider badge.

The extension connects to the official HTTPS endpoint you select (`api-free.deepl.com` or `api.deepl.com`) without a local server. You can set up DeepL API while any provider is active. Once it has validated the key and loaded the available languages, the extension stores the key locally in the browser profile without syncing it. **Remove key** deletes the stored credential without revoking it in your DeepL account. The extension keeps no translation history.

When DeepL API is active, the meter next to Settings opens the account usage details. The same reading appears under **Settings → DeepL account**. The figures show characters used in the current billing period and the limit when one is configured. They include usage outside the extension and may be a few minutes behind. Both views reuse readings less than one minute old. **Refresh usage** requests current figures on demand; if the request fails, the last reading and its timestamp stay visible.

If you previously used the local companion, enter the API key once in the extension. The old files in `.jk-translate` are outside the browser profile and are not migrated.
