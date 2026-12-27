<p align="center">
  <img src="assets/jkextensions-banner.jpg" alt="JK Extensions">
</p>

<p align="center"><strong>Lightweight browser extensions for everyday tasks.</strong></p>

<p align="center">
  <img src="https://shieldcn.dev/badge/platform-Chromium.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Platform: Chromium">
  <img src="https://shieldcn.dev/badge/manifest-V3.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Manifest V3">
  <a href="LICENSE"><img src="https://shieldcn.dev/badge/license-GPL%203.0.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;logo=lu:Scale&amp;logoColor=A1A1AA&amp;color=3f3f46" alt="License: GPL-3.0"></a>
</p>

**JK Extensions** is a collection of lightweight browser extensions for everyday
tasks. **JK Launcher** is the recommended way to discover and manage them.

**[Download JK Launcher][launcher-download]** · [Browse individual extensions](#-extensions)

[launcher-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/jk-launcher-0.2.1-chrome.zip

The project currently targets the Chromium extension platform. Compatibility with
individual browsers has not necessarily been verified. Firefox is a future goal, not
a supported browser yet.

## ✨ JK Launcher

JK Launcher brings the project catalog together in one popup:

- **Home**: see how many catalog extensions are available, installed, active or
  disabled. Select the active JK YouTube row to open its settings.
- **Extensions**: check catalog extensions and enable or disable installed ones. Open an
  active extension's settings when available.
- **Store**: find download links and manual installation instructions for extensions in
  the catalog.
- **Settings**: choose the interface language, check for updates, configure automatic checks and manage download tracking.
- **Updates**: by default, opening the popup checks GitHub for stable releases of the launcher and
  catalog extensions. You can disable this in Settings or check manually. There is no background
  polling, and installations and updates remain manual.

The launcher and compatible JK extensions default to English. Choose **Settings → Language → Español** in JK Launcher to switch them to Spanish. When using an extension on its own, choose the language in that extension’s settings.

## 🧩 Extensions

### <img src="extensions/translate/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Translate

Type or paste text in the popup to translate automatically after a short pause. Search and favorite languages, see the detected language in the source picker, swap languages, and copy the result. Use the provider badge to switch providers or read the active provider’s disclosure. Google Translate is the default and works without an account or API key. **DeepL · Experimental** offers free translations without an API key. For **DeepL API**, save your own Free or Pro API key in Settings to connect directly to DeepL and check your account's character usage. Google Translate and DeepL · Experimental use public web endpoints that may be rate-limited or change without notice. See the [provider setup](docs/translate.md).

### <img src="extensions/volume/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Volume

Open JK Volume from the browser’s extensions menu to adjust the active tab. You do not need to pin it.

- Adjust each tab from 0% to 600% and reset it to its original volume.
- See the slider and percentage change color as the volume rises above 200%.
- Find and switch to tabs with audio or an active adjustment.
- Set a maximum volume in the extension's local settings. Requires the APIs available
  in Chromium 116 or later; support varies by browser.

### <img src="extensions/youtube-tweaks/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK YouTube

Lightweight improvements for YouTube.

- Open YouTube channels on the Videos tab by default. You can still navigate back to
  Home manually or turn this feature off in the extension's settings.

## 🚀 Getting started

### Start with JK Launcher (recommended)

1. [Download JK Launcher][launcher-download] and extract the ZIP.
2. Open the browser's extension manager and turn on **Developer mode**.
3. Select **Load unpacked** and choose the extracted folder containing `manifest.json`.
   Keep that folder for the browser to use.
4. Open **JK Launcher** from the browser's extensions toolbar. Use **Store** (**Tienda**) to find
   extensions and download their ZIPs, then load each one manually using the same
   steps. Use **Extensions** (**Extensiones**) to enable or disable installed extensions and
   open their settings when available.

The browser may display a permission warning when the launcher is installed or updated.

### Install an individual extension

Each extension works on its own. Download its ZIP from
[GitHub Releases](https://github.com/Juankyyy/jk-extensions/releases), extract it,
and load the folder containing `manifest.json` using the steps above.

To update, replace that folder's files with the new version and select **Reload** in
the browser's extension manager.

## 🔐 Permissions and data

- **Extension management (`management`)** is required. The launcher queries the browser's
  installed extensions to identify catalog entries and lets you enable or disable them
  when you choose. If the query fails, their state is shown as unchecked rather than
  assumed.
- **Downloads (`downloads`)** is optional and can be granted or removed under
  **Settings → Permissions**. It gives access to the browser's download history; the launcher searches
  for completed downloads matching catalog or latest release URLs. It does not scan folders, and the browser's
  information about whether a downloaded file still exists may be out of date.
- Each extension’s settings are stored locally. The launcher’s service worker shares the language preference with supported JK extensions on request and when it changes. The launcher has no content scripts or periodic background polling.
- **GitHub API access** is used while the popup is open to check public releases.
  If the check fails, the store still offers its bundled catalog link, which may be old.
- **Storage (`storage`)** keeps the launcher’s language and automatic update-check preferences locally.

## 🛠️ For developers

<details>
<summary>Project structure and releases</summary>

| Path | Contents |
|---|---|
| `launcher/` | Independent launcher, local catalog and popup |
| `launcher/icons/` | Launcher icons used by the browser and the popup |
| `extensions/` | Independent extensions, each with its own manifest and package |
| `assets/` | Visual assets used by this README |
| `spec.md` | Project scope, architecture and release workflow (Spanish) |

The launcher and extensions use Manifest V3, native HTML, CSS and JavaScript.
No build step or dependencies are required. Load `launcher/`,
`extensions/translate/`, `extensions/volume/`, or `extensions/youtube-tweaks/` and reload the extension
after changing its files.

Run the automated checks with `node --test tests/*.test.js`. JK Volume's
automated test simulates audio capture and cleanup; use the
[Browser verification steps](spec.md#jk-volume) to check the real audio, popup
and settings.

Each extension has its own version and ZIP. A GitHub release groups only the
packages published or updated together. See
[spec.md](spec.md#distribución-y-versiones) for the verification and release workflow,
and [AGENTS.md](AGENTS.md) for project conventions.
The launcher checks unified `v<version>` releases for assets named
`<component>-<version>-chrome.zip` (using `jk-launcher` for the launcher), and
also recognizes historical `<component>/v<version>` releases, whose launcher
asset uses `launcher-<version>-chrome.zip`.

</details>

## 🤝 Contributing

Bug reports and ideas are welcome in
[Issues](https://github.com/Juankyyy/jk-extensions/issues). Before proposing a change,
check [spec.md](spec.md) and the project conventions in [AGENTS.md](AGENTS.md).

## 📄 License

[GPL-3.0](LICENSE) — free to use, study, share and improve.

The bundled [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) font is licensed separately under the [SIL Open Font License 1.1](launcher/fonts/OFL-Space-Grotesk.txt). Each package includes a copy of the font license.

---

<p align="center">⭐ <strong>Finding it useful?</strong> A star helps other people discover the project.</p>
