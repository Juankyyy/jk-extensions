<p align="center">
  <img src="assets/jkextensions-banner.jpg" alt="JK Extensions">
</p>

<p align="center"><strong>Four lightweight browser tools. One extension.</strong></p>

<p align="center">
  <img src="https://shieldcn.dev/badge/platform-Chromium.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Platform: Chromium">
  <img src="https://shieldcn.dev/badge/manifest-V3.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Manifest V3">
  <a href="#-extensions"><img src="https://shieldcn.dev/badge/extensions-4.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Extensions: 4"></a>
  <a href="LICENSE"><img src="https://shieldcn.dev/badge/license-GPL%203.0.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;logo=lu:Scale&amp;logoColor=A1A1AA&amp;color=3f3f46" alt="License: GPL-3.0"></a>
</p>

## ✨ JK Launcher — All-in-One (Recommended)

JK Launcher is the easiest way to use JK Extensions. One installation includes **JK Translate**, **JK Volume**, **JK YouTube**, and **JK Markdown**, with a shared language setting and a single ZIP for updates. All four tools start disabled, so you can enable just the ones you need.

**[Download JK Launcher 0.3.0][launcher-download]** · [Installation](#-getting-started) · [Explore the included extensions](#-extensions)

<p align="center">
  <img src="assets/readme-screenshots/jk-launcher.png" alt="JK Launcher Home showing the extension overview and shortcuts for Translate, Volume, and Markdown" width="400">
</p>

- **Home:** See which tools are active and open them from **Shortcuts**. Select **Edit** to reorder shortcuts by dragging or using the arrow keys on a focused drag handle. Hide shortcuts with the eye icon without disabling their tools. Translate and Volume open inside the launcher and have a back button; YouTube opens its two settings in one dialog.
- **Extensions:** Enable or disable each tool, open its settings from the gear even while it's disabled, or select **Features** for a quick overview. Active tools appear first, and disabling a tool keeps its preferences.
- **Settings:** Switch the launcher and its tools from English to Spanish under **Language**, review permissions, or choose **Appearance → Invert the popup layout** to put shortcuts at the top with the first shortcut on the right.
- **Updates:** The launcher checks GitHub when the popup opens by default. Turn this off in **Settings** and check manually there or next to a tool's version. Updates for the launcher and its tools use the same ZIP and are installed manually.

## 🚀 Getting started

JK Launcher targets Chromium 123 or later with Manifest V3. Compatibility varies by browser, and Firefox is not currently supported.

1. Download the [all-in-one ZIP][launcher-download] and extract it to a folder you plan to keep.
2. Open the browser's extension manager, turn on **Developer mode**, and select **Load unpacked**.
3. Choose the extracted folder that directly contains `manifest.json`.
4. Open JK Launcher from the browser's extensions menu. Go to **Extensions**, enable the tools you want, and grant any permissions they need. Open active tools from **Home → Shortcuts**.
5. If YouTube or Markdown tabs were already open when you enabled those tools, reload the tabs. For local Markdown files, enable **Allow access to file URLs** in JK Launcher's details in the browser's extension manager.

**Updating JK Launcher:** Download the new launcher ZIP from [GitHub Releases][releases], extract its contents into the existing installation folder, and select **Reload** on JK Launcher in the browser's extension manager. Reload any open YouTube tabs if you use JK YouTube.

**Switching from standalone extensions:** Disable the separate copies in the browser's extension manager before enabling the same tools in JK Launcher. Standalone settings stay with those installations and aren't imported into the launcher.

## 🧩 Extensions

All four tools are included in JK Launcher.

### <img src="extensions/translate/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Translate

<p align="center">
  <img src="assets/readme-screenshots/jk-translate.png" alt="JK Translate popup with automatic source language detection, Spanish selected, and separate input and translation panels" width="540">
</p>

- Translate up to 5,000 characters at a time in a spacious popup with separate input and result panels. Translation starts automatically as you type or paste.
- Reopen the popup during the same browser session to recover your draft and result without sending the text again. There's no translation history.
- Detect the source language, search for languages, save favorites, swap languages, and copy the result.
- Use Google Translate (the default) or DeepL (Experimental) without a key, or connect a DeepL API Free or Pro account and check your character usage from the popup.

[Provider setup and limitations](docs/translate.md)

### <img src="extensions/volume/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Volume

<p align="center">
  <img src="assets/readme-screenshots/jk-volume.png" alt="JK Volume popup showing the current tab at 100%, a slider from 0% to 600%, and the list of tabs playing audio or adjusted" width="352">
</p>

- Adjust the active tab's volume from 0% to 600% or reset it to 100%.
- Set a lower maximum in **Settings**. The slider changes color as the volume rises above 200%.
- Find and switch to tabs that are playing audio or have an active adjustment, including tabs in other windows.
- Keep the adjustment when you close the popup. Resetting to 100% or disabling JK Volume releases the audio capture.

Open **JK Volume** from **Home → Shortcuts** in JK Launcher while the tab you want to adjust is active.

### <img src="extensions/youtube-tweaks/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK YouTube

- Open YouTube channels on the **Videos** tab by default.
- Visit the channel's **Home** tab manually whenever you want, or turn off the redirect in Settings.
- Keep desktop YouTube previews from taking over Play and Pause when the main video can be identified. This setting is enabled by default, works independently of the channel redirect, and takes effect after you reload YouTube tabs.

### <img src="extensions/markdown/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Markdown

- Preview local `.md` and `.markdown` files in GitHub-style light and dark themes, with tables, task lists, alerts, emoji, supported HTML and highlighted code.
- Open a local file with the browser's **Open File** command (`Ctrl+O`, or `⌘O` on Mac), or drop it onto the JK Markdown start page. Relative images and links work automatically once file access is enabled.
- Switch to the Markdown source or refresh manually. By default, the viewer updates when the file changes while the tab is visible.
- Navigate headings from **Contents** alongside the preview, or above it in narrow windows.
- Resume reading when you reopen a file. Preview and source positions are saved locally; links to headings take priority.
- Open **Settings** in the toolbar to change the theme, hide the contents list, turn off syntax highlighting, or adjust auto-refresh and reading-position memory without leaving the current tab.

### Individual downloads

If you prefer to install or manage a tool separately, use a standalone ZIP from the [release][current-release]: [JK Translate][translate-download] · [JK Volume][volume-download] · [JK YouTube][youtube-download] · [JK Markdown][markdown-download]. Extract and load each ZIP separately. To use standalone JK Markdown with local files, enable **Allow access to file URLs** in its own extension details.

## 🔐 Permissions and data

- **Module access.** YouTube requests access to its supported sites, Translate to its provider endpoints, and Volume to tab details. Markdown uses the browser's **Allow access to file URLs** setting.
- **Update checks** use GitHub while the launcher popup is open. The popup reports when a check fails.
- **Settings** are stored locally. The launcher and its included tools share the language setting.
- **Translation** sends the text you type or paste to the selected provider. JK Translate does not access the pages you visit. Google Translate and DeepL Experimental use web endpoints that may be rate-limited or change without notice. See the [provider details](docs/translate.md).
- **Local processing.** JK Volume adjusts audio locally without recording it. JK Markdown renders documents locally; external images in a document still load from their own URLs.

## 🛠️ For developers

<details>
<summary>Project structure and releases</summary>

| Path | Contents |
|---|---|
| `launcher/` | All-in-one manifest, popup, and module controller |
| `launcher/icons/` | Launcher icons used by the browser and the popup |
| `extensions/` | Tool sources and per-tool versions, also loadable individually for development |
| `scripts/stage-launcher.cjs` | Copies the runtime files into one installable folder and writes the release version manifest |
| `assets/` | Visual assets used by this README |
| `spec.md` | Project scope, architecture and release workflow (Spanish) |

The launcher and its tools use Manifest V3, native HTML, CSS and JavaScript. Any runtime libraries are already bundled; no dependency installation or compilation is required. Prepare the all-in-one folder with:

```powershell
node scripts/stage-launcher.cjs <new-output-directory>
```

Load the generated `jk-launcher/` folder in the browser. For an update, copy the new staged files into the existing installation folder and reload it. The staging command also writes `jk-launcher-versions.json` next to the folder.

Run the automated checks with `node --test tests/*.test.js`. JK Volume's
automated test simulates audio capture and cleanup; use the
[Browser verification steps](spec.md#jk-volume) to check the real audio, popup
and settings.

Publish the ZIP and `jk-launcher-versions.json` together under one stable `v<version>` tag. Put the contents of the staged `jk-launcher/` folder at the root of the ZIP. Update checks compare the launcher and tool versions recorded in that release. See [spec.md](spec.md#distribución-y-versiones) for the release workflow and [AGENTS.md](AGENTS.md) for project conventions.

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

[launcher-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.3.0/jk-launcher-0.3.0-chrome.zip
[translate-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.3.0/translate-0.1.1-chrome.zip
[volume-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.3.0/volume-0.1.3-chrome.zip
[youtube-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.3.0/youtube-tweaks-0.1.4-chrome.zip
[markdown-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.3.0/markdown-0.1.1-chrome.zip
[current-release]: https://github.com/Juankyyy/jk-extensions/releases/tag/v0.3.0
[releases]: https://github.com/Juankyyy/jk-extensions/releases
