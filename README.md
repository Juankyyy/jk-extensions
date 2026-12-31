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

Translate text from a popup, adjust the volume of individual tabs, open YouTube channels directly on their Videos tab, or preview a local README. **JK Launcher 0.3.0** includes all four tools in one extension. Enable only the ones you want to use.

**[GitHub Releases][releases]** · [Explore the included extensions](#-extensions)

The all-in-one package targets Chromium 123 or later with Manifest V3. Compatibility varies by browser, and Firefox is not currently supported.

## 🚀 Getting started

1. Download the all-in-one `jk-launcher-<version>-chrome.zip` from [GitHub Releases][releases] once available, then extract it. To try the all-in-one launcher before release, [stage it locally](#-for-developers).
2. Open the browser's extension manager and turn on **Developer mode**.
3. Select **Load unpacked** and choose the folder containing `manifest.json`. Keep that folder in place so the browser can load it.
4. Open JK Launcher from the browser's extensions menu, then turn on the tools you want under **Extensions**.

**To update:** download the new ZIP, extract it over the existing folder, and select **Reload** in the browser's extension manager.

If you already installed any JK extensions separately, disable their standalone copies before turning on the corresponding tools in JK Launcher. Separate installations keep their own settings.

## 🧩 Extensions

### <img src="extensions/translate/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Translate

- Translate text automatically as you type or paste it into the popup.
- Write and read longer passages in a larger popup that remembers your current draft and translation during the browser session.
- Detect the source language, search and favorite languages, swap them, and copy the result.
- Use Google Translate or DeepL Experimental without an API key.
- Connect to DeepL API Free or Pro with your own key and track character usage.

[Historical JK Translate ZIP][translate-download] · [Provider setup and limitations](docs/translate.md)

### <img src="extensions/volume/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Volume

- Adjust the active tab's volume from 0% to 600% or reset it to 100%.
- Set a lower volume limit in Settings.
- Find and switch to tabs that are playing audio or have an active adjustment.

Open **JK Volume** from **Home → Shortcuts** in JK Launcher while the tab you want to adjust is active.

[Historical JK Volume ZIP][volume-download]

### <img src="extensions/youtube-tweaks/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK YouTube

- Open YouTube channels on the **Videos** tab by default.
- Visit **Home** manually or turn off the redirect in Settings.
- Keep desktop YouTube previews from interfering with the main video's Play and Pause controls. This setting is on by default and takes effect when you reload YouTube tabs.

[Historical JK YouTube ZIP][youtube-download]

### <img src="extensions/markdown/icons/icon-32.png" alt="" width="32" height="32" align="absmiddle"> JK Markdown

- Preview local `.md` and `.markdown` files in GitHub-style light and dark themes, with tables, task lists, alerts, emoji, supported HTML and highlighted code.
- Enable **Allow access to file URLs** once. Open a Markdown file with the browser's **Open File** command (`Ctrl+O`, or `⌘O` on Mac), or drop it onto the JK Markdown start page. Relative images and links work automatically.
- Switch to the Markdown source or refresh manually. By default, the visible preview updates automatically when the file changes; this can be turned off in Settings.
- Navigate headings from **Contents** alongside the preview, or above it in narrow windows.
- Resume reading when you reopen a file. Preview and source positions are saved locally; links to headings take priority.
- Open **Settings** in the toolbar to change the theme, hide the contents list, turn off syntax highlighting, or adjust language, auto-refresh, and reading position without leaving the current tab.

## ✨ JK Launcher

- **Home** shows how many tools are included, active, and inactive. Open an active tool from its shortcut below. Select **Edit** to drag shortcuts into a new order or use the eye icon to hide or show them. With a drag handle focused, use the Up and Down arrow keys to reorder. Hidden shortcuts stay dimmed in the editor, and hiding one keeps its tool active. Changes save automatically. The YouTube shortcut opens a settings dialog.
- **Extensions** lists the four included tools, with active tools first. Use the gear to open a tool's settings, **Features** to learn what it does, or the icon next to its version to check for an update. On a fresh installation, all tools start disabled. Disabling a tool keeps its settings.
- **Settings** lets you choose the interface language and check for updates to the launcher and its included tools. New versions come in one launcher ZIP. By default, the popup checks GitHub on open; you can turn that off and still check manually.

The launcher and its tools default to English. Set **Settings → Language → Español** in JK Launcher to switch to Spanish.

## 🔐 Permissions and data

- **Module access.** YouTube requests access to its supported sites, Translate to its provider endpoints, and Volume to tab details. Markdown uses the browser's **Allow access to file URLs** setting. Only enabled tools run on their supported pages.
- **Update checks** use GitHub while the launcher popup is open. The popup reports when a check fails.
- **Settings** are stored locally. The launcher and its included tools share the language setting.
- **Translation** sends the text you type or paste to the selected provider. JK Translate does not access the pages you visit. Google Translate and DeepL Experimental use web endpoints that may be rate-limited or change without notice. See the [provider details](docs/translate.md).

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

The launcher and its tools use Manifest V3, native HTML, CSS and JavaScript. No dependencies or compilation are required. Prepare the all-in-one folder with:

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

[translate-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/translate-0.1.0-chrome.zip
[volume-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/volume-0.1.2-chrome.zip
[youtube-download]: https://github.com/Juankyyy/jk-extensions/releases/download/v0.2.5/youtube-tweaks-0.1.3-chrome.zip
[releases]: https://github.com/Juankyyy/jk-extensions/releases
