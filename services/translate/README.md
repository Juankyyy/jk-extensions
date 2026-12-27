# JK Translate service

Google Translate and DeepL · Experimental are built into the extension. They call public web endpoints directly and need no account, API key, server, or billing setup. Google Translate is the default provider. It uses a public fallback key and fetches the current web key from `translate.googleapis.com` if Google rejects it. The web client key and the DeepL endpoint are undocumented and may be rotated, rate-limited, changed, or blocked without notice. Long text is split into requests of at most 800 UTF-16 code units for Google and 1,500 UTF-16 code units for DeepL · Experimental; the input limit is 5,000 characters counted by code points. A failed request is never forwarded to another provider.

The extension requests host access to `translate-pa.googleapis.com`, `translate.googleapis.com`, and `oneshot-free.www.deepl.com`. Direct providers make no requests when the popup opens: text is sent only after you select **Translate**. Google Translate attribution is shown next to Google results.

The optional local companion below is only needed when you choose **DeepL API** in Settings.

## DeepL API local companion

JK Translate uses the official DeepL API through a local companion service. It needs Node.js 22 or later and a DeepL API account. There are no packages to install. The service is separate from the extension ZIP.

1. From the repository root, start the companion with `node services/translate/server.mjs`. It listens on `127.0.0.1:8787`; keep it running while using the extension.
2. Load `extensions/translate/` as an unpacked extension and open its popup. Select **Settings** at the top, choose **DeepL API** as the provider, paste the content of the `pairing-token` file at the path shown by the service, then select **Connect** and grant access to the local service.
3. Choose the API endpoint for your account, enter your DeepL API key, and select **Validate and save**. If the key has restricted scopes, allow text translation, language listing, and usage reads.
4. Select **Back to translation**, type or paste text, select the languages, and choose **Translate**. Remove the key from **Settings** before disconnecting if you want the service to stop retaining it.

By default the service stores its token and DeepL settings in `.jk-translate` in your home directory. You can pass a different private directory as the first argument after the script path. Keep this directory private: the service stores the key on disk as plain text, and the pairing token authorizes use of the service. The service binds only to the loopback interface and should not be exposed to other devices. The local link uses HTTP; requests from the companion to DeepL use HTTPS.

The popup keeps its pairing token and language preferences in local extension storage. Neither component keeps a translation history. Key removal removes the configured credential from the companion without revoking it in your DeepL account.
