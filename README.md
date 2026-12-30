<p align="center">
  <img src="assets/jkextensions-banner.jpg" alt="JK Extensions">
</p>

<p align="center"><strong>Lightweight browser extensions for everyday tasks.</strong></p>

<p align="center">
  <img src="https://shieldcn.dev/badge/platform-Chromium.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Platform: Chromium">
  <img src="https://shieldcn.dev/badge/manifest-V3.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Manifest V3">
  <a href="#-extensions"><img src="https://shieldcn.dev/badge/extensions-4.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Extensions: 4"></a>
  <a href="LICENSE"><img src="https://shieldcn.dev/badge/license-GPL%203.0.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;logo=lu:Scale&amp;logoColor=A1A1AA&amp;color=3f3f46" alt="License: GPL-3.0"></a>
</p>

Translate text from a popup, adjust the volume of individual tabs, open YouTube channels directly on their Videos tab, or preview a local README. Each extension works on its own. **JK Launcher** is the recommended way to browse the catalog and manage the extensions you install.

**[Download JK Launcher][launcher-download]** · [Browse individual extensions](#-extensions) · [GitHub Releases][releases]

The project targets Chromium with Manifest V3. Compatibility varies by browser, and Firefox is not currently supported.

## 🚀 Getting started

1. Download [JK Launcher][launcher-download] or an [individual extension](#-extensions), then extract the ZIP.
2. Open the browser's extension manager and turn on **Developer mode**.
3. Select **Load unpacked** and choose the folder containing `manifest.json`. Keep that folder in place so the browser can load it.
4. If you installed JK Launcher, open it from the browser's extensions menu. Use **Store** to download another extension and repeat steps 1–3 for its ZIP.

**To update:** download the new ZIP, extract it over the existing folder, and select **Reload** in the browser's extension manager.

## 🧩 Extensions

### <img src="extensions/translate/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Translate

- Translate text automatically as you type or paste it into the popup.
- Write and read longer passages in a larger popup that remembers your current draft and translation during the browser session.
- Detect the source language, search and favorite languages, swap them, and copy the result.
- Use Google Translate or DeepL Experimental without an API key.
- Connect to DeepL API Free or Pro with your own key and track character usage.

[Download JK Translate ZIP][translate-download] · [Provider setup and limitations](docs/translate.md)

### <img src="extensions/volume/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Volume

- Adjust the active tab's volume from 0% to 600% or reset it to 100%.
- Set a lower volume limit in Settings.
- Find and switch to tabs that are playing audio or have an active adjustment.

Open JK Volume from the browser's extensions menu. It requires APIs available in Chromium 116 or later.

[Download JK Volume ZIP][volume-download]

### <img src="extensions/youtube-tweaks/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK YouTube

- Open YouTube channels on the **Videos** tab by default.
- Visit **Home** manually or turn off the redirect in Settings.
- In development: keep desktop YouTube previews from interfering with the main video's Play and Pause controls. This setting is on by default and takes effect when you reload YouTube tabs.

[Download JK YouTube ZIP][youtube-download]

### <img src="extensions/markdown/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Markdown

- Preview local `.md` and `.markdown` files in GitHub-style light and dark themes, with tables, task lists, alerts, emoji, supported HTML and highlighted code.
- Enable **Allow access to file URLs** once. Open a Markdown file with the browser's **Open File** command (`Ctrl+O`, or `⌘O` on Mac), or drop it onto the JK Markdown start page. Relative images and links work automatically.
- Switch to the Markdown source or refresh manually. By default, the visible preview updates automatically when the file changes; this can be turned off in Settings.
- Navigate headings from **Contents** alongside the preview, or above it in narrow windows.
- Resume reading when you reopen a file. Preview and source positions are saved locally; links to headings take priority.
- Open **Settings** in the toolbar to change the theme, hide the contents list, turn off syntax highlighting, or adjust language, auto-refresh, and reading position without leaving the current tab.

In development: load `extensions/markdown/` unpacked to try it.

## ✨ JK Launcher

- **Home** summarizes how many catalog extensions are available, installed, active, or disabled.
- **Extensions** lets you enable or disable installed catalog extensions and open their settings when available.
- **Store** shows the catalog, download links, and installation instructions.
- **Settings** lets you choose the interface language, check for updates, and manage optional download tracking. By default, opening the popup checks GitHub for stable releases. You can turn off automatic checks and still check manually.

The launcher and extensions default to English. Set **Settings → Language → Español** in JK Launcher to switch it and compatible extensions to Spanish. If you use an extension on its own, choose the language in that extension's settings.

## 🔐 Permissions and data

- **Extension management (`management`)** is required for JK Launcher. It identifies installed catalog extensions and lets you enable or disable them. The browser may show a permission warning when you install or update the launcher.
- **Download tracking (`downloads`)** is optional under **Settings → Permissions**. The launcher matches completed entries in the browser's download history against catalog and release URLs. It does not scan folders.
- **Update checks** use the public GitHub API while the launcher popup is open. If a check fails, Store can still offer the download links bundled with the launcher. There is no background polling.
- **Settings** are stored locally. The launcher shares its language preference with compatible JK extensions.
- **Translation** sends the text you type or paste to the selected provider. JK Translate does not access the pages you visit. Google Translate and DeepL Experimental use web endpoints that may be rate-limited or change without notice. See the [provider details](docs/translate.md).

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
No build step or dependency installation is required. Load `launcher/` or an individual folder under `extensions/` and reload the extension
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

[launcher-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/jk-launcher-0.2.1-chrome.zip
[translate-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/translate-0.1.0-chrome.zip
[volume-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/volume-0.1.2-chrome.zip
[youtube-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/youtube-tweaks-0.1.3-chrome.zip
[releases]: https://github.com/Juankyyy/jk-extensions/releases
